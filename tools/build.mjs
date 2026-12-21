// Build the demo or standalone checker from local assets.
import fs from 'node:fs';
import path from 'node:path';
import { createHash } from 'node:crypto';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const dist = path.join(root, 'dist');
const nm = path.join(root, 'node_modules');

const VENDOR = [
  ['osint/index.esm.min.js', 'tldts/dist/index.esm.min.js'],
  ['osint/index.esm.min.js.map', 'tldts/dist/index.esm.min.js.map'],
  ['osint/LICENSE', 'tldts/LICENSE'],
  ['jsqr/jsQR.js', 'jsqr/dist/jsQR.js'],
  ['jsqr/LICENSE', 'jsqr/LICENSE'],
  ['tesseract/tesseract.min.js', 'tesseract.js/dist/tesseract.min.js'],
  ['tesseract/worker.min.js', 'tesseract.js/dist/worker.min.js'],
  ['tesseract/LICENSE.md', 'tesseract.js/LICENSE.md'],
  ['tesseract-core/tesseract-core-lstm.wasm.js', 'tesseract.js-core/tesseract-core-lstm.wasm.js'],
  ['tesseract-core/tesseract-core-simd-lstm.wasm.js', 'tesseract.js-core/tesseract-core-simd-lstm.wasm.js'],
  ['tesseract-core/tesseract-core-relaxedsimd-lstm.wasm.js', 'tesseract.js-core/tesseract-core-relaxedsimd-lstm.wasm.js'],
  ['tesseract-core/LICENSE', 'tesseract.js-core/LICENSE'],
  ['lang/uzb.traineddata.gz', '@tesseract.js-data/uzb/4.0.0_best_int/uzb.traineddata.gz'],
  ['lang/uzb_cyrl.traineddata.gz', '@tesseract.js-data/uzb_cyrl/4.0.0_best_int/uzb_cyrl.traineddata.gz'],
];
const SHARED_PACKAGES = ['analysis', 'sources', 'ui', 'ocr', 'risk', 'ai-contract', 'receipt', 'apk'];

function rm(p) { fs.rmSync(p, { recursive: true, force: true }); }
/** @param {string} src @param {string} dst @param {(p:string)=>boolean} [filter] */
function copyDir(src, dst, filter = () => true) {
  fs.mkdirSync(dst, { recursive: true });
  for (const e of fs.readdirSync(src, { withFileTypes: true })) {
    const s = path.join(src, e.name), d = path.join(dst, e.name);
    if (!filter(s)) continue;
    if (e.isDirectory()) copyDir(s, d, filter); else fs.copyFileSync(s, d);
  }
}
function sha(file) { return createHash('sha256').update(fs.readFileSync(file)).digest('hex'); }
function walk(dir, out = []) {
  for (const e of fs.readdirSync(dir, { withFileTypes: true })) {
    const p = path.join(dir, e.name);
    if (e.isDirectory()) walk(p, out); else out.push(p);
  }
  return out;
}

// --- brand icons
/** Brand icon PNG rendered from packages/ui/brand-mark.svg by tools/brand-icons.mjs. @param {number|string} name */
function iconPng(name) {
  const f = path.join(root, 'packages', 'ui', 'icons', `${name}.png`);
  if (!fs.existsSync(f)) throw new Error(`Yetishmayotgan ikonka: packages/ui/icons/${name}.png. "node tools/brand-icons.mjs" bajaring.`);
  return fs.readFileSync(f);
}
const FAVICON = fs.readFileSync(path.join(root, 'packages', 'ui', 'brand-mark.svg'), 'utf8');

function requireAssets() {
  for (const [, from] of VENDOR) if (!fs.existsSync(path.join(nm, from))) throw new Error(`Yetishmayotgan lokal aktiv: node_modules/${from}. Avval "npm ci" bajaring.`);
}

/** @param {string} target */
function copySharedAssets(target) {
  const manifest = {};
  for (const pkg of SHARED_PACKAGES) copyDir(path.join(root, 'packages', pkg), path.join(target, 'packages', pkg));
  for (const [to, from] of VENDOR) {
    const dst = path.join(target, 'vendor', to);
    fs.mkdirSync(path.dirname(dst), { recursive: true });
    fs.copyFileSync(path.join(nm, from), dst);
    manifest[to] = { from: `node_modules/${from}`, sha256: sha(dst), bytes: fs.statSync(dst).size };
  }
  fs.writeFileSync(path.join(target, 'vendor', 'MANIFEST.json'), JSON.stringify(manifest, null, 2));
}

export function buildChecker() {
  requireAssets();
  const site = path.join(dist, 'checker');
  rm(site);
  copyDir(path.join(root, 'apps', 'checker'), site);
  copySharedAssets(site);
  fs.writeFileSync(path.join(site, 'favicon.svg'), FAVICON);
  fs.copyFileSync(path.join(root, 'THIRD_PARTY_NOTICES.md'), path.join(site, 'THIRD_PARTY_NOTICES.md'));
  console.log('CHECK-OUT tekshiruvchisi: dist/checker');
}

export function build({ quiet = false } = {}) {
  requireAssets();
  rm(path.join(dist, 'web')); rm(path.join(dist, 'extension'));
  const web = path.join(dist, 'web');
  const ext = path.join(dist, 'extension');
  copyDir(path.join(root, 'apps', 'web'), web);
  // Platform sources import shared packages with source-tree relative paths (so tsc checks them);
  // in the build the packages live at /packages, so those specifiers are rewritten to absolute ones.
  for (const f of walk(path.join(web, 'app'))) {
    if (!f.endsWith('.js')) continue;
    const t = fs.readFileSync(f, 'utf8');
    const r = t.replace(/(['"])(?:\.\.\/)+packages\//g, '$1/packages/');
    if (r !== t) fs.writeFileSync(f, r);
  }
  copyDir(path.join(root, 'apps', 'extension'), ext, (p) => !p.endsWith('.test.js'));
  for (const target of [web, ext]) copySharedAssets(target);
  fs.writeFileSync(path.join(web, 'favicon.svg'), FAVICON);
  fs.mkdirSync(path.join(web, 'icons'), { recursive: true });
  for (const s of [192, 512, 'maskable-512']) fs.writeFileSync(path.join(web, 'icons', `${s}.png`), iconPng(s));
  // PWA: precache the app shell (not the large OCR data — that is cached on first use).
  const shell = ['/', '/index.html', '/admin.html', '/favicon.svg', '/manifest.webmanifest', '/icons/192.png', '/icons/512.png', '/icons/maskable-512.png', '/vendor/tesseract/tesseract.min.js',
    ...walk(web).map((f) => '/' + path.relative(web, f).split(path.sep).join('/')).filter((u) => /^\/(app|assets)\//.test(u) || /^\/packages\/(risk|analysis|sources|ocr|ui|ai-contract)\/[^/]+\.(js|css|svg)$/.test(u))].sort();
  const swHash = createHash('sha256').update(shell.map((u) => u === '/' ? '' : sha(path.join(web, u))).join('|')).digest('hex').slice(0, 12);
  const swFile = path.join(web, 'sw.js');
  fs.writeFileSync(swFile, fs.readFileSync(swFile, 'utf8').replace("'__BUILD__'", JSON.stringify(swHash)).replace("'__PRECACHE__'", JSON.stringify(JSON.stringify([...new Set(shell)]))));
  fs.mkdirSync(path.join(ext, 'icons'), { recursive: true });
  for (const s of [16, 32, 48, 128]) fs.writeFileSync(path.join(ext, 'icons', `${s}.png`), iconPng(s));
  // Extension links: the public site in a release build. A local address only with an explicit
  // dev override (CHECKOUT_EXT_SITE=<dev URL>); a release build refuses localhost.
  const extSite = process.env.CHECKOUT_EXT_SITE || '';
  if (extSite) {
    if (!/^https?:\/\/[^\s'"]+$/.test(extSite)) throw new Error('CHECKOUT_EXT_SITE: http(s) manzil kerak');
    const cfg = path.join(ext, 'config.js');
    fs.writeFileSync(cfg, fs.readFileSync(cfg, 'utf8').replace(/export const SITE = '[^']*';/, `export const SITE = ${JSON.stringify(extSite.replace(/\/$/, ''))};`));
  }
  for (const f of walk(ext)) {
    if (!/\.(js|html|json|css)$/.test(f) || f.includes(`${path.sep}vendor${path.sep}`)) continue;
    if (!extSite && /https?:\/\/(?:127\.0\.0\.1|localhost|\[::1\])/i.test(fs.readFileSync(f, 'utf8'))) throw new Error(`Kengaytma relizida mahalliy manzil: ${path.relative(root, f)}`);
  }
  const summary = path.join(root, 'docs', 'evidence', 'summary.json');
  if (fs.existsSync(summary)) fs.copyFileSync(summary, path.join(web, 'evidence-summary.json'));

  // remote-code check: no http(s) script/import/worker URLs in our own files
  const files = [...walk(web), ...walk(ext)].sort();
  const own = files.filter((f) => /\.(js|html|json)$/.test(f) && !f.includes(`${path.sep}vendor${path.sep}`));
  for (const f of own) {
    const t = fs.readFileSync(f, 'utf8');
    if (/(?:src|href|import)\s*=?\s*\(?["']https?:\/\//i.test(t) || /importScripts\(["']https?:/.test(t)) throw new Error(`Masofaviy kod havolasi: ${path.relative(root, f)}`);
  }
  // build hash = sha256 over sorted (path, sha256) of every dist file (excluding BUILD.json)
  const h = createHash('sha256');
  for (const f of files) h.update(path.relative(dist, f).replace(/\\/g, '/') + '\0' + sha(f) + '\n');
  const build = h.digest('hex').slice(0, 16);
  const info = { build, files: files.length, bytes: files.reduce((a, f) => a + fs.statSync(f).size, 0), node: process.version };
  fs.writeFileSync(path.join(dist, 'BUILD.json'), JSON.stringify(info, null, 2));
  if (!quiet) console.log(`build ${build} · ${info.files} fayl · ${(info.bytes / 1048576).toFixed(1)} MiB → dist/web, dist/extension`);
  return info;
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  if (process.argv.includes('--checker')) buildChecker();
  else build();
}
