// MVP-029 CLI: encrypted backup / verify / restore of the server data directory.
//   CHECKOUT_BACKUP_KEY=<16+ chars> node tools/backup.mjs backup  [out.cobak]
//   CHECKOUT_BACKUP_KEY=...         node tools/backup.mjs verify  <file.cobak>
//   CHECKOUT_BACKUP_KEY=...         node tools/backup.mjs restore <file.cobak> [--yes]   (server must be stopped)
// Data dir: CHECKOUT_DATA_DIR or ./.data. The key is never written anywhere; keep it in a password manager.
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { createBackup, readBackup, restoreBackup } from '../apps/api/services/backup.js';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const dataDir = process.env.CHECKOUT_DATA_DIR || path.join(root, '.data');
const key = process.env.CHECKOUT_BACKUP_KEY || '';
const [cmd, file] = process.argv.slice(2);
const fail = (/** @type {string} */ m) => { process.stderr.write(m + '\n'); process.exit(1); };
if (!key) fail('CHECKOUT_BACKUP_KEY o‘rnatilmagan (kamida 16 belgi).');

try {
  if (cmd === 'backup') {
    const out = file || path.join(root, 'backups', `checkout-${new Date().toISOString().replace(/[:.]/g, '-')}.cobak`);
    (await import('node:fs')).mkdirSync(path.dirname(out), { recursive: true });
    const r = await createBackup(dataDir, out, key, { release: process.env.CHECKOUT_RELEASE });
    console.log(`backup OK: ${path.relative(root, r.file)} · ${r.bytes} bayt · ${r.header.files.map((/** @type {any} */ f) => f.name).join(', ')} · sxema ${r.header.schema.at(-1)}`);
  } else if (cmd === 'verify') {
    if (!file) fail('fayl ko‘rsatilmagan');
    const { header, newer } = readBackup(file, key);
    console.log(`verify OK: ${header.createdAt} · ${header.files.length} fayl · sxema ${header.schema.at(-1)}${newer.length ? ` · DIQQAT: bu koddan yangi migratsiyalar: ${newer.join(', ')}` : ''}`);
  } else if (cmd === 'restore') {
    if (!file) fail('fayl ko‘rsatilmagan');
    if (!process.argv.includes('--yes')) fail('Restore joriy ma’lumotni almashtiradi (eskisi *.pre-restore-* bo‘lib qoladi). Davom etish uchun --yes qo‘shing.');
    const port = Number(process.env.PORT || 5178);
    const up = await fetch(`http://127.0.0.1:${port}/api/health`, { signal: AbortSignal.timeout(800) }).then(() => true, () => false);
    if (up) fail(`Server ${port}-portda ishlayapti. Avval to‘xtating.`);
    const r = restoreBackup(file, dataDir, key);
    console.log(`restore OK: ${r.restored.join(', ')} · chetga olindi: ${r.movedAside.join(', ') || '—'} · backup ${r.header.createdAt}`);
  } else fail('Buyruq: backup | verify | restore');
} catch (e) { fail(String(/** @type {any} */ (e)?.message || e)); }
