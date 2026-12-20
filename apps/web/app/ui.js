// @ts-check
/** UI primitives: icons, toasts, sheets, confirm, level chips, signal rows and the risk meter. */
import { h } from '../../../packages/ui/dom.js';
import { t, sigParams } from './i18n/index.js';

export { h };

const P = {
  home: 'M3 11l9-7 9 7v9a1 1 0 0 1-1 1h-5v-6H9v6H4a1 1 0 0 1-1-1z',
  scan: 'M3 7V4a1 1 0 0 1 1-1h3 M17 3h3a1 1 0 0 1 1 1v3 M21 17v3a1 1 0 0 1-1 1h-3 M7 21H4a1 1 0 0 1-1-1v-3 M7 12h10',
  history: 'M3 12a9 9 0 1 0 3-6.7L3 8 M3 3v5h5 M12 7v5l3 2',
  bell: 'M6 8a6 6 0 1 1 12 0c0 7 3 8 3 8H3s3-1 3-8 M10 20a2 2 0 0 0 4 0',
  user: 'M12 3a4 4 0 1 0 0 8 4 4 0 0 0 0-8z M4 21c1.2-4 4.2-6 8-6s6.8 2 8 6',
  card: 'M3 6h18a1 1 0 0 1 1 1v10a1 1 0 0 1-1 1H3a1 1 0 0 1-1-1V7a1 1 0 0 1 1-1z M2 10h20 M6 15h4',
  link: 'M10 14a4 4 0 0 0 5.7 0l3-3a4 4 0 0 0-5.7-5.7l-1 1 M14 10a4 4 0 0 0-5.7 0l-3 3a4 4 0 0 0 5.7 5.7l1-1',
  image: 'M4 4h16a1 1 0 0 1 1 1v14a1 1 0 0 1-1 1H4a1 1 0 0 1-1-1V5a1 1 0 0 1 1-1z M3 16l5-5 4 4 3-3 6 6 M15.5 8.5v.5',
  message: 'M4 4h16a1 1 0 0 1 1 1v11a1 1 0 0 1-1 1H9l-5 4v-4H4a1 1 0 0 1-1-1V5a1 1 0 0 1 1-1z M7 9h10 M7 13h6',
  seller: 'M4 9l1.5-5h13L20 9 M4 9v11h16V9 M4 9h16 M9 20v-6h6v6',
  phone: 'M7 2h10a1 1 0 0 1 1 1v18a1 1 0 0 1-1 1H7a1 1 0 0 1-1-1V3a1 1 0 0 1 1-1z M11 18h2',
  at: 'M12 8a4 4 0 1 0 0 8 4 4 0 0 0 0-8z M16 12v1.5a2.5 2.5 0 0 0 5 0V12a9 9 0 1 0-3.5 7.1',
  shield: 'M12 2l8 3v6c0 5-3.5 9-8 11-4.5-2-8-6-8-11V5z M8.5 12l2.5 2.5L16 9.5',
  alert: 'M12 3L2 21h20z M12 10v5 M12 18v.5',
  check: 'M4 12l5 5L20 6',
  x: 'M6 6l12 12 M18 6L6 18',
  info: 'M12 2a10 10 0 1 0 0 20 10 10 0 0 0 0-20z M12 11v6 M12 7v.5',
  question: 'M12 2a10 10 0 1 0 0 20 10 10 0 0 0 0-20z M9.5 9a2.5 2.5 0 1 1 3.5 2.3c-.7.3-1 .9-1 1.7v.5 M12 17v.5',
  back: 'M15 5l-7 7 7 7',
  chevron: 'M9 5l7 7-7 7',
  globe: 'M12 2a10 10 0 1 0 0 20 10 10 0 0 0 0-20z M2 12h20 M12 2c3 3 4 6.5 4 10s-1 7-4 10c-3-3-4-6.5-4-10s1-7 4-10z',
  palette: 'M12 3a9 9 0 1 0 0 18c1.2 0 2-.8 2-2 0-.6-.3-1-.6-1.4-.3-.4-.5-.8-.5-1.3 0-1 .9-1.8 2-1.8H17a4 4 0 0 0 4-4c0-4.2-4-7.5-9-7.5z M7.5 11.5v.1 M10 7.5v.1 M14.5 7.5v.1',
  lock: 'M6 11h12v10H6z M8 11V7a4 4 0 0 1 8 0v4',
  folder: 'M3 6a1 1 0 0 1 1-1h5l2 2h9a1 1 0 0 1 1 1v10a1 1 0 0 1-1 1H4a1 1 0 0 1-1-1z',
  flag: 'M5 21V4 M5 4h11l-2 4 2 4H5',
  play: 'M7 4l13 8-13 8z',
  chart: 'M4 20V10 M10 20V4 M16 20v-7 M22 20H2',
  trash: 'M4 7h16 M9 7V4h6v3 M6 7l1 13h10l1-13',
  download: 'M12 3v12 M7 10l5 5 5-5 M4 20h16',
  sparkle: 'M12 3l1.8 5.2L19 10l-5.2 1.8L12 17l-1.8-5.2L5 10l5.2-1.8z',
  copy: 'M8 8h12v12H8z M4 16V4h12',
  logout: 'M15 4h4a1 1 0 0 1 1 1v14a1 1 0 0 1-1 1h-4 M10 16l-4-4 4-4 M6 12h10',
  settings: 'M12 9a3 3 0 1 0 0 6 3 3 0 0 0 0-6z M19.4 15a1.7 1.7 0 0 0 .3 1.8l.1.1a2 2 0 1 1-2.8 2.8l-.1-.1a1.7 1.7 0 0 0-1.8-.3 1.7 1.7 0 0 0-1 1.5V21a2 2 0 1 1-4 0v-.1a1.7 1.7 0 0 0-1.1-1.5 1.7 1.7 0 0 0-1.8.3l-.1.1a2 2 0 1 1-2.8-2.8l.1-.1a1.7 1.7 0 0 0 .3-1.8 1.7 1.7 0 0 0-1.5-1H3a2 2 0 1 1 0-4h.1a1.7 1.7 0 0 0 1.5-1.1 1.7 1.7 0 0 0-.3-1.8l-.1-.1a2 2 0 1 1 2.8-2.8l.1.1a1.7 1.7 0 0 0 1.8.3H9a1.7 1.7 0 0 0 1-1.5V3a2 2 0 1 1 4 0v.1a1.7 1.7 0 0 0 1 1.5 1.7 1.7 0 0 0 1.8-.3l.1-.1a2 2 0 1 1 2.8 2.8l-.1.1a1.7 1.7 0 0 0-.3 1.8V9a1.7 1.7 0 0 0 1.5 1H21a2 2 0 1 1 0 4h-.1a1.7 1.7 0 0 0-1.5 1z',
  plus: 'M12 5v14 M5 12h14',
  expand: 'M4 9V4h5 M20 9V4h-5 M4 15v5h5 M20 15v5h-5',
  edit: 'M4 20h4L19 9l-4-4L4 16z M14 6l4 4',
  more: 'M5 10.5a1.5 1.5 0 1 0 0 3 1.5 1.5 0 0 0 0-3z M12 10.5a1.5 1.5 0 1 0 0 3 1.5 1.5 0 0 0 0-3z M19 10.5a1.5 1.5 0 1 0 0 3 1.5 1.5 0 0 0 0-3z',
  loader: 'M12 3a9 9 0 1 0 9 9',
};

/** @param {keyof typeof P | string} name @param {string} [cls] */
export function ico(name, cls = 'ico') {
  const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
  svg.setAttribute('viewBox', '0 0 24 24');
  svg.setAttribute('aria-hidden', 'true');
  svg.setAttribute('class', cls);
  const p = document.createElementNS(svg.namespaceURI, 'path');
  p.setAttribute('d', /** @type {any} */ (P)[name] || P.info);
  svg.append(p);
  return svg;
}

export const KIND_ICON = { link: 'link', card: 'card', phone: 'phone', username: 'at', message: 'message', screenshot: 'image', seller: 'seller', session: 'folder' };
export const LEVEL_ICON = { low: 'check', caution: 'alert', high: 'x', unknown: 'question' };

/** @param {string} level */
export function levelChip(level) {
  return h('span', { class: `chip lv lv-${level}` }, ico(/** @type {any} */ (LEVEL_ICON)[level] || 'question'), t(`level.${level}`));
}

/** Live-region announcement + visual toast. @param {string} msg */
export function toast(msg) {
  document.querySelector('.toast')?.remove();
  const el = h('div', { class: 'toast', role: 'status' }, msg);
  document.body.append(el);
  setTimeout(() => el.remove(), 3300);
}
/** @param {string} msg */
export function announce(msg) { const l = document.getElementById('live'); if (l) { l.textContent = ''; setTimeout(() => { l.textContent = msg; }, 30); } }

/**
 * Glass bottom sheet with focus trap and Escape. Returns a close function.
 * @param {string} title @param {Node} body @param {{onClose?:()=>void}} [opt]
 */
export function sheet(title, body, opt = {}) {
  const opener = /** @type {HTMLElement|null} */ (document.activeElement);
  const scrim = h('div', { class: 'scrim' });
  const panel = h('div', { class: 'sheet', role: 'dialog', 'aria-modal': 'true', 'aria-label': title },
    h('div', { class: 'sheet-grip', 'aria-hidden': 'true' }),
    h('div', { class: 'view-head' }, h('h2', null, title), h('button', { class: 'icon-btn', type: 'button', 'aria-label': t('common.close'), onclick: () => close() }, ico('x'))),
    body);
  const onKey = (/** @type {KeyboardEvent} */ e) => {
    if (e.key === 'Escape') { e.preventDefault(); close(); }
    if (e.key === 'Tab') {
      const f = [...panel.querySelectorAll('button, [href], input, textarea, select, [tabindex]:not([tabindex="-1"])')].filter((x) => !(/** @type {any} */ (x).disabled));
      if (!f.length) return;
      const first = /** @type {HTMLElement} */ (f[0]); const last = /** @type {HTMLElement} */ (f[f.length - 1]);
      if (e.shiftKey && document.activeElement === first) { e.preventDefault(); last.focus(); }
      else if (!e.shiftKey && document.activeElement === last) { e.preventDefault(); first.focus(); }
    }
  };
  function close() {
    document.removeEventListener('keydown', onKey);
    scrim.remove(); panel.remove();
    opt.onClose?.();
    opener?.focus?.();
  }
  scrim.addEventListener('click', close);
  document.addEventListener('keydown', onKey);
  document.body.append(scrim, panel);
  /** @type {HTMLElement|null} */ (panel.querySelector('input, textarea, select, button:not(.icon-btn)'))?.focus();
  return close;
}

/** @param {string} message @param {string} confirmLabel @returns {Promise<boolean>} */
export function confirm(message, confirmLabel) {
  return new Promise((resolve) => {
    let done = false;
    const finish = (/** @type {boolean} */ v) => { if (!done) { done = true; close(); resolve(v); } };
    const close = sheet(t('common.confirm'), h('div', { class: 'stack' },
      h('p', null, message),
      h('div', { class: 'row' },
        h('button', { class: 'btn btn-primary', type: 'button', onclick: () => finish(true) }, confirmLabel),
        h('button', { class: 'btn', type: 'button', onclick: () => finish(false) }, t('common.cancel')))), { onClose: () => { if (!done) { done = true; resolve(false); } } });
  });
}

/** One signal row. @param {any} s @param {number} i stagger index */
export function signalItem(s, i = 0) {
  const params = sigParams(s.params);
  // Stored rows (history, sessions) keep rule ids only: drop text that would need missing params.
  const title = t(`sig.${s.id}.t`, params).replace(/\s*[:(]?\s*\{\w+\}\)?/g, '');
  const detail = t(`sig.${s.id}.d`, params);
  return h('li', { class: `signal sev-${s.sev}`, 'data-i': String(i) },
    h('span', { class: 'dot', 'aria-hidden': 'true' }),
    h('strong', null, title),
    detail && !/\{\w+\}/.test(detail) ? h('p', null, detail) : null,
    s.quote ? h('q', { class: 'pii' }, s.quote) : null,
    h('span', { class: 'meta' }, h('span', null, t(`source.${s.source}`)), params.part ? h('span', null, '· ' + t(`kind.${params.part}`)) : null));
}

export const reducedMotion = () => matchMedia('(prefers-reduced-motion: reduce)').matches;
/** Ease-out cubic: fast start, gentle stop exactly at the target. @param {number} x */
const easeOut = (x) => 1 - (1 - x) ** 3;

/**
 * Circular indicator. While running, a scan line moves inside. `set` fills the ring and counts the number up
 * on the same frame clock and the same curve (550 ms): both start together and stop together on the real value.
 * It runs once per result (never on resize or re-render); reduced motion shows the final state at once.
 * @returns {{el:HTMLElement, set:(level:string, score:number)=>void}}
 */
export function meter() {
  const ns = 'http://www.w3.org/2000/svg';
  const svg = document.createElementNS(ns, 'svg');
  svg.setAttribute('viewBox', '0 0 36 36'); svg.setAttribute('aria-hidden', 'true');
  for (const cls of ['track', 'val']) {
    const c = document.createElementNS(ns, 'circle');
    c.setAttribute('cx', '18'); c.setAttribute('cy', '18'); c.setAttribute('r', '15.9155'); c.setAttribute('pathLength', '100'); c.setAttribute('class', cls);
    svg.append(c);
  }
  const value = h('span', { class: 'num' }, '…');
  const label = h('small', null, t('score.label'));
  const el = h('div', { class: 'meter lv', role: 'img', 'aria-label': t('score.label') }, svg, h('div', { class: 'meter-in' }, h('span', { class: 'scanline' }), value, label));
  let raf = 0;
  return {
    el,
    set(level, score) {
      el.classList.add('done', `lv-${level}`);
      el.style.setProperty('--lvc', `var(--lv-${level})`);
      el.setAttribute('aria-label', `${t('score.label')}: ${level === 'unknown' ? '—' : score}/100, ${t(`level.${level}`)}`);
      cancelAnimationFrame(raf);
      const target = level === 'unknown' ? 0 : Math.max(0, Math.min(100, Math.round(score)));
      const paint = (/** @type {number} */ v) => { el.style.setProperty('--p', String(v)); value.textContent = level === 'unknown' ? '—' : String(Math.round(v)); };
      if (reducedMotion() || target === 0) { paint(target); return; }
      const DUR = 550;
      let t0 = 0, last = 0;
      const step = (/** @type {number} */ now) => {
        if (!t0) t0 = last = now;
        // a long frame (heavy first paint) counts as a pause, so the fill never skips to the end
        if (now - last > 64) t0 += now - last - 16;
        last = now;
        const k = Math.min(1, (now - t0) / DUR);
        paint(k === 1 ? target : target * easeOut(k));
        if (k < 1) raf = requestAnimationFrame(step);
      };
      paint(0);
      // start after the result has been painted once (two frames), then ring and number move together
      raf = requestAnimationFrame(() => { raf = requestAnimationFrame(step); });
    },
  };
}

/**
 * Reveal the first few children one after another (`ms` apart, after `delay`); the rest are shown at once,
 * so nobody waits for an animation to read. Reduced motion is handled by CSS.
 * @param {HTMLElement} list @param {number} [ms] @param {{max?:number, delay?:number}} [o]
 */
export function stagger(list, ms = 50, o = {}) {
  const max = o.max ?? 5, delay = o.delay ?? 0;
  [...list.children].forEach((c, i) => {
    if (i >= max) return;
    const el = /** @type {HTMLElement} */ (c);
    el.classList.add('enter');
    el.style.animationDelay = `${delay + i * ms}ms`;
  });
}

/**
 * Loading state of a button: same size (label kept, invisible), spinner, no repeated clicks.
 * @param {HTMLButtonElement|null|undefined} btn @param {boolean} on
 */
export function setBusy(btn, on) {
  if (!btn) return;
  // aria-disabled, not disabled: a disabled button drops keyboard focus to <body>; the caller ignores repeats
  if (on) { btn.setAttribute('aria-busy', 'true'); btn.setAttribute('aria-disabled', 'true'); } else { btn.removeAttribute('aria-busy'); btn.removeAttribute('aria-disabled'); }
}

/** Download JSON without any network. @param {string} name @param {any} data */
export function downloadJson(name, data) {
  const url = URL.createObjectURL(new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' }));
  const a = h('a', { href: url, download: name });
  document.body.append(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

/** Haptic tick where supported. @param {number} [ms] */
export function haptic(ms = 12) { try { navigator.vibrate?.(ms); } catch { /* unsupported */ } }

/** Button that moves slightly toward the pointer (magnetic). @param {HTMLElement} el */
export function magnetic(el) {
  if (matchMedia('(prefers-reduced-motion: reduce)').matches || matchMedia('(pointer: coarse)').matches) return el;
  el.addEventListener('pointermove', (e) => {
    const r = el.getBoundingClientRect();
    el.style.transform = `translate(${((e.clientX - r.left) / r.width - .5) * 8}px, ${((e.clientY - r.top) / r.height - .5) * 8}px)`;
  });
  el.addEventListener('pointerleave', () => { el.style.transform = ''; });
  return el;
}
