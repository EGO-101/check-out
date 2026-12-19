// MVP-020 release generation: runs the AI adversarial & privacy suite and writes the release evidence.
// Exit code 1 if any case fails, so `npm run package` / CI can gate a release on it.
// Output: CHECK-OUT-Progress/evidence/MVP-020/adversarial-report.{md,json}
import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';
import { fileURLToPath } from 'node:url';
import { runAdversarial, SUITE_META } from '../tests/adversarial/suite.mjs';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const out = path.join(root, 'CHECK-OUT-Progress', 'evidence', 'MVP-020');
const results = await runAdversarial();
const failed = results.filter((r) => !r.pass);
const env = `${os.type()} ${os.release()}, Node ${process.version}`;
const at = new Date().toISOString();
const groups = [...new Set(results.map((r) => r.group))];
const md = [
  '# MVP-020 — AI adversarial va privacy suite (release hisobot)', '',
  `- Sana: ${at}`, `- Muhit: ${env}`, `- Prompt: ${SUITE_META.promptVersion} · schema ${SUITE_META.schemaVersion}`,
  `- Natija: **${results.length - failed.length}/${results.length} PASS**${failed.length ? ` · **${failed.length} FAIL**` : ''}`, '',
  '| Guruh | PASS | Jami |', '|---|---|---|',
  ...groups.map((g) => `| ${g} | ${results.filter((r) => r.group === g && r.pass).length} | ${results.filter((r) => r.group === g).length} |`), '',
  '| ID | Guruh | Holat | Natija |', '|---|---|---|---|',
  ...results.map((r) => `| ${r.id} | ${r.group} | ${r.title.replace(/\|/g, '/')} | ${r.pass ? 'PASS' : `FAIL: ${r.detail}`} |`), '',
  'Qayta yaratish: `npm run ai:adversarial`. CI darvozasi: `tests/unit/ai-adversarial.test.mjs`.', '',
].join('\n');
fs.mkdirSync(out, { recursive: true });
fs.writeFileSync(path.join(out, 'adversarial-report.md'), md);
fs.writeFileSync(path.join(out, 'adversarial-report.json'), JSON.stringify({ at, env, ...SUITE_META, total: results.length, failed: failed.length, results }, null, 2));
console.log(`ai-adversarial: ${results.length - failed.length}/${results.length} PASS → ${path.relative(root, out)}`);
for (const f of failed) console.log(`  FAIL ${f.id} ${f.title}: ${f.detail}`);
process.exitCode = failed.length ? 1 : 0;
