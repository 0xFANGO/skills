import test from 'node:test';
import assert from 'node:assert/strict';
import { validateProof } from './landscape-proof.mjs';

const base = { chapter: 0, progress: 0, portrait: 'a.png', headline: 'Subject' };
const slides = [
  { ...base, layout: 'question', question: 'Why?' },
  { ...base, layout: 'evidence', image: 'b.jpg', note: 'Detail' },
  { ...base, layout: 'comparison', left: 'a.png', right: 'b.png', leftNote: 'A', rightNote: 'B' },
  { ...base, layout: 'fork', input: 'Input', first: 'A', second: 'B', progress: 1 }
];
const chapters = ['Opening'];
test('all four layouts and progress endpoints', () => {
  validateProof({ chapters, slides });
});
test('rejects incomplete, unsupported and out-of-range slides', () => {
  for (const change of [{ question: ' ' }, { layout: 'constructor' }, { chapter: 1 },
                        { progress: -1 }, { progress: 1.1 }, { progress: null }]) {
    assert.throws(() => validateProof({ chapters, slides: [{ ...slides[0], ...change }] }));
  }
  assert.throws(() => validateProof({ chapters: [], slides }));
});

test('writes HD stills for every layout and protects an existing proof', async t => {
  const { mkdtemp, writeFile, readFile, rm } = await import('node:fs/promises');
  const { tmpdir } = await import('node:os');
  const { join } = await import('node:path');
  const { renderProof } = await import('./landscape-proof.mjs');
  const dir = await mkdtemp(join(tmpdir(), 'landscape-proof-'));
  t.after(() => rm(dir, { recursive: true, force: true }));
  const file = join(dir, 'plan.json');
  const pixel = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNk+A8AAQUBAScY42YAAAAASUVORK5CYII=', 'base64');
  await writeFile(join(dir, 'a.png'), pixel);
  await writeFile(file, JSON.stringify({ chapters, slides: slides.map(s => ({
    ...s, image: 'a.png', right: 'a.png', caption: 'Example'
  })) }));
  await renderProof(file, dir);
  for (const [i, slide] of slides.entries()) {
    const png = await readFile(join(dir, '0' + (i + 1) + '-' + slide.layout + '.png'));
    assert.deepEqual([png.readUInt32BE(16), png.readUInt32BE(20)], [1920, 1080]);
  }
  await assert.rejects(renderProof(file, dir), { code: 'EEXIST' });
});
