#!/usr/bin/env node
/**
 * fango-taste Absorb CLI
 *
 * Turn any public HTTPS website URL into a standalone reusable template inside
 * fango-taste AND publish it automatically to the online Fango Taste Atlas,
 * its own 1:1 pan/zoom canvas, and the live Demo.
 *
 * Commands:
 *   node skills/fango-taste/scripts/absorb-taste.mjs list
 *   node skills/fango-taste/scripts/absorb-taste.mjs sync
 *   node skills/fango-taste/scripts/absorb-taste.mjs probe <https://url> [--rea] [--slug <slug>] [--out <file>]
 *   node skills/fango-taste/scripts/absorb-taste.mjs add <spec.json> [--update] [--force-canvas]
 */
import { execFile, execFileSync, spawn } from 'node:child_process';
import { promisify } from 'node:util';
import dns from 'node:dns/promises';
import fs from 'node:fs';
import http from 'node:http';
import https from 'node:https';
import net from 'node:net';
import os from 'node:os';
import path from 'node:path';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';
import {
  buildAllArtifacts,
  renderGenericCanvasHtml,
  renderStandalonePresetCss,
  sanitizeCssValue,
  sanitizeHex,
  upsertSiteInTokensCss
} from './render-site-artifacts.mjs';

const execFileAsync = promisify(execFile);
const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const skillRoot = path.resolve(__dirname, '..');
const repoRoot = path.resolve(skillRoot, '../..');
const atlasDir = path.join(repoRoot, 'docs/fango-taste');
const sitesJsonPath = path.join(atlasDir, 'data/sites.json');

const MAX_FETCH_BYTES = 1024 * 1024; // 1 MB cap
const FETCH_TIMEOUT_MS = 15000;
const MAX_REDIRECTS = 3;

function isPrivateIp(ip) {
  if (!ip) return true;
  if (net.isIPv4(ip)) {
    const [a, b] = ip.split('.').map(Number);
    if (a === 10 || a === 127 || a === 0) return true;
    if (a === 169 && b === 254) return true;
    if (a === 172 && b >= 16 && b <= 31) return true;
    if (a === 192 && b === 168) return true;
    if (a === 100 && b >= 64 && b <= 127) return true;
    if (a >= 224) return true;
    return false;
  }
  if (net.isIPv6(ip)) {
    const low = ip.toLowerCase();
    if (low === '::1' || low === '::' || low.startsWith('fc') || low.startsWith('fd') || low.startsWith('fe80:')) return true;
    if (low.startsWith('::ffff:')) return isPrivateIp(low.slice(7));
    return false;
  }
  return true;
}

async function resolvePublicHttpsUrl(rawUrl) {
  let u;
  try {
    u = new URL(rawUrl);
  } catch {
    throw new Error(`Invalid URL: ${rawUrl}`);
  }
  if (u.protocol !== 'https:') throw new Error('Only https:// URLs are allowed');
  if (u.username || u.password) throw new Error('Credentials in URL are not allowed');
  const host = u.hostname.toLowerCase();
  if (host === 'localhost' || host.endsWith('.local') || host.endsWith('.internal') || host.endsWith('.localhost')) {
    throw new Error(`Private or local hostname blocked: ${host}`);
  }
  if (net.isIP(host)) {
    if (isPrivateIp(host)) throw new Error(`Private IP blocked: ${host}`);
    return { url: u, address: host, family: net.isIP(host) };
  }
  const records = await dns.lookup(host, { all: true });
  if (!records.length || records.some((r) => isPrivateIp(r.address))) {
    throw new Error(`Hostname resolved to a private or non-routable IP: ${host}`);
  }
  return { url: u, address: records[0].address, family: records[0].family };
}

async function assertPublicHttpsUrl(rawUrl) {
  const { url } = await resolvePublicHttpsUrl(rawUrl);
  return url;
}

function canonicalPublicUrl(u) {
  return u.origin + u.pathname;
}

function slugifyUrl(rawUrl) {
  const u = new URL(rawUrl);
  return u.hostname
    .replace(/^www\./, '')
    .replace(/\.[a-z]{2,}$/i, '')
    .replace(/[^a-z0-9]+/gi, '-')
    .replace(/^-+|-+$/g, '')
    .toLowerCase() || 'custom-site';
}

function parseFlags(args) {
  const out = { _: [] };
  for (let i = 0; i < args.length; i++) {
    const a = args[i];
    if (a.startsWith('--')) {
      const k = a.slice(2);
      const next = args[i + 1];
      if (!next || next.startsWith('--')) {
        out[k] = true;
      } else {
        out[k] = next;
        i++;
      }
    } else {
      out._.push(a);
    }
  }
  return out;
}

function rgbToHex(str) {
  const m = String(str || '').match(/rgba?\((\d+),\s*(\d+),\s*(\d+)/i);
  if (!m) return null;
  const toHex = (n) => Math.max(0, Math.min(255, Number(n))).toString(16).padStart(2, '0');
  return '#' + toHex(m[1]) + toHex(m[2]) + toHex(m[3]);
}

function tryLoadPlaywright() {
  const req = createRequire(import.meta.url);
  for (const mod of ['playwright-chromium', 'playwright']) {
    try {
      return req(mod);
    } catch {}
  }
  return null;
}

function detectChromeBinary() {
  if (process.env.CHROME_PATH && fs.existsSync(process.env.CHROME_PATH)) {
    return process.env.CHROME_PATH;
  }
  const candidates = [
    '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',
    '/usr/bin/google-chrome',
    '/usr/bin/chromium',
    '/usr/bin/chromium-browser'
  ];
  return candidates.find((p) => fs.existsSync(p));
}

function hasReaCli() {
  try {
    execFileSync('rea', ['--help'], { stdio: 'ignore', timeout: 5000 });
    return true;
  } catch {
    return false;
  }
}

function getFreePort() {
  return new Promise((resolve, reject) => {
    const srv = net.createServer();
    srv.unref();
    srv.on('error', reject);
    srv.listen(0, '127.0.0.1', () => {
      const addr = srv.address();
      srv.close(() => resolve(addr.port));
    });
  });
}

function httpGetJson(url) {
  return new Promise((resolve, reject) => {
    const req = http.get(url, { timeout: 2500 }, (res) => {
      let body = '';
      res.on('data', (c) => (body += c));
      res.on('end', () => {
        try {
          resolve(JSON.parse(body));
        } catch (err) {
          reject(err);
        }
      });
    });
    req.on('error', reject);
    req.on('timeout', () => {
      req.destroy();
      reject(new Error('HTTP timeout'));
    });
  });
}

async function waitForCdpTarget(port, timeoutMs = 15000) {
  const deadline = Date.now() + timeoutMs;
  while (Date.now() < deadline) {
    try {
      const list = await httpGetJson(`http://127.0.0.1:${port}/json/list`);
      const page = Array.isArray(list) ? list.find((t) => t.type === 'page' && t.webSocketDebuggerUrl) : null;
      if (page) return page;
    } catch {}
    await new Promise((r) => setTimeout(r, 300));
  }
  return null;
}

function parseConnectAuthority(authority) {
  if (!authority) return null;
  if (authority.startsWith('[')) {
    const m = authority.match(/^\[([^\]]+)\]:(\d+)$/);
    if (!m) return null;
    return { host: m[1], port: Number(m[2]) };
  }
  const idx = authority.lastIndexOf(':');
  if (idx <= 0) return null;
  const port = Number(authority.slice(idx + 1));
  if (!Number.isInteger(port) || port < 1 || port > 65535) return null;
  return { host: authority.slice(0, idx), port };
}

async function startValidatingHttpsProxy(allowedPorts = [443]) {
  const portSet = new Set(allowedPorts.filter((p) => Number.isInteger(p) && p >= 1 && p <= 65535));
  if (!portSet.size) portSet.add(443);
  const sockets = new Set();

  const server = http.createServer((_req, res) => {
    // Reject all plaintext HTTP proxy requests; only validated HTTPS CONNECT tunnels are permitted.
    res.writeHead(403, { 'Content-Type': 'text/plain' });
    res.end('Blocked: only public HTTPS tunnels are allowed');
  });

  server.on('connect', async (req, clientSocket, head) => {
    sockets.add(clientSocket);
    clientSocket.on('close', () => sockets.delete(clientSocket));
    clientSocket.on('error', () => clientSocket.destroy());

    const parsed = parseConnectAuthority(req.url || '');
    if (!parsed || !portSet.has(parsed.port)) {
      clientSocket.end('HTTP/1.1 403 Forbidden\r\n\r\n');
      return;
    }

    try {
      const hostBracketed = net.isIPv6(parsed.host) ? `[${parsed.host}]` : parsed.host;
      const resolved = await resolvePublicHttpsUrl(`https://${hostBracketed}:${parsed.port}/`);
      // Connect directly to the validated public IP so Chromium cannot DNS-rebind any host/redirect/subresource.
      const upstream = net.connect({
        host: resolved.address,
        port: parsed.port,
        family: resolved.family
      });
      sockets.add(upstream);
      upstream.on('close', () => sockets.delete(upstream));
      upstream.on('error', () => {
        if (!clientSocket.destroyed) clientSocket.destroy();
      });
      upstream.once('connect', () => {
        if (clientSocket.destroyed) {
          upstream.destroy();
          return;
        }
        clientSocket.write('HTTP/1.1 200 Connection Established\r\n\r\n');
        if (head && head.length) upstream.write(head);
        upstream.pipe(clientSocket);
        clientSocket.pipe(upstream);
      });
    } catch {
      if (!clientSocket.destroyed) {
        clientSocket.end('HTTP/1.1 403 Forbidden\r\n\r\n');
      }
    }
  });

  await new Promise((resolve, reject) => {
    server.once('error', reject);
    server.listen(0, '127.0.0.1', resolve);
  });
  const { port } = server.address();
  return {
    port,
    close: () =>
      new Promise((resolve) => {
        for (const s of sockets) {
          try {
            s.destroy();
          } catch {}
        }
        sockets.clear();
        server.close(() => resolve());
      })
  };
}

class GuardedCdpSession {
  constructor(wsUrl) {
    this.ws = new WebSocket(wsUrl);
    this.nextId = 0;
    this.pending = new Map();
    this.ready = new Promise((resolve, reject) => {
      this.ws.addEventListener('open', resolve);
      this.ws.addEventListener('error', reject);
    });
    this.ws.addEventListener('message', (ev) => {
      const msg = JSON.parse(ev.data);
      if (msg.id && this.pending.has(msg.id)) {
        const { resolve, reject } = this.pending.get(msg.id);
        this.pending.delete(msg.id);
        if (msg.error) reject(new Error(msg.error.message));
        else resolve(msg.result);
      } else if (msg.method === 'Fetch.requestPaused') {
        this.handlePausedRequest(msg.params, msg.sessionId).catch(() => {});
      } else if (msg.method === 'Target.attachedToTarget') {
        this.handleChildTarget(msg.params).catch(() => {});
      }
    });
  }

  async handleChildTarget(params) {
    const childSessionId = params?.sessionId;
    if (!childSessionId) return;
    try {
      await this.send('Fetch.enable', { patterns: [{ urlPattern: '*' }] }, childSessionId);
    } catch {
      // Never resume a paused child target if the Fetch guard could not be enabled.
      if (params?.targetInfo?.targetId) {
        try {
          await this.send('Target.closeTarget', { targetId: params.targetInfo.targetId });
        } catch {}
      }
      return;
    }
    try {
      await this.send(
        'Target.setAutoAttach',
        { autoAttach: true, waitForDebuggerOnStart: true, flatten: true },
        childSessionId
      );
    } catch {}
    if (params.waitingForDebugger) {
      try {
        await this.send('Runtime.runIfWaitingForDebugger', {}, childSessionId);
      } catch {}
    }
  }

  async handlePausedRequest(params, sessionId) {
    const reqUrl = params.request?.url || '';
    try {
      if (reqUrl.startsWith('data:') || reqUrl.startsWith('blob:')) {
        await this.send('Fetch.continueRequest', { requestId: params.requestId }, sessionId);
        return;
      }
      await assertPublicHttpsUrl(reqUrl);
      await this.send('Fetch.continueRequest', { requestId: params.requestId }, sessionId);
    } catch {
      await this.send(
        'Fetch.failRequest',
        { requestId: params.requestId, errorReason: 'BlockedByClient' },
        sessionId
      );
    }
  }

  async send(method, params = {}, sessionId) {
    await this.ready;
    const id = ++this.nextId;
    return new Promise((resolve, reject) => {
      this.pending.set(id, { resolve, reject });
      const payload = sessionId ? { id, method, params, sessionId } : { id, method, params };
      this.ws.send(JSON.stringify(payload));
    });
  }

  close() {
    try {
      this.ws.close();
    } catch {}
  }
}

function stopChildProcess(child) {
  return new Promise((resolve) => {
    if (!child || child.exitCode !== null || child.killed) {
      resolve();
      return;
    }
    const timer = setTimeout(() => {
      try {
        child.kill('SIGKILL');
      } catch {}
      resolve();
    }, 3000);
    child.once('exit', () => {
      clearTimeout(timer);
      resolve();
    });
    try {
      child.kill('SIGTERM');
    } catch {
      clearTimeout(timer);
      resolve();
    }
  });
}

const CRAFT_PATTERNS = [
  { id: 'GSAP', re: /\bgsap\b|GreenSock/g },
  { id: 'ScrollTrigger', re: /ScrollTrigger/g },
  { id: 'SplitText', re: /SplitText/g },
  { id: 'Lenis', re: /\bLenis\b|lenis-smooth/g },
  { id: 'Three.js', re: /THREE\.|WebGLRenderer|ShaderMaterial|GLTFLoader/g },
  { id: 'Matter.js', re: /Matter\.|matter-js/g },
  { id: 'Framer Motion', re: /framer-motion|useSpring|useScroll/g },
  { id: 'Rive WASM', re: /rive\.wasm|@rive-app|stateMachines/g },
  { id: 'Lottie', re: /lottie-web|bodymovin/g },
  { id: 'View Transitions', re: /startViewTransition/g },
  { id: 'Canvas 2D', re: /getContext\(["']2d["']\)|drawImage/g },
  { id: 'Reduced Motion Guard', re: /prefers-reduced-motion/g }
];

async function probeWithRea(resolved) {
  const urlObj = resolved.url;
  if (!hasReaCli()) {
    console.warn('REA CLI not found. Install upstream tool first: npm install -g rea-agents (https://github.com/morluto/rea)');
    return null;
  }
  const chromeBin = detectChromeBinary();
  if (!chromeBin) {
    console.warn('Chrome/Chromium binary not found for guarded REA CDP inspection.');
    return null;
  }

  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'fango-taste-rea-'));
  let child = null;
  let cdp = null;
  let proxy = null;

  const reaEvidence = {
    inspected: false,
    scriptsExported: 0,
    engineHits: {},
    notableAssets: []
  };

  try {
    const inspectPath = path.join(tmpDir, 'inspect.json');
    const scriptsOut = path.join(tmpDir, 'scripts');
    const userDataDir = path.join(tmpDir, 'chrome-profile');
    const port = await getFreePort();
    const endpoint = `http://127.0.0.1:${port}`;
    const initialPort = urlObj.port ? Number(urlObj.port) : 443;
    proxy = await startValidatingHttpsProxy([443, initialPort]);

    // Route ALL Chromium traffic (redirects, subresources, iframes, workers, child targets)
    // through the local validating IP-pinned HTTPS proxy; disable direct external DNS and loopback bypass.
    child = spawn(
      chromeBin,
      [
        '--headless=new',
        `--remote-debugging-port=${port}`,
        `--user-data-dir=${userDataDir}`,
        '--no-first-run',
        '--no-default-browser-check',
        '--disable-gpu',
        '--window-size=1440,900',
        `--proxy-server=http://127.0.0.1:${proxy.port}`,
        '--proxy-bypass-list=<-loopback>',
        '--host-resolver-rules=MAP * ~NOTFOUND, EXCLUDE 127.0.0.1',
        'about:blank'
      ],
      { stdio: 'ignore' }
    );
    let spawnErr = null;
    child.on('error', (err) => {
      spawnErr = err;
    });

    const target = await waitForCdpTarget(port, 12000);
    if (spawnErr) throw spawnErr;
    if (!target) throw new Error('Timed out waiting for CDP target');

    cdp = new GuardedCdpSession(target.webSocketDebuggerUrl);
    await cdp.send('Page.enable');
    await cdp.send('Target.setAutoAttach', { autoAttach: true, waitForDebuggerOnStart: true, flatten: true });
    await cdp.send('Fetch.enable', { patterns: [{ urlPattern: '*' }] });
    await cdp.send('Page.navigate', { url: urlObj.toString() });
    await new Promise((r) => setTimeout(r, 4000));

    // Installed REA 6.9.0 CLI contract: positional <endpoint> and <targetId>
    // Run REA asynchronously so the local HTTPS CONNECT proxy and CDP Fetch callbacks stay responsive.
    const { stdout: targetsRaw } = await execFileAsync('rea', ['list-browser-targets', endpoint, '--format', 'json'], {
      encoding: 'utf8',
      timeout: 15000
    });
    const targetsJson = JSON.parse(targetsRaw);
    const targets = targetsJson?.normalized_result?.targets || targetsJson?.targets || [];
    const pageTarget = targets.find((t) => t.type === 'page' && t.id) || { id: target.id };

    const { stdout: inspectRaw } = await execFileAsync(
      'rea',
      ['inspect-web-page', endpoint, String(pageTarget.id), '--include-script-sources', '--format', 'json'],
      { encoding: 'utf8', maxBuffer: 64 * 1024 * 1024, timeout: 45000 }
    );
    fs.writeFileSync(inspectPath, inspectRaw);
    reaEvidence.inspected = true;

    try {
      const inspectJson = JSON.parse(inspectRaw);
      const nr = inspectJson?.normalized_result || inspectJson || {};
      const networkRequests = Array.isArray(nr.network?.requests)
        ? nr.network.requests
        : (Array.isArray(nr.network_requests) ? nr.network_requests : []);
      const resourceUrls = [
        ...(Array.isArray(nr.resources) ? nr.resources.map((r) => r?.url || r?.name) : []),
        ...networkRequests.map((r) => r?.url || r?.request_url)
      ].filter((u) => typeof u === 'string' && /^https:\/\//i.test(u));
      const mediaRe = /\.(?:webp|avif|glb|gltf|riv|wasm|mp4|webm|mp3|ogg|svg)(?:$|\?)/i;
      reaEvidence.notableAssets = [...new Set(resourceUrls.filter((u) => mediaRe.test(u)).map((u) => u.split('?')[0]))].slice(0, 16);
    } catch {}

    // Export retained scripts via REA CLI (outputDirectory must be absent)
    await execFileAsync('rea', ['export-web-scripts', inspectPath, scriptsOut, '--format', 'json'], {
      encoding: 'utf8',
      maxBuffer: 16 * 1024 * 1024,
      timeout: 30000
    });

    const manifestPath = path.join(scriptsOut, 'manifest.json');
    if (fs.existsSync(manifestPath)) {
      const manifest = JSON.parse(fs.readFileSync(manifestPath, 'utf8'));
      const scripts = Array.isArray(manifest.scripts) ? manifest.scripts : [];
      for (const entry of scripts) {
        if (entry?.content?.state !== 'exported' || !entry.content.relative_path) continue;
        const underFiles = path.join(scriptsOut, 'files', entry.content.relative_path);
        const scriptFile = fs.existsSync(underFiles) ? underFiles : path.join(scriptsOut, entry.content.relative_path);
        if (!fs.existsSync(scriptFile)) continue;
        reaEvidence.scriptsExported++;
        const code = fs.readFileSync(scriptFile, 'utf8');
        for (const pat of CRAFT_PATTERNS) {
          const count = (code.match(pat.re) || []).length;
          if (count > 0) {
            reaEvidence.engineHits[pat.id] = (reaEvidence.engineHits[pat.id] || 0) + count;
          }
        }
      }
    }
  } catch (err) {
    console.warn('REA inspection skipped:', err.message);
  } finally {
    if (cdp) cdp.close();
    await stopChildProcess(child);
    if (proxy) await proxy.close();
    try {
      fs.rmSync(tmpDir, { recursive: true, force: true });
    } catch {}
  }

  return reaEvidence.scriptsExported > 0 ? reaEvidence : null;
}

async function probeWithBrowser(urlObj) {
  const pw = tryLoadPlaywright();
  if (!pw) return null;
  const executablePath = detectChromeBinary();
  const browser = await pw.chromium.launch({
    ...(executablePath ? { executablePath } : {}),
    headless: true
  });
  try {
    const page = await browser.newPage({ viewport: { width: 1440, height: 900 } });
    await page.route('**/*', async (route) => {
      try {
        await assertPublicHttpsUrl(route.request().url());
        await route.continue();
      } catch {
        await route.abort();
      }
    });
    const resp = await page.goto(urlObj.toString(), { waitUntil: 'load', timeout: 25000 });
    await page.waitForTimeout(2500);
    const headers = resp ? resp.headers() : {};
    const measured = await page.evaluate(() => {
      const bodyCs = getComputedStyle(document.body);
      const htmlCs = getComputedStyle(document.documentElement);
      const h1 = document.querySelector('h1');
      const h1Cs = h1 ? getComputedStyle(h1) : null;
      const aBtn = document.querySelector('a, button');
      const btnCs = aBtn ? getComputedStyle(aBtn) : null;
      const bgColors = new Map();
      const nodes = Array.from(document.querySelectorAll('body, header, main, section, article, button, a')).slice(0, 120);
      for (const el of nodes) {
        const cs = getComputedStyle(el);
        for (const c of [cs.backgroundColor, cs.color]) {
          if (!c || c === 'rgba(0, 0, 0, 0)' || c === 'transparent') continue;
          bgColors.set(c, (bgColors.get(c) || 0) + 1);
        }
      }
      const googleFonts = Array.from(document.querySelectorAll('link[rel="stylesheet"]'))
        .map((l) => l.href)
        .filter((h) => h && h.startsWith('https://fonts.googleapis.com/'));
      const signals = [];
      if (document.querySelector('#__next') || window.__NEXT_DATA__) {
        signals.push({ item: 'Next.js', status: 'confirmed', evidence: 'window.__NEXT_DATA__ or #__next detected in DOM' });
      }
      if (document.documentElement.classList.contains('lenis')) {
        signals.push({ item: 'Lenis Smooth Scroll', status: 'confirmed', evidence: 'html.lenis class detected in live DOM' });
      }
      if (document.querySelectorAll('canvas').length > 0) {
        signals.push({
          item: 'Canvas / WebGL Layer',
          status: 'confirmed',
          evidence: `${document.querySelectorAll('canvas').length} <canvas> element(s) measured in Chromium`
        });
      }
      if (document.querySelector('meta[name="generator"][content*="Webflow"]') || document.documentElement.dataset.wfSite) {
        signals.push({ item: 'Webflow', status: 'confirmed', evidence: 'Webflow runtime attributes detected in DOM' });
      }
      return {
        title: document.title || '',
        ground: bodyCs.backgroundColor !== 'rgba(0, 0, 0, 0)' ? bodyCs.backgroundColor : htmlCs.backgroundColor,
        ink: bodyCs.color,
        bodyFont: bodyCs.fontFamily,
        h1Font: h1Cs ? h1Cs.fontFamily : bodyCs.fontFamily,
        h1Size: h1Cs ? h1Cs.fontSize : '48px',
        btnBg: btnCs ? btnCs.backgroundColor : '',
        btnRadius: btnCs ? btnCs.borderRadius : '10px',
        topColors: [...bgColors.entries()].sort((a, b) => b[1] - a[1]).slice(0, 8).map(([c]) => c),
        googleFonts,
        signals
      };
    });
    if (headers['x-vercel-id'] || /vercel/i.test(headers.server || '')) {
      measured.signals.unshift({ item: 'Vercel Hosting', status: 'confirmed', evidence: `HTTP header server=${headers.server || 'vercel'}` });
    }
    return measured;
  } finally {
    await browser.close();
  }
}

function pinnedHttpsGet(urlObj, pinnedAddress, pinnedFamily) {
  return new Promise((resolve, reject) => {
    const req = https.request(
      {
        protocol: 'https:',
        hostname: urlObj.hostname,
        port: urlObj.port || 443,
        path: urlObj.pathname + urlObj.search,
        method: 'GET',
        servername: urlObj.hostname,
        headers: { 'user-agent': 'Mozilla/5.0 fango-taste-probe', host: urlObj.host },
        lookup: (_hostname, opts, cb) => {
          const callback = typeof opts === 'function' ? opts : cb;
          if (opts && opts.all) {
            callback(null, [{ address: pinnedAddress, family: pinnedFamily }]);
          } else {
            callback(null, pinnedAddress, pinnedFamily);
          }
        },
        timeout: FETCH_TIMEOUT_MS
      },
      (res) => {
        const chunks = [];
        let total = 0;
        res.on('data', (chunk) => {
          total += chunk.byteLength;
          if (total > MAX_FETCH_BYTES) {
            const keep = chunk.subarray(0, Math.max(0, chunk.byteLength - (total - MAX_FETCH_BYTES)));
            if (keep.byteLength) chunks.push(keep);
            res.destroy();
            return;
          }
          chunks.push(chunk);
        });
        res.on('end', () => {
          resolve({
            status: res.statusCode || 0,
            headers: res.headers,
            html: Buffer.concat(chunks).toString('utf8')
          });
        });
        res.on('close', () => {
          if (total > MAX_FETCH_BYTES) {
            resolve({
              status: res.statusCode || 0,
              headers: res.headers,
              html: Buffer.concat(chunks).toString('utf8')
            });
          }
        });
      }
    );
    req.on('timeout', () => {
      req.destroy(new Error('HTTP fetch timeout'));
    });
    req.on('error', reject);
    req.end();
  });
}

async function fetchPublicTextCapped(startResolved) {
  let current = startResolved;
  for (let hop = 0; hop <= MAX_REDIRECTS; hop++) {
    const res = await pinnedHttpsGet(current.url, current.address, current.family);
    if (res.status >= 300 && res.status < 400 && res.headers.location) {
      const nextUrl = new URL(res.headers.location, current.url);
      current = await resolvePublicHttpsUrl(nextUrl.toString());
      continue;
    }
    return { html: res.html, headers: res.headers, finalUrl: current.url };
  }
  throw new Error('Too many redirects while probing URL');
}

async function probeWithFetch(resolved) {
  const { html, headers } = await fetchPublicTextCapped(resolved);
  const titleMatch = html.match(/<title[^>]*>([^<]+)<\/title>/i);
  const gfMatches = [...html.matchAll(/https:\/\/fonts\.googleapis\.com\/css2\?[^"'<>]+/g)].map((m) => m[0]);
  const hexMatches = [...new Set([...html.matchAll(/#[0-9a-fA-F]{6}\b/g)].map((m) => m[0].toLowerCase()))].slice(0, 6);
  const signals = [];
  if (headers['x-vercel-id'] || /vercel/i.test(String(headers.server || ''))) {
    signals.push({ item: 'Vercel Hosting', status: 'confirmed', evidence: 'Vercel response header detected' });
  }
  if (html.includes('__NEXT_DATA__') || html.includes('/_next/')) {
    signals.push({ item: 'Next.js', status: 'confirmed', evidence: '/_next/ assets detected in HTML' });
  }
  if (!signals.length) {
    signals.push({
      item: 'Static / Custom Web App',
      status: 'inferred',
      evidence: 'Measured via bounded pinned-IP HTTPS fetch (run with Playwright Chromium and --deep for deep runtime inspection)'
    });
  }
  return {
    title: titleMatch ? titleMatch[1].trim() : resolved.url.hostname,
    ground: hexMatches[0] || '#141416',
    ink: hexMatches[1] || '#f4f4f0',
    bodyFont: 'Plus Jakarta Sans',
    h1Font: 'Instrument Serif',
    btnBg: hexMatches[2] || '#0b41c2',
    btnRadius: '10px',
    topColors: hexMatches,
    googleFonts: gfMatches,
    signals
  };
}

async function cmdProbe(args) {
  const flags = parseFlags(args);
  const rawUrl = flags._[0];
  if (!rawUrl) {
    console.error('Usage: absorb-taste.mjs probe https://example.com [--rea] [--slug <slug>] [--out <file>]');
    process.exit(1);
  }
  const resolved = await resolvePublicHttpsUrl(rawUrl);
  const urlObj = resolved.url;
  const cleanUrl = canonicalPublicUrl(urlObj);
  const slug =
    (flags.slug || slugifyUrl(cleanUrl))
      .toLowerCase()
      .replace(/[^a-z0-9-]+/g, '-')
      .replace(/^-+|-+$/g, '') || 'custom-site';
  const displayUrl = urlObj.hostname.replace(/^www\./, '');

  let measured = null;
  let method = 'playwright-chromium';
  try {
    measured = await probeWithBrowser(urlObj);
  } catch (err) {
    console.warn('Browser probe unavailable, falling back to HTTP probe:', err.message);
  }
  if (!measured) {
    method = 'http-fetch';
    measured = await probeWithFetch(resolved);
  }

  let reaEvidence = null;
  if (flags.rea || flags.deep) {
    reaEvidence = await probeWithRea(resolved);
    if (reaEvidence && reaEvidence.scriptsExported > 0) {
      method += '+deep';
      for (const [lib, hits] of Object.entries(reaEvidence.engineHits)) {
        if (!measured.signals.some((s) => s.item.toLowerCase() === lib.toLowerCase())) {
          measured.signals.push({
            item: lib,
            status: 'inferred',
            evidence: `${hits} keyword signal(s) across ${reaEvidence.scriptsExported} exported script(s); verify active call sites before promoting to confirmed`
          });
        }
      }
    }
  }

  const groundHex = sanitizeHex(rgbToHex(measured.ground) || measured.ground, '#141416');
  const inkHex = sanitizeHex(rgbToHex(measured.ink) || measured.ink, '#f4f4f0');
  const hexPool = [
    ...new Set([
      groundHex,
      ...measured.topColors.map((c) => rgbToHex(c) || c).filter((c) => /^#[0-9a-fA-F]{6}$/.test(c)),
      inkHex
    ])
  ];
  const surfaceHex = hexPool.find((c) => c !== groundHex && c !== inkHex) || '#222226';
  const accentHex = hexPool.find((c) => c !== groundHex && c !== surfaceHex && c !== inkHex) || '#0b41c2';

  const detectedEngines = reaEvidence ? Object.keys(reaEvidence.engineHits) : [];
  const motionEngine = detectedEngines.length
    ? detectedEngines.join(' + ')
    : 'CSS Transitions (Refine after live script inspection)';

  const cleanTitle =
    String(measured.title || displayUrl)
      .replace(/[<>]/g, '')
      .split(/[|\-–—]/)[0]
      .trim()
      .slice(0, 36) || displayUrl;

  const draft = {
    slug,
    name: cleanTitle,
    author: displayUrl,
    url: cleanUrl,
    displayUrl,
    provenance: {
      category: 'absorbed',
      label: 'Absorbed',
      labelZh: '吸收沉淀',
      note: `Absorbed via fango-taste probe (${method}) on ${new Date().toISOString().slice(0, 10)}.`
    },
    mood: ['editorial'],
    theme: 'custom',
    archetype: 'Curated Aesthetic System (Refine Title)',
    archetypeZh: '待润色审美原型',
    feels: 'Distill 1-sentence atmosphere after reviewing live palette, typography, and motion.',
    feelsZh: '结合实测色板、字阶与交互，提炼一句中文氛围总结。',
    palette: [
      { hex: groundHex, share: 52, role: 'ground', where: 'primary page canvas' },
      { hex: surfaceHex, share: 22, role: 'surface', where: 'secondary cards & containers' },
      { hex: inkHex, share: 18, role: 'ink', where: 'primary display & body copy' },
      { hex: accentHex, share: 8, role: 'accent', where: 'primary CTA & active focus states' }
    ],
    fonts: {
      display: 'Instrument Serif',
      sans: 'Plus Jakarta Sans',
      mono: 'JetBrains Mono',
      googleFontsHref:
        measured.googleFonts[0] ||
        'https://fonts.googleapis.com/css2?family=Instrument+Serif:ital@0;1&family=JetBrains+Mono:wght@400;500&family=Plus+Jakarta+Sans:wght@400;500;600;700&display=swap',
      swaps: `Measured display "${String(measured.h1Font || '').replace(/[<>]/g, '')}" / body "${String(measured.bodyFont || '').replace(/[<>]/g, '')}" -> replace any commercial face with open-license Google Fonts.`
    },
    rules: [
      `Anchor >=70% of the viewport in ${groundHex} ground and ${surfaceHex} surfaces with ${inkHex} primary ink`,
      `Reserve ${accentHex} strictly for high-intent interactive accents (<=8% visual area)`,
      'Maintain a single consistent corner radius and clear display-to-body contrast ratio',
      'Provide visible :focus-visible rings and prefers-reduced-motion degradation on every control'
    ],
    avoid: 'mixing unrelated accent colors, copying source brand logos or screenshots, shipping unlicensed fonts',
    techStack: measured.signals.length
      ? measured.signals
      : [{ item: 'Web Runtime', status: 'inferred', evidence: `Measured via ${method}` }],
    interaction: {
      name: 'Signature Micro-Interaction (Refine After Inspection)',
      nameZh: '待补充签名微交互',
      trigger: 'Hover or keyboard focus on primary interactive cards/buttons',
      stateChange: 'Subtle elevation and hairline border emphasis with zero layout shift',
      feedback: 'Fast 180ms cubic-bezier(0.16, 1, 0.3, 1) transform and border color transition',
      timing: '180ms cubic-bezier(0.16, 1, 0.3, 1)',
      mobileAndReducedMotion: 'Touch targets >=44px on mobile; prefers-reduced-motion removes transforms.',
      reuseRecipe: 'Bind transform and border-color transitions to --taste-dur and --taste-ease tokens.'
    },
    craft: {
      motionEngine,
      summary: 'Distill 1-sentence motion and rendering architecture summary after live bundle inspection.',
      summaryZh: '完成脚本与资源采样后，补全一句动效与视觉渲染机制总结。',
      visualLayers: reaEvidence?.notableAssets?.length
        ? `Live capture observed ${reaEvidence.notableAssets.length} media/asset URL(s): ${reaEvidence.notableAssets
            .slice(0, 4)
            .map((u) => path.basename(u))
            .join(', ')}. Refine layer composition notes.`
        : 'Document visual layering craft (cutouts, shadow plates, masks, shaders, or Canvas/WebGL layers).',
      visualLayersZh: '补充视觉层次与素材工艺（如分层阴影、遮罩、Canvas/WebGL 合成或序列帧机制）。',
      stateMachine: 'Document trigger -> transition -> settle state machine after inspecting live scripts.',
      stateMachineZh: '结合实测脚本补充触发条件 -> 过渡状态 -> 落位反馈的交互状态机。',
      recreationRecipe: 'Write an original zero-copyrighted-asset recreation recipe using CSS tokens, open fonts, and standard web APIs.',
      recreationRecipeZh: '写出不复用原站版权素材的原创复刻配方（CSS token + 开源字体 + 标准 Web 能力）。',
      evidence: reaEvidence
        ? `Deep probe (${method}): exported ${reaEvidence.scriptsExported} script(s); keyword signals: ${detectedEngines.join(', ') || 'none'}.`
        : `Surface probe (${method}); run probe with --deep to capture live scripts and network assets.`,
      boundaries: 'Confirmed: live DOM/script signals only. Unconfirmed: source-side build graphs or private authoring projects not visible in minified bundles.',
      boundariesZh: '已确认：实时 DOM 与导出脚本信号。未确认：压缩构建中不可见的源码工程与外部制作工具。'
    },
    tokens: {
      '--taste-ground': groundHex,
      '--taste-surface': surfaceHex,
      '--taste-surface-alt': surfaceHex,
      '--taste-ink': inkHex,
      '--taste-ink-soft': 'rgba(127, 127, 127, 0.78)',
      '--taste-accent': accentHex,
      '--taste-accent-ink': groundHex,
      '--taste-accent-2': accentHex,
      '--taste-line': 'rgba(127, 127, 127, 0.22)',
      '--taste-display': "'Instrument Serif', Georgia, serif",
      '--taste-sans': "'Plus Jakarta Sans', system-ui, sans-serif",
      '--taste-mono': "'JetBrains Mono', ui-monospace, monospace",
      '--taste-radius': sanitizeCssValue(measured.btnRadius, '10px'),
      '--taste-btn-radius': sanitizeCssValue(measured.btnRadius, '10px'),
      '--taste-ease': 'cubic-bezier(0.16, 1, 0.3, 1)',
      '--taste-dur': '200ms',
      '--taste-shadow': '0 14px 32px rgba(0, 0, 0, 0.22)'
    }
  };

  const outJson = JSON.stringify(draft, null, 2) + '\n';
  if (flags.out) {
    fs.writeFileSync(flags.out, outJson);
    console.log(`Probed ${cleanUrl} (${method}) -> wrote draft spec to ${flags.out}`);
  } else {
    process.stdout.write(outJson);
  }
}

function validateSpec(site) {
  const errs = [];
  if (!site || typeof site !== 'object') errs.push('Spec must be a JSON object');
  if (!/^[a-z0-9-]+$/.test(site.slug || '')) errs.push('Invalid slug (use lowercase kebab-case)');
  try {
    const u = new URL(String(site.url || ''));
    if (u.protocol !== 'https:') errs.push('url must use https://');
    if (u.username || u.password) errs.push('url must not contain credentials');
    if (u.search || u.hash) errs.push('url must not contain query parameters or fragments (strip tokens/secrets before publishing)');
  } catch {
    errs.push('Invalid url');
  }
  if (!site.name) errs.push('Missing name');
  const sum = (site.palette || []).reduce((a, p) => a + Number(p.share || 0), 0);
  if (sum !== 100) errs.push(`Palette shares must sum to 100 (got ${sum})`);
  for (const p of site.palette || []) {
    if (!/^#[0-9a-fA-F]{3,8}$/.test(String(p.hex || ''))) errs.push(`Invalid hex color: ${p.hex}`);
  }
  for (const [k, v] of Object.entries(site.tokens || {})) {
    if (!/^--taste-[a-z0-9-]+$/.test(k)) errs.push(`Invalid CSS token name: ${k}`);
    if (sanitizeCssValue(v, '__BAD__') === '__BAD__') errs.push(`Unsafe CSS token value for ${k}`);
  }
  if (site.fonts?.googleFontsHref) {
    try {
      const gu = new URL(site.fonts.googleFontsHref);
      if (gu.origin !== 'https://fonts.googleapis.com') errs.push('fonts.googleFontsHref must point to https://fonts.googleapis.com');
    } catch {
      errs.push('Invalid fonts.googleFontsHref');
    }
  }
  if (!Array.isArray(site.rules) || site.rules.length < 4) errs.push('Provide at least 4 executable rules');
  if (!site.interaction || !site.interaction.trigger || !site.interaction.timing || !site.interaction.reuseRecipe) {
    errs.push('Incomplete interaction object (requires trigger, timing, reuseRecipe)');
  }
  if (
    !site.craft ||
    !site.craft.motionEngine ||
    typeof site.craft.visualLayers !== 'string' ||
    site.craft.visualLayers.length < 10 ||
    !site.craft.stateMachine ||
    !site.craft.recreationRecipe ||
    !site.craft.evidence ||
    typeof site.craft.boundaries !== 'string' ||
    site.craft.boundaries.length < 10
  ) {
    errs.push('Incomplete craft object (requires motionEngine, visualLayers, stateMachine, recreationRecipe, evidence, boundaries)');
  }
  if (errs.length) {
    console.error('Invalid site spec:\n  - ' + errs.join('\n  - '));
    process.exit(1);
  }
}

function cmdAdd(args) {
  const flags = parseFlags(args);
  const specPath = flags._[0];
  if (!specPath || !fs.existsSync(specPath)) {
    console.error('Usage: absorb-taste.mjs add <spec.json> [--update] [--force-canvas]');
    process.exit(1);
  }
  const site = JSON.parse(fs.readFileSync(specPath, 'utf8'));
  validateSpec(site);

  // Standalone skill install mode (outside repo docs/fango-taste)
  if (!fs.existsSync(sitesJsonPath)) {
    const presetsDir = path.join(skillRoot, 'templates/presets');
    fs.mkdirSync(presetsDir, { recursive: true });
    const tokensPath = path.join(skillRoot, 'templates/tokens.css');
    const tokensCss = upsertSiteInTokensCss(fs.readFileSync(tokensPath, 'utf8'), site, { overwrite: Boolean(flags.update) });
    fs.writeFileSync(tokensPath, tokensCss);
    fs.writeFileSync(path.join(presetsDir, `${site.slug}.css`), renderStandalonePresetCss(site));
    console.log(`Absorbed "${site.name}" (${site.slug}) in standalone skill mode:`);
    console.log(`  - Standalone template: templates/presets/${site.slug}.css`);
    console.log(`  - Combined tokens:     templates/tokens.css`);
    return;
  }

  const data = JSON.parse(fs.readFileSync(sitesJsonPath, 'utf8'));
  const existingIdx = data.sites.findIndex((s) => s.slug === site.slug);
  if (existingIdx >= 0 && !flags.update) {
    console.error(`Slug "${site.slug}" already exists. Pass --update to replace its metadata, tokens, and canvas.`);
    process.exit(1);
  }
  const dupUrl = data.sites.find((s, i) => s.url === site.url && i !== existingIdx);
  if (dupUrl) {
    console.error(`URL ${site.url} already exists under slug "${dupUrl.slug}".`);
    process.exit(1);
  }

  if (existingIdx >= 0) {
    data.sites[existingIdx] = site;
  } else {
    data.sites.push(site);
  }
  data.capturedAt = new Date().toISOString().slice(0, 10);
  fs.writeFileSync(sitesJsonPath, JSON.stringify(data, null, 2) + '\n');

  // Generate 7-specimen 1:1 canvas if new, --update, or --force-canvas
  const canvasDir = path.join(atlasDir, 'taste', site.slug);
  const canvasPath = path.join(canvasDir, 'index.html');
  if (flags['force-canvas'] || flags.update || !fs.existsSync(canvasPath)) {
    fs.mkdirSync(canvasDir, { recursive: true });
    fs.writeFileSync(canvasPath, renderGenericCanvasHtml(site, data.capturedAt));
    console.log(`Generated 1:1 canvas: docs/fango-taste/taste/${site.slug}/index.html`);
  }

  // Rebuild standalone preset CSS, tokens.css, online Taste Atlas, and Demo
  const res = buildAllArtifacts({ repoRoot, skillRoot, updatedSlug: flags.update ? site.slug : null });
  console.log(`Absorbed "${site.name}" (${site.slug}):`);
  console.log(`  - Standalone template: skills/fango-taste/templates/presets/${site.slug}.css`);
  console.log(`  - Combined tokens:     skills/fango-taste/templates/tokens.css`);
  console.log(`  - Pan/zoom canvas:     docs/fango-taste/taste/${site.slug}/index.html`);
  console.log(`  - Online Atlas & Demo: docs/fango-taste/index.html + example/podcast.html (${res.siteCount} sites total)`);
}

function cmdSync() {
  const res = buildAllArtifacts({ repoRoot, skillRoot });
  if (res.hasAtlas) {
    console.log(`Synced ${res.siteCount} sites -> standalone presets, tokens.css, Taste Atlas, and Demo.`);
  } else {
    console.log(`Standalone skill mode: rebuilt templates/podcast-example.html (${res.siteCount} presets).`);
  }
}

function cmdList() {
  if (fs.existsSync(sitesJsonPath)) {
    const data = JSON.parse(fs.readFileSync(sitesJsonPath, 'utf8'));
    for (const s of data.sites) {
      console.log(`${s.slug.padEnd(18)} | ${s.provenance.label.padEnd(14)} | ${s.url.padEnd(34)} | templates/presets/${s.slug}.css`);
    }
    return;
  }
  const presetsDir = path.join(skillRoot, 'templates/presets');
  if (!fs.existsSync(presetsDir)) {
    console.log('No standalone presets found.');
    return;
  }
  for (const f of fs.readdirSync(presetsDir).filter((x) => x.endsWith('.css')).sort()) {
    console.log(`${f.replace(/\.css$/, '').padEnd(18)} | standalone     | templates/presets/${f}`);
  }
}

const [cmd, ...rest] = process.argv.slice(2);
if (cmd === 'probe') {
  await cmdProbe(rest);
} else if (cmd === 'add') {
  cmdAdd(rest);
} else if (cmd === 'sync') {
  cmdSync();
} else if (cmd === 'list') {
  cmdList();
} else {
  console.log(`fango-taste Absorb CLI

Usage:
  node skills/fango-taste/scripts/absorb-taste.mjs list
  node skills/fango-taste/scripts/absorb-taste.mjs sync
  node skills/fango-taste/scripts/absorb-taste.mjs probe <https://url> [--rea] [--slug <slug>] [--out <file>]
  node skills/fango-taste/scripts/absorb-taste.mjs add <spec.json> [--update] [--force-canvas]`);
}
