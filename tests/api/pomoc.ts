// API pozivi nad privremenom lokalnom D1 bazom (u memoriji). Ne dira .wrangler ni udaljenu bazu.
import { readFileSync } from 'node:fs';
import { getPlatformProxy } from 'wrangler';
import { app } from '../../functions/_lib/app';

const LOZINKA = 'test-lozinka';

/** Deli SQL na naredbe; ne seče unutar navodnika ni komentara. */
export function naredbe(sql: string): string[] {
  const izlaz: string[] = [];
  let pocetak = 0;
  let navod = false;
  for (let i = 0; i < sql.length; i++) {
    if (sql[i] === "'") navod = !navod;
    else if (!navod && sql[i] === '-' && sql[i + 1] === '-') i = sql.indexOf('\n', i);
    else if (!navod && sql[i] === ';') { izlaz.push(sql.slice(pocetak, i)); pocetak = i + 1; }
  }
  return izlaz.map((s) => s.trim()).filter(Boolean);
}

export async function pripremi(opcije: { fajlovi?: boolean } = {}) {
  const proxy = await getPlatformProxy<{ DB: D1Database }>({ persist: false });
  const db = proxy.env.DB;
  const spisak = ['db/schema.sql', 'db/sqlite_fts.sql', 'scripts/seed/out/01-podaci.sql', ...(opcije.fajlovi ? ['scripts/seed/out/02-fajlovi.sql'] : []), 'scripts/seed/out/03-snimak.sql'];
  const sve = spisak.flatMap((f) => naredbe(readFileSync(f, 'utf8'))).filter((s) => !/PRAGMA defer/.test(s));
  for (let i = 0; i < sve.length; i += 40) {
    await db.batch([db.prepare('PRAGMA defer_foreign_keys = on'), ...sve.slice(i, i + 40).map((s) => db.prepare(s))]);
  }
  const env = { DB: db, DEMO_PASSWORD: LOZINKA, DEMO_REZIM: 'da' };

  const kolacic = (r: Response) => (r.headers.get('set-cookie') ?? '').split(';')[0];
  const zaglavlja = (dodatno: Record<string, string>) => ({ 'X-Arhiva': '1', 'Content-Type': 'application/json', 'CF-IPCountry': 'RS', 'User-Agent': 'Chrome/1 Windows', ...dodatno });
  const sirovo = (metod: string, p: string, telo?: unknown, z: Record<string, string> = {}) =>
    app.request('/api' + p, { method: metod, headers: zaglavlja(z), body: metod === 'GET' ? undefined : JSON.stringify(telo ?? {}) }, env);

  const prolaz = kolacic(await sirovo('POST', '/demo/prolaz', { lozinka: LOZINKA }));

  async function prijavi(id: number, z: Record<string, string> = {}) {
    const r = await sirovo('POST', '/demo/prijava', { korisnik_id: id }, { Cookie: prolaz, ...z });
    if (r.status !== 200) throw new Error(`Prijava ${id}: ${r.status} ${await r.text()}`);
    const { csrf } = (await r.json()) as { csrf: string };
    const Cookie = `${prolaz}; ${kolacic(r)}`;
    const zovi = async (metod: string, p: string, telo?: unknown) => {
      const o = await sirovo(metod, p, telo, { Cookie, 'X-CSRF': csrf });
      const json = (o.headers.get('content-type') ?? '').includes('json');
      return { status: o.status, zaglavlja: o.headers, telo: (json ? await o.json() : new Uint8Array(await o.arrayBuffer())) as any };
    };
    return { get: (p: string) => zovi('GET', p), post: (p: string, t?: unknown) => zovi('POST', p, t), put: (p: string, t?: unknown) => zovi('PUT', p, t), Cookie };
  }
  const red = <T = any>(sql: string, ...p: unknown[]) => db.prepare(sql).bind(...p).first() as Promise<T>;
  const redovi = async <T = any>(sql: string, ...p: unknown[]) => (await db.prepare(sql).bind(...p).all()).results as T[];
  return { db, env, sirovo, prolaz, prijavi, red, redovi, kraj: () => proxy.dispose() };
}
export type Okruzenje = Awaited<ReturnType<typeof pripremi>>;
