// Pravi bazu iz početka: briše sve tabele i primenjuje šemu.
// Upotreba: node scripts/db-init.mjs [--remote]
import { readFileSync, writeFileSync, mkdirSync } from 'node:fs';
import { execFileSync } from 'node:child_process';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const koren = join(dirname(fileURLToPath(import.meta.url)), '..');
const udaljeno = process.argv.includes('--remote');

export function wrangler(args) {
  // Bez ljuske (npx.cmd je traži na Windows-u): putanja projekta može da sadrži razmake.
  execFileSync(process.execPath, [join(koren, 'node_modules/wrangler/bin/wrangler.js'), ...args], { cwd: koren, stdio: 'inherit' });
}

export function izvrsiFajl(putanja, remote = udaljeno) {
  wrangler(['d1', 'execute', 'arhiva-sl', remote ? '--remote' : '--local', '--yes', `--file=${putanja}`]);
}

export function napraviSemu(remote = udaljeno) {
  const sema = readFileSync(join(koren, 'db/schema.sql'), 'utf8');
  const fts = readFileSync(join(koren, 'db/sqlite_fts.sql'), 'utf8');
  const tabele = [...(sema + fts).matchAll(/CREATE (?:VIRTUAL )?TABLE (\w+)/g)].map((m) => m[1]);
  // Brišu se i kopije stanja posle seed-a (demo reset).
  const brisanje = ['PRAGMA defer_foreign_keys = on;']
    .concat([...tabele].reverse().flatMap((t) => [`DROP TABLE IF EXISTS seed_${t};`, `DROP TABLE IF EXISTS ${t};`]))
    .join('\n');
  const izlaz = join(koren, 'scripts/seed/out');
  mkdirSync(izlaz, { recursive: true });
  const fajl = join(izlaz, '00-sema.sql');
  writeFileSync(fajl, brisanje + '\n' + sema + '\n' + fts);
  izvrsiFajl(fajl, remote);
}

if (process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1]) {
  napraviSemu();
}
