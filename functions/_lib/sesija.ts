import { getCookie, setCookie, deleteCookie } from 'hono/cookie';
import { createMiddleware } from 'hono/factory';
import { uHex, sha256Hex } from '../../src/core/lanac';
import { jedan, sve, sada, pre, SAT, MINUT } from './db';
import { Greska, type App, type PrijavljenKorisnik } from './tipovi';

export const NEAKTIVNOST_MS = 8 * SAT;
export const APSOLUTNO_MS = 24 * SAT;
const KOLACIC = 'sid';

function nasumicno(bajtova = 32): string {
  return uHex(crypto.getRandomValues(new Uint8Array(bajtova)).buffer as ArrayBuffer);
}

export const opcijeKolacica = {
  httpOnly: true,
  secure: true,
  sameSite: 'Strict' as const,
  path: '/',
};

export async function napraviSesiju(
  c: Parameters<typeof setCookie>[0],
  db: D1Database,
  korisnikId: number,
  m: { ip: string | null; zemlja: string | null; uredjaj: string },
) {
  const token = nasumicno();
  const csrf = nasumicno(16);
  const t = sada();
  const istice = new Date(Date.now() + APSOLUTNO_MS).toISOString();
  await db
    .prepare(
      `INSERT INTO sesija (token_hash, korisnik_id, csrf, kreirana, poslednja_aktivnost, istice, ip, zemlja, uredjaj)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    )
    .bind(await sha256Hex(token), korisnikId, csrf, t, t, istice, m.ip, m.zemlja, m.uredjaj)
    .run();
  setCookie(c, KOLACIC, token, { ...opcijeKolacica, maxAge: APSOLUTNO_MS / 1000 });
  return { csrf };
}

export function obrisiKolacicSesije(c: Parameters<typeof deleteCookie>[0]) {
  deleteCookie(c, KOLACIC, opcijeKolacica);
}

interface RedSesije {
  sesija_id: number;
  csrf: string;
  poslednja_aktivnost: string;
  istice: string;
  ponistena: number;
  id: number;
  uloga: 'korisnik' | 'admin';
  ime: string;
  prezime: string;
  email: string;
  aktivan: number;
  zakljucan: number;
  pismo: 'cir' | 'lat';
  dnevni_sazetak: 'neodluceno' | 'da' | 'ne';
}

export async function ucitajKorisnika(db: D1Database, token: string): Promise<PrijavljenKorisnik | null> {
  const r = await jedan<RedSesije>(
    db,
    `SELECT s.id AS sesija_id, s.csrf, s.poslednja_aktivnost, s.istice, s.ponistena,
            k.id, k.uloga, k.ime, k.prezime, k.email, k.aktivan, k.zakljucan, k.pismo, k.dnevni_sazetak
     FROM sesija s JOIN korisnik k ON k.id = s.korisnik_id WHERE s.token_hash = ?`,
    await sha256Hex(token),
  );
  if (!r) return null;
  const t = sada();
  if (r.ponistena || r.istice <= t || r.poslednja_aktivnost <= pre(NEAKTIVNOST_MS)) return null;
  if (!r.aktivan || r.zakljucan) return null;
  if (r.poslednja_aktivnost <= pre(5 * MINUT)) {
    await db.prepare('UPDATE sesija SET poslednja_aktivnost = ? WHERE id = ?').bind(t, r.sesija_id).run();
  }
  const tela =
    r.uloga === 'korisnik'
      ? (await sve<{ telo_id: number }>(db, 'SELECT telo_id FROM clanstvo WHERE korisnik_id = ? AND do IS NULL', r.id)).map((x) => x.telo_id)
      : [];
  return {
    id: r.id,
    uloga: r.uloga,
    aktivan: !!r.aktivan,
    zakljucan: !!r.zakljucan,
    tela,
    ime: r.ime,
    prezime: r.prezime,
    email: r.email,
    pismo: r.pismo,
    dnevni_sazetak: r.dnevni_sazetak,
    sesijaId: r.sesija_id,
    csrf: r.csrf,
  };
}

/** Zahteva prijavljenog korisnika ili admina; za izmene proverava CSRF token. */
export const prijavljen = createMiddleware<App>(async (c, next) => {
  if (c.get('ja')) return next(); // već provereno u ranijoj grupi ruta
  const token = getCookie(c, KOLACIC);
  const ja = token ? await ucitajKorisnika(c.env.DB, token) : null;
  if (!ja) throw new Greska(401, 'Sesija je istekla. Prijavite se ponovo.', 'sesija');
  if (c.req.method !== 'GET' && c.req.header('X-CSRF') !== ja.csrf) {
    throw new Greska(403, 'Neispravan bezbednosni token. Osvežite stranu.', 'csrf');
  }
  c.set('ja', ja);
  await next();
});

export const samoKorisnik = createMiddleware<App>(async (c, next) => {
  if (c.get('ja').uloga !== 'korisnik') throw new Greska(403, 'Ova radnja je samo za korisnike.');
  await next();
});

export const samoAdmin = createMiddleware<App>(async (c, next) => {
  if (c.get('ja').uloga !== 'admin') throw new Greska(403, 'Ova radnja je samo za admine.');
  await next();
});
