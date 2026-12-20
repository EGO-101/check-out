// @ts-check
/**
 * MVP-029 — encrypted backup and verified restore of the server data directory.
 *
 * Container (`.cobak`): "COBAK1" | salt(16) | iv(12) | tag(16) | AES-256-GCM( header-len(4) | header JSON | file bytes… ).
 * The key is derived with scrypt from a passphrase that comes only from the caller (env CHECKOUT_BACKUP_KEY in the CLI);
 * nothing in the container is readable without it, and any changed byte fails the GCM tag.
 * Databases are copied with SQLite's online backup API, so a backup can run while the server is up.
 * Restore: decrypt → check every file's SHA-256 → refuse a backup whose schema is newer than this code →
 * `PRAGMA integrity_check` on the copies → move the current files aside (`*.pre-restore-<ts>`) → put the copies in place.
 * The server must be stopped for a restore (the CLI checks the health endpoint).
 */
import fs from 'node:fs';
import path from 'node:path';
import { createCipheriv, createDecipheriv, createHash, randomBytes, scryptSync } from 'node:crypto';
import { DatabaseSync, backup as sqliteBackup } from 'node:sqlite';
import { MIGRATIONS } from '../db.js';

const MAGIC = Buffer.from('COBAK1');
/** Files a restore can bring back. mfa.key is needed to open the sealed MFA secrets in checkout.db. */
export const BACKUP_FILES = Object.freeze(['checkout.db', 'sim-partner.db', 'mfa.key']);
const DBS = new Set(['checkout.db', 'sim-partner.db']);

/** @param {string} pass @param {Buffer} salt */
function keyFrom(pass, salt) {
  if (typeof pass !== 'string' || pass.length < 16) throw new Error('backup_key_weak: kalit kamida 16 belgi bo‘lishi kerak');
  return scryptSync(pass, salt, 32, { N: 1 << 15, r: 8, p: 1, maxmem: 64 * 1024 * 1024 });
}
const sha = (/** @type {Buffer} */ b) => createHash('sha256').update(b).digest('hex');

/** Applied migration ids of a database file. @param {string} file */
function schemaOf(file) {
  const db = new DatabaseSync(file, { readOnly: true });
  try {
    const has = db.prepare("SELECT name FROM sqlite_master WHERE type='table' AND name='schema_migrations'").get();
    return has ? /** @type {any[]} */ (db.prepare('SELECT id FROM schema_migrations ORDER BY id').all()).map((r) => String(r.id)) : [];
  } finally { db.close(); }
}

/**
 * @param {string} dataDir
 * @param {string} outFile
 * @param {string} pass
 * @param {{now?:()=>number, release?:string}} [opt]
 * @returns {Promise<{file:string, bytes:number, header:any}>}
 */
export async function createBackup(dataDir, outFile, pass, opt = {}) {
  const now = opt.now ?? Date.now;
  const tmp = fs.mkdtempSync(path.join(path.dirname(path.resolve(outFile)), '.cobak-'));
  try {
    /** @type {{name:string, size:number, sha256:string}[]} */ const files = []; const parts = [];
    for (const name of BACKUP_FILES) {
      const src = path.join(dataDir, name);
      if (!fs.existsSync(src)) continue;
      let buf;
      if (DBS.has(name)) {
        const db = new DatabaseSync(src);
        try { await sqliteBackup(db, path.join(tmp, name)); } finally { db.close(); }
        buf = fs.readFileSync(path.join(tmp, name));
      } else buf = fs.readFileSync(src);
      files.push({ name, size: buf.length, sha256: sha(buf) }); parts.push(buf);
    }
    if (!files.some((f) => f.name === 'checkout.db')) throw new Error('backup_no_db: checkout.db topilmadi');
    const header = { format: 1, createdAt: new Date(now()).toISOString(), release: opt.release ?? null, schema: schemaOf(path.join(tmp, 'checkout.db')), files };
    const h = Buffer.from(JSON.stringify(header), 'utf8'); const hl = Buffer.alloc(4); hl.writeUInt32BE(h.length);
    const salt = randomBytes(16); const iv = randomBytes(12);
    const c = createCipheriv('aes-256-gcm', keyFrom(pass, salt), iv);
    const enc = Buffer.concat([c.update(Buffer.concat([hl, h, ...parts])), c.final()]);
    const out = Buffer.concat([MAGIC, salt, iv, c.getAuthTag(), enc]);
    fs.writeFileSync(outFile + '.part', out, { mode: 0o600 });
    fs.renameSync(outFile + '.part', outFile);
    return { file: outFile, bytes: out.length, header };
  } finally { fs.rmSync(tmp, { recursive: true, force: true }); }
}

/** Decrypt and check a backup without touching any data. @param {string} file @param {string} pass */
export function readBackup(file, pass) {
  const b = fs.readFileSync(file);
  if (b.length < 50 || !b.subarray(0, 6).equals(MAGIC)) throw new Error('backup_format: CHECK-OUT backup emas');
  const salt = b.subarray(6, 22), iv = b.subarray(22, 34), tag = b.subarray(34, 50);
  const d = createDecipheriv('aes-256-gcm', keyFrom(pass, salt), iv); d.setAuthTag(tag);
  let plain;
  try { plain = Buffer.concat([d.update(b.subarray(50)), d.final()]); } catch { throw new Error('backup_auth: kalit noto‘g‘ri yoki fayl buzilgan'); }
  const hl = plain.readUInt32BE(0);
  const header = JSON.parse(plain.subarray(4, 4 + hl).toString('utf8'));
  /** @type {Map<string, Buffer>} */ const files = new Map(); let off = 4 + hl;
  for (const f of header.files) {
    const buf = plain.subarray(off, off + f.size); off += f.size;
    if (buf.length !== f.size || sha(buf) !== f.sha256) throw new Error(`backup_hash: ${f.name} mos emas`);
    if (!BACKUP_FILES.includes(f.name)) throw new Error(`backup_file: ${f.name}`);
    files.set(f.name, buf);
  }
  const known = new Set(MIGRATIONS.map((m) => m.id));
  const newer = header.schema.filter((/** @type {string} */ id) => !known.has(id));
  return { header, files, newer };
}

/**
 * @param {string} file
 * @param {string} dataDir
 * @param {string} pass
 * @param {{now?:()=>number}} [opt]
 */
export function restoreBackup(file, dataDir, pass, opt = {}) {
  const now = opt.now ?? Date.now;
  const { header, files, newer } = readBackup(file, pass);
  if (newer.length) throw new Error(`backup_schema_newer: backup bu koddan yangi sxemada (${newer.join(', ')}). Avval mos versiyani deploy qiling.`);
  fs.mkdirSync(dataDir, { recursive: true });
  const stage = fs.mkdtempSync(path.join(dataDir, '.restore-'));
  try {
    for (const [name, buf] of files) {
      fs.writeFileSync(path.join(stage, name), buf, { mode: 0o600 });
      if (DBS.has(name)) {
        const db = new DatabaseSync(path.join(stage, name));
        try {
          const ok = String(/** @type {any} */ (db.prepare('PRAGMA integrity_check').get())?.integrity_check);
          if (ok !== 'ok') throw new Error(`backup_integrity: ${name}: ${ok}`);
        } finally { db.close(); }
      }
    }
    const stamp = new Date(now()).toISOString().replace(/[:.]/g, '-');
    const moved = [];
    for (const name of files.keys()) {
      for (const suf of ['', '-wal', '-shm']) {
        const cur = path.join(dataDir, name + suf);
        if (fs.existsSync(cur)) { const aside = `${cur}.pre-restore-${stamp}`; fs.renameSync(cur, aside); moved.push(aside); }
      }
      fs.renameSync(path.join(stage, name), path.join(dataDir, name));
    }
    return { restored: [...files.keys()], movedAside: moved.map((m) => path.basename(m)), header };
  } finally { fs.rmSync(stage, { recursive: true, force: true }); }
}
