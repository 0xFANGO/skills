import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

import {
  defaultRenderOutputPath,
  expandHome,
  loadProjectConfig,
  resolveEpisodeDirs,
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
