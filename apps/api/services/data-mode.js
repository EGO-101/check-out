// @ts-check
/**
 * MVP-003: demo / production data boundary.
 *
 *   demo        — local hackathon mode. Synthetic DemoFixtures, the Classic Pay simulator and
 *                 demo-flagged history rows are allowed and always labelled DEMO.
 *   production  — real users. Demo fixtures are never seeded, never read and cannot be added;
 *                 demo-flagged history is refused; /api/demo/* and Classic deals are closed.
 *
 * The mode is sealed into the database (app_meta.data_mode) on first start, so one data file can
 * never serve both: a demo DB refuses to open in production and the other way round. A legacy DB
 * without a seal is accepted as production only when it holds no demo data at all.
 */
export const DATA_MODES = /** @type {const} */ (['demo', 'production']);

/** @typedef {'demo'|'production'} DataMode */

/**
 * Resolve the mode from an explicit option, then CHECKOUT_DATA_MODE, else 'demo'.
 * An unknown value stops the server instead of silently falling back.
 * @param {string|undefined} explicit @param {Record<string, string|undefined>} [env]
 * @returns {DataMode}
 */
export function resolveDataMode(explicit, env = process.env) {
  const raw = String(explicit ?? env.CHECKOUT_DATA_MODE ?? 'demo').trim().toLowerCase();
  if (!(/** @type {readonly string[]} */ (DATA_MODES)).includes(raw)) {
    throw new Error(`CHECKOUT_DATA_MODE noto‘g‘ri: "${raw}". Ruxsat etilgan: demo | production.`);
  }
  return /** @type {DataMode} */ (raw);
}

/** @param {import('node:sqlite').DatabaseSync} db @param {string} sql */
const count = (db, sql) => Number(/** @type {any} */ (db.prepare(sql).get()).n);

/** How much demo-only data the file holds (fixtures + demo-flagged history). @param {import('node:sqlite').DatabaseSync} db */
export function demoFootprint(db) {
  return {
    fixtures: count(db, 'SELECT COUNT(*) AS n FROM demo_fixtures'),
    demoScans: count(db, 'SELECT COUNT(*) AS n FROM scans WHERE demo = 1'),
  };
}

/**
 * Seal the database with the mode, or verify the existing seal. Throws on a mismatch.
 * @param {import('node:sqlite').DatabaseSync} db @param {DataMode} mode @param {() => number} [now]
 * @returns {DataMode}
 */
export function sealDataMode(db, mode, now = Date.now) {
  const row = /** @type {any} */ (db.prepare("SELECT value FROM app_meta WHERE key = 'data_mode'").get());
  if (row) {
    if (String(row.value) !== mode) {
      throw new Error(`Ma’lumotlar bazasi "${row.value}" rejimida yaratilgan, server esa "${mode}" rejimida. Har rejim uchun alohida dataDir ishlating.`);
    }
    return mode;
  }
  if (mode === 'production') {
    const f = demoFootprint(db);
    if (f.fixtures > 0 || f.demoScans > 0) {
      throw new Error(`Bu bazada demo ma’lumot bor (fixture: ${f.fixtures}, demo tekshiruv: ${f.demoScans}). Production uchun yangi, bo‘sh dataDir ishlating.`);
    }
  }
  db.prepare("INSERT INTO app_meta (key, value, at) VALUES ('data_mode', ?, ?)").run(mode, now());
  return mode;
}
