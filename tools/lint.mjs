// @ts-check
/**
 * Project lint: syntax check of every JS file plus the safety rules this MVP
 * promises (01-CLAUDE-CODE.md, DESIGN.md). Zero dependencies.
 */
import fs from 'node:fs';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const DIRS = ['apps', 'packages', 'tools', 'tests'];
/** @type {string[]} */ const files = [];
const walk = (/** @type {string} */ d) => {
  for (const e of fs.readdirSync(d, { withFileTypes: true })) {
    const p = path.join(d, e.name);
    if (e.isDirectory()) { if (!['node_modules', 'vendor', 'fixtures', 'bin', 'obj'].includes(e.name)) walk(p); } else if (/\.(m?js|html|css|json)$/.test(e.name)) files.push(p);
  }
};
DIRS.forEach((d) => walk(path.join(root, d)));

/** @type {{file:string, rule:string, line:number}[]} */ const problems = [];
const rel = (/** @type {string} */ f) => path.relative(root, f).replace(/\\/g, '/');
const isApp = (/** @type {string} */ f) => /^(apps|packages)\//.test(rel(f));

/** [rule, regex, appliesTo] */
const RULES = /** @type {[string, RegExp, (f:string)=>boolean][]} */ ([
  ['no-eval', /\beval\s*\(|new Function\s*\(/, (f) => isApp(f) && /\.m?js$/.test(f)],
  ['no-inline-style-attr', /\bstyle\s*:\s*['"`]|setAttribute\(\s*['"]style['"]|\.style\.cssText/, (f) => isApp(f) && /\.m?js$/.test(f)],
  ['no-inline-handler-html', /\son[a-z]+\s*=\s*["']/i, (f) => isApp(f) && f.endsWith('.html')],
  ['no-inline-script', /<script(?![^>]*\bsrc=)[^>]*>/i, (f) => isApp(f) && f.endsWith('.html')],
  ['no-remote-code', /<script[^>]+src=["']https?:|import\s[^;]*from\s+['"]https?:|importScripts\(\s*['"]https?:/, (f) => isApp(f)],
  ['no-innerhtml', /\.innerHTML\s*=|insertAdjacentHTML|document\.write\(/, (f) => isApp(f) && /\.m?js$/.test(f)],
  ['no-safe-seal', /\bXavfsiz sotuvchi\b|Ishonchli sotuvchi|Tasdiqlangan sotuvchi/, (f) => isApp(f)],
  ['no-false-chrome-claim', /Chrome tasdiqlandi/, (f) => isApp(f)],
  ['no-real-money-claim', /pul (o‘tkazildi|yuborildi)(?! emas)/i, (f) => isApp(f) && /\.m?js$/.test(f)],
  ['no-console-log', /console\.log\(/, (f) => isApp(f) && !rel(f).startsWith('apps/api/')],
  ['no-secret-like', /(sk_live_|AKIA[0-9A-Z]{16}|-----BEGIN [A-Z ]*PRIVATE KEY-----|xox[bp]-[0-9A-Za-z-]+)/, () => true], // lint-allow (pattern list itself)
  ['ts-check-header', /^/, (f) => isApp(f) && /\.js$/.test(f)],
]);

for (const f of files) {
  const text = fs.readFileSync(f, 'utf8');
  const lines = text.split('\n');
  for (const [rule, re, applies] of RULES) {
    if (!applies(f)) continue;
    if (rule === 'ts-check-header') { if (!/^\/\/ @ts-check/.test(text)) problems.push({ file: rel(f), rule, line: 1 }); continue; }
    lines.forEach((l, i) => { if (re.test(l) && !/lint-allow/.test(l)) problems.push({ file: rel(f), rule, line: i + 1 }); });
  }
  if (/\.m?js$/.test(f)) {
    const r = spawnSync(process.execPath, ['--check', f], { encoding: 'utf8' });
    if (r.status !== 0) problems.push({ file: rel(f), rule: 'syntax', line: 0 });
  }
  if (f.endsWith('.json')) { try { JSON.parse(text); } catch { problems.push({ file: rel(f), rule: 'json', line: 0 }); } }
}

// manifest: only the permissions we justify
const mf = JSON.parse(fs.readFileSync(path.join(root, 'apps', 'extension', 'manifest.json'), 'utf8'));
const allowed = ['sidePanel', 'activeTab', 'scripting'];
for (const p of mf.permissions || []) if (!allowed.includes(p)) problems.push({ file: 'apps/extension/manifest.json', rule: `permission-not-justified:${p}`, line: 0 });
if (mf.host_permissions?.length) problems.push({ file: 'apps/extension/manifest.json', rule: 'no-host-permissions', line: 0 });

for (const p of problems) console.log(`${p.file}:${p.line} ${p.rule}`);
console.log(`lint: ${files.length} fayl, ${problems.length} muammo`);
process.exit(problems.length ? 1 : 0);
