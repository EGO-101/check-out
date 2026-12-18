// @ts-check
/**
 * E2E runner: build → start the local server on a free port with a throw-away data
 * directory (path contains a space) → run Playwright on the installed Google Chrome
 * (channel "chrome") → write docs/evidence/e2e-results.json (+ junit).
 * No external network: every request outside 127.0.0.1 is aborted by the specs.
 */
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawn, spawnSync } from 'node:child_process';
import { randomBytes } from 'node:crypto';
import { fileURLToPath } from 'node:url';
import { startServer } from '../apps/api/server.js';
import { MockProvider } from '../apps/api/services/ai-providers/mock.js';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const b = spawnSync(process.execPath, [path.join(root, 'tools', 'build.mjs')], { stdio: 'inherit' });
if (b.status !== 0) process.exit(b.status ?? 1);

const dataDir = fs.mkdtempSync(path.join(os.tmpdir(), 'checkout e2e '));
// AI DEMO mode with the deterministic mock provider: no external network in E2E.
const srv = await startServer({ port: 0, dataDir, quiet: true, aiProvider: new MockProvider() });
process.env.BASE_URL = srv.origin;
// MVP-022: one moderator account for the appeal flow, random password, this run only.
const modPass = `m-${randomBytes(9).toString('hex')}`;
await srv.accounts.register({ login: 'e2e_moderator', password: modPass });
srv.db.prepare("UPDATE users SET role = 'moderator' WHERE login = 'e2e_moderator'").run();
process.env.E2E_MOD_LOGIN = 'e2e_moderator';
process.env.E2E_MOD_PASSWORD = modPass;
const adminPass = `a-${randomBytes(9).toString('hex')}`;
await srv.accounts.register({ login: 'e2e_admin', password: adminPass });
srv.db.prepare("UPDATE users SET role = 'admin' WHERE login = 'e2e_admin'").run();
process.env.E2E_ADMIN_LOGIN = 'e2e_admin';
process.env.E2E_ADMIN_PASSWORD = adminPass;
const admin2Pass = `b-${randomBytes(9).toString('hex')}`;
await srv.accounts.register({ login: 'e2e_admin2', password: admin2Pass });
srv.db.prepare("UPDATE users SET role = 'admin' WHERE login = 'e2e_admin2'").run();
process.env.E2E_ADMIN2_LOGIN = 'e2e_admin2';
process.env.E2E_ADMIN2_PASSWORD = admin2Pass;
// MVP-003: a second server in production data mode, on its own data directory.
const prodDir = fs.mkdtempSync(path.join(os.tmpdir(), 'checkout e2e prod '));
const prod = await startServer({ port: 0, dataDir: prodDir, quiet: true, dataMode: 'production' });
process.env.PROD_BASE_URL = prod.origin;
// async spawn: the in-process server must keep serving while Playwright runs
const cli = path.join(root, 'node_modules', '@playwright', 'test', 'cli.js');
const code = await new Promise((resolve) => {
  const child = spawn(process.execPath, [cli, 'test', '-c', 'tests/e2e/playwright.config.mjs', ...process.argv.slice(2)], { cwd: root, stdio: 'inherit', env: process.env });
  child.on('exit', (c) => resolve(c ?? 1));
});
await srv.close();
await prod.close();
fs.rmSync(dataDir, { recursive: true, force: true });
fs.rmSync(prodDir, { recursive: true, force: true });
process.exit(code);
