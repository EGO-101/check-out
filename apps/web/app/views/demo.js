// @ts-check
/**
 * Demo Mode: three synthetic purchases. Each step runs the real engine (and real OCR for the
 * screenshot step); nothing is pre-scored. Every saved row is flagged demo and lives in its own session.
 */
import * as api from '../api.js';
import { t } from '../i18n/index.js';
import { h, ico } from '../ui.js';
import { renderReveal } from './result.js';
import { DEMO_CARDS } from './demo-data.js';

/** @typedef {{kind:string, input:any, shot?:string}} Step */
/** @type {{id:string, steps:Step[]}[]} */
const SCENARIOS = [
  { id: 's1', steps: [
    { kind: 'link', input: 'https://uzum.uz/uz/product/smartfon-123' },
    { kind: 'message', input: 'Assalomu alaykum! Telefon bor, narxi 3 200 000 so‘m. Do‘konga kelib ko‘rib olasiz, keyin to‘laysiz. Manzil: Chilonzor 9.' },
  ] },
  { id: 's2', steps: [
    { kind: 'message', input: 'Salom! iPhone 15, 70% chegirma bilan, faqat bugun. Kartaga tashlang: 8600 9999 0000 3336, ertaga jo‘nataman.' },
    { kind: 'card', input: '8600 9999 0000 3336' },
    { kind: 'screenshot', input: '', shot: 'Sotuvchi: Avval 50% avans yuboring.\nTovarni pochta orqali jo‘nataman.\nTel: +998 99 123 45 67' },
  ] },
  { id: 's3', steps: [
    { kind: 'message', input: 'Tabriklaymiz! Sizga Payme bonusi. 5 daqiqada SMS kodni ayting, aks holda bonus yo‘qoladi. To‘lov: http://paymee.uz/pay +7 900 000 00 01' },
    { kind: 'link', input: 'http://paymee.uz/login' },
    { kind: 'card', input: '8600 9999 0000 1116' },
    { kind: 'username', input: '@payme_support_uz' },
  ] },
];

/** Draw a synthetic chat screenshot on a canvas, then read it back with real OCR. @param {string} text */
async function syntheticShot(text) {
  const c = document.createElement('canvas'); c.width = 900; c.height = 360;
  const g = /** @type {CanvasRenderingContext2D} */ (c.getContext('2d'));
  g.fillStyle = '#ffffff'; g.fillRect(0, 0, c.width, c.height);
  g.fillStyle = '#111111'; g.font = '34px Arial, sans-serif';
  text.split('\n').forEach((line, i) => g.fillText(line, 40, 80 + i * 70));
  const { OcrRunner } = await import('../../../../packages/ocr/ocr.js');
  const ocr = new OcrRunner({ assetBase: '/vendor' });
  if (!ocr.available) return text;
  const out = await ocr.recognize(c);
  return out.text && out.text.trim().length > 10 ? out.text : text;
}

export async function renderDemo() {
  if (!api.demoMode()) {
    return h('section', { class: 'view', 'aria-labelledby': 'demo-h' },
      h('div', { class: 'view-head' }, h('h1', { id: 'demo-h' }, t('demo.title'))),
      h('p', { class: 'banner' }, ico('info'), t('demo.disabled')));
  }
  const stage = h('div', { class: 'stack' });
  const cards = h('section', { class: 'glass card stack' }, h('h2', null, t('demo.cards')), h('p', { class: 'small muted' }, t('demo.cards.d')),
    h('ul', { class: 'list' }, ...DEMO_CARDS.map((c) => h('li', { class: 'item' }, h('div', { class: 'item-main' }, h('strong', { class: 'num' }, c.number), h('span', null, t(c.label))), h('span', { class: 'demo-tag' }, 'DEMO')))));

  async function play(/** @type {typeof SCENARIOS[number]} */ sc) {
    const session = await api.createSession(`DEMO · ${t(`demo.${sc.id}`)}`);
    stage.replaceChildren();
    for (let i = 0; i < sc.steps.length; i++) {
      const step = sc.steps[i];
      const head = h('h2', null, t('demo.step', { n: i + 1, total: sc.steps.length, kind: t(`kind.${step.kind}`) }));
      const holder = h('section', { class: 'stack' }, head);
      stage.append(holder);
      let input = step.input;
      if (step.kind === 'screenshot') {
        const wait = h('p', { class: 'banner' }, ico('image'), t('stage.ocr'));
        holder.append(wait);
        input = await syntheticShot(/** @type {string} */ (step.shot));
        wait.remove();
      }
      await new Promise((resolve) => {
        holder.append(renderReveal({ kind: step.kind, input, rawText: typeof input === 'string' ? input : '', sessionId: session.id, demo: true, compact: true, onAgain: () => {}, onDone: resolve }));
      });
      holder.scrollIntoView({ block: 'start', behavior: 'smooth' });
    }
    stage.append(h('a', { class: 'btn btn-primary btn-block', href: `#/sessions/${encodeURIComponent(session.id)}` }, ico('sparkle'), t('session.intel')));
  }

  return h('section', { class: 'view', 'aria-labelledby': 'demo-h' },
    h('div', { class: 'view-head' }, h('h1', { id: 'demo-h' }, t('demo.title')), h('span', { class: 'demo-tag' }, 'DEMO')),
    h('p', { class: 'banner' }, ico('info'), t('demo.notice')),
    h('p', { class: 'muted' }, t('demo.d')),
    h('div', { class: 'grid-2' }, ...SCENARIOS.map((sc, i) => h('article', { class: 'glass card stack' },
      h('span', { class: `chip lv lv-${['low', 'caution', 'high'][i]}` }, t(`level.${['low', 'caution', 'high'][i]}`)),
      h('h3', null, t(`demo.${sc.id}`)), h('p', { class: 'small muted' }, t(`demo.${sc.id}.d`)),
      h('button', { class: 'btn btn-primary', type: 'button', 'data-demo': sc.id, onclick: (/** @type {any} */ e) => { e.currentTarget.disabled = true; play(sc).finally(() => { e.target.disabled = false; }); } }, ico('play'), t('demo.run')))),
    cards),
    stage);
}
