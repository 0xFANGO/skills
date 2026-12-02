import { existsSync, mkdirSync, readdirSync, readFileSync, renameSync, statSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';
import { copyAsset } from './hyperframes.mjs';

const SFNT_CHECKSUM_MAGIC = 0xB1B0AFBA;

export function computeSfntChecksum(buf, start = 0, byteLen = buf.length - start) {
  let sum = 0;
  const end = start + byteLen;
  let i = start;
  for (; i + 4 <= end; i += 4) {
    sum = (sum + buf.readUInt32BE(i)) >>> 0;
  }
  if (i < end) {
    let tail = 0;
    for (let k = 0; k < 4; k++) {
      tail = ((tail << 8) | (i + k < end ? buf[i + k] : 0)) >>> 0;
    }
    sum = (sum + tail) >>> 0;
  }
  return sum;
}

export function isValidStandaloneSfnt(buf) {
  if (!Buffer.isBuffer(buf) || buf.length < 28) return false;
  const v = buf.readUInt32BE(0);
  if (v !== 0x00010000 && v !== 0x4F54544F && v !== 0x74727565) return false;
  const numTables = buf.readUInt16BE(4);
  if (numTables < 1 || 12 + numTables * 16 > buf.length) return false;
  return computeSfntChecksum(buf, 0, buf.length) === SFNT_CHECKSUM_MAGIC;
}

export function extractTtcFace(ttcBuf, faceIndex) {
  if (ttcBuf.length < 16 || ttcBuf.toString('ascii', 0, 4) !== 'ttcf') {
    throw new Error('Not a valid TrueType Collection (ttcf)');
  }
  const numFonts = ttcBuf.readUInt32BE(8);
  if (faceIndex < 0 || faceIndex >= numFonts) {
    throw new Error(`TTC face index ${faceIndex} out of range (0..${numFonts - 1})`);
  }
  const offsetTablePos = ttcBuf.readUInt32BE(12 + faceIndex * 4);
  const sfntVersion = ttcBuf.readUInt32BE(offsetTablePos);
  const numTables = ttcBuf.readUInt16BE(offsetTablePos + 4);
  const searchRange = ttcBuf.readUInt16BE(offsetTablePos + 6);
  const entrySelector = ttcBuf.readUInt16BE(offsetTablePos + 8);
  const rangeShift = ttcBuf.readUInt16BE(offsetTablePos + 10);

  const tables = [];
  let bodyBytes = 0;
  for (let i = 0; i < numTables; i++) {
    const rec = offsetTablePos + 12 + i * 16;
    const tag = ttcBuf.subarray(rec, rec + 4);
    const offset = ttcBuf.readUInt32BE(rec + 8);
    const length = ttcBuf.readUInt32BE(rec + 12);
    if (offset + length > ttcBuf.length) {
      throw new Error(`Corrupt TTC table ${tag.toString('ascii')} out of bounds`);
    }
    const paddedLen = (length + 3) & ~3;
    tables.push({ tag, tagStr: tag.toString('ascii'), offset, length, paddedLen });
    bodyBytes += paddedLen;
  }

  const headerBytes = 12 + numTables * 16;
  const out = Buffer.alloc(headerBytes + bodyBytes);
  out.writeUInt32BE(sfntVersion, 0);
  out.writeUInt16BE(numTables, 4);
  out.writeUInt16BE(searchRange, 6);
  out.writeUInt16BE(entrySelector, 8);
  out.writeUInt16BE(rangeShift, 10);

  let dataCursor = headerBytes;
  let headOffset = -1;
  for (let i = 0; i < numTables; i++) {
    const t = tables[i];
    const rec = 12 + i * 16;
    t.tag.copy(out, rec);
    ttcBuf.copy(out, dataCursor, t.offset, t.offset + t.length);
    if (t.tagStr === 'head' && t.length >= 12) {
      headOffset = dataCursor;
      out.writeUInt32BE(0, dataCursor + 8);
    }
    const checksum = computeSfntChecksum(out, dataCursor, t.paddedLen);
    out.writeUInt32BE(checksum, rec + 4);
    out.writeUInt32BE(dataCursor, rec + 8);
    out.writeUInt32BE(t.length, rec + 12);
    dataCursor += t.paddedLen;
  }
  if (headOffset >= 0) {
    const wholeSum = computeSfntChecksum(out, 0, out.length);
    const adj = (SFNT_CHECKSUM_MAGIC - wholeSum) >>> 0;
    out.writeUInt32BE(adj, headOffset + 8);
  }
  return out;
}

function findHannotateTtcPath(home) {
  const direct = [
    '/Library/Fonts/Hannotate.ttc',
    `${home}/Library/Fonts/Hannotate.ttc`,
  ];
  for (const p of direct) {
    if (existsSync(p)) return p;
  }
  const assetRoots = [
    '/System/Library/AssetsV2/com_apple_MobileAsset_Font8',
    '/System/Library/AssetsV2/com_apple_MobileAsset_Font7',
    '/System/Library/AssetsV2/com_apple_MobileAsset_Font6',
  ];
  for (const root of assetRoots) {
    if (!existsSync(root)) continue;
    try {
      for (const entry of readdirSync(root)) {
        const candidate = join(root, entry, 'AssetData', 'Hannotate.ttc');
        if (existsSync(candidate)) return candidate;
      }
    } catch {}
  }
  return null;
}

export function ensureHannotateFonts(home = process.env.HOME || '') {
  const cacheDir = join(home || '/tmp', '.cache', 'fango-fonts', 'hannotate');
  const regPath = join(cacheDir, 'HannotateSC-Regular.ttf');
  const boldPath = join(cacheDir, 'HannotateSC-Bold.ttf');
  const metaPath = join(cacheDir, 'meta.json');
  try {
    const ttcPath = findHannotateTtcPath(home);
    if (!ttcPath) {
      if (existsSync(regPath) && existsSync(boldPath)
          && isValidStandaloneSfnt(readFileSync(regPath))
          && isValidStandaloneSfnt(readFileSync(boldPath))) {
        return { regular: regPath, bold: boldPath };
      }
      return null;
    }
    const ttcSt = statSync(ttcPath);
    if (existsSync(regPath) && existsSync(boldPath) && existsSync(metaPath)) {
      try {
        const meta = JSON.parse(readFileSync(metaPath, 'utf8'));
        if (meta?.version === 2 && meta.ttcPath === ttcPath && meta.size === ttcSt.size && meta.mtimeMs === ttcSt.mtimeMs
            && statSync(regPath).size === meta.regSize && statSync(boldPath).size === meta.boldSize) {
          return { regular: regPath, bold: boldPath };
        }
      } catch {
        // Malformed or partial meta.json: fall through and regenerate cleanly.
      }
    }
    mkdirSync(cacheDir, { recursive: true });
    const buf = readFileSync(ttcPath);
    // Hannotate.ttc faces: 0 = HannotateSC-W5 (Simplified Regular), 2 = HannotateSC-W7 (Simplified Bold)
    const regBuf = extractTtcFace(buf, 0);
    const boldBuf = extractTtcFace(buf, 2);
    const regTmp = `${regPath}.${process.pid}.tmp`;
    const boldTmp = `${boldPath}.${process.pid}.tmp`;
    writeFileSync(regTmp, regBuf);
    writeFileSync(boldTmp, boldBuf);
    renameSync(regTmp, regPath);
    renameSync(boldTmp, boldPath);
    const metaTmp = `${metaPath}.${process.pid}.tmp`;
    writeFileSync(metaTmp, JSON.stringify({
      version: 2,
      ttcPath,
      size: ttcSt.size,
      mtimeMs: ttcSt.mtimeMs,
      regSize: regBuf.length,
      boldSize: boldBuf.length,
    }));
    renameSync(metaTmp, metaPath);
    return { regular: regPath, bold: boldPath };
  } catch {
    return null;
  }
}

export function findLocalFontsCss(projectDir = null) {
  return collectFontsCss(projectDir);
}

export function collectFontsCss(projectDir = null, fontUrl = file => pathToFileURL(file).href) {
  const home = process.env.HOME || '';
  const hannotate = ensureHannotateFonts(home);
  const specs = [
    {
      family: 'Hannotate SC',
      weight: 400,
      paths: [
        ...(hannotate?.regular ? [hannotate.regular] : []),
        `${home}/.cache/fango-fonts/LXGWMarkerGothic-Regular.ttf`,
        `${home}/Library/Fonts/LXGWMarkerGothic-Regular.ttf`,
        `${home}/Library/Fonts/NotoSansCJKsc-Regular.otf`,
      ],
    },
    {
      family: 'Hannotate SC',
      weight: 700,
      paths: [
        ...(hannotate?.bold ? [hannotate.bold] : []),
        `${home}/.cache/fango-fonts/ResourceHanRoundedCN-Bold.ttf`,
        `${home}/Library/Fonts/ResourceHanRoundedCN-Bold.ttf`,
        `${home}/.cache/fango-fonts/LXGWMarkerGothic-Regular.ttf`,
        `${home}/Library/Fonts/NotoSansCJKsc-Bold.otf`,
      ],
    },
    {
      family: 'LXGW Marker Gothic',
      weight: 400,
      paths: [
        `${home}/.cache/fango-fonts/LXGWMarkerGothic-Regular.ttf`,
        `${home}/Library/Fonts/LXGWMarkerGothic-Regular.ttf`,
      ],
    },
    {
      family: 'LXGW Marker Gothic',
      weight: 700,
      paths: [
        `${home}/.cache/fango-fonts/LXGWMarkerGothic-Regular.ttf`,
        `${home}/Library/Fonts/LXGWMarkerGothic-Regular.ttf`,
      ],
    },
    {
      family: 'Maple Mono NF CN',
      weight: 400,
      paths: [
        `${home}/Library/Fonts/MapleMono-NF-CN-Regular.ttf`,
        `${home}/Library/Fonts/MapleMono-NF-CN-Medium.ttf`,
      ],
    },
    {
      family: 'Resource Han Rounded CN',
      weight: 700,
      paths: [
        `${home}/.cache/fango-fonts/ResourceHanRoundedCN-Bold.ttf`,
        `${home}/Library/Fonts/ResourceHanRoundedCN-Bold.ttf`,
      ],
    },
    {
      family: 'Noto Sans CJK SC',
      weight: 400,
      paths: [`${home}/Library/Fonts/NotoSansCJKsc-Regular.otf`],
    },
    {
      family: 'Noto Sans CJK SC',
      weight: 700,
      paths: [`${home}/Library/Fonts/NotoSansCJKsc-Bold.otf`],
    },
    {
      family: 'Noto Serif CJK SC',
      weight: 400,
      paths: [`${home}/Library/Fonts/NotoSerifCJKsc-Regular.otf`],
    },
    {
      family: 'Noto Serif CJK SC',
      weight: 700,
      paths: [`${home}/Library/Fonts/NotoSerifCJKsc-Bold.otf`],
    },
  ];

  const fallbacks = {
    'Noto Sans CJK SC': ['PingFang SC', 'Hiragino Sans GB'],
    'Noto Serif CJK SC': ['Songti SC'],
  };
  let css = '';
  for (const s of specs) {
    const hit = s.paths.find(p => existsSync(p));
    if (!hit) {
      css += `@font-face{font-family:'${s.family}';src:local('${s.family}');font-weight:${s.weight};}\n`;
      continue;
    }
    const fmt = hit.endsWith('.otf') ? 'opentype' : 'truetype';
    const url = projectDir ? copyAsset(projectDir, hit) : fontUrl(hit);
    const src = `url('${url}') format('${fmt}')`;
    css += `@font-face{font-family:'${s.family}';src:${src};font-weight:${s.weight};font-display:swap;}\n`;
    for (const family of fallbacks[s.family] || []) {
      css += `@font-face{font-family:'${family}';src:local('${family}'),${src};font-weight:${s.weight};}\n`;
    }
  }
  for (const family of ['STYuanti-SC-Bold', 'STYuanti', 'Yuanti SC', 'Hiragino Maru Gothic ProN', 'SF Mono']) {
    css += `@font-face{font-family:'${family}';src:local('${family}');font-weight:700;}\n`;
  }
  return css;
}
