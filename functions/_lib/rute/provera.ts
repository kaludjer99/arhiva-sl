// "Proveri dokument": po ID-ju pregleda (kod sa žiga ili QR) ili po SHA-256 fajla (hash računa pregledač; fajl se ne šalje).
// Korisnik ne saznaje kome je primerak izdat; to vidi samo admin kroz "utvrđivanje izvora".
import { Hono } from 'hono';
import { jeKodPregleda } from '../../../src/core/pomocno';
import { jedan, meta } from '../db';
import { upisiLog } from '../log';
import { prijavljen } from '../sesija';
import { Greska, type App } from '../tipovi';

export const provera = new Hono<App>();
provera.use('/provera', prijavljen);

interface Pogodak { dokument_id: number; broj: string; tip: string; telo: string; telo_id: number; verzija: number; okaceno: string; poslednja: number; status: string; povucen: number }
const SELECT = `SELECT d.id AS dokument_id, d.broj, d.tip, t.naziv AS telo, t.id AS telo_id, v.broj AS verzija, v.okaceno, d.status, d.povucen,
  (SELECT MAX(v2.broj) FROM verzija v2 WHERE v2.dokument_id = d.id) AS poslednja
  FROM verzija v JOIN dokument d ON d.id = v.dokument_id JOIN telo t ON t.id = d.telo_id`;

provera.post('/provera', async (c) => {
  const ja = c.get('ja');
  const db = c.env.DB;
  const { kod, sha256 } = await c.req.json<{ kod?: string; sha256?: string }>();
  const k = String(kod ?? '').toUpperCase().trim();
  const h = String(sha256 ?? '').toLowerCase().trim();
  const imaKod = jeKodPregleda(k);
  const imaHash = /^[0-9a-f]{64}$/.test(h);
  if (!imaKod && !imaHash) throw new Greska(400, 'Unesite ID sa žiga (npr. 7KQ-4MX-92P) ili izaberite fajl.');

  let ishod: 'verna' | 'izmenjena' | 'ne_postoji' | 'kod' = 'ne_postoji';
  let nacin = '';
  let p: Pogodak | null = null;
  if (imaHash) {
    // 1) Primerak sa žigom (preuzet iz Arhive), 2) original verzije, 3) PDF za pregled, 4) cenzurisano stanje.
    p = await jedan<Pogodak>(db, `${SELECT} JOIN pregled pr ON pr.verzija_id = v.id WHERE pr.sha256_primerka = ? LIMIT 1`, h); if (p) nacin = 'primerak';
    if (!p) { p = await jedan<Pogodak>(db, `${SELECT} WHERE v.sha256_original = ? LIMIT 1`, h); if (p) nacin = 'original'; }
    if (!p) { p = await jedan<Pogodak>(db, `${SELECT} JOIN fajl f ON f.id = v.pdf_fajl_id OR f.id = v.izvorni_fajl_id WHERE f.sha256 = ? LIMIT 1`, h); if (p) nacin = 'original'; }
    if (!p) { p = await jedan<Pogodak>(db, `${SELECT} JOIN cenzura_stanje cs ON cs.verzija_id = v.id WHERE cs.sha256 = ? LIMIT 1`, h); if (p) nacin = 'cenzurisana'; }
    if (p) ishod = 'verna';
    else if (imaKod) {
      // Fajl nosi ID pregleda (u metapodacima ili QR-u), ali hash se ne poklapa: dokument postoji, fajl je izmenjen.
      p = await jedan<Pogodak>(db, `${SELECT} JOIN pregled pr ON pr.verzija_id = v.id WHERE pr.kod = ? LIMIT 1`, k);
      if (p) { ishod = 'izmenjena'; nacin = 'kod'; }
    }
  } else {
    p = await jedan<Pogodak>(db, `${SELECT} JOIN pregled pr ON pr.verzija_id = v.id WHERE pr.kod = ? LIMIT 1`, k);
    if (p) { ishod = 'kod'; nacin = 'kod'; }
  }
  // Nedovršene objave se ne potvrđuju spolja.
  if (p && p.status !== 'objavljena') { p = null; ishod = 'ne_postoji'; }

  await upisiLog(db, meta(c), {
    korisnik_id: ja.id, akcija: 'provera_dokumenta', telo_id: p?.telo_id ?? null, dokument_id: p?.dokument_id ?? null, dokument_broj: p?.broj ?? null, verzija: p?.verzija ?? null,
    podaci: { ishod, nacin: imaHash ? 'fajl' : 'kod' }, pretraga: [`${ja.ime} ${ja.prezime}`],
  });
  return c.json({
    ishod, nacin,
    dokument: p ? { id: p.dokument_id, broj: p.broj, tip: p.tip, telo: p.telo, verzija: p.verzija, okaceno: p.okaceno, poslednja_verzija: p.poslednja, povucen: !!p.povucen } : null,
    tehnicki: { sha256: imaHash ? h : null, kod: imaKod ? k : null },
  });
});
