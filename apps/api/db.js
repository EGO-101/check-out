// @ts-check
import { DatabaseSync } from 'node:sqlite';
import { maskPan, safeCardDisplay } from './services/privacy.js';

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
  {
    // CHECK-OUT platform: roles, scan history, purchase sessions, reports, alerts, notifications,
    // admin-managed rules/integrations/demo fixtures, audit and error logs.
    // Privacy: no table holds a full card number, a message text or an image.
    id: '004_platform',
    sql: `
ALTER TABLE users ADD COLUMN role TEXT NOT NULL DEFAULT 'user' CHECK (role IN ('user','moderator','admin'));
CREATE TABLE scans (
  id TEXT PRIMARY KEY,
  userId TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  kind TEXT NOT NULL CHECK (kind IN ('link','card','phone','username','message','screenshot','seller')),
  level TEXT NOT NULL CHECK (level IN ('low','caution','high','unknown')),
  score INTEGER NOT NULL DEFAULT 0,
  summary TEXT NOT NULL DEFAULT '',
  sessionId TEXT,
  demo INTEGER NOT NULL DEFAULT 0,
  at INTEGER NOT NULL
);
CREATE INDEX scans_user ON scans(userId, at);
CREATE TABLE risk_signals (
  scanId TEXT NOT NULL REFERENCES scans(id) ON DELETE CASCADE,
  ruleId TEXT NOT NULL, sev TEXT NOT NULL
);
CREATE INDEX risk_signals_scan ON risk_signals(scanId);
CREATE TABLE purchase_sessions (
  id TEXT PRIMARY KEY,
  userId TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  title TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'open' CHECK (status IN ('open','closed')),
  decision TEXT NOT NULL DEFAULT '' CHECK (decision IN ('','paid','cancelled','postponed')),
  createdAt INTEGER NOT NULL, updatedAt INTEGER NOT NULL
);
CREATE TABLE session_events (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  sessionId TEXT NOT NULL REFERENCES purchase_sessions(id) ON DELETE CASCADE,
  type TEXT NOT NULL CHECK (type IN ('created','scan','note','decision')),
  scanId TEXT, text TEXT NOT NULL DEFAULT '', at INTEGER NOT NULL
);
CREATE INDEX session_events_s ON session_events(sessionId, at);
CREATE TABLE reports (
  id TEXT PRIMARY KEY,
  userId TEXT REFERENCES users(id) ON DELETE SET NULL,
  incident TEXT NOT NULL,
  targetKind TEXT NOT NULL CHECK (targetKind IN ('card','domain','phone','username','other')),
  targetKey TEXT NOT NULL DEFAULT '',
  targetDisplay TEXT NOT NULL DEFAULT '',
  description TEXT NOT NULL,
  evidence TEXT NOT NULL DEFAULT '',
  status TEXT NOT NULL DEFAULT 'pending' CHECK (status IN ('pending','approved','rejected')),
  moderatorId TEXT, moderatedAt INTEGER, reason TEXT NOT NULL DEFAULT '',
  createdAt INTEGER NOT NULL
);
CREATE INDEX reports_target ON reports(targetKind, targetKey, status);
CREATE TABLE alerts (
  id TEXT PRIMARY KEY,
  level TEXT NOT NULL CHECK (level IN ('info','caution','high')),
  title TEXT NOT NULL, body TEXT NOT NULL, lang TEXT NOT NULL DEFAULT 'all',
  active INTEGER NOT NULL DEFAULT 1,
  createdBy TEXT, createdAt INTEGER NOT NULL
);
CREATE TABLE notifications (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  userId TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  type TEXT NOT NULL, params TEXT NOT NULL DEFAULT '{}',
  readAt INTEGER, createdAt INTEGER NOT NULL
);
CREATE INDEX notifications_user ON notifications(userId, createdAt);
CREATE TABLE risk_rules (
  id TEXT PRIMARY KEY, enabled INTEGER NOT NULL DEFAULT 1,
  sev TEXT CHECK (sev IS NULL OR sev IN ('info','low','medium','high')),
  updatedAt INTEGER NOT NULL, updatedBy TEXT
);
CREATE TABLE integrations (
  id TEXT PRIMARY KEY, enabled INTEGER NOT NULL DEFAULT 0,
  config TEXT NOT NULL DEFAULT '{}', updatedAt INTEGER NOT NULL, updatedBy TEXT
);
CREATE TABLE audit_logs (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  actorId TEXT, action TEXT NOT NULL, target TEXT NOT NULL DEFAULT '', detail TEXT NOT NULL DEFAULT '', at INTEGER NOT NULL
);
CREATE TABLE demo_fixtures (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  kind TEXT NOT NULL CHECK (kind IN ('card','domain','phone','username')),
  key TEXT NOT NULL, display TEXT NOT NULL, label TEXT NOT NULL,
  createdAt INTEGER NOT NULL,
  UNIQUE (kind, key)
);
CREATE TABLE error_logs (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  route TEXT NOT NULL, code TEXT NOT NULL, status INTEGER NOT NULL, correlationId TEXT, at INTEGER NOT NULL
);
`,
  },
  {
    // MVP-001: rows written before the single masking policy may hold a full synthetic card number.
    id: '005_mask_pan',
    sql: '',
    /** @param {DatabaseSync} db */
    run(db) {
      const rep = db.prepare('SELECT id, targetKind, targetDisplay, description, evidence FROM reports').all();
      const up = db.prepare('UPDATE reports SET targetDisplay = ?, description = ?, evidence = ? WHERE id = ?');
      for (const r of rep) {
        const disp = r.targetKind === 'card' ? safeCardDisplay(r.targetDisplay) : maskPan(r.targetDisplay);
        up.run(disp, maskPan(r.description), maskPan(r.evidence), String(r.id));
      }
      const upScan = db.prepare('UPDATE scans SET summary = ? WHERE id = ?');
      for (const r of db.prepare('SELECT id, summary FROM scans').all()) upScan.run(maskPan(r.summary), String(r.id));
      const upEv = db.prepare('UPDATE session_events SET text = ? WHERE id = ?');
      for (const r of db.prepare('SELECT id, text FROM session_events').all()) upEv.run(maskPan(r.text), Number(r.id));
      const upAud = db.prepare('UPDATE audit_logs SET detail = ? WHERE id = ?');
      for (const r of db.prepare('SELECT id, detail FROM audit_logs').all()) upAud.run(maskPan(r.detail), Number(r.id));
    },
  },
  {
    // AI Gateway: metadata only (no prompts, no answers, no raw text); versioned config for rollback.
    id: '006_ai',
    sql: `
CREATE TABLE ai_runs (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  actor TEXT NOT NULL, provider TEXT NOT NULL, model TEXT NOT NULL, promptVersion TEXT NOT NULL,
  status TEXT NOT NULL CHECK (status IN ('ok','partial','refused','invalid','timeout','error','blocked')),
  ms INTEGER NOT NULL DEFAULT 0, rejected INTEGER NOT NULL DEFAULT 0,
  tokensIn INTEGER NOT NULL DEFAULT 0, tokensOut INTEGER NOT NULL DEFAULT 0,
  at INTEGER NOT NULL
);
CREATE INDEX ai_runs_actor ON ai_runs(actor, at);
CREATE INDEX ai_runs_at ON ai_runs(at);
CREATE TABLE model_config_versions (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  config TEXT NOT NULL, createdBy TEXT, createdAt INTEGER NOT NULL
);
`,
  },
  {
    // MVP-004: TOTP MFA (secret sealed with AES-GCM, replay protection) and MFA-verified sessions.
    id: '007_mfa',
    sql: `
ALTER TABLE users ADD COLUMN mfaSecret TEXT NOT NULL DEFAULT '';
ALTER TABLE users ADD COLUMN mfaPending TEXT NOT NULL DEFAULT '';
ALTER TABLE users ADD COLUMN mfaEnabled INTEGER NOT NULL DEFAULT 0;
ALTER TABLE users ADD COLUMN mfaLastStep INTEGER NOT NULL DEFAULT 0;
ALTER TABLE user_sessions ADD COLUMN mfa INTEGER NOT NULL DEFAULT 0;
`,
  },
  {
    // MVP-003: the data mode (demo | production) is sealed here on first start.
    id: '008_app_meta',
    sql: `
CREATE TABLE app_meta (
  key TEXT PRIMARY KEY,
  value TEXT NOT NULL,
  at INTEGER NOT NULL
);
`,
  },
  {
    // MVP-022: moderation workflow PENDING → REVIEW → APPROVED/REJECTED → APPEALED/EXPIRED,
    // optimistic version for concurrent moderators, reporter fingerprint for duplicates and
    // one-reporter-one-vote counting, and an append-only moderation_actions audit trail.
    // SQLite cannot widen a CHECK constraint in place, so reports is rebuilt (data kept).
    id: '009_moderation',
    sql: `
CREATE TABLE reports_new (
  id TEXT PRIMARY KEY,
  userId TEXT REFERENCES users(id) ON DELETE SET NULL,
  incident TEXT NOT NULL,
  targetKind TEXT NOT NULL CHECK (targetKind IN ('card','domain','phone','username','other')),
  targetKey TEXT NOT NULL DEFAULT '',
  targetDisplay TEXT NOT NULL DEFAULT '',
  description TEXT NOT NULL,
  evidence TEXT NOT NULL DEFAULT '',
  status TEXT NOT NULL DEFAULT 'pending' CHECK (status IN ('pending','review','approved','rejected','appealed','expired')),
  moderatorId TEXT, moderatedAt INTEGER, reason TEXT NOT NULL DEFAULT '',
  createdAt INTEGER NOT NULL,
  version INTEGER NOT NULL DEFAULT 1,
  reporterKey TEXT NOT NULL DEFAULT '',
  fingerprint TEXT NOT NULL DEFAULT '',
  evidenceKey TEXT NOT NULL DEFAULT '',
  reviewerId TEXT,
  appealText TEXT NOT NULL DEFAULT '',
  appealAt INTEGER,
  updatedAt INTEGER NOT NULL DEFAULT 0
);
INSERT INTO reports_new (id, userId, incident, targetKind, targetKey, targetDisplay, description, evidence, status, moderatorId, moderatedAt, reason, createdAt, reporterKey, updatedAt)
  SELECT id, userId, incident, targetKind, targetKey, targetDisplay, description, evidence, status, moderatorId, moderatedAt, reason, createdAt, 'legacy:' || id, COALESCE(moderatedAt, createdAt) FROM reports;
DROP TABLE reports;
ALTER TABLE reports_new RENAME TO reports;
CREATE INDEX reports_target ON reports(targetKind, targetKey, status);
CREATE INDEX reports_fingerprint ON reports(fingerprint, status);
CREATE INDEX reports_status ON reports(status, createdAt);
CREATE TABLE moderation_actions (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  reportId TEXT NOT NULL,
  actorId TEXT,
  action TEXT NOT NULL,
  fromStatus TEXT NOT NULL, toStatus TEXT NOT NULL,
  reason TEXT NOT NULL DEFAULT '',
  version INTEGER NOT NULL,
  at INTEGER NOT NULL
);
CREATE INDEX moderation_actions_report ON moderation_actions(reportId, at);
`,
  },
  {
    // MVP-024: one-time recovery codes (only a salted SHA-256 is stored), the verified offline
    // channel for a forgotten password. Deleting the account deletes its codes.
    id: '010_recovery',
    sql: `
CREATE TABLE recovery_codes (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  userId TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  codeHash TEXT NOT NULL UNIQUE,
  usedAt INTEGER,
  createdAt INTEGER NOT NULL
);
CREATE INDEX recovery_codes_user ON recovery_codes(userId);
`,
  },
  {
    // M15 CHECK-OUT Pay v1 (MVP-033…037): own pay_* namespace, never the Classic demo tables.
    // Money invariants live in the schema too: integer minor units, UZS only, one operation per
    // (deal, kind), at most ONE final money operation per deal (release | refund | cancel),
    // provider events deduplicated by (provider, eventId).
    id: '011_pay',
    sql: `
CREATE TABLE pay_deals (
  id TEXT PRIMARY KEY,
  sellerId TEXT NOT NULL REFERENCES users(id),
  buyerId TEXT REFERENCES users(id),
  status TEXT NOT NULL CHECK (status IN ('OFFERED','AGREED','HOLD_PENDING','HELD','DELIVERY_PENDING','INSPECTION','DISPUTED','REVIEW','RELEASE_PENDING','REFUND_PENDING','RECONCILING','RELEASED','REFUNDED','HOLD_CANCELLED','CANCELLED')),
  version INTEGER NOT NULL DEFAULT 1,
  title TEXT NOT NULL,
  category TEXT NOT NULL,
  criteria TEXT NOT NULL DEFAULT '',
  amountMinor INTEGER NOT NULL CHECK (amountMinor > 0),
  currency TEXT NOT NULL DEFAULT 'UZS' CHECK (currency = 'UZS'),
  feeMinor INTEGER NOT NULL DEFAULT 0 CHECK (feeMinor >= 0),
  feePayer TEXT NOT NULL DEFAULT 'buyer' CHECK (feePayer IN ('buyer','seller')),
  deliveryDays INTEGER NOT NULL,
  inspectionDays INTEGER NOT NULL,
  offerExpiresAt INTEGER NOT NULL,
  termsVersion INTEGER NOT NULL DEFAULT 1,
  termsHash TEXT NOT NULL,
  sellerConsent TEXT NOT NULL DEFAULT '',
  buyerConsent TEXT NOT NULL DEFAULT '',
  providerRef TEXT UNIQUE,
  holdUntil INTEGER,
  deliveryDeadline INTEGER,
  inspectionDeadline INTEGER,
  deliveryNote TEXT NOT NULL DEFAULT '',
  reviewReason TEXT NOT NULL DEFAULT '',
  outcome TEXT NOT NULL DEFAULT '' CHECK (outcome IN ('','released','refunded','hold_cancelled','cancelled')),
  createdAt INTEGER NOT NULL,
  updatedAt INTEGER NOT NULL
);
CREATE INDEX pay_deals_seller ON pay_deals(sellerId);
CREATE INDEX pay_deals_buyer ON pay_deals(buyerId);
CREATE TABLE pay_invites (
  tokenHash TEXT PRIMARY KEY,
  dealId TEXT NOT NULL REFERENCES pay_deals(id),
  expiresAt INTEGER NOT NULL,
  usedAt INTEGER,
  usedBy TEXT
);
CREATE TABLE pay_ops (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  dealId TEXT NOT NULL REFERENCES pay_deals(id),
  kind TEXT NOT NULL CHECK (kind IN ('intent','release','refund','cancel')),
  opKey TEXT NOT NULL UNIQUE,
  status TEXT NOT NULL DEFAULT 'pending' CHECK (status IN ('pending','done','failed','unknown')),
  attempts INTEGER NOT NULL DEFAULT 0,
  lastError TEXT NOT NULL DEFAULT '',
  createdAt INTEGER NOT NULL,
  updatedAt INTEGER NOT NULL,
  UNIQUE (dealId, kind)
);
CREATE UNIQUE INDEX pay_ops_one_final ON pay_ops(dealId) WHERE kind IN ('release','refund','cancel');
CREATE TABLE pay_inbox (
  provider TEXT NOT NULL,
  eventId TEXT NOT NULL,
  dealId TEXT,
  type TEXT NOT NULL,
  result TEXT NOT NULL,
  receivedAt INTEGER NOT NULL,
  PRIMARY KEY (provider, eventId)
);
CREATE TABLE pay_events (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  dealId TEXT NOT NULL,
  actorId TEXT,
  action TEXT NOT NULL,
  fromStatus TEXT NOT NULL,
  toStatus TEXT NOT NULL,
  detail TEXT NOT NULL DEFAULT '',
  version INTEGER NOT NULL,
  at INTEGER NOT NULL
);
CREATE INDEX pay_events_deal ON pay_events(dealId, id);
CREATE TABLE pay_disputes (
  id TEXT PRIMARY KEY,
  dealId TEXT NOT NULL REFERENCES pay_deals(id),
  openedBy TEXT NOT NULL,
  reason TEXT NOT NULL,
  evidence TEXT NOT NULL DEFAULT '',
  status TEXT NOT NULL DEFAULT 'open' CHECK (status IN ('open','proposed','resolved')),
  proposal TEXT NOT NULL DEFAULT '' CHECK (proposal IN ('','release','refund')),
  proposedBy TEXT,
  reasonCode TEXT NOT NULL DEFAULT '',
  approvedBy TEXT,
  version INTEGER NOT NULL DEFAULT 1,
  createdAt INTEGER NOT NULL,
  resolvedAt INTEGER
);
CREATE UNIQUE INDEX pay_disputes_open ON pay_disputes(dealId) WHERE status != 'resolved';
CREATE TABLE paysim_payments (
  ref TEXT PRIMARY KEY,
  dealRef TEXT NOT NULL,
  amountMinor INTEGER NOT NULL,
  currency TEXT NOT NULL,
  status TEXT NOT NULL CHECK (status IN ('pending','held','released','refunded','cancelled','expired')),
  holdUntil INTEGER NOT NULL,
  intentKey TEXT NOT NULL UNIQUE,
  finalKey TEXT,
  updatedAt INTEGER NOT NULL
);
`,
  },
  {
    // Stage 3: owner objections ("my shop / card was reported by mistake") feed the MVP-022 moderation
    // queue; partner requests from the B2B page. Contact data is optional and given with consent.
    id: '012_objections_partners',
    sql: `
CREATE TABLE report_objections (
  id TEXT PRIMARY KEY,
  userId TEXT REFERENCES users(id) ON DELETE SET NULL,
  targetKind TEXT NOT NULL CHECK (targetKind IN ('card','domain','phone','username')),
  targetKey TEXT NOT NULL,
  targetDisplay TEXT NOT NULL DEFAULT '',
  text TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'open' CHECK (status IN ('open','accepted','dismissed')),
  decidedBy TEXT, decision TEXT NOT NULL DEFAULT '',
  createdAt INTEGER NOT NULL, updatedAt INTEGER NOT NULL
);
CREATE INDEX report_objections_target ON report_objections(targetKind, targetKey);
CREATE TABLE partner_requests (
  id TEXT PRIMARY KEY,
  org TEXT NOT NULL,
  kind TEXT NOT NULL CHECK (kind IN ('bank','marketplace','telecom','government','other')),
  name TEXT NOT NULL,
  contact TEXT NOT NULL,
  message TEXT NOT NULL DEFAULT '',
  onPremise INTEGER NOT NULL DEFAULT 0,
  status TEXT NOT NULL DEFAULT 'new' CHECK (status IN ('new','contacted','closed')),
  createdAt INTEGER NOT NULL
);
`,
  },
  {
    // MVP-012: reviewer decisions on prompt versions, bound to the exact text hash (no prompt text stored).
    id: '013_prompt_reviews',
    sql: `
CREATE TABLE prompt_reviews (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  version TEXT NOT NULL, hash TEXT NOT NULL,
  reviewerId TEXT, decision TEXT NOT NULL CHECK (decision IN ('approved','revoked')),
  note TEXT NOT NULL DEFAULT '', at INTEGER NOT NULL
);
CREATE INDEX prompt_reviews_version ON prompt_reviews(version, id);
`,
  },
  {
    // MVP-028: alert history (rule name and numbers only — no request data, no user ids).
    id: '014_alert_events',
    sql: `
CREATE TABLE alert_events (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  rule TEXT NOT NULL, level TEXT NOT NULL CHECK (level IN ('warn','critical')),
  value REAL NOT NULL, threshold REAL NOT NULL, openedAt INTEGER NOT NULL, resolvedAt INTEGER
);
CREATE INDEX alert_events_open ON alert_events(resolvedAt, rule);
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
      if (m.sql) db.exec(m.sql);
      if (typeof m.run === 'function') m.run(db);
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
