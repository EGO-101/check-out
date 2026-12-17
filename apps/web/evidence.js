// @ts-check
// @ts-ignore — served absolute path (exists in dist/, see tools/build.mjs); the module itself is type-checked from packages/
import { h } from '/packages/ui/dom.js';

/** Shows the test summary produced by `npm run trace` (copied into the build). */
export async function renderEvidence(main) {
  const page = h('div', { class: 'page' }, h('h1', { tabindex: '-1' }, 'Sinov dalillari'), h('p', null, 'Yuklanmoqda…'));
  main.replaceChildren(page);
  let data;
  try {
    const r = await fetch('/evidence-summary.json', { cache: 'no-store' });
    if (!r.ok) throw new Error(String(r.status));
    data = await r.json();
  } catch {
    page.replaceChildren(h('h1', null, 'Sinov dalillari'), h('p', { class: 'msg' }, 'Xulosa fayli topilmadi. “npm run trace” dan keyin build qiling.'));
    return;
  }
  const badge = (s) => h('span', { class: `badge ${String(s).toLowerCase().replace(/\s+/g, '')}` }, s);
  const key = ['T01', 'T04', 'T08', 'T10', 'T20', 'T21', 'T26', 'T28', 'T31', 'T42'];
  const row = (t) => h('tr', null, h('th', { scope: 'row' }, t.id), h('td', null, badge(t.status)), h('td', null, t.title), h('td', { class: 'wrap' }, t.evidence || '—'), h('td', null, t.note || ''));
  const table = (rows) => h('table', null, h('thead', null, h('tr', null, h('th', null, 'ID'), h('th', null, 'Holat'), h('th', null, 'Sinov'), h('th', null, 'Dalil'), h('th', null, 'Izoh'))), h('tbody', null, ...rows.map(row)));
  page.replaceChildren(
    h('h1', { tabindex: '-1' }, 'Sinov dalillari'),
    h('p', null, `Build ${data.build} · ${data.generatedAt} · birlik testlari: ${data.unit.pass}/${data.unit.total} o‘tdi · e2e: ${data.e2e.pass}/${data.e2e.total}`),
    h('p', { class: 'sim-banner' }, 'PASS — avtomatik test yoki qayd etilgan ijro bilan isbotlangan. BLOCKED / NOT RUN — bajarilmagan; muvaffaqiyat deb hisoblanmaydi.'),
    h('h2', null, 'Asosiy 10 ta sinov'), table(data.families.filter((/** @type {any} */ t) => key.includes(t.id))),
    h('h2', null, 'Barcha T01–T42'), table(data.families),
  );
}
