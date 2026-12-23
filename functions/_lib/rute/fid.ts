import { Hono } from 'hono';
import { normalizuj } from '../../../src/core/pismo';
import { sve, DAN } from '../db';
import { ucitaj, korisnickiDokument, imena, tela, javno, kljucStanja, mozeKorisnik } from '../katalog';
import { prijavljen, samoKorisnik } from '../sesija';
import { uslovVidljivosti, uslovPracenja } from '../vidljivost';
import type { App } from '../tipovi';

export const fid = new Hono<App>();
// Middleware po putanji: '*' u pod-aplikaciji montiranoj na '/' bi važio i za sve ostale rute.
fid.use('/fid', prijavljen, samoKorisnik);
fid.use('/pretraga', prijavljen, samoKorisnik);

interface RedSednice {
  id: number; telo_id: number; godina: number; redni_broj: number; datum: string; mesto: string; status: string;
  okacio_id: number; okaceno: string; potvrdio_id: number | null; potvrdjeno: string | null;
}

fid.get('/fid', async (c) => {
  const ja = c.get('ja');
  const db = c.env.DB;
  const izbor = c.req.query('tela') === 'sva' ? 'sva' : 'pracena';
  const tip = c.req.query('tip') ?? 'sve';
  const period = Number(c.req.query('period') ?? 0);
  const [vid, vidPar] = uslovVidljivosti(ja);
  const odDatuma = period > 0 ? new Date(Date.now() - period * DAN).toISOString() : '0000';
  const filter = (vrsta: 'sednica' | 'dokument'): [string, unknown[]] => (izbor === 'sva' ? ['1 = 1', []] : uslovPracenja(ja, vrsta));
  const [fSednice, fSednicePar] = filter('sednica');
  const [fDok, fDokPar] = filter('dokument');

  const sednice = tip === 'sve' || tip === 'sednica' || ['zapisnik', 'odluka', 'prilog'].includes(tip)
    ? await sve<RedSednice>(db,
      `SELECT id, telo_id, godina, redni_broj, datum, mesto, status, okacio_id, okaceno, potvrdio_id, potvrdjeno FROM sednica
       WHERE ${vid} AND ${fSednice} AND COALESCE(potvrdjeno, okaceno) >= ?`, ...vidPar, ...fSednicePar, odDatuma)
    : [];
  const sidJson = JSON.stringify(sednice.map((s) => s.id));
  const samostalni = tip === 'sve' || tip === 'saopstenje' || tip === 'prilog';
  const docs = await ucitaj(db,
    `(sednica_id IN (SELECT value FROM json_each(?)) ${samostalni ? `OR (sednica_id IS NULL AND ${vid} AND ${fDok} AND COALESCE(potvrdjeno, okaceno) >= ?)` : ''})`,
    sidJson, ...(samostalni ? [...vidPar, ...fDokPar, odDatuma] : []));
  const [im, tl, glasanja, videno, grupe] = await Promise.all([
    imena(db), tela(db),
    sve<{ sednica_id: number; n: number }>(db, `SELECT t.sednica_id, COUNT(g.id) AS n FROM glasanje g JOIN tacka t ON t.id = g.tacka_id
      WHERE t.sednica_id IN (SELECT value FROM json_each(?)) GROUP BY t.sednica_id`, sidJson),
    sve<{ kljuc: string }>(db, 'SELECT kljuc FROM fid_videno WHERE korisnik_id = ?', ja.id),
    sve<{ sednica_id: number | null; dokument_id: number | null; naziv: string }>(db, 'SELECT o.sednica_id, o.dokument_id, g.naziv FROM grupa_objava o JOIN programska_grupa g ON g.id = o.grupa_id'),
  ]);
  const viden = new Set(videno.map((v) => v.kljuc));
  const nedavno = new Date(Date.now() - 30 * DAN).toISOString();

  const oznake = (ds: typeof docs) => ({
    cenzurisano_do: ds.map((u) => u.opis.cenzurisanoDo).filter(Boolean).sort().pop() ?? null,
    potvrda_citanja: ds.some((u) => u.d.zahteva_potvrdu_citanja),
    nova_verzija: ds.some((u) => u.poslednja.broj > 1 && u.poslednja.okaceno >= nedavno),
    van_snage: ds.some((u) => u.d.status_odluke === 'van_snage'),
    izmenjena: ds.some((u) => u.d.status_odluke === 'izmenjena'),
    povucen: ds.some((u) => !!u.d.povucen),
  });
  const kratko = (u: (typeof docs)[number]) => {
    const k = korisnickiDokument(u, ja, im, tl);
    return { id: k.id, broj: k.broj, tip: k.tip, naslov: k.naslov, status_odluke: k.status_odluke, povucen: k.povucen, cenzurisano_do: k.cenzura?.cenzurisanoDo ?? null };
  };

  const kartice = [
    ...sednice.map((s) => {
      let ds = docs.filter((u) => u.d.sednica_id === s.id);
      if (['zapisnik', 'odluka', 'prilog'].includes(tip)) {
        if (!ds.some((u) => u.d.tip === tip)) return null;
      }
      const zap = ds.find((u) => u.d.tip === 'zapisnik');
      ds = [...ds].sort((a, b) => ['zapisnik', 'odluka', 'prilog'].indexOf(a.d.tip) - ['zapisnik', 'odluka', 'prilog'].indexOf(b.d.tip) || a.d.id - b.d.id);
      return {
        vrsta: 'sednica' as const,
        kljuc: `sednica:${s.id}`,
        id: s.id,
        telo: tl.get(s.telo_id),
        grupa: grupe.find((g) => g.sednica_id === s.id)?.naziv ?? null,
        redni_broj: s.redni_broj,
        godina: s.godina,
        datum: s.datum,
        mesto: s.mesto,
        status: s.status,
        okacio: { id: s.okacio_id, ime: im.get(s.okacio_id) },
        vreme: s.potvrdjeno ?? s.okaceno,
        broj_glasanja: glasanja.find((g) => g.sednica_id === s.id)?.n ?? 0,
        broj_odluka: ds.filter((u) => u.d.tip === 'odluka').length,
        slicica_id: zap?.d.id ?? ds[0]?.d.id ?? null,
        dokumenti: ds.map(kratko),
        oznake: oznake(ds),
        neprocitano: s.status === 'objavljena' && !viden.has(`sednica:${s.id}`),
      };
    }).filter((x) => x !== null),
    ...docs.filter((u) => u.d.sednica_id === null && (tip === 'sve' || u.d.tip === tip)).map((u) => ({
      vrsta: 'dokument' as const,
      kljuc: `dokument:${u.d.id}`,
      id: u.d.id,
      telo: tl.get(u.d.telo_id),
      grupa: grupe.find((g) => g.dokument_id === u.d.id)?.naziv ?? null,
      status: u.d.status,
      vreme: u.d.potvrdjeno ?? u.d.okaceno,
      slicica_id: u.d.id,
      dokument: kratko(u),
      oznake: oznake([u]),
      neprocitano: u.d.status === 'objavljena' && !viden.has(`dokument:${u.d.id}`),
    })),
  ].sort((a, b) => b.vreme.localeCompare(a.vreme));

  return c.json({ kartice, izbor });
});

fid.get('/pretraga', async (c) => {
  const ja = c.get('ja');
  const db = c.env.DB;
  const q = normalizuj(c.req.query('q') ?? '');
  const reci = q.split(/[^\p{L}\p{N}]+/u).filter((r) => r.length >= 2).slice(0, 8);
  if (!reci.length) return c.json({ rezultati: [], upit: q });
  const upit = reci.map((r) => `"${r.replace(/"/g, '')}"*`).join(' AND ');
  const pogoci = await sve<{ dokument_id: number; verzija_id: number; stanje: string }>(db,
    'SELECT dokument_id, verzija_id, stanje FROM dokument_fts WHERE dokument_fts MATCH ? LIMIT 400', upit);
  if (!pogoci.length) return c.json({ rezultati: [], upit: q });
  const [vid, vidPar] = uslovVidljivosti(ja);
  const docs = await ucitaj(db, `id IN (SELECT value FROM json_each(?)) AND ${vid}`, JSON.stringify([...new Set(pogoci.map((p) => p.dokument_id))]), ...vidPar);
  const [im, tl] = await Promise.all([imena(db), tela(db)]);
  // Pogodak važi samo ako je u trenutno JAVNOM stanju poslednje verzije: tekst skrivenih delova se ne pretražuje.
  const rezultati = docs
    .filter((u) => mozeKorisnik(ja, u) && pogoci.some((p) => p.dokument_id === u.d.id && p.verzija_id === u.poslednja.id && p.stanje === kljucStanja(javno(u))))
    .map((u) => korisnickiDokument(u, ja, im, tl))
    .sort((a, b) => (b.potvrdjeno ?? b.okaceno).localeCompare(a.potvrdjeno ?? a.okaceno));
  return c.json({ rezultati, upit: q });
});
