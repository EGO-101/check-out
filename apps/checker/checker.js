// @ts-check
// @ts-ignore — build copies the type-checked shared package into the site.
import { createPanel } from './packages/ui/panel.js';
// @ts-ignore — the shared UI package is copied into the build.
import { icon } from './packages/ui/dom.js';

const root = /** @type {HTMLElement} */ (document.getElementById('checker'));
const panel = createPanel(root, { env: 'checker', assetBase: new URL('./vendor', import.meta.url).href });
const quick = /** @type {HTMLDetailsElement} */ (document.getElementById('quick-tools'));
const summary = /** @type {HTMLElement} */ (quick.querySelector('summary'));
const sample = /** @type {HTMLElement} */ (document.getElementById('sample'));
for (const slot of document.querySelectorAll('[data-icon]')) {
  slot.append(icon(slot.getAttribute('data-icon') || 'info'));
}

quick.addEventListener('keydown', (event) => {
  if (event.key !== 'Escape' || !quick.open) return;
  event.preventDefault();
  quick.open = false;
  summary.focus();
});
document.addEventListener('click', (event) => {
  if (quick.open && event.target instanceof Node && !quick.contains(event.target)) quick.open = false;
});
document.getElementById('quick-image')?.addEventListener('click', () => {
  quick.open = false;
  summary.focus();
  panel.chooseImage();
});
document.getElementById('quick-panel')?.addEventListener('click', () => {
  quick.open = false;
  const target = /** @type {HTMLElement|null} */ (root.querySelector('#msg') || root.querySelector('.panel-body h2'));
  if (target) {
    if (target.tagName === 'H2') target.tabIndex = -1;
    target.focus();
  }
});
document.getElementById('run-sample')?.addEventListener('click', () => {
  const text = 'Avval pul, keyin admin beramiz.';
  panel.setText(text);
  panel.analyseText(text);
});
sample.hidden = false;
quick.hidden = false;
