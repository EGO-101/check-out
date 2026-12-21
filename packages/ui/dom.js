// @ts-check
/** Tiny DOM helper. Text is always set via textContent (no innerHTML with data). */
/**
 * @param {string} tag
 * @param {Record<string, any>|null} [attrs]
 * @param {...(Node|string|null|undefined|false|(Node|string|null|undefined|false)[])} kids
 * @returns {HTMLElement}
 */
export function h(tag, attrs, ...kids) {
  const el = document.createElement(tag);
  for (const [k, v] of Object.entries(attrs || {})) {
    if (v === undefined || v === null || v === false) continue;
    if (k === 'class') el.className = v;
    else if (k.startsWith('on') && typeof v === 'function') el.addEventListener(k.slice(2), v);
    else if (k === 'text') el.textContent = v;
    else if (v === true) el.setAttribute(k, '');
    else el.setAttribute(k, String(v));
  }
  for (const kid of kids.flat()) {
    if (kid === null || kid === undefined || kid === false) continue;
    el.append(typeof kid === 'string' ? document.createTextNode(kid) : kid);
  }
  return el;
}

/** Inline SVG icon (decorative; meaning is always also given as text). */
export function icon(name) {
  const paths = {
    stop: 'M7 2h10l5 5v10l-5 5H7l-5-5V7z M8 8l8 8 M16 8l-8 8',
    info: 'M12 2a10 10 0 1 0 0 20 10 10 0 0 0 0-20z M12 11v6 M12 7v.5',
    ask: 'M12 2a10 10 0 1 0 0 20 10 10 0 0 0 0-20z M9.5 9a2.5 2.5 0 1 1 3.5 2.3c-.7.3-1 .9-1 1.7v.5 M12 17v.5',
    warn: 'M12 3 2 21h20z M12 10v5 M12 18v.5',
    error: 'M12 2a10 10 0 1 0 0 20 10 10 0 0 0 0-20z M12 7v6 M12 16v.5',
    check: 'M4 12l5 5L20 6',
    link: 'M10 14a4 4 0 0 0 5.7 0l3-3a4 4 0 0 0-5.7-5.7l-1 1 M14 10a4 4 0 0 0-5.7 0l-3 3a4 4 0 0 0 5.7 5.7l1-1',
    open: 'M11 5H5v14h14v-6 M14 4h6v6 M20 4l-9 9',
    scan: 'M3 7V3h4 M17 3h4v4 M21 17v4h-4 M7 21H3v-4 M7 12h10',
    image: 'M3 4h18v16H3z M3 16l5-5 4 4 3-3 6 6 M15.5 8.5v.5',
    copy: 'M8 8h12v12H8z M4 16V4h12',
    back: 'M15 5l-7 7 7 7',
    clock: 'M12 2a10 10 0 1 0 0 20 10 10 0 0 0 0-20z M12 6v6l4 2',
    shield: 'M12 2l8 3v6c0 5-3.5 9-8 11-4.5-2-8-6-8-11V5z',
    sun: 'M12 7a5 5 0 1 0 0 10 5 5 0 0 0 0-10z M12 1v2 M12 21v2 M4.2 4.2l1.4 1.4 M18.4 18.4l1.4 1.4 M1 12h2 M21 12h2 M4.2 19.8l1.4-1.4 M18.4 5.6l1.4-1.4',
    moon: 'M21 12.8A9 9 0 1 1 11.2 3a7 7 0 0 0 9.8 9.8z',
    auto: 'M12 2a10 10 0 1 0 0 20z',
    more: 'M5 12h.01 M12 12h.01 M19 12h.01',
    close: 'M6 6l12 12 M18 6L6 18',
  };
  const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
  svg.setAttribute('viewBox', '0 0 24 24');
  svg.setAttribute('aria-hidden', 'true');
  svg.setAttribute('class', `icon icon-${name}`);
  const p = document.createElementNS('http://www.w3.org/2000/svg', 'path');
  p.setAttribute('d', paths[/** @type {'info'} */ (name)] || paths.info);
  svg.append(p);
  return svg;
}

/** Format an ISO UTC time for display in Asia/Tashkent. */
export function tashkent(iso, withDate = false) {
  const d = new Date(iso);
  return new Intl.DateTimeFormat('uz-Latn-UZ', {
    timeZone: 'Asia/Tashkent', hour: '2-digit', minute: '2-digit', second: '2-digit',
    ...(withDate ? { day: '2-digit', month: '2-digit', year: 'numeric' } : {}),
  }).format(d);
}

/** Money: integer minor units → "450 000 so‘m" (no floats). */
export function money(minor) {
  const major = Math.trunc(minor / 100);
  const rest = minor % 100;
  return `${String(major).replace(/\B(?=(\d{3})+(?!\d))/g, ' ')}${rest ? ',' + String(rest).padStart(2, '0') : ''} so‘m`;
}

/** Make a dialog with focus trap; restores focus to opener on close (M01.04, M12.04). */
export function openDialog(title, body, opener) {
  const close = () => { dlg.close(); dlg.remove(); (opener instanceof HTMLElement ? opener : null)?.focus(); };
  const dlg = /** @type {HTMLDialogElement} */ (h('dialog', { class: 'dialog', 'aria-label': title },
    h('div', { class: 'dialog-head' }, h('h2', { text: title }), h('button', { class: 'btn btn-ghost', type: 'button', onclick: close, 'aria-label': 'Yopish' }, '✕')),
    body));
  dlg.addEventListener('cancel', (e) => { e.preventDefault(); close(); });
  document.body.append(dlg);
  dlg.showModal();
  /** @type {HTMLElement|null} */ (dlg.querySelector('button, [href], input, textarea, select'))?.focus();
  return { dlg, close };
}
