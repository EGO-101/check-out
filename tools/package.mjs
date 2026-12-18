// @ts-check
/**
 * Release package (M14, T42): release/CHECK-OUT-DEMO.zip from an ALLOWLIST only.
 * Never included: .data/, *.db, .env*, node_modules, tests, the audit dataset,
 * control keys, user PDFs, logs. After writing, the ZIP is extracted to a temp
 * path WITH SPACES and smoke-tested offline (loopback only): health, page,
 * session, offer, consents, simulated hold, three outcomes. Result →
 * docs/evidence/M14/package.json.
 */
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import zlib from 'node:zlib';
import { spawn, spawnSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const outDir = path.join(root, 'release');
const zipFile = path.join(outDir, 'CHECK-OUT-DEMO.zip');

// 0 ─ fresh build
const b = spawnSync(process.execPath, [path.join(root, 'tools', 'build.mjs')], { stdio: 'inherit' });
if (b.status !== 0) process.exit(1);

/** @type {[string, string][]} [source, zip path] */
const entries = [];
const add = (/** @type {string} */ src, /** @type {string} */ dst) => {
  const st = fs.statSync(src);
  if (st.isDirectory()) { for (const e of fs.readdirSync(src)) add(path.join(src, e), `${dst}/${e}`); return; }
  entries.push([src, dst]);
};
add(path.join(root, 'dist', 'web'), 'CHECK-OUT-DEMO/web');
add(path.join(root, 'dist', 'extension'), 'CHECK-OUT-DEMO/extension');
// The whole API (accounts, platform services, AI gateway, MFA) and every shared package it imports.
add(path.join(root, 'apps', 'api'), 'CHECK-OUT-DEMO/apps/api');
for (const pkg of fs.readdirSync(path.join(root, 'packages'))) add(path.join(root, 'packages', pkg), `CHECK-OUT-DEMO/packages/${pkg}`);
add(path.join(root, 'prompts'), 'CHECK-OUT-DEMO/prompts');
add(path.join(root, 'dist', 'BUILD.json'), 'CHECK-OUT-DEMO/BUILD.json');
for (const f of ['README.md', 'THIRD_PARTY_NOTICES.md', '.env.example']) if (fs.existsSync(path.join(root, f))) add(path.join(root, f), `CHECK-OUT-DEMO/${f}`);
for (const f of ['STATUS.md', 'TRACE.md', 'DECISIONS.md', 'privacy.md', 'pilot.md', 'architecture.md', 'openapi.json', 'costs.csv', 'qa.md', 'pitch.md', 'video.md', 'application.md']) {
  const p = path.join(root, 'docs', f);
  if (fs.existsSync(p)) add(p, `CHECK-OUT-DEMO/docs/${f}`);
}
const pkgJson = { name: 'checkout-demo', version: JSON.parse(fs.readFileSync(path.join(root, 'package.json'), 'utf8')).version, private: true, type: 'module', engines: { node: '>=22.13.0' }, scripts: { start: 'node apps/api/server.js --open' } };
const cmd = [
  '@echo off',
  'chcp 65001 >nul',
  'cd /d "%~dp0"',
  'where node >nul 2>nul || (echo Node.js 22.13 yoki yangirog‘i kerak: https://nodejs.org & pause & exit /b 1)',
  'node -e "const [a,b]=process.versions.node.split(\'.\').map(Number);process.exit(a>22||a===22&&b>=13?0:1)" || (echo Node.js 22.13+ kerak (node:sqlite). & pause & exit /b 1)',
  'echo CHECK-OUT demo ishga tushmoqda. Demo - haqiqiy pul ishlatilmaydi.',
  'node apps\\api\\server.js --open',
  'pause',
].join('\r\n');

// forbidden content guard
const FORBIDDEN = [/\.db$/i, /\.db-(wal|shm)$/i, /(^|\/)\.env(?!\.example)/, /node_modules\//, /SINOV-60/i, /nazorat/i, /\.pdf$/i, /\.log$/i, /(^|\/)\.data\//];
for (const [, dst] of entries) if (FORBIDDEN.some((re) => re.test(dst))) throw new Error(`Taqiqlangan fayl paketga tushdi: ${dst}`);

// ─ minimal ZIP writer (deflate, UTF-8 names)
/** @param {{name:string, data:Buffer}[]} files */
function zip(files) {
  const chunks = []; const central = []; let offset = 0;
  const dosTime = 0x6000, dosDate = ((2026 - 1980) << 9) | (12 << 5) | 16; // fixed timestamp → reproducible
  for (const f of files) {
    const name = Buffer.from(f.name, 'utf8');
    const comp = zlib.deflateRawSync(f.data, { level: 9 });
    const crc = zlib.crc32(f.data);
    const lh = Buffer.alloc(30);
    lh.writeUInt32LE(0x04034b50, 0); lh.writeUInt16LE(20, 4); lh.writeUInt16LE(0x0800, 6); lh.writeUInt16LE(8, 8);
    lh.writeUInt16LE(dosTime, 10); lh.writeUInt16LE(dosDate, 12); lh.writeUInt32LE(crc, 14);
    lh.writeUInt32LE(comp.length, 18); lh.writeUInt32LE(f.data.length, 22); lh.writeUInt16LE(name.length, 26); lh.writeUInt16LE(0, 28);
    chunks.push(lh, name, comp);
    const ch = Buffer.alloc(46);
    ch.writeUInt32LE(0x02014b50, 0); ch.writeUInt16LE(20, 4); ch.writeUInt16LE(20, 6); ch.writeUInt16LE(0x0800, 8); ch.writeUInt16LE(8, 10);
    ch.writeUInt16LE(dosTime, 12); ch.writeUInt16LE(dosDate, 14); ch.writeUInt32LE(crc, 16); ch.writeUInt32LE(comp.length, 20); ch.writeUInt32LE(f.data.length, 24);
    ch.writeUInt16LE(name.length, 28); ch.writeUInt32LE(offset, 42);
    central.push(ch, name);
    offset += 30 + name.length + comp.length;
  }
  const cd = Buffer.concat(central);
  const end = Buffer.alloc(22);
  end.writeUInt32LE(0x06054b50, 0); end.writeUInt16LE(files.length, 8); end.writeUInt16LE(files.length, 10);
  end.writeUInt32LE(cd.length, 12); end.writeUInt32LE(offset, 16);
  return Buffer.concat([...chunks, cd, end]);
}

const files = entries.map(([src, name]) => ({ name, data: fs.readFileSync(src) }));
files.push({ name: 'CHECK-OUT-DEMO/package.json', data: Buffer.from(JSON.stringify(pkgJson, null, 2)) });
files.push({ name: 'CHECK-OUT-DEMO/ISHGA-TUSHIRISH.cmd', data: Buffer.from(cmd) });
files.sort((a, b) => a.name.localeCompare(b.name));
fs.mkdirSync(outDir, { recursive: true });
const buf = zip(files);
fs.writeFileSync(zipFile, buf);
const zipSha = createHash('sha256').update(buf).digest('hex');
console.log(`ZIP: ${path.relative(root, zipFile)} · ${files.length} fayl · ${(buf.length / 1048576).toFixed(1)} MiB · sha256 ${zipSha.slice(0, 16)}…`);

// ─ smoke test: extract into a path with spaces, run with a fresh data dir, loopback only
const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'CHECK OUT smoke '));
const winTar = process.platform === 'win32' ? path.join(process.env.SystemRoot || 'C:\\Windows', 'System32', 'tar.exe') : 'tar';
// independent unzip: Windows bsdtar; elsewhere unzip (GNU tar cannot read ZIP)
const x = process.platform === 'win32'
  ? spawnSync(winTar, ['-xf', zipFile, '-C', tmp], { encoding: 'utf8' })
  : spawnSync('unzip', ['-q', zipFile, '-d', tmp], { encoding: 'utf8' });
if (x.status !== 0) throw new Error(`unzip: ${x.stderr || x.error}`);
const appDir = path.join(tmp, 'CHECK-OUT-DEMO');
const checks = [];
const check = (/** @type {string} */ name, /** @type {boolean} */ ok) => { checks.push({ name, ok }); if (!ok) console.error(`✖ ${name}`); };
check('extracted path has spaces', appDir.includes(' '));
check('no database or env in package', !files.some((f) => /\.db$|\/\.env$/.test(f.name)));
check('extension manifest present', fs.existsSync(path.join(appDir, 'extension', 'manifest.json')));
check('launcher present', fs.existsSync(path.join(appDir, 'ISHGA-TUSHIRISH.cmd')));

const port = 5300 + Math.floor(Math.random() * 400);
const child = spawn(process.execPath, ['apps/api/server.js', `--port=${port}`], { cwd: appDir, env: { ...process.env, PORT: String(port), HTTP_PROXY: '', HTTPS_PROXY: '' }, stdio: ['ignore', 'pipe', 'pipe'] });
let out = '';
child.stdout.on('data', (d) => { out += d; });
child.stderr.on('data', (d) => { out += d; });
const origin = await new Promise((resolve, reject) => {
  const t = setTimeout(() => reject(new Error(`server start timeout: ${out}`)), 15000);
  const iv = setInterval(() => { const m = out.match(/CHECK-OUT demo: (http:\/\/127\.0\.0\.1:\d+)\//); if (m) { clearTimeout(t); clearInterval(iv); resolve(m[1]); } }, 100);
});
try {
  let cookie = '', csrf = '';
  const call = async (/** @type {string} */ method, /** @type {string} */ p, /** @type {any} */ body) => {
    const r = await fetch(origin + p, { method, headers: { 'content-type': 'application/json', origin, ...(cookie ? { cookie } : {}), ...(csrf ? { 'x-csrf-token': csrf } : {}) }, body: body ? JSON.stringify(body) : undefined });
    const sc = r.headers.get('set-cookie'); if (sc) cookie = sc.split(';')[0];
    const j = await r.json(); if (j?.csrfToken) csrf = j.csrfToken; return { status: r.status, j };
  };
  check('health', (await call('GET', '/api/health')).j.ok === true);
  const page = await fetch(origin + '/');
  check('web page served from package', page.status === 200 && (await page.text()).includes('CHECK-OUT'));
  check('vendor OCR assets served', (await fetch(origin + '/vendor/tesseract/tesseract.min.js')).status === 200);
  await call('POST', '/api/demo/session', {});
  const outcomes = {};
  for (const [label, steps] of /** @type {[string, string[]][]} */ ([
    ['released', ['tg:transfer_to_buyer', 'clock:+10m', 'clock:+5m']],
    ['refunded', ['clock:+5m', 'clock:+5m', 'clock:+1m', 'clock:+5m']],
    ['disputed', ['tg:transfer_to_buyer', '!dispute', 'clock:+10m', 'clock:+10m']],
  ])) {
    await call('POST', '/api/demo/reset', {});
    await call('POST', '/api/demo/role', { role: 'seller' });
    let d = (await call('POST', '/api/deals', { channelKey: 'checkout_demo_sample', amount: '450 000' })).j;
    d = (await call('POST', `/api/deals/${d.id}/accept`, { termsHash: d.termsHash, expectedVersion: d.version })).j;
    await call('POST', '/api/demo/role', { role: 'buyer' });
    d = (await call('POST', `/api/deals/${d.id}/accept`, { termsHash: d.termsHash, expectedVersion: d.version })).j;
    for (const s of steps) {
      if (s === '!dispute') await call('POST', `/api/deals/${d.id}/disputes`, { reasonCode: 'wrong_channel' });
      else await call('POST', `/api/demo/scenarios/${s}`, {});
    }
    const v = (await call('GET', `/api/deals/${d.id}`)).j;
    outcomes[label] = { state: v.state, effects: v.partnerEffects };
    check(`outcome ${label}`, v.state === label);
  }
  check('reset works', (await call('POST', '/api/demo/reset', {})).status === 200);
  check('released: one release', outcomes.released.effects.release === 1 && outcomes.released.effects.refund === 0);
  check('refunded: one refund', outcomes.refunded.effects.refund === 1 && outcomes.refunded.effects.release === 0);
  check('disputed: no money moved', outcomes.disputed.effects.release === 0 && outcomes.disputed.effects.refund === 0);
  const result = { ok: checks.every((c) => c.ok), generatedAt: new Date().toISOString(), zip: path.relative(root, zipFile).replace(/\\/g, '/'), files: files.length, bytes: buf.length, sha256: zipSha, extractedTo: '«temp»/CHECK OUT smoke …/CHECK-OUT-DEMO (bo‘sh joyli yo‘l)', node: process.version, checks, outcomes, note: 'Internetsiz: server faqat 127.0.0.1 da tinglaydi, tashqi so‘rov yo‘q. Toza Chrome profili va akkauntsizlik bu smoke’da emas, e2e va qo‘lda tekshiriladi.' };
  fs.mkdirSync(path.join(root, 'docs', 'evidence', 'M14'), { recursive: true });
  fs.writeFileSync(path.join(root, 'docs', 'evidence', 'M14', 'package.json'), JSON.stringify(result, null, 2));
  console.log(`smoke: ${checks.filter((c) => c.ok).length}/${checks.length} ✓`);
  if (!result.ok) process.exitCode = 1;
} finally {
  child.kill();
  await new Promise((r) => setTimeout(r, 300));
  fs.rmSync(tmp, { recursive: true, force: true });
}
