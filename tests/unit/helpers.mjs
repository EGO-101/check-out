// Shared test harness: isolated engine on temp files (path contains a space on purpose).
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { openDb } from '../../apps/api/db.js';
import { TelegramAdapter, PaymentAdapter } from '../../apps/api/adapters.js';
import { Engine } from '../../apps/api/engine.js';

export function tempDir() { return fs.mkdtempSync(path.join(os.tmpdir(), 'checkout test ')); }

/** @param {string} [dir] */
export function makeEngine(dir = tempDir()) {
  const db = openDb(path.join(dir, 'checkout.db'));
  const telegram = new TelegramAdapter(db);
  const payment = new PaymentAdapter(path.join(dir, 'sim-partner.db'));
  const logs = [];
  const engine = new Engine({ db, telegram, payment, log: (e) => logs.push(e) });
  engine.kick = () => {}; // tests drive the worker explicitly
  const close = () => { db.close(); payment.close(); };
  return { dir, db, telegram, payment, engine, logs, close };
}

/** New session + offered deal, both consents → verifying (hold confirmed). */
export async function heldDeal(E, { amount = '450 000' } = {}) {
  const { id } = E.createSession();
  const s = () => E.getSession(id);
  E.setRole(s(), 'seller');
  let d = E.createDeal(s(), { channelKey: 'checkout_demo_sample', amount });
  E.accept(s(), d.id, { termsHash: d.termsHash, expectedVersion: d.version });
  E.setRole(s(), 'buyer');
  d = E.view(s(), d.id);
  E.accept(s(), d.id, { termsHash: d.termsHash, expectedVersion: d.version });
  await E.runWorker();
  return { sid: id, s, dealId: d.id, view: () => E.view(s(), d.id) };
}

export const effects = (E, dealId) => E.pay.effects(dealId);
