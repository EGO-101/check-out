// @ts-check
/**
 * Give an existing account a role: node tools/make-admin.mjs <login> [admin|moderator|user]
 * The account must be created in the app first. Works on the local database (.data/checkout.db),
 * or on CHECKOUT_DATA_DIR. The change is written to the audit log as a "system" action.
 */
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { openDb } from '../apps/api/db.js';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const [login, role = 'admin'] = process.argv.slice(2);
if (!login || !['admin', 'moderator', 'user'].includes(role)) {
  process.stderr.write('Foydalanish: npm run make-admin -- <login> [admin|moderator|user]\n');
  process.exit(2);
}
const db = openDb(path.join(process.env.CHECKOUT_DATA_DIR || path.join(root, '.data'), 'checkout.db'));
const r = db.prepare('UPDATE users SET role = ? WHERE login = ?').run(role, login.toLowerCase());
if (!r.changes) { process.stderr.write(`“${login}” loginli hisob topilmadi. Avval ilovada ro‘yxatdan o‘ting.\n`); process.exit(1); }
db.prepare('INSERT INTO audit_logs (actorId, action, target, detail, at) VALUES (NULL, ?, ?, ?, ?)').run('user.role', login, JSON.stringify({ to: role, via: 'cli' }), Date.now());
db.close();
process.stdout.write(`${login} → ${role}\n`);
