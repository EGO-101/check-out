// MVP-027: accessibility — WCAG AA contrast of every theme, screen-reader structure of the main screens,
// language attribute, keyboard-only check. No external tools: checks run in the page on the real build.
import { test, expect } from '@playwright/test';
import fs from 'node:fs';
import path from 'node:path';

const out = path.resolve('CHECK-OUT-Progress/evidence/MVP-027');
fs.mkdirSync(out, { recursive: true });

test('[MVP-027] contrast: text tokens and accent buttons meet WCAG AA in 3 palettes × day/night', async ({ page }) => {
  await page.goto('/');
  const rows = await page.evaluate(() => {
    const cv = document.createElement('canvas'); cv.width = cv.height = 1; const g = /** @type {CanvasRenderingContext2D} */ (cv.getContext('2d', { willReadFrequently: true }));
    /** resolve any CSS colour (incl. color-mix) to sRGB through the canvas, composited on white for alpha */
    const rgb = (/** @type {string} */ css, /** @type {number[]} */ under = [255, 255, 255]) => {
      g.clearRect(0, 0, 1, 1); g.fillStyle = `rgb(${under.join(' ')})`; g.fillRect(0, 0, 1, 1); g.fillStyle = css; g.fillRect(0, 0, 1, 1);
      return [...g.getImageData(0, 0, 1, 1).data.slice(0, 3)];
    };
    const lum = (/** @type {number[]} */ c) => { const [r, gg, b] = c.map((v) => { v /= 255; return v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4; }); return 0.2126 * r + 0.7152 * gg + 0.0722 * b; };
    const ratio = (/** @type {number[]} */ a, /** @type {number[]} */ b) => { const [x, y] = [lum(a), lum(b)].sort((p, q) => q - p); return +((x + 0.05) / (y + 0.05)).toFixed(2); };
    const probe = document.createElement('div'); document.body.append(probe);
    const tok = (/** @type {string} */ v) => { probe.style.color = `var(${v})`; return getComputedStyle(probe).color; };
    const res = [];
    const root = document.documentElement;
    for (const palette of ['ruby', 'emerald', 'cyber']) for (const theme of ['dark', 'light']) {
      root.dataset.palette = palette; root.dataset.theme = theme;
      const bg = rgb(tok('--bg'));
      const accent = rgb(tok('--accent'), bg);
      res.push({ palette, theme,
        text: ratio(rgb(tok('--text'), bg), bg), text2: ratio(rgb(tok('--text-2'), bg), bg), text3: ratio(rgb(tok('--text-3'), bg), bg),
        accentInk: ratio(rgb(tok('--accent-ink'), accent), accent) });
    }
    probe.remove();
    return res;
  });
  fs.writeFileSync(path.join(out, 'contrast.json'), JSON.stringify({ standard: 'WCAG 2.1 AA: 4.5:1 normal text', rows }, null, 2));
  const fails = [];
  for (const r of rows) for (const k of ['text', 'text2', 'text3', 'accentInk']) if (r[k] < 4.5) fails.push(`${r.palette}/${r.theme} ${k} ${r[k]}`);
  expect(fails).toEqual([]);
});

/** In-page audit: names of interactive elements, labels, images, headings, landmarks, live regions. */
const audit = () => {
  const vis = (/** @type {Element} */ e) => { const s = getComputedStyle(e); const r = e.getBoundingClientRect(); return s.visibility !== 'hidden' && s.display !== 'none' && (r.width > 0 || r.height > 0); };
  const name = (/** @type {HTMLElement} */ e) => {
    if (e.getAttribute('aria-label')?.trim()) return e.getAttribute('aria-label');
    const lb = e.getAttribute('aria-labelledby'); if (lb) return lb.split(/\s+/).map((id) => document.getElementById(id)?.textContent || '').join(' ').trim();
    if (e.id) { const l = document.querySelector(`label[for="${CSS.escape(e.id)}"]`); if (l?.textContent?.trim()) return l.textContent; }
    const wrap = e.closest('label'); if (wrap?.textContent?.trim()) return wrap.textContent;
    if (e.title?.trim()) return e.title;
    if (/^(button|a|summary)$/i.test(e.tagName) || e.getAttribute('role') === 'button' || e.getAttribute('role') === 'tab') {
      const t = (e.innerText || e.textContent || '').trim(); if (t) return t;
      const img = e.querySelector('img[alt]'); if (img?.getAttribute('alt')?.trim()) return img.getAttribute('alt');
    }
    if (e.getAttribute('placeholder') && /^(input|textarea)$/i.test(e.tagName)) return '';
    return '';
  };
  const issues = [];
  for (const e of /** @type {NodeListOf<HTMLElement>} */ (document.querySelectorAll('button, a[href], input:not([type=hidden]), select, textarea, [role=button], [role=switch], [role=tab]'))) {
    if (!vis(e) && !(e.classList.contains('sr-only') || e.classList.contains('skip'))) continue;
    if (e.matches('input[type=file]')) { if (!e.id || !document.querySelector(`label[for="${CSS.escape(e.id)}"]`)) issues.push(`file input without label`); continue; }
    if (!String(name(e) || '').trim()) issues.push(`no name: <${e.tagName.toLowerCase()}${e.id ? '#' + e.id : ''} class="${e.className}">`);
  }
  for (const i of document.querySelectorAll('img')) if (vis(i) && !i.hasAttribute('alt')) issues.push(`img without alt: ${String(i.getAttribute('src')).slice(0, 40)}`);
  const h1 = [...document.querySelectorAll('h1')].filter(vis).length;
  if (h1 !== 1) issues.push(`h1 count ${h1}`);
  if (!document.querySelector('main, [role=main]')) issues.push('no main landmark');
  const ids = new Map(); for (const e of document.querySelectorAll('[id]')) ids.set(e.id, (ids.get(e.id) || 0) + 1);
  for (const [id, n] of ids) if (n > 1) issues.push(`duplicate id ${id}`);
  return { lang: document.documentElement.lang, issues };
};

const ROUTES = ['#/', '#/scan/message', '#/scan/card', '#/scan/screenshot', '#/scan/seller', '#/history', '#/sessions', '#/alerts', '#/profile', '#/profile/privacy', '#/report', '#/auth/signin', '#/auth/signup', '#/tools', '#/pay'];

test('[MVP-027][T37] screen-reader structure: every control has a name, one h1, main landmark, unique ids — uz/ru/en', async ({ page }) => {
  test.setTimeout(120_000);
  const report = {};
  for (const lang of ['uz', 'ru', 'en']) {
    await page.goto('/');
    await page.evaluate((l) => { const k = 'checkout.prefs.v2'; const p = JSON.parse(localStorage.getItem(k) || '{}'); localStorage.setItem(k, JSON.stringify({ ...p, lang: l })); }, lang);
    await page.reload(); // prefs are read at start-up; a hash change alone does not reload
    for (const r of ROUTES) {
      await page.goto('/' + r); await page.waitForTimeout(250);
      const a = await page.evaluate(audit);
      report[`${lang} ${r}`] = a;
    }
  }
  fs.writeFileSync(path.join(out, 'structure.json'), JSON.stringify(report, null, 2));
  const bad = Object.entries(report).filter(([, a]) => a.issues.length).map(([k, a]) => `${k}: ${a.issues.join('; ')}`);
  expect(bad).toEqual([]);
  const langs = Object.entries(report).map(([k, a]) => [k.split(' ')[0], a.lang]).filter(([want, got]) => !String(got).startsWith(want)); // uz → uz-Latn (BCP 47)
  expect(langs, 'html[lang] follows the selected language').toEqual([]);
});

test('[MVP-027][T37] keyboard only: message check from typing to a spoken verdict; focus is always visible', async ({ page }) => {
  await page.goto('/#/scan/message');
  const ta = page.getByLabel('Sotuvchi xabari');
  await ta.focus();
  await page.keyboard.type('Hozir 100% oldindan to‘lang, kartaga tashlang, 5 daqiqa qoldi');
  // UI-2 order: field → Clear (inside the field) → Attach screenshot → Check; every stop shows a focus ring
  const seen = [];
  for (let i = 0; i < 3; i++) {
    await page.keyboard.press('Tab');
    const focused = await page.evaluate(() => { const e = /** @type {HTMLElement} */ (document.activeElement); const s = getComputedStyle(e); return { tag: e.tagName, name: e.getAttribute('aria-label') || e.innerText.trim(), outline: s.outlineStyle !== 'none' && parseFloat(s.outlineWidth) > 0, shadow: s.boxShadow !== 'none' }; });
    expect(focused.tag).toBe('BUTTON');
    expect(focused.outline || focused.shadow, `focus ring visible on ${focused.name}`).toBe(true);
    seen.push(focused.name);
  }
  expect(seen).toEqual(['Kiritilgan matnni tozalash', 'Skrinshot biriktirish', 'Tekshirish']);
  await page.keyboard.press('Enter');
  await expect(page.locator('.verdict h2')).toBeVisible();
  const live = await page.locator('[aria-live]').evaluateAll((els) => els.map((e) => e.textContent || '').join(' '));
  expect(live, 'verdict reaches a live region').toMatch(/Pulni|Ehtiyot|Yuqori|xavf/i);
  await page.setViewportSize({ width: 640, height: 900 });
  await page.evaluate(() => { document.documentElement.style.zoom = '2'; });
  await expect(page.locator('.verdict h2')).toBeVisible();
  const overflow = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
  expect(overflow, 'no horizontal scroll at 200%').toBeLessThanOrEqual(2);
});
