// @ts-check
/**
 * Frozen evaluation (M13, T38). Order is fixed:
 *  1. verify SINOV-60.json SHA-256;
 *  2. freeze: write rule/lockfile hashes + version BEFORE the control rows are read;
 *  3. score the 36 working (ishchi) rows;
 *  4. open the 24 control (nazorat) rows ONCE and score them — counts and pair ids only,
 *     control texts are never printed or written;
 *  5. score the 24 synthetic channel cases (separate report).
 * If rules change after the first control run, the new control figures are marked
 * `independent: false` (02-SINOV.md, O‘lchash usuli 1).
 * The evaluator passes ONLY `text` to the analyser.
 *
 * Usage: node tools/evaluate.mjs [path/to/SINOV-60.json]
 */
import fs from 'node:fs';
import path from 'node:path';
import { createHash } from 'node:crypto';
import { fileURLToPath } from 'node:url';
import { analyse, viewFor, ANALYSIS_VERSION } from '../packages/analysis/analyse.js';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const SHA = '70f2250b075c81b61446c1e8d061e8a28ac9e4290028c8f813671a8348a671ee';
const dataFile = path.resolve(process.argv[2] || path.join(root, '..', 'HUJJATLAR', 'CHECK-OUT-V2', 'lab', 'SINOV-60.json'));
const outDir = path.join(root, 'docs', 'evidence', 'M13');
fs.mkdirSync(outDir, { recursive: true });
const sha = (/** @type {Buffer|string} */ b) => createHash('sha256').update(b).digest('hex');

// 1 ─ dataset integrity
const raw = fs.readFileSync(dataFile);
if (sha(raw) !== SHA) { console.error('SINOV-60.json SHA-256 mos emas — baholash to‘xtatildi.'); process.exit(2); }
/** @type {{case:string, expected:boolean, group:string, pair:string, script:string, text:string}[]} */
const rows = JSON.parse(raw.toString('utf8').replace(/^﻿/, ''));
const work = rows.filter((r) => r.group === 'ishchi');
const control = () => rows.filter((r) => r.group === 'nazorat');
if (work.length !== 36) throw new Error('ishchi 36 emas');

// 2 ─ freeze
const ruleFiles = ['packages/analysis/analyse.js', 'packages/analysis/normalize.js'];
const ruleHash = sha(ruleFiles.map((f) => fs.readFileSync(path.join(root, f))).join('\n'));
const lockHash = sha(fs.readFileSync(path.join(root, 'package-lock.json')));
const freezeFile = path.join(outDir, 'freeze.json');
const prevFreeze = fs.existsSync(freezeFile) ? JSON.parse(fs.readFileSync(freezeFile, 'utf8')) : null;
const independent = !prevFreeze || prevFreeze.ruleHash === ruleHash;
const freeze = prevFreeze && independent ? prevFreeze : {
  frozenAt: new Date().toISOString(), datasetSha256: SHA, analysisVersion: ANALYSIS_VERSION,
  ruleHash, ruleFiles, lockfileSha256: lockHash, node: process.version,
  firstControlRunRuleHash: prevFreeze?.firstControlRunRuleHash ?? ruleHash,
};
if (!prevFreeze) fs.writeFileSync(freezeFile, JSON.stringify(freeze, null, 2));

// baselines copied from the frozen lab/experiment.py (keywords, context) for the same-sample comparison
function norm(t) {
  t = t.toLowerCase();
  const a = 'абвгдеёзийклмнопрстуфхцэқғҳў', b = 'abvgdeyoijklmnoprstufxseqgho';
  for (let i = 0; i < a.length; i++) t = t.split(a[i]).join(b[i]);
  for (const [x, y] of [['я', 'ya'], ['ю', 'yu'], ['ч', 'ch'], ['ш', 'sh'], ['ж', 'j'], ['ы', 'i']]) t = t.split(x).join(y);
  return t.replace(/[‘’'ʼʻ]/g, '');
}
const keywords = (/** @type {string} */ t) => { const s = norm(t); return /avans|depozit|zakalat|oldin|yarim|foiz|%/.test(s) && /hozir|tez|vaqt|daqiqa|minut|soat|zudlik|darhol|shosh|bugun/.test(s); };
const context = (/** @type {string} */ t) => {
  for (const a of norm(t).split(/[.!;\n]/)) {
    if (/emas|siz\b|qaytar|olmay|soram|tolama|qilinmay|shartmi|kerakmi|chegirma|yubormang/.test(a)) continue;
    if (keywords(a) && /tashla|tasha|otkaz|tolang|tolo[vb].*qil|yubor|bermas|bering|jonat/.test(a)) return true;
  }
  return false;
};
/** @type {Record<string,(t:string)=>boolean|null>} */
const METHODS = { analyser: (t) => analyse(t).urgentAdvance, keywords, context };

/** @param {typeof rows} set */
function score(set) {
  const out = [];
  for (const [name, fn] of Object.entries(METHODS)) {
    for (const script of ['lotin', 'kirill']) {
      const a = set.filter((x) => x.script === script);
      const pos = a.filter((x) => x.expected).length, neg = a.length - pos;
      const c = { TP: 0, TN: 0, FP: 0, FN: 0, Upos: 0, Uneg: 0 };
      /** @type {Set<string>} */ const bad = new Set();
      /** @type {{pair:string, case:string, expected:boolean, got:boolean|null}[]} */ const errors = [];
      for (const x of a) {
        const y = fn(x.text); // only the text is passed
        if (y === null || y === undefined) { c[x.expected ? 'Upos' : 'Uneg']++; bad.add(x.pair); errors.push({ pair: x.pair, case: x.case, expected: x.expected, got: null }); continue; }
        const k = /** @type {'TP'} */ ((y === x.expected ? 'T' : 'F') + (y ? 'P' : 'N'));
        c[k]++;
        if (y !== x.expected) { bad.add(x.pair); errors.push({ pair: x.pair, case: x.case, expected: x.expected, got: y }); }
      }
      const pairs = new Set(a.map((x) => x.pair)).size;
      out.push({
        method: name, script, n: a.length, positives: pos, negatives: neg, ...c,
        falseAlarmRate: +(c.FP / neg).toFixed(3), missRate: +(c.FN / pos).toFixed(3), missOrNoResultRate: +((c.FN + c.Upos) / pos).toFixed(3),
        coverage: +((a.length - c.Upos - c.Uneg) / a.length).toFixed(3), pairsBothCorrect: pairs - bad.size, pairs,
        errors: errors.map((e) => ({ pair: e.pair, case: e.case, expected: e.expected, got: e.got })),
      });
    }
  }
  return out;
}

// 3 ─ working rows
const workResult = score(work);
// 4 ─ control rows, opened once after freeze
const controlRows = control();
if (controlRows.length !== 24) throw new Error('nazorat 24 emas');
const controlResult = score(controlRows);

const result = {
  generatedAt: new Date().toISOString(),
  dataset: path.basename(dataFile), datasetSha256: SHA,
  freeze, currentRuleHash: ruleHash, independent,
  note: independent ? 'Nazorat qatorlari qoidalar muzlatilgandan keyin bir marta ochildi.' : 'DIQQAT: qoidalar birinchi nazorat yurgizilganidan keyin o‘zgargan — bu nazorat natijasi mustaqil emas.',
  caution: 'Kichik sintetik namuna (har yozuvda 12). Bir xato ≈ 16,7 foiz punkt. Keng aholi haqida xulosa qilinmaydi. Qoidalar o‘qitilgan AI emas.',
  working: workResult,
  control: controlResult,
};
fs.writeFileSync(path.join(outDir, 'evaluation.json'), JSON.stringify(result, null, 2));

// 5 ─ synthetic channel cases (separate report)
const chFile = path.join(root, 'tests', 'fixtures', 'channel-cases.json');
const ch = JSON.parse(fs.readFileSync(chFile, 'utf8'));
const chRows = ch.map((/** @type {any} */ c) => {
  const r = analyse(c.text);
  const got = { urgentAdvance: r.urgentAdvance, paymentBeforeControl: r.paymentBeforeControl, view: viewFor(r) };
  return { id: c.id, expected: { urgentAdvance: c.urgentAdvance, paymentBeforeControl: c.paymentBeforeControl, view: c.view }, got, pass: got.urgentAdvance === c.urgentAdvance && got.paymentBeforeControl === c.paymentBeforeControl && got.view === c.view };
});
const m04 = path.join(root, 'docs', 'evidence', 'M04');
fs.mkdirSync(m04, { recursive: true });
fs.writeFileSync(path.join(m04, 'channel.json'), JSON.stringify({ generatedAt: new Date().toISOString(), analysisVersion: ANALYSIS_VERSION, fixtureSha256: sha(fs.readFileSync(chFile)), total: chRows.length, passed: chRows.filter((r) => r.pass).length, rows: chRows }, null, 2));

// console: counts only (never control texts)
const line = (/** @type {any} */ r) => `${r.method.padEnd(9)} ${r.script.padEnd(6)} TP ${r.TP} TN ${r.TN} FP ${r.FP} FN ${r.FN} Upos ${r.Upos} Uneg ${r.Uneg} · juftlik ${r.pairsBothCorrect}/${r.pairs}`;
console.log(`ishchi (36):\n${workResult.map(line).join('\n')}`);
console.log(`nazorat (24, ${independent ? 'mustaqil' : 'MUSTAQIL EMAS'}):\n${controlResult.map(line).join('\n')}`);
console.log(`kanal holatlari: ${chRows.filter((r) => r.pass).length}/${chRows.length}`);
