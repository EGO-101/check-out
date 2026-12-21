// @ts-check
/**
 * Accounts: register, sign in, sign out, saved checks and settings.
 *
 * - Passwords: scrypt (N=2^15, r=8, p=1) with a per-user 16-byte salt; compared in constant time.
 * - Sessions: random 32-byte token in an HttpOnly, SameSite=Strict cookie; only its SHA-256 is stored.
 * - Every state-changing call after sign-in needs the per-session CSRF token.
 * - Brute force: 5 wrong passwords lock the account for 5 minutes; errors never say which part was wrong.
 * - Privacy: a saved check is only { at, type }. The message text never reaches the server.
 */
import { maskPan } from './services/privacy.js';
import { randomBytes, scrypt as scryptCb, createHash, timingSafeEqual } from 'node:crypto';
import { promisify } from 'node:util';
import { AppError } from './engine.js';
import { SecretBox, newSecret, verifyTotp, otpauthUri } from './services/mfa.js';

const scrypt = /** @type {(pw: string, salt: Buffer, len: number, opt: object) => Promise<Buffer>} */ (promisify(scryptCb));
const SCRYPT = { N: 1 << 15, r: 8, p: 1, maxmem: 64 * 1024 * 1024 };
const SESSION_TTL_MS = 30 * 24 * 60 * 60_000;
const LOCK_AFTER = 5;
const LOCK_MS = 5 * 60_000;
const CHECKS_KEEP = 500;
export const CHECK_TYPES = ['risk', 'need_info', 'no_signals', 'link'];
const COOKIE = 'co_uid';
const BAD_LOGIN = 'Login yoki parol noto‘g‘ri.';

/** @param {string} s */
const sha256 = (s) => createHash('sha256').update(s).digest('hex');
const token = (n = 32) => randomBytes(n).toString('base64url');

/** @param {any} v @returns {string} */
function normLogin(v) {
  const s = String(v ?? '').trim().toLowerCase();
  if (!/^[a-z0-9_.]{3,32}$/.test(s)) throw new AppError(422, 'login_invalid', 'Login 3–32 belgi: lotin harflari, raqam, “_” yoki “.”.');
  return s;
}
/** @param {any} v @returns {string} */
function checkPassword(v) {
  const s = String(v ?? '');
  if (s.length < 8) throw new AppError(422, 'password_short', 'Parol kamida 8 belgidan iborat bo‘lsin.');
  if (s.length > 128) throw new AppError(422, 'password_long', 'Parol 128 belgidan oshmasin.');
  if (!/[A-Za-z]/.test(s) || !/[0-9]/.test(s)) throw new AppError(422, 'password_weak', 'Parolda harf ham, raqam ham bo‘lsin.');
  return s;
}
/** @param {any} v */
function normName(v) {
  const s = maskPan(String(v ?? '').trim().replace(/\s+/g, ' '));
  if (s.length > 60) throw new AppError(422, 'name_long', 'Ism 60 belgidan oshmasin.');
  return s;
}

const RECOVERY_COUNT = 8;
const B32 = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789'; // no 0/O, 1/I
/** 10 symbols × 5 bits = 50 bits, shown as XXXXX-XXXXX. */
function newRecoveryCode() {
  const b = randomBytes(10);
  let s = '';
  for (let i = 0; i < 10; i++) s += B32[b[i] & 31];
  return `${s.slice(0, 5)}-${s.slice(5)}`;
}
/** @param {string} c */
const normCode = (c) => String(c).toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 20);

/** @param {string} pw @param {Buffer} salt */
const hashPw = (pw, salt) => scrypt(pw.normalize('NFKC'), salt, 32, SCRYPT);

export class Accounts {
  /** @param {import('node:sqlite').DatabaseSync} db @param {{ now?: () => number, secure?: boolean, dataDir?: string }} [opt] */
  constructor(db, opt = {}) {
    this.db = db;
    this.box = opt.dataDir ? new SecretBox(opt.dataDir) : null;
    this.secure = !!opt.secure;
    this.now = opt.now ?? Date.now;
    // A hash to compare against when the login does not exist, so timing does not reveal accounts.
    this.dummy = hashPw('dummy-password-0', Buffer.alloc(16));
  }

  cleanup() { this.db.prepare('DELETE FROM user_sessions WHERE expiresAt < ?').run(this.now()); }

  /** @param {any} row */
  publicUser(row) {
    const settings = JSON.parse(row.settings || '{}');
    if (settings.palette === 'golden') settings.palette = 'emerald';
    return { login: row.login, name: row.name || '', role: row.role || 'user', mfa: !!row.mfaEnabled, createdAt: new Date(Number(row.createdAt)).toISOString(), settings };
  }

  /** @param {any} body */
  async register(body) {
    const login = normLogin(body?.login);
    const pw = checkPassword(body?.password);
    if (pw.toLowerCase().includes(login)) throw new AppError(422, 'password_weak', 'Parolda login bo‘lmasin.');
    const name = normName(body?.name);
    if (this.db.prepare('SELECT 1 FROM users WHERE login = ?').get(login)) throw new AppError(409, 'login_taken', 'Bu login band. Boshqasini tanlang.');
    const salt = randomBytes(16);
    const hash = await hashPw(pw, salt);
    const id = 'U-' + randomBytes(8).toString('hex');
    try {
      this.db.prepare('INSERT INTO users (id, login, name, salt, passHash, createdAt, settings) VALUES (?,?,?,?,?,?,?)')
        .run(id, login, name, salt.toString('hex'), hash.toString('hex'), this.now(), '{}');
    } catch {
      throw new AppError(409, 'login_taken', 'Bu login band. Boshqasini tanlang.');
    }
    return this.startSession(id);
  }

  /** @param {any} body */
  async login(body) {
    let login = '';
    try { login = normLogin(body?.login); } catch { await this.dummy; throw new AppError(401, 'bad_credentials', BAD_LOGIN); }
    const pw = String(body?.password ?? '').slice(0, 128);
    const u = /** @type {any} */ (this.db.prepare('SELECT * FROM users WHERE login = ?').get(login));
    if (!u) { await this.dummy; throw new AppError(401, 'bad_credentials', BAD_LOGIN); }
    if (Number(u.lockedUntil) > this.now()) {
      const min = Math.ceil((Number(u.lockedUntil) - this.now()) / 60_000);
      throw new AppError(429, 'account_locked', `Juda ko‘p urinish. ${min} daqiqadan keyin qayta urinib ko‘ring.`, true);
    }
    const got = await hashPw(pw, Buffer.from(u.salt, 'hex'));
    const want = Buffer.from(u.passHash, 'hex');
    if (got.length !== want.length || !timingSafeEqual(got, want)) {
      const failed = Number(u.failedCount) + 1;
      const lock = failed >= LOCK_AFTER ? this.now() + LOCK_MS : 0;
      this.db.prepare('UPDATE users SET failedCount = ?, lockedUntil = ? WHERE id = ?').run(lock ? 0 : failed, lock, u.id);
      throw new AppError(401, 'bad_credentials', BAD_LOGIN);
    }
    let mfa = 0;
    if (Number(u.mfaEnabled)) {
      if (!body?.totp) throw new AppError(401, 'mfa_required', 'Autentifikator ilovasidagi 6 xonali kodni kiriting.');
      const step = this.box ? verifyTotp(this.box.open(String(u.mfaSecret)), String(body.totp), this.now(), Number(u.mfaLastStep)) : 0;
      if (!step) {
        const failed = Number(u.failedCount) + 1;
        const lock = failed >= LOCK_AFTER ? this.now() + LOCK_MS : 0;
        this.db.prepare('UPDATE users SET failedCount = ?, lockedUntil = ? WHERE id = ?').run(lock ? 0 : failed, lock, u.id);
        throw new AppError(401, 'mfa_invalid', 'Kod noto‘g‘ri yoki eskirgan.');
      }
      this.db.prepare('UPDATE users SET mfaLastStep = ? WHERE id = ?').run(step, u.id);
      mfa = 1;
    }
    this.db.prepare('UPDATE users SET failedCount = 0, lockedUntil = 0 WHERE id = ?').run(u.id);
    return this.startSession(u.id, mfa);
  }

  /** Start MFA setup: new pending secret (password re-check). @param {string} userId @param {any} body */
  async mfaSetup(userId, body) {
    if (!this.box) throw new AppError(503, 'mfa_unavailable', 'MFA sozlanmagan.');
    const u = /** @type {any} */ (this.db.prepare('SELECT * FROM users WHERE id = ?').get(userId));
    await this.verify(u, body?.password);
    const secret = newSecret();
    this.db.prepare('UPDATE users SET mfaPending = ? WHERE id = ?').run(this.box.seal(secret), userId);
    return { secret, uri: otpauthUri(String(u.login), secret) };
  }
  /** Confirm the pending secret with a first code; the current session becomes MFA-verified. @param {string} userId @param {string} idHash @param {any} body */
  mfaEnable(userId, idHash, body) {
    const u = /** @type {any} */ (this.db.prepare('SELECT * FROM users WHERE id = ?').get(userId));
    if (!this.box || !u.mfaPending) throw new AppError(409, 'mfa_no_setup', 'Avval MFA sozlashni boshlang.');
    const secret = this.box.open(String(u.mfaPending));
    const step = verifyTotp(secret, String(body?.code ?? ''), this.now(), 0);
    if (!step) throw new AppError(422, 'mfa_invalid', 'Kod noto‘g‘ri yoki eskirgan.');
    this.db.prepare("UPDATE users SET mfaSecret = mfaPending, mfaPending = '', mfaEnabled = 1, mfaLastStep = ? WHERE id = ?").run(step, userId);
    // all other sessions are signed out: they were not MFA-verified
    this.db.prepare('DELETE FROM user_sessions WHERE userId = ? AND idHash <> ?').run(userId, idHash);
    this.db.prepare('UPDATE user_sessions SET mfa = 1 WHERE idHash = ?').run(idHash);
    return this.publicUser(this.db.prepare('SELECT * FROM users WHERE id = ?').get(userId));
  }
  /** @param {string} userId @param {any} body */
  async mfaDisable(userId, body) {
    const u = /** @type {any} */ (this.db.prepare('SELECT * FROM users WHERE id = ?').get(userId));
    await this.verify(u, body?.password);
    if (!Number(u.mfaEnabled) || !this.box || !verifyTotp(this.box.open(String(u.mfaSecret)), String(body?.code ?? ''), this.now(), Number(u.mfaLastStep))) throw new AppError(422, 'mfa_invalid', 'Kod noto‘g‘ri yoki eskirgan.');
    this.db.prepare("UPDATE users SET mfaSecret = '', mfaPending = '', mfaEnabled = 0, mfaLastStep = 0 WHERE id = ?").run(userId);
    this.db.prepare('UPDATE user_sessions SET mfa = 0 WHERE userId = ?').run(userId);
    return this.publicUser(this.db.prepare('SELECT * FROM users WHERE id = ?').get(userId));
  }
  /** Sign out everywhere except this session. @param {string} userId @param {string} idHash */
  logoutOthers(userId, idHash) { return Number(this.db.prepare('DELETE FROM user_sessions WHERE userId = ? AND idHash <> ?').run(userId, idHash).changes); }



  /** @param {string} userId @param {number} [mfa] */
  startSession(userId, mfa = 0) {
    const t = token();
    const csrf = token(24);
    const now = this.now();
    this.db.prepare('INSERT INTO user_sessions (idHash, userId, csrf, createdAt, expiresAt, mfa) VALUES (?,?,?,?,?,?)').run(sha256(t), userId, csrf, now, now + SESSION_TTL_MS, mfa);
    const u = this.db.prepare('SELECT * FROM users WHERE id = ?').get(userId);
    return { token: t, csrf, user: this.publicUser(u) };
  }

  /** @param {string} t @returns {{ userId: string, csrf: string, idHash: string, mfa: boolean, user: any } | null} */
  session(t) {
    if (!t) return null;
    const s = /** @type {any} */ (this.db.prepare('SELECT * FROM user_sessions WHERE idHash = ?').get(sha256(t)));
    if (!s || Number(s.expiresAt) < this.now()) return null;
    const u = this.db.prepare('SELECT * FROM users WHERE id = ?').get(s.userId);
    if (!u) return null;
    return { userId: String(s.userId), csrf: String(s.csrf), idHash: String(s.idHash), mfa: !!Number(s.mfa), user: u };
  }

  /** @param {string} idHash */
  logout(idHash) { this.db.prepare('DELETE FROM user_sessions WHERE idHash = ?').run(idHash); }

  /** @param {string} userId */
  checks(userId) {
    return this.db.prepare('SELECT at, type FROM user_checks WHERE userId = ? ORDER BY at DESC, id DESC LIMIT ?').all(userId, CHECKS_KEEP)
      .map((r) => ({ at: new Date(Number(r.at)).toISOString(), type: String(r.type) }));
  }

  /** @param {string} userId @param {any} body */
  addCheck(userId, body) {
    const type = String(body?.type ?? '');
    if (!CHECK_TYPES.includes(type)) throw new AppError(422, 'type_invalid', 'Natija turi noto‘g‘ri.');
    // Only the result type and the time are accepted: any other field is dropped, never stored.
    this.db.prepare('INSERT INTO user_checks (userId, at, type) VALUES (?,?,?)').run(userId, this.now(), type);
    this.db.prepare('DELETE FROM user_checks WHERE userId = ? AND id NOT IN (SELECT id FROM user_checks WHERE userId = ? ORDER BY id DESC LIMIT ?)').run(userId, userId, CHECKS_KEEP);
    return this.checks(userId);
  }

  /** @param {string} userId */
  clearChecks(userId) { this.db.prepare('DELETE FROM user_checks WHERE userId = ?').run(userId); }

  /** @param {string} userId @param {any} body */
  saveSettings(userId, body) {
    const out = {};
    if (['light', 'dark', 'auto'].includes(body?.theme)) out.theme = body.theme;
    if (['paradox', 'blue', 'red'].includes(body?.accent)) out.accent = body.accent;
    if (typeof body?.saveHistory === 'boolean') out.saveHistory = body.saveHistory;
    if (['ruby', 'emerald', 'cyber', 'golden'].includes(body?.palette)) out.palette = body.palette === 'golden' ? 'emerald' : body.palette;
    if (['uz', 'ru', 'en'].includes(body?.lang)) out.lang = body.lang;
    if (['left', 'right'].includes(body?.edgeSide)) out.edgeSide = body.edgeSide;
    for (const k of ['privacyMode', 'notifications', 'perfMode', 'edgeAssist']) if (typeof body?.[k] === 'boolean') out[k] = body[k];
    // MVP-024: 'ask' = offer AI per request (still needs consent each time); 'never' = AI is never offered or called.
    // 'auto' = standing consent; the server honours it only for an on-premise provider.
    if (['ask', 'never', 'auto'].includes(body?.aiConsent)) out.aiConsent = body.aiConsent;
    const u = /** @type {any} */ (this.db.prepare('SELECT settings FROM users WHERE id = ?').get(userId));
    const merged = { ...JSON.parse(u?.settings || '{}'), ...out };
    const name = body?.name !== undefined ? normName(body.name) : null;
    if (name !== null) this.db.prepare('UPDATE users SET name = ? WHERE id = ?').run(name, userId);
    this.db.prepare('UPDATE users SET settings = ? WHERE id = ?').run(JSON.stringify(merged), userId);
    return this.publicUser(this.db.prepare('SELECT * FROM users WHERE id = ?').get(userId));
  }

  /** @param {string} userId @param {any} body */
  async changePassword(userId, body, mfa = false) {
    const u = /** @type {any} */ (this.db.prepare('SELECT * FROM users WHERE id = ?').get(userId));
    await this.verify(u, body?.current);
    const pw = checkPassword(body?.password);
    const salt = randomBytes(16);
    const hash = await hashPw(pw, salt);
    this.db.prepare('UPDATE users SET salt = ?, passHash = ? WHERE id = ?').run(salt.toString('hex'), hash.toString('hex'), userId);
    // Other devices are signed out; this one gets a fresh session.
    this.db.prepare('DELETE FROM user_sessions WHERE userId = ?').run(userId);
    return this.startSession(userId, mfa ? 1 : 0);
  }

  // ---- MVP-024: account recovery with one-time codes
  /** @param {string} userId @param {string} code */
  #codeHash(userId, code) { return sha256(`recovery:${userId}:${normCode(code)}`); }

  /** New set of 8 codes (password re-check). Old codes stop working. Shown once, stored only as hashes. @param {string} userId @param {any} body */
  async recoveryCodes(userId, body) {
    const u = /** @type {any} */ (this.db.prepare('SELECT * FROM users WHERE id = ?').get(userId));
    await this.verify(u, body?.password);
    const codes = Array.from({ length: RECOVERY_COUNT }, () => newRecoveryCode());
    const at = this.now();
    this.db.exec('BEGIN IMMEDIATE');
    try {
      this.db.prepare('DELETE FROM recovery_codes WHERE userId = ?').run(userId);
      const ins = this.db.prepare('INSERT INTO recovery_codes (userId, codeHash, createdAt) VALUES (?,?,?)');
      for (const c of codes) ins.run(userId, this.#codeHash(userId, c), at);
      this.db.exec('COMMIT');
    } catch (e) { this.db.exec('ROLLBACK'); throw e; }
    return { codes, ...this.recoveryStatus(userId) };
  }

  /** @param {string} userId */
  recoveryStatus(userId) {
    const r = /** @type {any} */ (this.db.prepare('SELECT COUNT(*) AS total, SUM(CASE WHEN usedAt IS NULL THEN 1 ELSE 0 END) AS remaining, MAX(createdAt) AS createdAt FROM recovery_codes WHERE userId = ?').get(userId));
    return { total: Number(r.total), remaining: Number(r.remaining || 0), createdAt: r.createdAt ? new Date(Number(r.createdAt)).toISOString() : null };
  }

  /**
   * Forgotten password: login + one unused recovery code (+ TOTP when MFA is on) → new password,
   * every session revoked, the code burned. Errors never say which part was wrong; failures count
   * towards the same account lock as sign-in.
   * @param {any} body
   */
  async recover(body) {
    const fail = () => new AppError(401, 'recovery_invalid', 'Login yoki tiklash kodi noto‘g‘ri.');
    let login = '';
    try { login = normLogin(body?.login); } catch { await this.dummy; throw fail(); }
    const pw = checkPassword(body?.password);
    if (pw.toLowerCase().includes(login)) throw new AppError(422, 'password_weak', 'Parolda login bo‘lmasin.');
    const u = /** @type {any} */ (this.db.prepare('SELECT * FROM users WHERE login = ?').get(login));
    if (!u) { await this.dummy; throw fail(); }
    if (Number(u.lockedUntil) > this.now()) {
      const min = Math.ceil((Number(u.lockedUntil) - this.now()) / 60_000);
      throw new AppError(429, 'account_locked', `Juda ko‘p urinish. ${min} daqiqadan keyin qayta urinib ko‘ring.`, true);
    }
    const bump = () => {
      const failed = Number(u.failedCount) + 1;
      const lock = failed >= LOCK_AFTER ? this.now() + LOCK_MS : 0;
      this.db.prepare('UPDATE users SET failedCount = ?, lockedUntil = ? WHERE id = ?').run(lock ? 0 : failed, lock, u.id);
    };
    const row = /** @type {any} */ (this.db.prepare('SELECT id FROM recovery_codes WHERE userId = ? AND codeHash = ? AND usedAt IS NULL').get(u.id, this.#codeHash(u.id, String(body?.code ?? ''))));
    if (!row) { bump(); await this.dummy; throw fail(); }
    let step = 0;
    if (Number(u.mfaEnabled)) {
      if (!body?.totp) throw new AppError(401, 'mfa_required', 'Autentifikator ilovasidagi 6 xonali kodni kiriting.');
      step = this.box ? verifyTotp(this.box.open(String(u.mfaSecret)), String(body.totp), this.now(), Number(u.mfaLastStep)) : 0;
      if (!step) { bump(); throw new AppError(401, 'mfa_invalid', 'Kod noto‘g‘ri yoki eskirgan.'); }
    }
    const salt = randomBytes(16);
    const hash = await hashPw(pw, salt);
    this.db.exec('BEGIN IMMEDIATE');
    try {
      // the code is burned only if it was still unused at this moment (two parallel attempts → one wins)
      if (Number(this.db.prepare('UPDATE recovery_codes SET usedAt = ? WHERE id = ? AND usedAt IS NULL').run(this.now(), row.id).changes) !== 1) throw fail();
      this.db.prepare('UPDATE users SET salt = ?, passHash = ?, failedCount = 0, lockedUntil = 0, mfaLastStep = CASE WHEN ? > 0 THEN ? ELSE mfaLastStep END WHERE id = ?').run(salt.toString('hex'), hash.toString('hex'), step, step, u.id);
      this.db.prepare('DELETE FROM user_sessions WHERE userId = ?').run(u.id);
      this.db.exec('COMMIT');
    } catch (e) { try { this.db.exec('ROLLBACK'); } catch { /* already */ } throw e; }
    return { ...this.startSession(u.id, step ? 1 : 0), userId: String(u.id) };
  }

  /** @param {string} userId @param {any} body */
  async deleteAccount(userId, body) {
    const u = /** @type {any} */ (this.db.prepare('SELECT * FROM users WHERE id = ?').get(userId));
    await this.verify(u, body?.password);
    this.db.prepare('DELETE FROM users WHERE id = ?').run(userId); // sessions and checks cascade
  }

  /** @param {any} u @param {any} pw */
  async verify(u, pw) {
    const got = await hashPw(String(pw ?? '').slice(0, 128), Buffer.from(u.salt, 'hex'));
    const want = Buffer.from(u.passHash, 'hex');
    if (got.length !== want.length || !timingSafeEqual(got, want)) throw new AppError(403, 'bad_password', 'Joriy parol noto‘g‘ri.');
  }
}

/** @param {import('node:http').IncomingMessage} req */
export function readUserCookie(req) {
  const m = String(req.headers.cookie || '').match(/(?:^|;\s*)co_uid=([A-Za-z0-9_-]{20,64})/);
  return m ? m[1] : '';
}
/** @param {import('node:http').ServerResponse} res @param {string} t @param {boolean} [secure] */
export function setUserCookie(res, t, secure = false) {
  res.setHeader('Set-Cookie', `${COOKIE}=${t}; HttpOnly; SameSite=Strict; Path=/api; Max-Age=${SESSION_TTL_MS / 1000}${secure ? '; Secure' : ''}`);
}
/** @param {import('node:http').ServerResponse} res @param {boolean} [secure] */
export function clearUserCookie(res, secure = false) {
  res.setHeader('Set-Cookie', `${COOKIE}=; HttpOnly; SameSite=Strict; Path=/api; Max-Age=0${secure ? '; Secure' : ''}`);
}
