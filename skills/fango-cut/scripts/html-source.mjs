// Read the HTML author's time and asset declarations. HyperFrames owns the output frames.
import { chromium } from 'playwright-chromium';
import { constants, copyFileSync, existsSync, mkdirSync, readFileSync, statSync, writeFileSync } from 'node:fs';
import { dirname, extname, join, relative, resolve, sep } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const origin = 'http://fango.local';
const mime = { '.js': 'text/javascript', '.mjs': 'text/javascript', '.css': 'text/css', '.html': 'text/html; charset=utf-8' };

export async function inspectHtml(file, { root = '/', query = {}, data, width = 1280, height = 720 } = {}) {
  const chrome = '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome';
  const executablePath = process.env.HYPERFRAMES_BROWSER_PATH || process.env.CHROMIUM_PATH || (existsSync(chrome) ? chrome : undefined);
  const browser = await chromium.launch({ executablePath });
  try {
    const page = await browser.newPage({ viewport: { width, height } });
    const files = new Set();
    const errors = [];
    page.on('pageerror', error => errors.push(error.message));
    const fontWarnings = [];
    page.on('console', message => {
      if (message.text().startsWith('font not loaded')) fontWarnings.push(message.text());
    });
    await page.route(origin + '/**', async route => {
      const path = resolve(root, '.' + decodeURIComponent(new URL(route.request().url()).pathname));
      if (relative(root, path).startsWith('..' + sep) || !existsSync(path) || !statSync(path).isFile()) {
        await route.fulfill({ status: 404, body: 'File not found' });
        return;
      }
      files.add(path);
      await route.fulfill({ path, contentType: mime[extname(path)] });
    });
    if (data) await page.addInitScript(value => { window.__DATA = value; }, data);
    const url = new URL(relative(root, file).split(sep).map(encodeURIComponent).join('/'), origin + '/');
    url.search = new URLSearchParams(query);
    await page.goto(url.href);
    return { browser, page, files, errors, fontWarnings };
  } catch (error) {
    await browser.close();
    throw error;
  }
}

const urlPath = value => value.split(sep).map(encodeURIComponent).join('/');

// Keep relative fonts and sibling images addressable from old, unmodified HTML.
// Absolute URLs from the brand templates are rooted at the repository.
export function packageHtml({ file, files, root, projectDir, query, data, css = '' }) {
  // A later seek can introduce new glyphs or switch to a different CSS background.
  // Include local CSS references even when the metadata probe did not request them.
  for (const asset of files) {
    if (extname(asset) !== '.css') continue;
    const cssText = readFileSync(asset, 'utf8');
    for (const match of cssText.matchAll(/url\(\s*['"]?([^'")]+)['"]?\s*\)/gi)) {
      const url = new URL(match[1].trim(), pathToFileURL(asset));
      if (url.protocol !== 'file:' || !url.pathname || match[1].startsWith('#')) continue;
      const path = match[1].startsWith('/') && root
        ? resolve(root, '.' + fileURLToPath(url)) : fileURLToPath(url);
      if (existsSync(path) && statSync(path).isFile() && (!root || !relative(root, path).startsWith('..' + sep))) files.add(path);
    }
  }
  if (!root) {
    root = dirname(file);
    for (const path of files) {
      while (relative(root, path).startsWith('..' + sep)) root = dirname(root);
    }
  }
  const source = relative(root, file);
  const topPaths = new Set([...files].map(asset => relative(root, asset).split(sep)[0]));

  const target = path => join(projectDir, 'source', relative(root, path));
  for (const path of files) {
    const dest = target(path);
    mkdirSync(dirname(dest), { recursive: true });
    if (!['.css', '.js', '.mjs', '.html'].includes(extname(path))) {
      copyFileSync(path, dest, constants.COPYFILE_FICLONE);
      continue;
    }
    let content = readFileSync(path, 'utf8');
    // CSS URLs resolve against the stylesheet. Template JS sets img.src on the document.
    const base = extname(path) === '.css' ? dirname(path) : dirname(file);
    const prefix = relative(base, root) || '.';
    if (path === file) {
      const init = data ? '<script>window.__DATA=' + JSON.stringify(data).replaceAll('<', '\\u003c') + '</script>' : '';
      content = content.replace(/<head\b[^>]*>/i, match => match + init);
      content = content.replace(/<\/head>/i, () => '<style>' + css + '</style></head>');
    }
    content = content.replace(/(["'(])\/([^/"'()?#\s]+)/g, (match, opening, top) =>
      topPaths.has(top) ? opening + prefix + '/' + top : match);

    writeFileSync(dest, content);
  }
  return 'source/' + urlPath(source) + '?' + new URLSearchParams(query);
}

// The child page retains its local coordinates and query parameters inside the project.
export function sourceStage(src, width, height, scale = 1) {
  const href = src.replaceAll('&', '&amp;').replaceAll('"', '&quot;');
  return `<!doctype html><html><head><meta charset="utf-8"><style>
    html,body,#stage { margin:0; overflow:hidden; background:transparent }
    #source { display:block; border:0; width:${width}px; height:${height}px; transform:scale(${scale}); transform-origin:top left; }
  </style></head><body><div id="stage"><iframe id="source" src="${href}"></iframe></div><script>
    const sourceFrame = document.getElementById('source');
    window.sourceReady = new Promise((resolve, reject) => {
      const loaded = () => {
        const source = sourceFrame.contentWindow;
        if (!source || (!source.ready && !source.draw)) { reject(new Error('Source page did not initialize: ' + sourceFrame.src)); return; }
        Promise.resolve(source.ready).then(resolve, reject);
      };
      if (sourceFrame.contentWindow?.ready) loaded();
      else sourceFrame.addEventListener('load', loaded, { once:true });
    });
  </script></body></html>`;
}
