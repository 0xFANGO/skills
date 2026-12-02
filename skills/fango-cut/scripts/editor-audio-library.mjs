// Only verified catalog audio enters the picker. The browser receives opaque media URLs.
import { createHash } from 'node:crypto';
import { readFileSync, realpathSync, statSync } from 'node:fs';
import { dirname, extname, isAbsolute, join, relative, resolve, sep } from 'node:path';
import { isCommercialSafeLicense, loadAudioCatalog, resolveAudioConfig, resolveCatalogBgmFile, sfxDuration, sfxGainDb, sha256File } from './audio-mix.mjs';
import { loadTheme, resolveDefaultThemeId, resolveOrientation } from './compose.mjs';

const audioFormats = new Set(['.wav', '.flac', '.mp3', '.m4a', '.aac', '.ogg', '.opus', '.aif', '.aiff']);
const digests = new Map();

function catalogFile(root, filename, expectedSha) {
  if (typeof filename !== 'string' || isAbsolute(filename) || !/^[0-9a-f]{64}$/.test(expectedSha)) return null;
  let file, stat;
  try {
    file = realpathSync(resolve(root, filename));
    const rel = relative(root, file);
    if (!rel || rel === '..' || rel.startsWith('..' + sep) || isAbsolute(rel) || !audioFormats.has(extname(file).toLowerCase())) return null;
    stat = statSync(file);
    if (!stat.isFile() || !stat.size) return null;
    const version = [stat.dev, stat.ino, stat.ctimeMs, stat.mtimeMs, stat.size].join('/');
    if (digests.get(file)?.version !== version) {
      if (digests.size >= 1024) digests.clear();
      digests.set(file, { version, hash: sha256File(file) });
    }
    if (digests.get(file).hash !== expectedSha) return null;
  } catch (error) {
    if (!['ENOENT', 'EACCES', 'ENOTDIR', 'ELOOP'].includes(error.code)) throw error;
    return null;
  }
  return { file, stat };
}

function readEagleReceipt(libraryDir) {
  try { return JSON.parse(readFileSync(join(libraryDir, 'eagle-sync-receipt.json'), 'utf8'))?.items || {}; }
  catch (error) {
    if (error.code === 'ENOENT' || error instanceof SyntaxError) return {};
    throw error;
  }
}

function eagleSource(kind, entry, relPath, sha, receipt) {
  const bed = kind === 'bgm' && relPath === entry.bedLoopPath;
  const variant = kind === 'sfx' ? 'sfx' : bed ? 'bed-drums-bass' : 'full-loop';
  const key = kind + ':' + entry.id + (kind === 'sfx' ? '' : ':' + variant);
  const synced = receipt[key];
  const metadata = entry.eagle;
  const catalogId = kind === 'sfx' ? metadata?.itemId : bed ? metadata?.bedLoopItemId : metadata?.fullLoopItemId;
  if (synced && (synced.sha256 !== sha || synced.catalogId !== entry.id || (catalogId && catalogId !== synced.eagleId))) return {};
  // Only the exported loops have Eagle identities; a separate full-length stem may share the track ID.
  if (kind === 'bgm' && relPath !== entry.path && !bed) return {};
  const eagleId = synced?.eagleId || catalogId;
  return typeof eagleId === 'string' && eagleId ? { eagleId, folderPath: synced?.folderPath || metadata?.folderPath } : {};
}

function strings(values) {
  return [...new Set(values.flat().filter(value => typeof value === 'string' && value.trim()))];
}

// Audition uses the same defaults that will take effect when the first music track is added.
export function resolvePickerAudioConfig(episode, theme, orientation, epDir) {
  const settings = episode.audio;
  const disabled = settings === false || settings === 'off' || settings?.enabled === false;
  const editableEpisode = disabled
    ? { ...episode, audio: { ...(typeof settings === 'object' ? settings : {}), enabled: true, sfx: false } }
    : episode;
  return resolveAudioConfig(editableEpisode, theme, orientation, { epDir }).config;
}

export function readEditorAudioLibrary(episode, libraryDir, { epDir = process.cwd(), audioConfig } = {}) {
  if (!audioConfig?.enabled) {
    const orientation = resolveOrientation(episode);
    const theme = loadTheme(resolveDefaultThemeId(episode, orientation)).theme;
    audioConfig = resolvePickerAudioConfig(episode, theme, orientation, epDir);
  }
  const catalog = loadAudioCatalog(libraryDir || audioConfig.libraryDir);
  const listing = { source: 'unavailable', bgm: [], sfx: [] };
  const media = new Map();
  if (!catalog) return { listing, media };
  const root = realpathSync(catalog.libraryDir);
  const receipt = readEagleReceipt(root);
  const sources = new Set();
  for (const kind of ['bgm', 'sfx']) {
    for (const entry of catalog.raw[kind] || []) {
      if (typeof entry?.id !== 'string' || !entry.id || entry.commercialSafe === false || !isCommercialSafeLicense(entry.license)) continue;
      if (kind === 'bgm' && (entry.id === 'off' || entry.id === 'none')) continue;
      const { relPath, expectedSha } = kind === 'bgm' ? resolveCatalogBgmFile(entry, audioConfig.useBedStem) : { relPath: entry.path, expectedSha: entry.sha256 };
      const verified = catalogFile(root, relPath, expectedSha);
      if (!verified) continue;
      const { file, stat } = verified;
      const token = createHash('sha256').update(JSON.stringify([kind, entry.id, expectedSha])).digest('hex');
      const url = '/media/library/' + token;
      media.set(url, file);
      const identity = eagleSource(kind, entry, relPath, expectedSha, receipt);
      const source = identity.eagleId ? 'eagle' : 'local';
      sources.add(source);
      const category = entry.category || (entry.id.includes('/') ? entry.id.split('/')[0] : '');
      const tags = strings([entry.tags || [], entry.moods || [], entry.scenes || [], entry.themes || [], entry.aliases || []]);
      const gainDb = kind === 'sfx' ? sfxGainDb(entry, audioConfig) + audioConfig.sfxMasterGainDb : audioConfig.bgmUnderVoiceDb;
      const duration = sfxDuration(file, entry, stat) || null;
      listing[kind].push({ id: entry.id, title: entry.title || entry.id, category, tags, duration, gain: 10 ** (gainDb / 20), url, source, ...identity });
    }
  }
  listing.source = sources.size > 1 ? 'mixed' : (sources.values().next().value || 'local');
  return { listing, media };
}

export function readProjectAudioLibrary(episodePath) {
  return readEditorAudioLibrary(JSON.parse(readFileSync(episodePath, 'utf8')), undefined, { epDir: dirname(episodePath) });
}
