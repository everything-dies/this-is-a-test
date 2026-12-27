import { readFileSync, writeFileSync, mkdirSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
const root = new URL('../', import.meta.url);
const files = ['schema.mjs', 'adapter.mjs', 'rehydrate.mjs', 'drift.mjs', 'privacy.mjs', 'exporters.mjs'];
mkdirSync(new URL('extension/shared/', root), {recursive:true});
let stale = false;
for (const file of files) {
  const source = readFileSync(new URL(`src/${file}`, root), 'utf8');
  const dest = new URL(`extension/shared/${file}`, root);
  if (process.argv.includes('--check')) {
    let actual; try { actual = readFileSync(dest, 'utf8'); } catch { /* Missing copy. */ }
    if (actual !== source) { console.error(`Out of sync: ${fileURLToPath(dest)}`); stale = true; }
  } else writeFileSync(dest, source);
}
if (stale) process.exitCode = 1;
