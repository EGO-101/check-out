// Qamrov auditi: 193 asosiy ID aynan bir martadan, holatlar ruxsatli, PASS uchun dalil bor.
import fs from 'node:fs';
const f = 'CHECK-OUT-Progress/TRACK.csv';
const text = fs.readFileSync(f, 'utf8').replace(/^\uFEFF/, '');
function parse(t) { const rows = []; let row = [], cur = '', q = false;
  for (let i = 0; i < t.length; i++) { const c = t[i];
    if (q) { if (c === '"' && t[i + 1] === '"') { cur += '"'; i++; } else if (c === '"') q = false; else cur += c; }
    else if (c === '"') q = true; else if (c === ',') { row.push(cur); cur = ''; }
    else if (c === '\n') { row.push(cur); rows.push(row); row = []; cur = ''; } else if (c !== '\r') cur += c; }
  if (cur || row.length) { row.push(cur); rows.push(row); } return rows; }
const [h, ...rows] = parse(text);
const ix = Object.fromEntries(h.map((n, i) => [n, i]));
const expected = [];
const rng = (p, a, b, pad = 2) => { for (let i = a; i <= b; i++) expected.push(p + String(i).padStart(pad, '0')); };
rng('M', 1, 16); rng('MVP-', 1, 45, 3); rng('T', 1, 56); rng('P', 1, 36); rng('A', 1, 32); rng('EXT-', 1, 8);
const ids = rows.map((r) => r[ix.ID]);
const problems = [];
for (const e of expected) { const n = ids.filter((x) => x === e).length; if (n !== 1) problems.push(`${e}: ${n} marta`); }
const OK = ['TODO', 'IN_PROGRESS', 'PASS', 'FAIL', 'PARTIAL', 'BLOCKED'];
const count = Object.fromEntries(OK.map((s) => [s, 0]));
for (const r of rows) { const s = r[ix.Holat]; if (!OK.includes(s)) { problems.push(`${r[ix.ID]}: holat noto'g'ri '${s}'`); continue; } count[s]++;
  if (s === 'PASS' && (!r[ix.Kod] || !r[ix.Dalil])) problems.push(`${r[ix.ID]}: PASS lekin kod/dalil yo'q`);
  if (s === 'BLOCKED' && !r[ix.Tosiq]) problems.push(`${r[ix.ID]}: BLOCKED lekin to'siq yozilmagan`); }
console.log(`Asosiy ID kutilgan: ${expected.length}, reyestrda qator: ${rows.length}`);
console.log(Object.entries(count).map(([k, v]) => `${k}=${v}`).join('  '));
if (problems.length) { console.log(problems.join('\n')); process.exit(1); } else console.log('coverage: OK');
