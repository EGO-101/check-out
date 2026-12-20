// Renders the brand mark (packages/ui/brand-mark.svg) into the PNG icons the build ships:
// PWA 192/512 + maskable 512 (logo inside the 80 % safe zone), extension 16/32/48/128 (Android reuses 128).
// Uses the installed Google Chrome through Playwright; run after changing the SVG: node tools/brand-icons.mjs
import { chromium } from '@playwright/test';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const svg = fs.readFileSync(path.join(root, 'packages', 'ui', 'brand-mark.svg'), 'utf8');
const outDir = path.join(root, 'packages', 'ui', 'icons');
fs.mkdirSync(outDir, { recursive: true });
// maskable: full-bleed white square, logo scaled to fit the central safe circle
const maskable = svg.replace('rx="88"', 'rx="0"').replace('translate(-27 -45)', 'translate(200 200) scale(.72) translate(-227 -245)');
const jobs = [[16, svg], [32, svg], [48, svg], [128, svg], [192, svg], [512, svg], ['maskable-512', maskable]];
const b = await chromium.launch({ channel: 'chrome' });
const p = await b.newPage({ deviceScaleFactor: 1 });
for (const [name, src] of jobs) {
  const size = typeof name === 'number' ? name : 512;
  await p.setViewportSize({ width: size, height: size });
  await p.setContent(`<style>html,body{margin:0;background:transparent}svg{display:block;width:${size}px;height:${size}px}</style>${src}`);
  await p.screenshot({ path: path.join(outDir, `${name}.png`), omitBackground: true });
}
await b.close();
console.log('brand icons →', path.relative(root, outDir), jobs.map(([n]) => n).join(', '));

// Windows .ico for the desktop client (PNG-compressed entries, Vista+): 16, 32, 48, 128.
const icoSizes = [16, 32, 48, 128];
const pngs = icoSizes.map((s) => fs.readFileSync(path.join(outDir, `${s}.png`)));
const head = Buffer.alloc(6 + 16 * pngs.length);
head.writeUInt16LE(0, 0); head.writeUInt16LE(1, 2); head.writeUInt16LE(pngs.length, 4);
let offset = head.length;
pngs.forEach((png, i) => {
  const e = 6 + 16 * i, s = icoSizes[i];
  head.writeUInt8(s >= 256 ? 0 : s, e); head.writeUInt8(s >= 256 ? 0 : s, e + 1);
  head.writeUInt16LE(1, e + 4); head.writeUInt16LE(32, e + 6);
  head.writeUInt32LE(png.length, e + 8); head.writeUInt32LE(offset, e + 12);
  offset += png.length;
});
fs.writeFileSync(path.join(outDir, 'checkout.ico'), Buffer.concat([head, ...pngs]));
console.log('windows icon →', path.relative(root, path.join(outDir, 'checkout.ico')));
