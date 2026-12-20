// MVP-029 load test: a real server on a temp data dir, N virtual users for D seconds over a realistic request mix
// (health, config, static app, link/phone/username/seller scans, reputation). Synthetic inputs only; no external calls.
// Usage: node tools/load.mjs [--vus=40] [--seconds=20] [--out=CHECK-OUT-Progress/evidence/MVP-029]
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { startServer } from '../apps/api/server.js';

const arg = (/** @type {string} */ k, /** @type {number|string} */ d) => { const a = process.argv.find((x) => x.startsWith(`--${k}=`)); return a ? a.split('=')[1] : d; };
const VUS = Number(arg('vus', 40)); const SECONDS = Number(arg('seconds', 20));
const out = path.resolve(String(arg('out', 'CHECK-OUT-Progress/evidence/MVP-029')));
// spec targets: local text/URL p95 ≤ 2 s; error rate kept under 1 %
const TARGET = { p95Ms: 2000, errorRate: 0.01 };

const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'checkout-load-'));
const big = { limit: 1e9, windowMs: 60_000 };
const srv = await startServer({ port: 0, dataDir: dir, quiet: true, rateLimit: big, scanRateLimit: big, authRateLimit: big, observability: { manual: true } });

let seq = 0;
/** @type {[string, number, () => [string, string, any?]][]} name, weight, request */
const MIX = [
  ['GET /api/health', 10, () => ['GET', '/api/health']],
  ['GET /api/config', 10, () => ['GET', '/api/config']],
  ['GET / (app)', 10, () => ['GET', '/']],
  ['POST /api/scan link', 25, () => ['POST', '/api/scan', { kind: 'link', input: `https://shop-${seq++ % 500}.example.uz/pay?x=${seq}` }]],
  ['POST /api/scan phone', 15, () => ['POST', '/api/scan', { kind: 'phone', input: `+99890${String(1000000 + (seq++ % 9000000)).slice(0, 7)}` }]],
  ['POST /api/scan username', 15, () => ['POST', '/api/scan', { kind: 'username', input: `@seller_${seq++ % 800}` }]],
  ['POST /api/scan seller', 10, () => ['POST', '/api/scan', { kind: 'seller', input: { name: 'Test', username: `@s${seq++ % 300}`, phone: '+998901112233', link: 'https://t.me/demo_shop', card: null } }]],
  ['POST /api/reputation', 5, () => ['POST', '/api/reputation', { items: [{ kind: 'domain', value: `demo-${seq++ % 50}.example.uz` }] }]],
];
const total = MIX.reduce((a, m) => a + m[1], 0);
const pick = () => { let r = Math.random() * total; for (const m of MIX) { r -= m[1]; if (r <= 0) return m; } return MIX[0]; };

/** @type {Map<string, {n:number, err:number, lat:number[], codes:Record<string, number>}>} */ const stats = new Map();
const rec = (/** @type {string} */ k, /** @type {number} */ ms, /** @type {number} */ code) => {
  const s = stats.get(k) || { n: 0, err: 0, lat: [], codes: {} }; s.n++; s.lat.push(ms); s.codes[code] = (s.codes[code] || 0) + 1;
  if (code === 0 || code >= 500) s.err++; stats.set(k, s);
};
const pct = (/** @type {number[]} */ a, /** @type {number} */ p) => { if (!a.length) return 0; const s = [...a].sort((x, y) => x - y); return s[Math.min(s.length - 1, Math.ceil((p / 100) * s.length) - 1)]; };

const rssStart = process.memoryUsage().rss; let rssPeak = rssStart;
const memTimer = setInterval(() => { rssPeak = Math.max(rssPeak, process.memoryUsage().rss); }, 250);
const end = Date.now() + SECONDS * 1000;
const t0 = Date.now();
async function vu() {
  while (Date.now() < end) {
    const [name, , mk] = pick(); const [method, p, body] = mk();
    const s = performance.now(); let code = 0;
    try {
      const r = await fetch(srv.origin + p, { method, headers: { 'content-type': 'application/json', origin: srv.origin }, body: body ? JSON.stringify(body) : undefined });
      await r.arrayBuffer(); code = r.status;
    } catch { code = 0; }
    rec(name, performance.now() - s, code);
  }
}
await Promise.all(Array.from({ length: VUS }, vu));
const elapsed = (Date.now() - t0) / 1000;
clearInterval(memTimer);
const health = await (await fetch(srv.origin + '/api/health')).json();
await srv.close();
fs.rmSync(dir, { recursive: true, force: true });

const all = [...stats.values()].flatMap((s) => s.lat);
const n = [...stats.values()].reduce((a, s) => a + s.n, 0);
const err = [...stats.values()].reduce((a, s) => a + s.err, 0);
const result = {
  date: new Date().toISOString(), env: `${os.type()} ${os.release()}, Node ${process.version}, ${os.cpus().length} CPU`,
  vus: VUS, seconds: +elapsed.toFixed(1), requests: n, rps: +(n / elapsed).toFixed(1), errorRate: +(err / n).toFixed(4),
  p50: +pct(all, 50).toFixed(1), p95: +pct(all, 95).toFixed(1), p99: +pct(all, 99).toFixed(1),
  rssMiB: { start: Math.round(rssStart / 2 ** 20), peak: Math.round(rssPeak / 2 ** 20) },
  serverHealthyAfter: health.ok === true, target: TARGET,
  routes: [...stats].map(([k, s]) => ({ route: k, n: s.n, errors: s.err, p95: +pct(s.lat, 95).toFixed(1), codes: s.codes })),
};
result.pass = result.errorRate <= TARGET.errorRate && result.p95 <= TARGET.p95Ms && result.serverHealthyAfter;
fs.mkdirSync(out, { recursive: true });
fs.writeFileSync(path.join(out, 'load.json'), JSON.stringify(result, null, 2));
console.log(`load ${result.pass ? 'PASS' : 'FAIL'}: ${n} so‘rov / ${result.seconds}s (${result.rps} rps, ${VUS} VU) · xato ${(result.errorRate * 100).toFixed(2)}% · p50 ${result.p50} · p95 ${result.p95} · p99 ${result.p99} ms · RSS ${result.rssMiB.start}→${result.rssMiB.peak} MiB`);
for (const r of result.routes) console.log(`  ${r.route.padEnd(26)} ${String(r.n).padStart(6)}  p95 ${String(r.p95).padStart(7)} ms  ${JSON.stringify(r.codes)}`);
process.exit(result.pass ? 0 : 1);
