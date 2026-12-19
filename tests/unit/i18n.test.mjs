// MVP-027: localisation keys — uz/ru/en carry the same keys, nothing is empty, every literal t('key') in the app exists,
// and every risk rule and intelligence check has a title in all three languages.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import uz from '../../apps/web/app/i18n/uz.js';
import ru from '../../apps/web/app/i18n/ru.js';
import en from '../../apps/web/app/i18n/en.js';
import { RULES } from '../../packages/risk/core.js';

const DICTS = { uz, ru, en };

test('[MVP-027] i18n: uz/ru/en have identical key sets and no empty strings', () => {
  const base = Object.keys(uz).sort();
  for (const [l, d] of Object.entries(DICTS)) {
    const keys = Object.keys(d).sort();
    assert.deepEqual(base.filter((k) => !(k in d)), [], `${l}: missing keys`);
    assert.deepEqual(keys.filter((k) => !(k in uz)), [], `${l}: keys not in uz`);
    const empty = keys.filter((k) => typeof d[k] !== 'string' || (!d[k].trim() && !/\.d$/.test(k)));
    assert.deepEqual(empty, [], `${l}: empty values`);
  }
});

test('[MVP-027] i18n: placeholders ({n}, {list}, …) match across languages', () => {
  const ph = (s) => [...String(s).matchAll(/\{(\w+)\}/g)].map((m) => m[1]).sort().join(',');
  const bad = [];
  for (const k of Object.keys(uz)) for (const l of ['ru', 'en']) if (ph(uz[k]) !== ph(DICTS[l][k])) bad.push(`${l}:${k} (${ph(uz[k])} ≠ ${ph(DICTS[l][k])})`);
  assert.deepEqual(bad, []);
});

test('[MVP-027] i18n: every literal t(\'key\') used by the app exists; every risk rule has a title', () => {
  const files = [];
  const walk = (d) => { for (const e of fs.readdirSync(d, { withFileTypes: true })) { const p = path.join(d, e.name); if (e.isDirectory()) { if (e.name !== 'i18n' && e.name !== 'vendor') walk(p); } else if (p.endsWith('.js')) files.push(p); } };
  walk('apps/web/app');
  const missing = new Set();
  for (const f of files) for (const m of fs.readFileSync(f, 'utf8').matchAll(/\bt\('([a-zA-Z0-9_.-]+)'/g)) if (!(m[1] in uz)) missing.add(`${m[1]} (${path.basename(f)})`);
  assert.deepEqual([...missing], []);
  const noTitle = Object.keys(RULES).filter((id) => !(`sig.${id}.t` in uz));
  assert.deepEqual(noTitle, [], 'rules without a localized title');
});
