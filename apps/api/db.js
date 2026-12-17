// @ts-check
import { DatabaseSync } from 'node:sqlite';

/**
 * Ordered, append-only migrations. Never edit a shipped migration; add a new one.
 * 001 = core schema (01-CLAUDE-CODE §6), 002 = idempotency + sim helpers.
 */
export const MIGRATIONS = [
  {
    id: '001_core',
    sql: `
CREATE TABLE sessions (
  id TEXT PRIMARY KEY,
  csrf TEXT NOT NULL,
  activeRole TEXT NOT NULL DEFAULT 'buyer',
  sellerId TEXT NOT NULL, buyerId TEXT NOT NULL, thirdId TEXT NOT NULL, operatorId TEXT NOT NULL,
  channelId TEXT NOT NULL, channelTitle TEXT NOT NULL,
  simNow INTEGER NOT NULL,
  createdAt TEXT NOT NULL, expiresAt TEXT NOT NULL
);
CREATE TABLE deals (
  id TEXT PRIMARY KEY,
  sessionId TEXT NOT NULL REFERENCES sessions(id) ON DELETE CASCADE,
  channelId TEXT NOT NULL, displayName TEXT NOT NULL,
  sellerId TEXT NOT NULL, buyerId TEXT NOT NULL,
  amountMinor INTEGER NOT NULL CHECK (amountMinor > 0),
  currency TEXT NOT NULL,
  feeMinor INTEGER NOT NULL CHECK (feeMinor >= 0),
  feePayer TEXT NOT NULL CHECK (feePayer IN ('buyer','seller')),
  transferBy INTEGER NOT NULL, disputeUntil INTEGER NOT NULL, holdUntil INTEGER NOT NULL,
  offerExpiresAt INTEGER NOT NULL,
  termsHash TEXT NOT NULL,
  state TEXT NOT NULL,
  reasonCode TEXT,
  version INTEGER NOT NULL DEFAULT 1,
  supersedes TEXT,
  createdAt INTEGER NOT NULL,
  CHECK (sellerId <> buyerId),
  CHECK (transferBy < disputeUntil AND disputeUntil < holdUntil)
);
CREATE UNIQUE INDEX deals_one_active_per_channel ON deals(channelId)
  WHERE state NOT IN ('released','refunded','cancelled');
CREATE TABLE consents (
  dealId TEXT NOT NULL REFERENCES deals(id) ON DELETE CASCADE,
  role TEXT NOT NULL CHECK (role IN ('seller','buyer')),
  termsHash TEXT NOT NULL, at INTEGER NOT NULL,
  PRIMARY KEY (dealId, role)
);
CREATE TABLE observations (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  dealId TEXT NOT NULL REFERENCES deals(id) ON DELETE CASCADE,
  subjectId TEXT, channelId TEXT, role TEXT, status TEXT, botStatus TEXT, creatorId TEXT,
  source TEXT NOT NULL, error TEXT, observedAt INTEGER NOT NULL
);
CREATE TABLE holds (
  dealId TEXT PRIMARY KEY REFERENCES deals(id) ON DELETE CASCADE,
  ref TEXT NOT NULL, amountMinor INTEGER NOT NULL, currency TEXT NOT NULL,
  expiresAt INTEGER NOT NULL, status TEXT NOT NULL
);
CREATE TABLE disputes (
  id TEXT PRIMARY KEY,
  dealId TEXT NOT NULL REFERENCES deals(id) ON DELETE CASCADE,
  reasonCode TEXT NOT NULL, phase TEXT NOT NULL, openedBy TEXT NOT NULL, openedAt INTEGER NOT NULL,
  resolution TEXT, resolutionReason TEXT, resolvedAt INTEGER, operatorId TEXT
);
CREATE TABLE operations (
  id TEXT PRIMARY KEY,
  dealId TEXT NOT NULL REFERENCES deals(id) ON DELETE CASCADE,
  kind TEXT NOT NULL CHECK (kind IN ('hold','release','refund')),
  key TEXT NOT NULL UNIQUE,
  partnerRef TEXT,
  status TEXT NOT NULL,
  attempts INTEGER NOT NULL DEFAULT 0,
  updatedAt INTEGER NOT NULL
);
CREATE UNIQUE INDEX operations_one_final_direction ON operations(dealId)
  WHERE kind IN ('release','refund') AND status <> 'cancelled';
CREATE TABLE inbox (
  provider TEXT NOT NULL, eventId TEXT NOT NULL, digest TEXT NOT NULL, dealId TEXT, receivedAt INTEGER NOT NULL,
  PRIMARY KEY (provider, eventId)
);
CREATE TABLE outbox (
  id TEXT PRIMARY KEY,
  operationId TEXT NOT NULL UNIQUE REFERENCES operations(id) ON DELETE CASCADE,
  status TEXT NOT NULL, leaseUntil INTEGER, worker TEXT, updatedAt INTEGER NOT NULL
);
CREATE TABLE audit (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  dealId TEXT, sessionId TEXT, actorRole TEXT NOT NULL,
  fromState TEXT, toState TEXT, reasonCode TEXT NOT NULL,
  at INTEGER NOT NULL, correlationId TEXT
);
CREATE TABLE checks (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  dealId TEXT NOT NULL, kind TEXT NOT NULL, detail TEXT NOT NULL, at INTEGER NOT NULL
);
`,
  },
  {
    id: '002_idempotency',
    sql: `
CREATE TABLE idempotency (
  sessionId TEXT NOT NULL, key TEXT NOT NULL, digest TEXT NOT NULL,
  status INTEGER NOT NULL, body TEXT NOT NULL, at INTEGER NOT NULL,
  PRIMARY KEY (sessionId, key)
);
CREATE TABLE sim_telegram (
  sessionId TEXT PRIMARY KEY REFERENCES sessions(id) ON DELETE CASCADE,
  channelId TEXT NOT NULL, title TEXT NOT NULL, chatType TEXT NOT NULL,
  creatorId TEXT, adminIds TEXT NOT NULL, botAdmin INTEGER NOT NULL, nextError TEXT
);
CREATE INDEX audit_deal ON audit(dealId);
CREATE INDEX observations_deal ON observations(dealId);
`,
  },
  {
    id: '003_accounts',
    sql: `
CREATE TABLE users (
  id TEXT PRIMARY KEY,
  login TEXT NOT NULL UNIQUE,
  name TEXT NOT NULL DEFAULT '',
  salt TEXT NOT NULL, passHash TEXT NOT NULL,
  failedCount INTEGER NOT NULL DEFAULT 0, lockedUntil INTEGER NOT NULL DEFAULT 0,
  settings TEXT NOT NULL DEFAULT '{}',
  createdAt INTEGER NOT NULL
);
CREATE TABLE user_sessions (
  idHash TEXT PRIMARY KEY,
  userId TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  csrf TEXT NOT NULL, createdAt INTEGER NOT NULL, expiresAt INTEGER NOT NULL
);
CREATE INDEX user_sessions_user ON user_sessions(userId);
CREATE TABLE user_checks (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  userId TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  at INTEGER NOT NULL,
  type TEXT NOT NULL CHECK (type IN ('risk','need_info','no_signals','link'))
);
CREATE INDEX user_checks_user ON user_checks(userId, at);
`,
  },
];

/**
 * @param {string} file path or ':memory:'
 * @param {{ upTo?: number }} [opt] apply only the first N migrations (tests)
 */
export function openDb(file, opt = {}) {
  const db = new DatabaseSync(file);
  db.exec('PRAGMA journal_mode = WAL; PRAGMA foreign_keys = ON; PRAGMA busy_timeout = 5000;');
  migrate(db, opt.upTo);
  return db;
}

/** @param {DatabaseSync} db @param {number} [upTo] */
export function migrate(db, upTo = MIGRATIONS.length) {
  db.exec('CREATE TABLE IF NOT EXISTS schema_migrations (id TEXT PRIMARY KEY, appliedAt TEXT NOT NULL)');
  const done = new Set(db.prepare('SELECT id FROM schema_migrations').all().map((r) => String(r.id)));
  for (const m of MIGRATIONS.slice(0, upTo)) {
    if (done.has(m.id)) continue;
    db.exec('BEGIN IMMEDIATE');
    try {
      db.exec(m.sql);
      db.prepare('INSERT INTO schema_migrations (id, appliedAt) VALUES (?, ?)').run(m.id, new Date().toISOString());
      db.exec('COMMIT');
    } catch (e) {
      db.exec('ROLLBACK');
      throw e;
    }
  }
}

/**
 * Run fn inside one IMMEDIATE transaction (state, version, audit, operation and
 * outbox commit together or not at all).
 * @template T
 * @param {DatabaseSync} db
 * @param {() => T} fn
 * @returns {T}
 */
export function tx(db, fn) {
  db.exec('BEGIN IMMEDIATE');
  try {
    const r = fn();
    db.exec('COMMIT');
    return r;
  } catch (e) {
    try { db.exec('ROLLBACK'); } catch { /* already rolled back */ }
    throw e;
  }
}
