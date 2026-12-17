import { createPanel } from '/packages/ui/panel.js';

const mode = location.hash.slice(1);
document.documentElement.dataset.accent = mode.startsWith('red') ? 'red' : 'blue';
const panel = createPanel(document.getElementById('panel'), {
  env: 'extension',
  assetBase: location.origin + '/vendor',
});
if (mode.endsWith('-scan')) {
  const status = document.getElementById('screen-status');
  status.hidden = false;
  status.textContent = 'Tasvir ochilmoqda…';
  try {
    const response = await fetch('/screen.jpg', { cache: 'no-store' });
    if (!response.ok) throw new Error('capture unavailable');
    await panel.takeImage(await response.blob());
    status.hidden = true;
  } catch {
    status.textContent = 'Tasvirni ochib bo‘lmadi. Qayta skanerlang yoki matnni kiriting.';
  }
}
