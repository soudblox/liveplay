#!/usr/bin/env node
// Breakpoint drift guard.
import { execFileSync } from 'node:child_process';
import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join, relative, resolve } from 'node:path';

const ROOT = resolve(import.meta.dirname, '..');
const SCAN_DIRS = ['app', 'assets/styles'];
const EXTS = ['.vue', '.scss', '.css'];

// The only @media bodies allowed to mention compact/touch breakpoint numbers.
const SANCTIONED = [
  '(max-width: 767px), (max-width: 1024px) and (any-pointer: coarse), (max-height: 559px) and (any-pointer: coarse)',
  '(max-height: 559px) and (any-pointer: coarse) and (min-width: 600px)',
  '(any-pointer: coarse)',
  '(any-pointer: fine)',
  '(any-hover: hover) and (any-pointer: fine)',
  '(prefers-reduced-motion: reduce)',
];

// Existing upstream v2.6.0 desktop/detached-window queries.
const UPSTREAM_ALLOWED = [
  '(max-height: 660px)',
  '(max-width: 1050px)',
  '(max-width: 900px)',
  '(max-width: 700px)',
];

// Tokens that exist only inside the compact block. A file using one without any
// sanctioned @media line is leaking the phone scale into a desktop rule.
const COMPACT_ONLY_TOKENS = [
  '--lp-tap', '--lp-sep', '--lp-row-h', '--lp-tap-icon',
  '--lp-gap-tap', '--lp-cart-row-h', '--lp-panel-header-h', '--lp-header-h',
];

function listFiles() {
  try {
    const out = execFileSync('rg', ['--files', ...SCAN_DIRS], { cwd: ROOT, encoding: 'utf8' });
    return out.split('\n').filter(f => EXTS.some(e => f.endsWith(e)));
  } catch {
    const acc = [];
    const walk = (dir) => {
      for (const entry of readdirSync(dir)) {
        const p = join(dir, entry);
        if (statSync(p).isDirectory()) walk(p);
        else if (EXTS.some(e => p.endsWith(e))) acc.push(relative(ROOT, p));
      }
    };
    for (const d of SCAN_DIRS) walk(join(ROOT, d));
    return acc;
  }
}

const errors = [];

for (const file of listFiles()) {
  const text = readFileSync(join(ROOT, file), 'utf8');
  const lines = text.split('\n');
  let sanctionedMediaCount = 0;

  lines.forEach((line, i) => {
    const at = `${file}:${i + 1}`;

    if (line.includes('@media')) {
      if (/max-width:\s*768px/.test(line)) {
        errors.push(`${at}  retired breakpoint 768px — use the compact query instead\n    ${line.trim()}`);
      }
      if (/max-width:\s*480px/.test(line)) {
        errors.push(`${at}  retired breakpoint 480px — fold this into the compact query\n    ${line.trim()}`);
      }
    }

    const m = line.match(/@media\s+(.+?)\s*\{/);
    if (!m) return;
    const body = m[1].trim();
    if (SANCTIONED.includes(body)) { sanctionedMediaCount++; return; }
    if (UPSTREAM_ALLOWED.includes(body)) return;
    if (/max-width|max-height|any-pointer|hover|pointer/.test(body)) {
      errors.push(`${at}  non-canonical @media query\n    got:      ${body}\n    expected: one of\n${SANCTIONED.map(s => '      ' + s).join('\n')}`);
    }
  });

  if (sanctionedMediaCount === 0) {
    for (const token of COMPACT_ONLY_TOKENS) {
      if (text.includes(`var(${token}`)) {
        errors.push(`${file}  reads ${token} but declares no compact @media block — the phone touch scale is leaking into a desktop rule`);
      }
    }
  }
}

if (errors.length) {
  console.error(`\nlp:bp-check found ${errors.length} problem(s):\n`);
  for (const e of errors) console.error('  ✗ ' + e + '\n');
  process.exit(1);
}
console.log('lp:bp-check: breakpoints and compact tokens are consistent.');
