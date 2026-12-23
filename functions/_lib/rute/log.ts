// Pretraga loga (admin: sve; korisnik: sopstvene akcije i istorija dokumenta) i sirovi lanac za proveru integriteta.
import { Hono } from 'hono';
import { normalizuj } from '../../../src/core/pismo';
import { pocetakDana } from '../../../src/core/pomocno';
import { mozeKorisnik, ucitaj } from '../katalog';
import { prijavljen, samoAdmin } from '../sesija';
import { Greska, type App } from '../tipovi';

export const log = new Hono<App>();
for (const p of ['/log', '/log/*']) log.use(p, prijavljen);

/** Akcije koje korisnik vidi u istoriji dokumenta (ne i ko ga je otvarao: to je u "ko je video"). */
const ISTORIJA_DOKUMENTA = ['kacenje', 'potvrda_objave', 'nova_verzija', 'promena_statusa_odluke', 'promena_roka_cenzure', 'cenzura_istekla', 'povlacenje_dokumenta', 'prijava_neslaganja', 'neslaganje_reseno'];

/** Filteri "od" i "do" su dani po Beogradu; oba dana su uključena. */
const JE_DAN = /^\d{4}-\d{2}-\d{2}$/;

log.get('/log', async (c) => {
  const ja = c.get('ja');
  const db = c.env.DB;
  const q = c.req.query();
  const uslovi: string[] = [];
  const par: unknown[] = [];
  const jeAdmin = ja.uloga === 'admin';

  if (!jeAdmin) {
    if (q.dokument) {
      const [u] = await ucitaj(db, 'id = ?', Number(q.dokument));
      if (!u || !mozeKorisnik(ja, u)) throw new Greska(404, 'Dokument ne postoji.');
      uslovi.push('l.dokument_id = ?', 'l.akcija IN (SELECT value FROM json_each(?))');
      par.push(Number(q.dokument), JSON.stringify(ISTORIJA_DOKUMENTA));
    } else {
      uslovi.push('l.korisnik_id = ?');
      par.push(ja.id);
    }
  } else {
    if (q.osoba) { uslovi.push('l.korisnik_id = ?'); par.push(Number(q.osoba)); }
    if (q.dokument) { uslovi.push('l.dokument_id = ?'); par.push(Number(q.dokument)); }
    if (q.zemlja) { uslovi.push('l.zemlja = ?'); par.push(q.zemlja.toUpperCase()); }
  }
  if (q.telo) { uslovi.push('l.telo_id = ?'); par.push(Number(q.telo)); }
  if (q.vrsta) { uslovi.push('l.akcija IN (SELECT value FROM json_each(?))'); par.push(JSON.stringify(q.vrsta.split(',').filter(Boolean))); }
  if (q.od) { uslovi.push('l.vreme >= ?'); par.push(JE_DAN.test(q.od) ? pocetakDana(q.od) : q.od); }
  if (q.do) { uslovi.push('l.vreme < ?'); par.push(JE_DAN.test(q.do) ? pocetakDana(q.do, 1) : q.do); }
  if (q.q) for (const rec of normalizuj(q.q).split(/\s+/).filter(Boolean).slice(0, 6)) { uslovi.push('l.pretraga LIKE ?'); par.push(`%${rec}%`); }

  const gde = uslovi.length ? 'WHERE ' + uslovi.join(' AND ') : '';
  const smer = q.sort === 'asc' ? 'ASC' : 'DESC';
  const maks = jeAdmin && q.csv ? 5000 : 50;
  const limit = Math.min(maks, Math.max(1, Number(q.limit ?? 50)));
  const strana = Math.max(1, Number(q.strana ?? 1));
  // D1 štednja: COUNT(*) čita svaki red koji broji. Ukupno se računa samo za prvu stranu (klijent ga pamti),
  // bez filtera iz MAX(id) (log se ne briše, ID-jevi idu redom), a sa filterima najviše do MAKS_BROJ.
  const MAKS_BROJ = 1000;
  const brojanje = strana > 1 && !q.csv
    ? db.prepare('SELECT NULL AS n')
    : !uslovi.length
      ? db.prepare('SELECT COALESCE(MAX(id), 0) AS n FROM log')
      : db.prepare(`SELECT COUNT(*) AS n FROM (SELECT 1 FROM log l ${gde} LIMIT ${MAKS_BROJ + 1})`).bind(...par);
  const [redovi, ukupno] = await db.batch([
    db.prepare(`SELECT l.id, l.vreme, l.korisnik_id, l.akcija, l.telo_id, l.dokument_id, l.dokument_broj, l.verzija, l.ip, l.zemlja, l.uredjaj, l.podaci,
                       k.ime || ' ' || k.prezime AS korisnik, t.oznaka AS telo
                FROM log l LEFT JOIN korisnik k ON k.id = l.korisnik_id LEFT JOIN telo t ON t.id = l.telo_id
                ${gde} ORDER BY l.id ${smer} LIMIT ? OFFSET ?`).bind(...par, limit, (strana - 1) * limit),
    brojanje,
  ]);
  const R = (redovi.results as { podaci: string; ip: string | null }[]).map((r) => ({ ...r, podaci: JSON.parse(r.podaci || '{}'), ip: jeAdmin ? r.ip : undefined }));
  const n = (ukupno.results as { n: number | null }[])[0].n;
  return c.json({ redovi: R, ukupno: n, vise_od: n !== null && n > MAKS_BROJ && uslovi.length ? MAKS_BROJ : null, strana, limit });
});

/** Za filtere: akcije, osobe, tela. */
// D1 štednja: spisak akcija i zemalja traži prolaz kroz ceo log, pa se drži u memoriji izolata 10 minuta.
let izboriKes: { vreme: number; podaci: unknown } | null = null;
log.get('/log/izbori', samoAdmin, async (c) => {
  if (izboriKes && Date.now() - izboriKes.vreme < 10 * 60_000) return c.json(izboriKes.podaci);
  const db = c.env.DB;
  const [akcije, osobe, tela, zemlje] = await db.batch([
    db.prepare('SELECT akcija, COUNT(*) AS n FROM log GROUP BY akcija ORDER BY akcija'),
    db.prepare(`SELECT id, ime || ' ' || prezime AS ime, uloga FROM korisnik ORDER BY prezime, ime`),
    db.prepare('SELECT id, naziv, oznaka FROM telo ORDER BY id'),
    db.prepare('SELECT DISTINCT zemlja FROM log WHERE zemlja IS NOT NULL ORDER BY zemlja'),
  ]);
  const podaci = { akcije: akcije.results, osobe: osobe.results, tela: tela.results, zemlje: (zemlje.results as { zemlja: string }[]).map((z) => z.zemlja) };
  izboriKes = { vreme: Date.now(), podaci };
  return c.json(podaci);
});

/** Sirovi lanac (samo polja koja ulaze u hash) za proveru u pregledaču, u delovima. */
log.get('/log/lanac', samoAdmin, async (c) => {
  const db = c.env.DB;
  const odId = Number(c.req.query('od_id') ?? 0);
  const [zapisi, sidrenja, ukupno] = await db.batch([
    db.prepare(`SELECT id, vreme, korisnik_id, akcija, telo_id, dokument_id, dokument_broj, verzija, ip, zemlja, uredjaj, podaci, prethodni_hash, hash
                FROM log WHERE id > ? ORDER BY id LIMIT 2500`).bind(odId),
    db.prepare('SELECT id, datum, log_id, log_hash, verzije_hash, potvrda, simulirano FROM sidrenje ORDER BY id'),
    db.prepare('SELECT COUNT(*) AS n FROM log'),
  ]);
  return c.json({ zapisi: zapisi.results, sidrenja: odId === 0 ? sidrenja.results : undefined, ukupno: (ukupno.results as { n: number }[])[0].n });
});
