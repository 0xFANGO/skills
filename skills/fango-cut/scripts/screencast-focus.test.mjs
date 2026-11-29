import test from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { mkdtempSync, rmSync, statSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = dirname(fileURLToPath(import.meta.url));
const SCRIPT = join(__dirname, 'screencast-focus.py');

test('screencast-focus crops whiteboard chrome cleanly and applies input spotlight without clipping', () => {
  const dir = mkdtempSync(join(tmpdir(), 'fango-screencast-'));
  try {
    const srcMp4 = join(dir, 'src.mp4');
    const cfgPath = join(dir, 'shots.json');
    const previewJpg = join(dir, 'preview.jpg');
    const outMp4 = join(dir, 'out.mp4');

    // Generate synthetic 1920x1080 30fps 2s video:
    // - Bright red browser bar at y=0..240 (must be 100% cropped out in whiteboard shot)
    // - Pure white whiteboard interior at (296, 285, 1557, 995)
    // - Bright white input card at (671, 377, 1554, 599) on light-gray background during t>=1.0s
    // - Blue webcam PiP at bottom-right (1635, 919, 1918, 1078)
    execFileSync('python3', ['-c', `
import sys, cv2, numpy as np, subprocess
out = sys.argv[1]
cmd = ['ffmpeg', '-y', '-loglevel', 'error', '-f', 'rawvideo', '-pix_fmt', 'bgr24',
       '-s', '1920x1080', '-r', '30', '-i', 'pipe:0',
       '-c:v', 'libx264', '-pix_fmt', 'yuv420p', out]
p = subprocess.Popen(cmd, stdin=subprocess.PIPE)
for i in range(60):
    img = np.full((1080, 1920, 3), 245, dtype=np.uint8)
    if i < 30:
        img[0:245, :] = (20, 20, 230)  # bright red browser chrome at top
        cv2.rectangle(img, (296, 285), (1557, 995), (255, 255, 255), -1)
    else:
        img[:, :] = (225, 225, 225)
        cv2.rectangle(img, (671, 377), (1554, 599), (255, 255, 255), -1)
    img[919:1078, 1635:1918] = (200, 120, 40)  # PiP corner
    p.stdin.write(img.tobytes())
p.stdin.close()
assert p.wait() == 0
`, srcMp4]);

    writeFileSync(cfgPath, JSON.stringify({
      video: srcMp4,
      pip: { source: [1635, 919, 1918, 1078], w: 264, h: 149, x: 1630, y: 907, radius: 16 },
      previewTimes: [0.3, 0.7, 1.5, 1.8],
      shots: [
        { id: 'wb_pure', from: 0.0, to: 1.0, fit: 'fill', cut: true, whiteboardBox: [296, 285, 1557, 995], bottomExtra: 24 },
        {
          id: 'input_spot', from: 1.0, to: 2.0, fit: 'fill', cut: true,
          rect: [512, 224, 1712, 899],
          spotlight: { box: [671, 377, 1554, 599], radius: 24, dim: 0.48, in: 0.15, out: 0.15 },
        },
      ],
    }, null, 2));

    execFileSync('python3', [
      SCRIPT, '--config', cfgPath, '--preview', previewJpg, '--out', outMp4,
    ], { stdio: 'pipe' });

    assert.ok(statSync(previewJpg).size > 2000, 'preview contact sheet should be created');

    const probe = JSON.parse(execFileSync('ffprobe', [
      '-v', 'error', '-select_streams', 'v:0',
      '-show_entries', 'stream=width,height,nb_frames,pix_fmt', '-of', 'json', outMp4,
    ], { encoding: 'utf8' }));
    const st = probe.streams[0];
    assert.equal(st.width, 1920);
    assert.equal(st.height, 1080);
    assert.equal(Number(st.nb_frames), 60);
    assert.equal(st.pix_fmt, 'yuv420p');

    const check = JSON.parse(execFileSync('python3', ['-c', `
import sys, json, cv2, numpy as np
cap = cv2.VideoCapture(sys.argv[1])
cap.set(cv2.CAP_PROP_POS_FRAMES, 10)  # t=0.33s whiteboard
ok, f_wb = cap.read(); assert ok
# Top 40px must NOT contain red browser chrome (R - B should be tiny on pure white)
top = f_wb[0:40, 200:1700].astype(np.float32)
red_excess = float(np.mean(top[:, :, 2] - top[:, :, 0]))
cap.set(cv2.CAP_PROP_POS_FRAMES, 45)  # t=1.50s spotlight
ok, f_sp = cap.read(); assert ok
inside_lum = float(np.mean(f_sp[320:520, 400:1400]))
outside_lum = float(np.mean(f_sp[40:140, 100:600]))
cap.release()
print(json.dumps({"red_excess": red_excess, "inside_lum": inside_lum, "outside_lum": outside_lum}))
`, outMp4], { encoding: 'utf8' }));

    assert.ok(check.red_excess < 10, `browser chrome leaked into whiteboard top edge: red_excess=${check.red_excess}`);
    assert.ok(check.inside_lum - check.outside_lum > 60, `spotlight dimming insufficient: inside=${check.inside_lum}, outside=${check.outside_lum}`);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});


test('screencast-focus glides spotlight cleanly across adjacent UI elements without bright flash', () => {
  const res = JSON.parse(execFileSync('python3', ['-c', `
import importlib.util, json, sys
spec = importlib.util.spec_from_file_location('sf', sys.argv[1])
sf = importlib.util.module_from_spec(spec)
spec.loader.exec_module(sf)
shots = sf.normalize_shots([
    {
        'id': 'btn_star', 'from': 0.0, 'to': 1.0, 'rect': [0, 0, 1920, 1080], 'cut': True,
        'spotlight': {'box': [1200, 100, 1400, 180], 'radius': 14, 'dim': 0.46, 'in': 0.2, 'out': 0.2},
    },
    {
        'id': 'btn_fork', 'from': 1.0, 'to': 2.0, 'rect': [0, 0, 1920, 1080], 'cut': False,
        'ease': 0.4, 'glide': True,
        'spotlight': {'box': [900, 100, 1100, 180], 'radius': 14, 'dim': 0.46, 'in': 0.2, 'out': 0.2},
    },
])
_, _, _, dim_pre, box_pre, _, _ = sf.resolve_shot_state(shots, 0.98)
_, _, _, dim_mid, box_mid, _, _ = sf.resolve_shot_state(shots, 1.20)
_, _, _, dim_post, box_post, _, _ = sf.resolve_shot_state(shots, 1.50)
_, _, _, dim_end, _, _, _ = sf.resolve_shot_state(shots, 1.98)
print(json.dumps({
    'dim_pre': dim_pre, 'box_pre_x0': box_pre[0],
    'dim_mid': dim_mid, 'box_mid_x0': box_mid[0],
    'dim_post': dim_post, 'box_post_x0': box_post[0],
    'dim_end': dim_end,
}))
`, SCRIPT], { encoding: 'utf8' }));

  assert.ok(res.dim_pre > 0.44, `gliding boundary must keep dim steady before handoff: ${res.dim_pre}`);
  assert.ok(res.dim_mid > 0.44, `gliding midpoint must keep dim steady: ${res.dim_mid}`);
  assert.ok(Math.abs(res.box_mid_x0 - 1050) < 2, `spotlight box should interpolate midpoint smoothly: ${res.box_mid_x0}`);
  assert.ok(Math.abs(res.box_post_x0 - 900) < 1, `spotlight box should settle on target: ${res.box_post_x0}`);
  assert.ok(res.dim_end < 0.2, `last spotlight shot should still fade out cleanly: ${res.dim_end}`);
});
