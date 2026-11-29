#!/usr/bin/env node
// validate-repo.mjs: Verifies skill structure, frontmatter, manifests, and public hygiene.

import { existsSync, lstatSync, readdirSync, readFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = resolve(fileURLToPath(new URL('..', import.meta.url)));
const errors = [];

function walk(dir, fn) {
  for (const entry of readdirSync(dir)) {
    if (entry === 'node_modules' || entry === '.git' || entry === '__pycache__') continue;
    const full = join(dir, entry);
    const st = lstatSync(full);
    fn(full, st);
    if (st.isDirectory()) walk(full, fn);
  }
}

// 1. Check skills/<name>/SKILL.md and ensure zero symlinks inside skills/
const skillsDir = join(ROOT, 'skills');
const diskSkills = readdirSync(skillsDir)
  .filter(name => !name.startsWith('.') && lstatSync(join(skillsDir, name)).isDirectory())
  .sort();

if (!diskSkills.length) errors.push('No skill directories found under skills/');

for (const name of diskSkills) {
  const dir = join(skillsDir, name);
  const skillMd = join(dir, 'SKILL.md');
  if (!existsSync(skillMd)) {
    errors.push(`Missing SKILL.md in skills/${name}`);
    continue;
  }
  const text = readFileSync(skillMd, 'utf8');
  const fm = text.match(/^---\n([\s\S]*?)\n---/);
  if (!fm) {
    errors.push(`skills/${name}/SKILL.md is missing YAML frontmatter`);
  } else {
    if (!new RegExp(`^name:\\s*${name}\\s*$`, 'm').test(fm[1])) {
      errors.push(`skills/${name}/SKILL.md frontmatter name must match directory "${name}"`);
    }
    if (!/^description:/m.test(fm[1])) {
      errors.push(`skills/${name}/SKILL.md frontmatter is missing description`);
    }
  }
  const lineCount = text.split('\n').length;
  if (lineCount > 500) {
    errors.push(`skills/${name}/SKILL.md has ${lineCount} lines (keep under 500 lines)`);
  }
  walk(dir, (full, st) => {
    if (st.isSymbolicLink()) {
      errors.push(`Symlink not allowed inside skills/: ${full.slice(ROOT.length + 1)}`);
    }
  });
}

// 2. Validate index.json matches skills/
const indexJson = JSON.parse(readFileSync(join(ROOT, 'index.json'), 'utf8'));
const indexNames = (indexJson.skills || []).map(s => s.name).sort();
if (JSON.stringify(indexNames) !== JSON.stringify(diskSkills)) {
  errors.push(`index.json skills (${indexNames.join(', ')}) do not match skills/ (${diskSkills.join(', ')})`);
}
for (const item of indexJson.skills || []) {
  if (!existsSync(join(ROOT, item.path, 'SKILL.md'))) {
    errors.push(`index.json path missing SKILL.md: ${item.path}`);
  }
}

// 3. Validate .claude-plugin/marketplace.json matches skills/
const market = JSON.parse(readFileSync(join(ROOT, '.claude-plugin', 'marketplace.json'), 'utf8'));
const marketSkills = new Set();
for (const plugin of market.plugins || []) {
  for (const rel of plugin.skills || []) {
    if (!rel.startsWith('./') || rel.includes('..')) {
      errors.push(`marketplace.json skill path must start with ./ and not traverse upward: ${rel}`);
    }
    if (!existsSync(join(ROOT, rel, 'SKILL.md'))) {
      errors.push(`marketplace.json skill path missing SKILL.md: ${rel}`);
    }
    marketSkills.add(rel.replace(/^\.\/skills\//, ''));
  }
}
if (JSON.stringify([...marketSkills].sort()) !== JSON.stringify(diskSkills)) {
  errors.push(`marketplace.json skills (${[...marketSkills].sort().join(', ')}) do not match skills/ (${diskSkills.join(', ')})`);
}

// 4. Scan text files for leaked private paths or credentials
const FORBIDDEN_PATTERNS = [
  /\/Users\/fango\//,
  /LocalServices\/rvc/,
  /fangolab\.feishu\.cn/,
  /本地交付\//,
  /Movies\/准备发/,
  /fango-router/,
  /fango-media/,
];
const TEXT_EXT = /\.(md|mjs|js|json|py|yml|yaml|html|css|swift|sh)$/i;
walk(ROOT, (full, st) => {
  if (!st.isFile() || !TEXT_EXT.test(full)) return;
  if (full === fileURLToPath(import.meta.url)) return;
  const content = readFileSync(full, 'utf8');
  for (const re of FORBIDDEN_PATTERNS) {
    if (re.test(content)) {
      errors.push(`Private reference matched ${re} in ${full.slice(ROOT.length + 1)}`);
    }
  }
});

if (errors.length) {
  console.error('Repository validation failed:\n' + errors.map(e => `  - ${e}`).join('\n'));
  process.exit(1);
}

console.log(`OK: validated ${diskSkills.length} skills (${diskSkills.join(', ')}), manifests, and hygiene checks.`);
