// @ts-check
/**
 * Coverage audit for CHECK-OUT MVP 2.0 (CLAUDE-CODE-PROMPT §6).
 * Reads the working tracker (CHECK-OUT-Progress/TRACK.csv) and checks:
 *  - all 193 baseline IDs exist exactly once (M01–M16, MVP-001–045, T01–T56, P01–P36, A01–A32, EXT-01–08)
 *  - 19 screen sub-records (SCR-01–19)
 *  - status is one of TODO, IN_PROGRESS, PASS, FAIL, PARTIAL, BLOCKED
 *  - every PASS has code, test and evidence, and each referenced repo path exists
 *  - a PASS module (Mxx) has no open linked sub-record (by 'Ota ID')
 * Writes CHECK-OUT-Progress/COVERAGE.md and exits 1 when a structural problem is found.
 * Usage: node tools/coverage-audit.mjs [path/to/TRACK.csv]
 */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const file = path.resolve(process.argv[2] || path.join(root, 'CHECK-OUT-Progress', 'TRACK.csv'));

/** RFC 4180 CSV parser (quotes, commas and newlines inside fields). @param {string} text */
export function parseCsv(text) {
  const rows = []; let row = []; let field = ''; let q = false;
  const s = text.replace(/^\uFEFF/, '');
  for (let i = 0; i < s.length; i++) {
    const c = s[i];
    if (q) {
      if (c === '"' && s[i + 1] === '"') { field += '"'; i++; } else if (c === '"') q = false; else field += c;
    } else if (c === '"') q = true;
    else if (c === ',') { row.push(field); field = ''; } else if (c === '\n' || c === '\r') {
      if (c === '\r' && s[i + 1] === '\n') i++;
      row.push(field); rows.push(row); row = []; field = '';
    } else field += c;
  }
  if (field || row.length) { row.push(field); rows.push(row); }
  const [head, ...body] = rows.filter((r) => r.some((x) => x !== ''));
  return body.map((r) => Object.fromEntries(head.map((h, i) => [h, r[i] ?? ''])));
}

const range = (/** @type {string} */ p, /** @type {number} */ n, /** @type {number} */ w) => Array.from({ length: n }, (_, i) => `${p}${String(i + 1).padStart(w, '0')}`);
export const BASELINE = { M: range('M', 16, 2), MVP: range('MVP-', 45, 3), T: range('T', 56, 2), P: range('P', 36, 2), A: range('A', 32, 2), EXT: range('EXT-', 8, 2) };
export const SCREENS = range('SCR-', 19, 2);
const STATUSES = ['TODO', 'IN_PROGRESS', 'PASS', 'FAIL', 'PARTIAL', 'BLOCKED'];

/** Repo-relative paths mentioned in a cell ("a.js; b.js (note)", "dir/"). @param {string} cell */
function paths(cell) {
  return cell.split(/[;,]/).map((x) => x.trim().split(/\s+/)[0]).filter((x) => /^(apps|packages|tests|tools|docs|prompts|CHECK-OUT-Progress|CHECK-OUT-Claude-Code|\.github|android)\//.test(x));
}

/** @param {Record<string,string>[]} rows */
export function audit(rows) {
  const problems = []; const warnings = [];
  const count = new Map();
  for (const r of rows) count.set(r.ID, (count.get(r.ID) || 0) + 1);
  const baseline = Object.values(BASELINE).flat();
  for (const id of baseline) {
    if (!count.has(id)) problems.push(`yo‘q: ${id}`);
    else if (Number(count.get(id)) > 1) problems.push(`takrorlangan: ${id}`);
  }
  for (const id of SCREENS) if (!count.has(id)) problems.push(`ekran yozuvi yo‘q: ${id}`);
  for (const r of rows) {
    if (!STATUSES.includes(r.Holat)) problems.push(`${r.ID}: noto‘g‘ri holat “${r.Holat}”`);
    if (r.Holat === 'PASS') {
      for (const k of ['Kod', 'Test ID', 'Dalil']) if (!String(r[k] || '').trim()) problems.push(`${r.ID}: PASS, lekin “${k}” bo‘sh`);
      for (const pth of [...paths(r.Kod || ''), ...paths(r['Test ID'] || ''), ...paths(r.Dalil || '')]) {
        if (!fs.existsSync(path.join(root, pth.replace(/[.)]+$/, '')))) problems.push(`${r.ID}: fayl topilmadi ${pth}`);
      }
    }
    if (r.Holat === 'BLOCKED' && !String(r.Tosiq || '').trim()) warnings.push(`${r.ID}: BLOCKED, sabab yozilmagan`);
  }
  for (const m of BASELINE.M) {
    const mod = rows.find((r) => r.ID === m);
    if (mod?.Holat !== 'PASS') continue;
    const open = rows.filter((r) => r['Ota ID'] === m && r.Holat !== 'PASS');
    if (open.length) problems.push(`${m}: PASS, lekin yopilmagan quyi yozuvlar: ${open.map((r) => r.ID).join(', ')}`);
  }
  /** @type {Record<string, Record<string, number>>} */
  const byGroup = {};
  for (const [g, ids] of Object.entries({ ...BASELINE, SCR: SCREENS })) {
    byGroup[g] = Object.fromEntries(STATUSES.map((s) => [s, 0]));
    for (const id of ids) { const r = rows.find((x) => x.ID === id); if (r && byGroup[g][r.Holat] !== undefined) byGroup[g][r.Holat]++; }
  }
  const total = Object.fromEntries(STATUSES.map((s) => [s, baseline.filter((id) => rows.find((r) => r.ID === id)?.Holat === s).length]));
  return { problems, warnings, byGroup, total, baselineCount: baseline.length };
}

if (process.argv[1] && fileURLToPath(import.meta.url) === path.resolve(process.argv[1])) {
  const rows = parseCsv(fs.readFileSync(file, 'utf8'));
  const res = audit(rows);
  const lines = [
    '# Qamrov auditi (avtomatik)', '',
    `Manba: \`${path.relative(root, file)}\` · ${new Date().toISOString()}`, '',
    `Asosiy bandlar: ${res.baselineCount} · ${Object.entries(res.total).map(([k, v]) => `${k} ${v}`).join(' · ')}`, '',
    '| Guruh | ' + STATUSES.join(' | ') + ' |', '|---|' + STATUSES.map(() => '---').join('|') + '|',
    ...Object.entries(res.byGroup).map(([g, c]) => `| ${g} | ${STATUSES.map((s) => c[s]).join(' | ')} |`), '',
    `## Muammolar (${res.problems.length})`, ...(res.problems.length ? res.problems.map((p) => `- ${p}`) : ['- yo‘q']), '',
    `## Ogohlantirishlar (${res.warnings.length})`, ...(res.warnings.length ? res.warnings.map((p) => `- ${p}`) : ['- yo‘q']), '',
  ];
  fs.writeFileSync(path.join(root, 'CHECK-OUT-Progress', 'COVERAGE.md'), lines.join('\n'));
  console.log(lines.slice(4, 6 + Object.keys(res.byGroup).length + 2).join('\n'));
  console.log(`muammolar: ${res.problems.length}, ogohlantirishlar: ${res.warnings.length}`);
  if (res.problems.length) { for (const p of res.problems.slice(0, 20)) console.error(`✖ ${p}`); process.exit(1); }
}
