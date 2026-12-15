import { readFile, mkdir, writeFile } from 'node:fs/promises';
import { dirname, resolve } from 'node:path';
import { pathToFileURL } from 'node:url';

const fields = {
  question: ['portrait', 'headline', 'question'],
  evidence: ['portrait', 'headline', 'image', 'note'],
  comparison: ['headline', 'left', 'right', 'leftNote', 'rightNote'],
  fork: ['portrait', 'headline', 'input', 'first', 'second']
};

export function validateProof({ chapters, slides }) {
  const valid = s => typeof s === 'string' && s.trim();
  if (!Array.isArray(chapters) || !chapters.length || chapters.length > 6 || !chapters.every(valid))
    throw Error('Expected 1–6 named chapters');
  if (!Array.isArray(slides) || !slides.length) throw Error('Missing slides');
  for (const s of slides) {
    if (!Object.hasOwn(fields, s.layout)) throw Error('Unknown layout');
    for (const key of fields[s.layout]) if (!valid(s[key])) throw Error('Missing ' + key);
    if (!Number.isInteger(s.chapter) || !chapters[s.chapter]) throw Error('Invalid chapter index');
    if (!Number.isFinite(s.progress) || s.progress < 0 || s.progress > 1) throw Error('Invalid progress');
  }
}

async function embed(base, file) {
  const mime = /\.png$/i.test(file) ? 'png' : /\.jpe?g$/i.test(file) ? 'jpeg' : null;
  if (!mime) throw Error('Use local PNG or JPEG files');
  return 'data:image/' + mime + ';base64,' + (await readFile(resolve(base, file))).toString('base64');
}

export async function renderProof(file, output) {
  const plan = JSON.parse(await readFile(file, 'utf8'));
  validateProof(plan);
  const { chromium } = await import('playwright-chromium');
  const browser = await chromium.launch();
  try {
    const page = await browser.newPage({ viewport: { width: 1920, height: 1080 } });
    await page.setContent(await readFile(new URL('../templates/landscape-proof.html', import.meta.url), 'utf8'));
    const avatar = plan.avatar && await embed(dirname(file), plan.avatar);
    await mkdir(output, { recursive: true });
    for (const [i, slide] of plan.slides.entries()) {
      for (const key of fields[slide.layout]) {
        if (['portrait','image','left','right'].includes(key)) slide[key] = await embed(dirname(file), slide[key]);
      }
      await page.evaluate(args => window.draw(args), { ...slide, chapters: plan.chapters, avatar });
      const name = String(i + 1).padStart(2, '0') + '-' + slide.layout + '.png';
      await writeFile(resolve(output, name), await page.screenshot(), { flag: 'wx' });
    }
  } finally {
    await browser.close();
  }
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href)
  await renderProof(process.argv[2], process.argv[3]);
