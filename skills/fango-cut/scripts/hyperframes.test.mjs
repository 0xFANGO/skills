import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { copyFileSync, existsSync, mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import test from 'node:test';

import { copyAsset, renderProject, snapshotProject, writeProject } from './hyperframes.mjs';

test('transparent MOV and out-of-order Studio snapshots draw the same timed element', async t => {
  const tmp = mkdtempSync(join(tmpdir(), 'hf-frame-source-'));
  t.after(() => rmSync(tmp, { recursive: true, force: true }));
  const projectDir = join(tmp, 'project');
  const style = join(tmp, '样式.css');
  writeFileSync(style, 'body { margin: 0 } #stage { width: 64px; height: 32px } #card { width: 16px; height: 16px; background: red }');
  const cssUrl = copyAsset(projectDir, style);
  writeProject({
    projectDir, width: 64, height: 32, duration: 1, fps: 10,
    html: `<!doctype html><html><head><link rel="stylesheet" href="${cssUrl}"></head><body>
      <div id="stage"><div id="card"></div></div>
      <script>window.draw = t => document.getElementById('card').style.transform = 'translateX(' + Math.round(t * 40) + 'px)'</script>
    </body></html>`,
    seek: 'window.draw(time)',
  });

  const movie = join(tmp, 'overlay.mov');
  await renderProject(projectDir, movie, { fps: 10 });
  const times = [0.8, 0, 0.5];
  const stills = await snapshotProject(projectDir, times, join(tmp, 'stills'));
  const rgba = file => execFileSync('ffmpeg', ['-v', 'error', '-i', file, '-f', 'rawvideo', '-pix_fmt', 'rgba', '-']);
  const frames = rgba(movie);
  const frameBytes = 64 * 32 * 4;
  assert.equal(frames.length, 10 * frameBytes);
  for (const [i, time] of times.entries()) {
    const x = Math.round(time * 40);
    const start = Math.round(time * 10) * frameBytes;
    for (const image of [rgba(stills[i]), frames.subarray(start, start + frameBytes)]) {
      const alpha = col => image[(col + 64 * 8) * 4 + 3];
      if (x > 0) assert.equal(alpha(x - 1), 0);
      assert.equal(alpha(x), 255);
      assert.equal(alpha(x + 15), 255);
      assert.equal(alpha(x + 16), 0);
    }
  }
});

test('theme demo exports its GIF and packages a custom local font for later seeks', t => {
  const dir = mkdtempSync(join(tmpdir(), 'fango-demo-test-'));
  t.after(() => rmSync(dir, { recursive: true, force: true }));
  const fonts = join(dir, 'fonts');
  mkdirSync(fonts);
  // Minimal synthetic 2-glyph WOFF2 generated for packaging test
  writeFileSync(join(fonts, 'custom.woff2'), Buffer.from('d09GMgABAAAAAAEoAAoAAAAAAoQAAADhAAEAAAAAAAAAAAAAAAAAAAAAAAAAAAAABmAANAo4QAE2AiQDCAsGAAQgBVcHJhvSAQAuCmxj4tg0GiGW4ejTYlsR6/9KPF+/1527b1Mp3dN9t0yMi5Eo+bXCWBj/0dHNqWAsyxbBkAxNUF5+DocnL8JA/48Afy2cW50cn+gAElBbEmEYoCRR4gEGiDkPiagjYuw4ZxuNes5ENTHAlxR2XN8tKAxcG4Jr7RatBbuDDLkAKNAorLEFNIh0H50sjpFeJ5NmmSAI3zf97Mz+b/zB74v+AmQuyFAgjNsDag9eM2MAQGWG2muM0gIKAADtU0A0AspKG9IbsXY0Rzl1dW1ov6PuEMZxpbF8W3lE6Y4/AgA=', 'base64'));
  const input = join(dir, 'demo.html');
  writeFileSync(input, `<!doctype html><style>
    @font-face { font-family: Demo; src: url('/fonts/custom.woff2') }
    body { margin: 0 }
  </style><canvas id="canvas" width="64" height="32"></canvas><script>
    window.DUR = 1;
    window.render = time => {
      const ctx = document.getElementById('canvas').getContext('2d');
      ctx.fillStyle = time < .5 ? 'red' : 'blue';
      ctx.clearRect(0, 0, 64, 32);
      ctx.fillRect(0, 0, time < .5 ? 64 : 48, 32);
      if (time >= .5) { ctx.fillStyle = 'white'; ctx.font = '12px Demo'; ctx.fillText('A', 42, 22); }
    };
    window.READY = true;
  </script>`);
  const project = join(dir, 'studio');
  const gif = join(dir, 'demo.gif');
  const cli = fileURLToPath(new URL('render-anim.mjs', import.meta.url));
  execFileSync(process.execPath, [cli, input, '--project', project, '--width', '64', '--height', '32',
    '--gif', gif, '--gif-width', '32', '--gif-fps', '4']);
  assert.ok(existsSync(join(project, 'source', 'fonts', 'custom.woff2')));
  const pixels = execFileSync('ffmpeg', ['-v', 'error', '-i', gif,
    '-fps_mode', 'passthrough', '-f', 'rawvideo', '-pix_fmt', 'rgba', '-']);
  const frameBytes = 32 * 16 * 4;
  assert.equal(pixels.length, frameBytes * 4);
  for (let i = 0; i < 4; i++) {
    const frame = pixels.subarray(i * frameBytes, (i + 1) * frameBytes);
    assert.deepEqual([...frame.subarray(0, 4)], i < 2 ? [255, 0, 0, 255] : [0, 0, 255, 255]);
    assert.equal(frame[(30 + 32 * 8) * 4 + 3], i < 2 ? 255 : 0);
  }
});
