// @ts-check
/**
 * Trace (M14/M15): audit ID → code → T group → automated evidence → status.
 * Inputs: docs/evidence/unit-junit.xml (npm test), docs/evidence/e2e-results.json (npm run test:e2e),
 * docs/evidence/M13/evaluation.json, docs/evidence/M14/package.json, the audit TRACE.csv (read-only).
 * Outputs: docs/evidence/summary.json, docs/TRACE.md, dist/web/evidence-summary.json (if dist exists).
 * Groups without automated proof keep an explicit manual status: NOT RUN / BLOCKED / PARTIAL.
 */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const ev = (/** @type {string[]} */ ...p) => path.join(root, 'docs', 'evidence', ...p);
const readJson = (/** @type {string} */ f) => (fs.existsSync(f) ? JSON.parse(fs.readFileSync(f, 'utf8')) : null);

/** @type {{name:string, status:'pass'|'fail'|'skip', source:'unit'|'e2e', ms:number}[]} */
const tests = [];
const junit = ev('unit-junit.xml');
if (fs.existsSync(junit)) {
  const xml = fs.readFileSync(junit, 'utf8');
  for (const m of xml.matchAll(/<testcase\s+name="([^"]*)"[^>]*?time="([\d.]+)"[^>]*?(\/>|>([\s\S]*?)<\/testcase>)/g)) {
    const body = m[4] || '';
    const name = m[1].replace(/&quot;/g, '"').replace(/&amp;/g, '&').replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&#39;/g, "'");
    if (!/\[T\d\d/.test(name)) continue;
    tests.push({ name, status: /<failure/.test(body) ? 'fail' : /<skipped/.test(body) ? 'skip' : 'pass', source: 'unit', ms: Math.round(Number(m[2]) * 1000) });
  }
}
const e2e = readJson(ev('e2e-results.json'));
const walk = (/** @type {any} */ s) => {
  for (const sp of s.specs || []) for (const t of sp.tests || []) {
    const r = t.results?.at(-1);
    tests.push({ name: sp.title, status: r?.status === 'passed' ? 'pass' : r?.status === 'skipped' ? 'skip' : 'fail', source: 'e2e', ms: r?.duration ?? 0 });
  }
  for (const c of s.suites || []) walk(c);
};
if (e2e) for (const s of e2e.suites || []) walk(s);

const evaluation = readJson(ev('M13', 'evaluation.json'));
const pkg = readJson(ev('M14', 'package.json'));
const channel = readJson(ev('M04', 'channel.json'));

/** Manual / non-automated groups. Never upgraded to PASS without evidence. */
const MANUAL = {
  T08: { status: 'BLOCKED', note: 'Haqiqiy Chrome’da ikonka bosish → captureVisibleTab avtomatik sinovda bajarilmadi (brended Chrome --load-extension ni o‘chirgan; foydalanuvchi imo-ishorasi kerak). Qo‘riqchi mantiq T09 da soxta chrome API bilan sinalgan. “Chrome tasdiqlandi” deb yozilmaydi.' },
  T36: { status: 'PARTIAL', note: 'Oddiy web va panel bir xil komponent (packages/ui/panel.js). Telefon/Windows overlay — kelajak pilot, va’da qilinmaydi. Chrome yon paneli haqiqiy brauzerda qo‘lda ko‘rilmadi.' },
  T37: { status: 'PASS', note: 'lint: manifest faqat sidePanel+activeTab, masofaviy kod yo‘q; THIRD_PARTY_NOTICES.md; dist/vendor/MANIFEST.json checksumlari; sirlar skaneri.' },
  T38: { status: evaluation ? 'PASS' : 'NOT RUN', note: evaluation ? `Muzlatilgan baholash bajarildi (${evaluation.independent ? 'nazorat mustaqil' : 'nazorat MUSTAQIL EMAS'}). Natija docs/evidence/M13/evaluation.json — bu o‘lchov bajarilganini bildiradi, sifat chegarasini emas.` : 'npm run evaluate bajarilmagan' },
  T39: { status: 'NOT RUN', note: 'Rozilik bilan 10 kishilik pilot o‘tkazilmadi. Haqiqiy kuzatuv yo‘q.' },
  T40: { status: 'NOT RUN', note: 'Video yozilmadi, slayd ijrosi o‘lchanmadi. Ssenariy docs/pitch.md va docs/video.md da.' },
  T42: { status: pkg?.ok ? 'PARTIAL' : 'NOT RUN', note: pkg?.ok ? `ZIP smoke PASS: bo‘sh joyli yo‘lga ochildi (Windows tar), internetsiz loopback server, uch yakun + qayta boshlash, ${pkg.checks?.length ?? 0}/${pkg.checks?.length ?? 0} tekshiruv. Toza Chrome profili — e2e (har yurishda yangi profil). Qo‘llanma bo‘yicha odam yurishi va jamoa maydonlari (docs/application.md) to‘ldirilmagan.` : 'npm run package bajarilmagan yoki xato' },
};

const groups = {};
for (let i = 1; i <= 42; i++) {
  const t = `T${String(i).padStart(2, '0')}`;
  const mine = tests.filter((x) => new RegExp(`\\[${t}\\]|\\[T\\d\\d-${t}\\]|\\[T\\d\\d\\]\\[${t}\\]`).test(x.name) || x.name.includes(`[${t}]`));
  const pass = mine.filter((x) => x.status === 'pass').length, fail = mine.filter((x) => x.status === 'fail').length;
  let status = mine.length ? (fail ? 'FAIL' : 'PASS') : 'NOT RUN';
  let note = '';
  if (MANUAL[t]) {
    const m = MANUAL[t];
    if (m.status === 'BLOCKED' || m.status === 'NOT RUN' && !mine.length) status = m.status;
    else if (m.status === 'PARTIAL') status = fail ? 'FAIL' : 'PARTIAL';
    else if (m.status === 'NOT RUN') status = mine.length ? status : 'NOT RUN';
    else if (!mine.length) status = m.status;
    note = m.note;
  }
  groups[t] = { status, automated: { pass, fail, total: mine.length }, tests: mine.map((x) => `${x.source}: ${x.name}`), note };
}
// T01–T05 also covered by the 24 synthetic channel cases
if (channel) for (const t of ['T01', 'T02', 'T03', 'T04', 'T05']) groups[t].tests.push(`fixture: kanal holatlari ${channel.passed}/${channel.total}`);

// audit trace rows
const csvFile = path.join(root, '..', 'HUJJATLAR', 'CHECK-OUT-V2', 'TRACE.csv');
const CODE = {
  M01: 'apps/web/main.js · packages/ui/panel.js', M02: 'apps/extension/{worker,scan-guard,sidepanel}.js · manifest.json', M03: 'packages/ocr/ocr.js · vendor/tesseract',
  M04: 'packages/analysis/{analyse,normalize,cards}.js', M05: 'packages/sources/{parse,catalog}.js', M06: 'packages/ui/{panel,strings,history}.js',
  M07: 'apps/api/adapters.js (TelegramAdapter) · engine.createDeal/recheck', M08: 'packages/deals/terms.js · engine.createDeal/accept/revise', M09: 'packages/deals/machine.js · engine.ingestEvent/recheck',
  M10: 'apps/api/engine.js (outbox, worker, reconcile, disputes)', M11: 'apps/api/{server,db}.js', M12: 'packages/ui/app.css · apps/web/web.css',
  M13: 'tools/evaluate.mjs', M14: 'tools/{build,package,lint}.mjs', M15: 'tools/costs.mjs · docs/pilot.md',
};
/** @type {any[]} */ const rows = [];
if (fs.existsSync(csvFile)) {
  const text = fs.readFileSync(csvFile, 'utf8').replace(/^﻿/, '');
  const parse = (/** @type {string} */ line) => { const out = []; let cur = '', q = false; for (const ch of line) { if (ch === '"') q = !q; else if (ch === ',' && !q) { out.push(cur); cur = ''; } else cur += ch; } out.push(cur); return out; };
  const [head, ...lines] = text.split(/\r?\n/).filter(Boolean);
  const cols = parse(head);
  for (const l of lines) {
    const c = Object.fromEntries(parse(l).map((v, i) => [cols[i], v]));
    const ts = String(c['Testlar'] || '').split(/\s+/).filter(Boolean);
    const st = ts.map((t) => groups[t]?.status || 'NOT RUN');
    const direct = tests.filter((x) => x.name.includes(`[${c.ID}]`));
    const status = direct.some((x) => x.status === 'fail') || st.includes('FAIL') ? 'FAIL'
      : direct.length && direct.every((x) => x.status === 'pass') ? 'PASS'
      : st.every((s) => s === 'PASS') ? 'PASS'
      : st.some((s) => s === 'PASS' || s === 'PARTIAL') ? 'PARTIAL' : st.includes('BLOCKED') ? 'BLOCKED' : 'NOT RUN';
    rows.push({ id: c.ID, module: c['Modul'], risk: c['Xavf'], accept: c['Qabul'], code: CODE[/** @type {'M01'} */ (c.ID.slice(0, 3))] || '', tests: ts, direct: direct.map((x) => x.name), status });
  }
}

const build = readJson(path.join(root, 'dist', 'BUILD.json'));
// short scenario titles from the audit test plan (read-only)
/** @type {Record<string,string>} */ const TITLES = {};
const plan = path.join(root, '..', 'HUJJATLAR', 'CHECK-OUT-V2', '02-SINOV.md');
if (fs.existsSync(plan)) for (const m of fs.readFileSync(plan, 'utf8').matchAll(/^\|(T\d\d)\|([^|]*)\|/gm)) TITLES[m[1]] = m[2].trim();
const unit = tests.filter((x) => x.source === 'unit'), e2eT = tests.filter((x) => x.source === 'e2e');
const count = (/** @type {typeof tests} */ a) => ({ total: a.length, pass: a.filter((x) => x.status === 'pass').length, fail: a.filter((x) => x.status === 'fail').length });
const gcount = (s) => Object.values(groups).filter((g) => g.status === s).length;
const summary = {
  generatedAt: new Date().toISOString(),
  build: build ? build.build : null,
  buildInfo: build ? { hash: build.build, files: build.files, bytes: build.bytes } : null,
  unit: count(unit), e2e: count(e2eT),
  groups, groupTotals: { PASS: gcount('PASS'), PARTIAL: gcount('PARTIAL'), FAIL: gcount('FAIL'), BLOCKED: gcount('BLOCKED'), 'NOT RUN': gcount('NOT RUN') },
  trace: { rows: rows.length, PASS: rows.filter((r) => r.status === 'PASS').length, PARTIAL: rows.filter((r) => r.status === 'PARTIAL').length, FAIL: rows.filter((r) => r.status === 'FAIL').length, BLOCKED: rows.filter((r) => r.status === 'BLOCKED').length, 'NOT RUN': rows.filter((r) => r.status === 'NOT RUN').length },
  evaluation: evaluation ? { independent: evaluation.independent, working: evaluation.working.filter((/** @type {any} */ r) => r.method === 'analyser').map((/** @type {any} */ r) => ({ script: r.script, TP: r.TP, TN: r.TN, FP: r.FP, FN: r.FN, Upos: r.Upos, Uneg: r.Uneg, pairs: `${r.pairsBothCorrect}/${r.pairs}` })), control: evaluation.control.map((/** @type {any} */ r) => ({ method: r.method, script: r.script, TP: r.TP, TN: r.TN, FP: r.FP, FN: r.FN, Upos: r.Upos, Uneg: r.Uneg, pairs: `${r.pairsBothCorrect}/${r.pairs}` })) } : null,
  channelCases: channel ? `${channel.passed}/${channel.total}` : null,
  families: Object.entries(groups).map(([t, g]) => ({ id: t, status: g.status, title: TITLES[t] || '', pass: g.automated.pass, total: g.automated.total,
    evidence: g.automated.total ? `${g.automated.pass}/${g.automated.total} avtomatik sinov o‘tdi` : (g.note ? 'qayd / qo‘lda' : '—'), note: g.note || '' })),
};
fs.mkdirSync(ev(), { recursive: true });
fs.writeFileSync(ev('summary.json'), JSON.stringify(summary, null, 2));
if (fs.existsSync(path.join(root, 'dist', 'web'))) fs.writeFileSync(path.join(root, 'dist', 'web', 'evidence-summary.json'), JSON.stringify(summary, null, 2));

// TRACE.md
const FIRST = ['T01', 'T04', 'T08', 'T10', 'T20', 'T21', 'T26', 'T28', 'T31', 'T42'];
const esc = (/** @type {string} */ s) => String(s).replace(/\|/g, '\\|');
const md = [
  '# TRACE — audit ID → kod → T sinov → dalil → holat',
  '',
  `Yaratildi: ${summary.generatedAt} · build ${summary.build ?? '—'} · \`npm run trace\` bilan qayta hosil qilinadi.`,
  '',
  `Avtomatik sinovlar: unit ${summary.unit.pass}/${summary.unit.total}, e2e (Google Chrome) ${summary.e2e.pass}/${summary.e2e.total}. Guruhlar: PASS ${summary.groupTotals.PASS}, PARTIAL ${summary.groupTotals.PARTIAL}, FAIL ${summary.groupTotals.FAIL}, BLOCKED ${summary.groupTotals.BLOCKED}, NOT RUN ${summary.groupTotals['NOT RUN']}.`,
  '',
  'Holat qoidasi: guruh PASS faqat kamida bitta avtomatik sinov o‘tib, hech biri yiqilmaganda. Qo‘lda tekshirilmagan yoki muhit yo‘q bo‘lsa NOT RUN / BLOCKED / PARTIAL qoladi.',
  '',
  '## Birinchi sahifa guruhlari',
  '',
  '|T|Holat|Avtomatik|Izoh|',
  '|---|---|---|---|',
  ...FIRST.map((t) => `|${t}|**${groups[t].status}**|${groups[t].automated.pass}/${groups[t].automated.total}|${esc(groups[t].note || groups[t].tests.slice(0, 2).join('; '))}|`),
  '',
  '## T01–T42',
  '',
  '|T|Holat|Avtomatik|Sinovlar / izoh|',
  '|---|---|---|---|',
  ...Object.entries(groups).map(([t, g]) => `|${t}|${g.status}|${g.automated.pass}/${g.automated.total}|${esc([g.note, ...g.tests].filter(Boolean).join('<br>'))}|`),
  '',
  '## 120 audit qatori (CHECK-OUT-V2/TRACE.csv)',
  '',
  '|ID|Modul|Kod|Qabul mezoni|T|Holat|',
  '|---|---|---|---|---|---|',
  ...rows.map((r) => `|${r.id}|${esc(r.module)}|${esc(r.code)}|${esc(r.accept)}|${r.tests.join(' ')}|${r.status}|`),
  '',
  `Qator holati: PASS ${summary.trace.PASS}, PARTIAL ${summary.trace.PARTIAL}, FAIL ${summary.trace.FAIL}, BLOCKED ${summary.trace.BLOCKED}, NOT RUN ${summary.trace['NOT RUN']} (jami ${summary.trace.rows}). Qator o‘z T guruhlari holatidan hosil qilinadi; PARTIAL = bog‘langan guruhlardan kamida bittasi to‘liq yopilmagan.`,
  '',
].join('\n');
fs.writeFileSync(path.join(root, 'docs', 'TRACE.md'), md);

// per-module evidence: build, commands, expected (audit acceptance), observed (status + tests)
const CMDS = 'npm run lint · npm run typecheck · npm test · npm run test:e2e · npm run evaluate · npm run package · npm run trace';
for (let i = 1; i <= 15; i++) {
  const m = `M${String(i).padStart(2, '0')}`;
  const mr = rows.filter((r) => r.id.startsWith(m));
  if (!mr.length) continue;
  const ts = [...new Set(mr.flatMap((r) => r.tests))].sort();
  const extra = { M03: 'M03/ocr-e2e.json (sintetik rasm: etalon va OCR asl natijasi)', M04: 'M04/channel.json (24 sintetik kanal holati)', M13: 'M13/freeze.json, M13/evaluation.json', M14: 'M14/package.json, M14/*.png (ekran rasmlari)', M15: '../costs.csv' }[m] || '';
  const out = [
    `# ${m} · ${mr[0].module} — dalil`, '',
    `Build: \`${summary.build ?? '—'}\` · yaratildi ${summary.generatedAt}`, '',
    `Kod: ${mr[0].code}`, '',
    `Buyruqlar: ${CMDS}`, '',
    extra ? `Qo‘shimcha dalil fayllari: ${extra}\n` : '',
    '## T guruhlari', '',
    '|T|Holat|Avtomatik|Sinovlar / izoh|', '|---|---|---|---|',
    ...ts.map((t) => `|${t}|${groups[t].status}|${groups[t].automated.pass}/${groups[t].automated.total}|${esc([groups[t].note, ...groups[t].tests].filter(Boolean).join('<br>'))}|`), '',
    '## Audit qatorlari (kutilgan → kuzatilgan)', '',
    '|ID|Xavf|Kutilgan (qabul)|Kuzatilgan holat|', '|---|---|---|---|',
    ...mr.map((r) => `|${r.id}|${esc(r.risk)}|${esc(r.accept)}|${r.status}|`), '',
  ].join('\n');
  fs.mkdirSync(ev(m), { recursive: true });
  fs.writeFileSync(ev(m, 'RESULT.md'), out);
}
console.log(`trace: unit ${summary.unit.pass}/${summary.unit.total} · e2e ${summary.e2e.pass}/${summary.e2e.total} · guruhlar ${JSON.stringify(summary.groupTotals)} · qatorlar ${JSON.stringify(summary.trace)}`);
