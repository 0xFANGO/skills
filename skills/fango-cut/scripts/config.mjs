// config.mjs: Unified configuration and output directory resolution for fango-cut.
// Precedence (highest first):
//   1. CLI options passed directly to callers
//   2. Environment variables (FANGO_CUT_OUTPUT_DIR, FANGO_CUT_HANDLE, FANGO_CUT_CTA,
//      FANGO_CUT_AUDIO_LIBRARY, FANGO_CUT_PYTHON, FANGO_CUT_WORK_SUBDIR)
//   3. Project config file `.fango-cut.json` (searched from cwd upward to repo root)
//   4. Built-in defaults (`./output`, `_work`, no personal handle)

import { existsSync, readFileSync } from 'node:fs';
import { homedir } from 'node:os';
import { basename, dirname, isAbsolute, join, parse, resolve } from 'node:path';

export const CONFIG_FILENAME = '.fango-cut.json';

export const ALLOWED_CONFIG_KEYS = new Set([
  'outputDir',
  'workSubdir',
  'handle',
  'cta',
  'palette',
  'mood',
  'beauty',
  'sticker',
  'avatar',
  'audioLibrary',
  'python',
]);

export function expandHome(value, home = homedir()) {
  if (typeof value !== 'string') return value;
  if (value === '~') return home;
  if (value.startsWith('~/') || value.startsWith('~\\')) {
    return join(home, value.slice(2));
  }
  return value;
}

export function resolveConfigPath(value, baseDir, home = homedir()) {
  if (!value || typeof value !== 'string') return value;
  const expanded = expandHome(value, home);
  return isAbsolute(expanded) ? resolve(expanded) : resolve(baseDir, expanded);
}

export function findProjectConfig(startDir = process.cwd()) {
  let cur = resolve(startDir);
  const { root } = parse(cur);
  while (true) {
    const candidate = join(cur, CONFIG_FILENAME);
    if (existsSync(candidate)) return candidate;
    if (existsSync(join(cur, '.git'))) return null;
    if (cur === root) return null;
    cur = dirname(cur);
  }
}

export function loadProjectConfig({ cwd = process.cwd(), env = process.env, home = homedir() } = {}) {
  const configPath = findProjectConfig(cwd);
  let raw = {};
  let configDir = resolve(cwd);

  if (configPath) {
    configDir = dirname(configPath);
    const parsed = JSON.parse(readFileSync(configPath, 'utf8'));
    if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
      throw new Error(`Invalid ${CONFIG_FILENAME}: expected a JSON object in ${configPath}`);
    }
    for (const key of Object.keys(parsed)) {
      if (!ALLOWED_CONFIG_KEYS.has(key)) {
        throw new Error(`Unknown config key "${key}" in ${configPath}. Allowed keys: ${[...ALLOWED_CONFIG_KEYS].join(', ')}`);
      }
    }
    raw = parsed;
  }

  const outputDirRaw = env.FANGO_CUT_OUTPUT_DIR || raw.outputDir || './output';
  const outputDirBase = env.FANGO_CUT_OUTPUT_DIR ? resolve(cwd) : configDir;

  const audioLibRaw = env.FANGO_CUT_AUDIO_LIBRARY || env.FANGO_AUDIO_LIBRARY || raw.audioLibrary || null;
  const audioLibBase = (env.FANGO_CUT_AUDIO_LIBRARY || env.FANGO_AUDIO_LIBRARY) ? resolve(cwd) : configDir;

  const workSubdir = env.FANGO_CUT_WORK_SUBDIR !== undefined
    ? env.FANGO_CUT_WORK_SUBDIR
    : (raw.workSubdir !== undefined ? raw.workSubdir : '_work');

  return {
    configPath,
    configDir,
    outputDir: resolveConfigPath(outputDirRaw, outputDirBase, home),
    workSubdir: typeof workSubdir === 'string' ? workSubdir.replace(/^[/\\]+|[/\\]+$/g, '') : '_work',
    handle: env.FANGO_CUT_HANDLE !== undefined ? env.FANGO_CUT_HANDLE : (raw.handle ?? ''),
    cta: env.FANGO_CUT_CTA !== undefined ? env.FANGO_CUT_CTA : (raw.cta ?? ''),
    palette: raw.palette || 'Y1',
    mood: raw.mood || 'workflow',
    beauty: raw.beauty === false ? 'off' : (typeof raw.beauty === 'string' && raw.beauty.trim() ? raw.beauty.trim().toLowerCase() : 'natural'),
    sticker: raw.sticker === false ? false : (raw.sticker ? resolveConfigPath(raw.sticker, configDir, home) : undefined),
    avatar: raw.avatar === false ? false : (raw.avatar ? resolveConfigPath(raw.avatar, configDir, home) : undefined),
    audioLibrary: audioLibRaw ? resolveConfigPath(audioLibRaw, audioLibBase, home) : null,
    python: env.FANGO_CUT_PYTHON || raw.python || 'python3',
  };
}

export function sanitizeSlug(name) {
  const cleaned = String(name || '')
    .trim()
    .replace(/[/\\:*?"<>|]+/g, '-')
    .replace(/\s+/g, ' ')
    .replace(/^[.\s-]+|[.\s-]+$/g, '');
  return cleaned || 'episode';
}

export function resolveEpisodeDirs({
  outDir = null,
  slug = 'episode',
  flat = false,
  cwd = process.cwd(),
  env = process.env,
  home = homedir(),
} = {}) {
  const cfg = loadProjectConfig({ cwd, env, home });
  const safeSlug = sanitizeSlug(slug);
  const epDir = outDir
    ? resolveConfigPath(outDir, resolve(cwd), home)
    : join(cfg.outputDir, safeSlug);
  const workDir = flat || !cfg.workSubdir ? epDir : join(epDir, cfg.workSubdir);
  const deliverableName = `${sanitizeSlug(basename(epDir))}.mp4`;
  return {
    config: cfg,
    epDir,
    workDir,
    renderPath: join(epDir, deliverableName),
  };
}

export function defaultRenderOutputPath(episodePath, episode = null) {
  const absEp = resolve(episodePath);
  const epDir = dirname(absEp);
  if (basename(epDir) === '_work') {
    const deliverableDir = dirname(epDir);
    const stem = sanitizeSlug(episode?.slug || basename(deliverableDir) || 'final');
    return join(deliverableDir, `${stem}.mp4`);
  }
  return join(epDir, 'final.mp4');
}
