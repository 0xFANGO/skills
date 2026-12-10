import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

import {
  ASSET_BIN_KEYS,
  defaultRenderOutputPath,
  expandHome,
  loadProjectConfig,
  resolveEpisodeDirs,
  resolveMascotSetting,
  sanitizeSlug,
} from './config.mjs';

test('expandHome resolves tilde paths cleanly', () => {
  assert.equal(expandHome('~/Movies/ready', '/Users/demo'), '/Users/demo/Movies/ready');
  assert.equal(expandHome('~', '/Users/demo'), '/Users/demo');
  assert.equal(expandHome('./output', '/Users/demo'), './output');
});

test('loadProjectConfig follows CLI > env > .fango-cut.json > defaults and rejects unknown keys', () => {
  const root = mkdtempSync(join(tmpdir(), 'fango-cut-cfg-'));
  try {
    mkdirSync(join(root, '.git'));
    const nested = join(root, 'episodes', 'ep01');
    mkdirSync(nested, { recursive: true });

    // Defaults when no config exists
    const def = loadProjectConfig({ cwd: nested, env: {}, home: '/Users/demo' });
    assert.equal(def.outputDir, join(nested, 'output'));
    assert.equal(def.workSubdir, '_work');
    assert.equal(def.handle, '');

    // Project config loaded from parent directory
    writeFileSync(join(root, '.fango-cut.json'), JSON.stringify({
      outputDir: '~/Movies/ReadyToPublish',
      handle: '@creator',
      cta: 'Subscribe',
      palette: 'Y2',
    }));
    const fromFile = loadProjectConfig({ cwd: nested, env: {}, home: '/Users/demo' });
    assert.equal(fromFile.outputDir, '/Users/demo/Movies/ReadyToPublish');
    assert.equal(fromFile.handle, '@creator');
    assert.equal(fromFile.cta, 'Subscribe');
    assert.equal(fromFile.palette, 'Y2');

    // Env overrides project config
    const fromEnv = loadProjectConfig({
      cwd: nested,
      env: { FANGO_CUT_OUTPUT_DIR: '/tmp/custom-out', FANGO_CUT_HANDLE: '@override' },
      home: '/Users/demo',
    });
    assert.equal(fromEnv.outputDir, '/tmp/custom-out');
    assert.equal(fromEnv.handle, '@override');

    // Unknown key raises clear error
    writeFileSync(join(root, '.fango-cut.json'), JSON.stringify({ typoKey: true }));
    assert.throws(() => loadProjectConfig({ cwd: nested, env: {} }), /Unknown config key "typoKey"/);
  } finally {
    rmSync(root, { recursive: true, force: true });
  }
});

test('resolveEpisodeDirs and defaultRenderOutputPath unify work and deliverable paths', () => {
  const root = mkdtempSync(join(tmpdir(), 'fango-cut-dir-'));
  try {
    mkdirSync(join(root, '.git'));
    writeFileSync(join(root, '.fango-cut.json'), JSON.stringify({
      outputDir: './ready',
    }));
    const dirs = resolveEpisodeDirs({ slug: '01.My First Video', cwd: root, env: {} });
    assert.equal(dirs.epDir, join(root, 'ready', '01.My First Video'));
    assert.equal(dirs.workDir, join(root, 'ready', '01.My First Video', '_work'));
    assert.equal(dirs.renderPath, join(root, 'ready', '01.My First Video', '01.My First Video.mp4'));
    assert.equal(
      defaultRenderOutputPath(join(dirs.workDir, 'episode.json')),
      join(root, 'ready', '01.My First Video', '01.My First Video.mp4'),
    );
    assert.equal(
      defaultRenderOutputPath(join(root, 'legacy', 'episode.json')),
      join(root, 'legacy', 'final.mp4'),
    );
    assert.equal(sanitizeSlug('a/b:c?d'), 'a-b-c-d');
  } finally {
    rmSync(root, { recursive: true, force: true });
  }
});

test('loadProjectConfig accepts optional beauty override in .fango-cut.json', () => {
  const dir = mkdtempSync(join(tmpdir(), 'fango-cut-beauty-cfg-'));
  try {
    writeFileSync(join(dir, '.fango-cut.json'), JSON.stringify({ beauty: 'off' }));
    const cfg = loadProjectConfig({ cwd: dir, env: {} });
    assert.equal(cfg.beauty, 'off');
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

test('loadProjectConfig supports semantic mascot + assets bins and preserves legacy sticker alias', () => {
  const dir = mkdtempSync(join(tmpdir(), 'fango-cut-assets-cfg-'));
  try {
    mkdirSync(join(dir, '.git'));
    writeFileSync(join(dir, '.fango-cut.json'), JSON.stringify({
      mascot: './brand/mascot.png',
      avatar: './brand/avatar.jpg',
      assets: {
        intros: './bins/intros',
        outros: './bins/outros',
        broll: '~/Media/broll',
        overlays: './bins/overlays',
        transitions: './bins/transitions',
        bgm: './bins/bgm',
        sfx: './bins/sfx',
      },
    }));
    const cfg = loadProjectConfig({ cwd: dir, env: {}, home: '/Users/demo' });
    assert.equal(cfg.mascot, join(dir, 'brand/mascot.png'));
    assert.equal(cfg.sticker, join(dir, 'brand/mascot.png'));
    assert.equal(cfg.avatar, join(dir, 'brand/avatar.jpg'));
    assert.equal(cfg.assets.intros, join(dir, 'bins/intros'));
    assert.equal(cfg.assets.broll, '/Users/demo/Media/broll');
    assert.equal(cfg.assets.overlays, join(dir, 'bins/overlays'));
    assert.equal(ASSET_BIN_KEYS.has('overlays'), true);

    // Legacy sticker alias continues working when mascot is omitted
    writeFileSync(join(dir, '.fango-cut.json'), JSON.stringify({
      sticker: './brand/legacy-mascot.png',
    }));
    const legacy = loadProjectConfig({ cwd: dir, env: {}, home: '/Users/demo' });
    assert.equal(legacy.mascot, join(dir, 'brand/legacy-mascot.png'));
    assert.equal(legacy.sticker, join(dir, 'brand/legacy-mascot.png'));
    assert.equal(resolveMascotSetting({ mascot: false, sticker: './x.png' }), false);
    assert.equal(resolveMascotSetting({ sticker: './x.png' }), './x.png');

    // Unknown asset bin rejects cleanly
    writeFileSync(join(dir, '.fango-cut.json'), JSON.stringify({
      assets: { randomFolder: './bad' },
    }));
    assert.throws(() => loadProjectConfig({ cwd: dir, env: {} }), /Unknown asset bin "randomFolder"/);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});
