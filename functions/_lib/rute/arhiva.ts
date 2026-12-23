import { Hono } from 'hono';
import { mozeDaVidiClanove, mozeDaVidiSadrzaj, mozeDaIspravi, mozeDaPotvrdi, mozeDaPovuce } from '../../../src/core/prava';
import { razlike, type ZapisSednice } from '../../../src/core/ispravka';
import { proveriPromenuRoka } from '../../../src/core/cenzura';
import { jedan, meta, sada, sve } from '../db';
import { ucitaj, korisnickiDokument, imena, tela, mozeKorisnik, javno, procitajFajl, odgovorFajla } from '../katalog';
import { upisiLog } from '../log';
import { zvonce } from '../obavestenja';
import { prijavljen, samoKorisnik } from '../sesija';
import { pratiociObjave, uslovVidljivosti } from '../vidljivost';
import { Greska, type App } from '../tipovi';
import { procitajZapis } from '../zapis';

export const arhiva = new Hono<App>();
for (const p of ['/tela', '/tela/*', '/sednice/*', '/dokumenti/*']) arhiva.use(p, prijavljen);

// ---------------------------------------------------------------- tela
interface Grupa { id: number; telo_id: number; naziv: string; pratim: boolean }
/** Programske grupe i da li ih korisnik prati (sve su praćene ako prati celo telo). */
async function programskeGrupe(db: D1Database, ja: { id: number; tela: number[] }): Promise<Grupa[]> {
  const r = await sve<{ id: number; telo_id: number; naziv: string; prati: number }>(db,
    `SELECT g.id, g.telo_id, g.naziv, (EXISTS (SELECT 1 FROM pracenje_grupe pg WHERE pg.grupa_id = g.id AND pg.korisnik_id = ?1 AND pg.prati = 1)
       OR EXISTS (SELECT 1 FROM pracenje p WHERE p.telo_id = g.telo_id AND p.korisnik_id = ?1 AND p.prati = 1)) AS prati FROM programska_grupa g ORDER BY g.id`, ja.id);
  return r.map(({ prati, ...g }) => ({ ...g, pratim: !!prati || ja.tela.includes(g.telo_id) }));
}
/** Upis praćenja celog tela i, posebno, njegovih grupa (grupe se pamte samo kada nisu sve izabrane). */
function upisiPracenje(db: D1Database, korisnikId: number, teloId: number, celo: boolean, grupe: number[]) {
  const t = sada();
  return db.batch([
    db.prepare(`INSERT INTO pracenje (korisnik_id, telo_id, prati, vreme) VALUES (?, ?, ?, ?)
                ON CONFLICT (korisnik_id, telo_id) DO UPDATE SET prati = excluded.prati, vreme = excluded.vreme`).bind(korisnikId, teloId, celo ? 1 : 0, t),
    db.prepare('UPDATE pracenje_grupe SET prati = 0, vreme = ? WHERE korisnik_id = ? AND prati = 1 AND grupa_id IN (SELECT id FROM programska_grupa WHERE telo_id = ?)').bind(t, korisnikId, teloId),
    ...grupe.map((g) => db.prepare(`INSERT INTO pracenje_grupe (korisnik_id, grupa_id, prati, vreme) VALUES (?, ?, 1, ?)
                ON CONFLICT (korisnik_id, grupa_id) DO UPDATE SET prati = 1, vreme = excluded.vreme`).bind(korisnikId, g, t)),
  ]);
}

arhiva.get('/tela', async (c) => {
  const ja = c.get('ja');
  const db = c.env.DB;
  const r = await sve<{ id: number; naziv: string; oznaka: string; opis: string; osnovano: string; status: string; clanova: number; sednica: number }>(db,
    `SELECT t.*, (SELECT COUNT(*) FROM clanstvo c WHERE c.telo_id = t.id AND c.do IS NULL) AS clanova,
            (SELECT COUNT(*) FROM sednica s WHERE s.telo_id = t.id AND s.status = 'objavljena') AS sednica
     FROM telo t ORDER BY t.id`);
  const pr = await sve<{ telo_id: number }>(db, 'SELECT telo_id FROM pracenje WHERE korisnik_id = ? AND prati = 1', ja.id);
  const grupe = await programskeGrupe(db, ja);
  return c.json({
    tela: r.map((t) => {
      const g = grupe.filter((x) => x.telo_id === t.id);
      return { ...t, ja_clan: ja.tela.includes(t.id), pratim: ja.tela.includes(t.id) || pr.some((p) => p.telo_id === t.id) || g.some((x) => x.pratim), grupe: g };
    }),
  });
});

arhiva.get('/tela/:id', async (c) => {
  const ja = c.get('ja');
  const db = c.env.DB;
  const tid = Number(c.req.param('id'));
  const t = await jedan<{ id: number; naziv: string; oznaka: string; opis: string; osnovano: string; status: string }>(db, 'SELECT * FROM telo WHERE id = ?', tid);
  if (!t) throw new Greska(404, 'Telo ne postoji.');
  const vidiClanove = mozeDaVidiClanove(ja, tid);
  const clanstva = vidiClanove
    ? await sve<{ korisnik_id: number; ime: string; prezime: string; od: string; do: string | null; aktivan: number }>(db,
      `SELECT c.korisnik_id, k.ime, k.prezime, c.od, c.do, k.aktivan FROM clanstvo c JOIN korisnik k ON k.id = c.korisnik_id
       WHERE c.telo_id = ? ORDER BY c.do IS NOT NULL, k.prezime, k.ime`, tid)
    : null;
  const brojClanova = await jedan<{ n: number }>(db, 'SELECT COUNT(*) AS n FROM clanstvo WHERE telo_id = ? AND do IS NULL', tid);
  const pr = await jedan<{ prati: number }>(db, 'SELECT prati FROM pracenje WHERE korisnik_id = ? AND telo_id = ?', ja.id, tid);
  const grupe = (await programskeGrupe(db, ja)).filter((g) => g.telo_id === tid);
  let sednice: unknown[] = [];
  let samostalni: unknown[] = [];
  if (ja.uloga === 'korisnik') {
    const [vid, vidPar] = uslovVidljivosti(ja);
    sednice = await sve(db,
      `SELECT s.id, s.godina, s.redni_broj, s.datum, s.mesto, s.status,
              (SELECT g.naziv FROM grupa_objava o JOIN programska_grupa g ON g.id = o.grupa_id WHERE o.sednica_id = s.id) AS grupa,
              (SELECT COUNT(*) FROM tacka t JOIN glasanje g ON g.tacka_id = t.id WHERE t.sednica_id = s.id) AS glasanja,
              (SELECT COUNT(*) FROM dokument d WHERE d.sednica_id = s.id AND d.tip = 'odluka') AS odluka
       FROM sednica s WHERE s.telo_id = ? AND ${vid} ORDER BY s.datum DESC`, tid, ...vidPar);
    const docs = await ucitaj(db, `telo_id = ? AND sednica_id IS NULL AND ${vid}`, tid, ...vidPar);
    const [im, tl] = await Promise.all([imena(db), tela(db)]);
    samostalni = docs.map((u) => korisnickiDokument(u, ja, im, tl));
  }
  return c.json({
    telo: t,
    ja_clan: ja.tela.includes(tid),
    pratim: ja.tela.includes(tid) || !!pr?.prati || grupe.some((g) => g.pratim),
    grupe,
    broj_clanova: brojClanova?.n ?? 0,
    clanstva,
    sednice,
    samostalni,
  });
});

arhiva.put('/tela/:id/pracenje', samoKorisnik, async (c) => {
  const ja = c.get('ja');
  const tid = Number(c.req.param('id'));
  const { prati } = await c.req.json<{ prati: boolean }>();
  if (ja.tela.includes(tid)) throw new Greska(400, 'Telo čiji ste član pratite uvek.');
  await upisiPracenje(c.env.DB, ja.id, tid, !!prati, []);
  return c.json({ ok: true, pratim: !!prati });
});

/** Izbor programskih grupa: šalje se ceo spisak praćenih. Sve grupe = praćenje celog tela, pa važi i za buduće. */
arhiva.put('/tela/:id/grupe', samoKorisnik, async (c) => {
  const ja = c.get('ja');
  const db = c.env.DB;
  const tid = Number(c.req.param('id'));
  const { grupe } = await c.req.json<{ grupe: unknown }>();
  if (ja.tela.includes(tid)) throw new Greska(400, 'Telo čiji ste član pratite uvek.');
  const postoje = (await programskeGrupe(db, ja)).filter((g) => g.telo_id === tid).map((g) => g.id);
  if (!postoje.length) throw new Greska(400, 'Ovo telo nema programske grupe.');
  if (!Array.isArray(grupe) || !grupe.every((g) => postoje.includes(g))) throw new Greska(400, 'Neispravan izbor grupa.');
  const izbor = [...new Set(grupe as number[])];
  const sveGrupe = izbor.length === postoje.length;
  await upisiPracenje(db, ja.id, tid, sveGrupe, sveGrupe ? [] : izbor);
  const novo = (await programskeGrupe(db, ja)).filter((g) => g.telo_id === tid);
  return c.json({ ok: true, pratim: novo.some((g) => g.pratim), grupe: novo });
});

// ---------------------------------------------------------------- sednice
interface RedSednice {
  id: number; telo_id: number; godina: number; redni_broj: number; datum: string; mesto: string; prisutno_pocetak: number;
  predsedavajuci: string; zapisnicar: string; status: 'nacrt' | 'ceka_potvrdu' | 'objavljena' | 'vracena'; okacio_id: number; okaceno: string;
  potvrdio_id: number | null; potvrdjeno: string | null; razlog_vracanja: string | null;
}

arhiva.get('/sednice/:id', samoKorisnik, async (c) => {
  const ja = c.get('ja');
  const db = c.env.DB;
  const sid = Number(c.req.param('id'));
  const s = await jedan<RedSednice>(db, 'SELECT * FROM sednica WHERE id = ?', sid);
  if (!s || !mozeDaVidiSadrzaj(ja, { teloId: s.telo_id, status: s.status, okacioId: s.okacio_id })) throw new Greska(404, 'Sednica ne postoji ili nemate pristup.');
  const [tacke, glasanja, glasovi, neslaganja, brojClanova] = await db.batch([
    db.prepare('SELECT id, redni_broj, naziv, opis, vrsta FROM tacka WHERE sednica_id = ? ORDER BY redni_broj').bind(sid),
    db.prepare(`SELECT g.* FROM glasanje g JOIN tacka t ON t.id = g.tacka_id WHERE t.sednica_id = ? ORDER BY g.redni_broj`).bind(sid),
    db.prepare(`SELECT gl.glasanje_id, gl.korisnik_id, gl.ime_gosta, gl.glas, k.ime, k.prezime FROM glas gl
                JOIN glasanje g ON g.id = gl.glasanje_id JOIN tacka t ON t.id = g.tacka_id LEFT JOIN korisnik k ON k.id = gl.korisnik_id
                WHERE t.sednica_id = ? ORDER BY gl.id`).bind(sid),
    db.prepare(`SELECT n.id, n.opis, n.vreme, n.status, n.reseno, n.napomena, n.korisnik_id, n.resio_id FROM neslaganje n
                WHERE n.objekat = 'sednica' AND n.objekat_id = ? ORDER BY n.vreme DESC`).bind(sid),
    db.prepare('SELECT COUNT(*) AS n FROM clanstvo WHERE telo_id = ? AND do IS NULL').bind(s.telo_id),
  ]);
  const verzije = (await sve<{ broj: number; razlog: string | null; vreme: string; korisnik_id: number; zapis: string }>(db,
    'SELECT broj, razlog, vreme, korisnik_id, zapis FROM sednica_verzija WHERE sednica_id = ? ORDER BY broj', sid))
    .map((v) => ({ ...v, zapis: JSON.parse(v.zapis) as ZapisSednice }));
  const mozeIspravka = mozeDaIspravi(ja, { teloId: s.telo_id, status: s.status, okacioId: s.okacio_id });
  const docs = (await ucitaj(db, 'sednica_id = ?', sid)).filter((u) => mozeKorisnik(ja, u));
  const [im, tl] = await Promise.all([imena(db), tela(db)]);
  if (s.status === 'objavljena') {
    await db.prepare('INSERT OR IGNORE INTO fid_videno (korisnik_id, kljuc, vreme) VALUES (?, ?, ?)').bind(ja.id, `sednica:${sid}`, sada()).run();
  }
  const G = glasanja.results as Record<string, unknown>[];
  const GL = glasovi.results as { glasanje_id: number; korisnik_id: number | null; ime_gosta: string | null; glas: string; ime: string | null; prezime: string | null }[];
  const n = (brojClanova.results as { n: number }[])[0]?.n ?? 0;
  return c.json({
    sednica: {
      ...s,
      telo: tl.get(s.telo_id),
      okacio: { id: s.okacio_id, ime: im.get(s.okacio_id) },
      potvrdio: s.potvrdio_id ? { id: s.potvrdio_id, ime: im.get(s.potvrdio_id) } : null,
    },
    tacke: (tacke.results as { id: number }[]).map((t) => ({
      ...t,
      glasanja: G.filter((g) => g.tacka_id === t.id).map((g) => ({
        ...g,
        glasovi: g.poimenicno
          ? GL.filter((x) => x.glasanje_id === g.id).map((x) => ({ ime: x.korisnik_id ? `${x.ime} ${x.prezime}` : x.ime_gosta, gost: !x.korisnik_id, glas: x.glas }))
          : null,
        odluka: g.odluka_id ? docs.map((u) => korisnickiDokument(u, ja, im, tl)).find((d) => d.id === g.odluka_id) ?? null : null,
      })),
    })),
    dokumenti: docs.map((u) => korisnickiDokument(u, ja, im, tl)),
    neslaganja: (neslaganja.results as { korisnik_id: number; resio_id: number | null }[]).map((x) => ({ ...x, korisnik: im.get(x.korisnik_id), resio: x.resio_id ? im.get(x.resio_id) : null })),
    verzije: verzije.map((v, i) => ({
      broj: v.broj, razlog: v.razlog, vreme: v.vreme, korisnik: im.get(v.korisnik_id), izmene: i ? razlike(verzije[i - 1].zapis, v.zapis) : [],
    })).reverse(),
    ispravka: { moze: mozeIspravka, verzija: verzije.at(-1)?.broj ?? 1, zapis: mozeIspravka ? await procitajZapis(db, sid) : null },
    potvrda: {
      moze: mozeDaPotvrdi(ja, { teloId: s.telo_id, status: s.status, okacioId: s.okacio_id }, n) === null,
      razlog: mozeDaPotvrdi(ja, { teloId: s.telo_id, status: s.status, okacioId: s.okacio_id }, n),
      broj_clanova: n,
    },
  });
});

// ---------------------------------------------------------------- dokumenti
arhiva.get('/dokumenti/:id', samoKorisnik, async (c) => {
  const ja = c.get('ja');
  const db = c.env.DB;
  const did = Number(c.req.param('id'));
  const [u] = await ucitaj(db, 'id = ?', did);
  if (!u || !mozeKorisnik(ja, u)) throw new Greska(404, 'Dokument ne postoji ili nemate pristup.');
  const [im, tl] = await Promise.all([imena(db), tela(db)]);
  const [veze, sednica, neslaganja, videlo] = await db.batch([
    db.prepare(`SELECT v.vrsta, v.od_id, v.ka_id, d1.broj AS od_broj, d1.naslov AS od_naslov, d2.broj AS ka_broj, d2.naslov AS ka_naslov
                FROM odluka_veza v JOIN dokument d1 ON d1.id = v.od_id JOIN dokument d2 ON d2.id = v.ka_id
                WHERE (v.od_id = ? OR v.ka_id = ?) AND d1.status = 'objavljena' AND d2.status = 'objavljena'`).bind(did, did),
    db.prepare('SELECT id, godina, redni_broj, datum, status FROM sednica WHERE id = ?').bind(u.d.sednica_id ?? -1),
    db.prepare(`SELECT id, opis, vreme, status, reseno, napomena, korisnik_id, resio_id FROM neslaganje WHERE objekat = 'dokument' AND objekat_id = ? ORDER BY vreme DESC`).bind(did),
    db.prepare('SELECT COUNT(DISTINCT korisnik_id) AS n FROM pregled WHERE dokument_id = ?').bind(did),
  ]);
  if (!u.d.sednica_id && u.d.status === 'objavljena') {
    await db.prepare('INSERT OR IGNORE INTO fid_videno (korisnik_id, kljuc, vreme) VALUES (?, ?, ?)').bind(ja.id, `dokument:${did}`, sada()).run();
  }
  const V = veze.results as { vrsta: string; od_id: number; ka_id: number; od_broj: string; od_naslov: string; ka_broj: string; ka_naslov: string }[];
  const otkrivenoPotpuno = u.opis.cenzurisana && u.opis.otkriveno === 'potpuno';
  return c.json({
    dokument: korisnickiDokument(u, ja, im, tl),
    sednica: (sednica.results as unknown[])[0] ?? null,
    verzije: u.verzije.map((v, i) => ({
      broj: v.broj, okaceno: v.okaceno, razlog: v.razlog, okacio: im.get(v.okacio_id), broj_strana: v.broj_strana,
      sha256_original: v.sha256_original, sha256_prethodna: v.sha256_prethodna, zamenjena_verzijom: u.verzije[i + 1]?.broj ?? null,
    })),
    veze: {
      menja: V.filter((v) => v.od_id === did && v.vrsta === 'menja').map((v) => ({ id: v.ka_id, broj: v.ka_broj, naslov: v.ka_naslov })),
      van_snage: V.filter((v) => v.od_id === did && v.vrsta === 'van_snage').map((v) => ({ id: v.ka_id, broj: v.ka_broj, naslov: v.ka_naslov })),
      izmenjena_odlukom: V.filter((v) => v.ka_id === did && v.vrsta === 'menja').map((v) => ({ id: v.od_id, broj: v.od_broj, naslov: v.od_naslov })),
      van_snage_odlukom: V.filter((v) => v.ka_id === did && v.vrsta === 'van_snage').map((v) => ({ id: v.od_id, broj: v.od_broj, naslov: v.od_naslov })),
    },
    neslaganja: (neslaganja.results as { korisnik_id: number; resio_id: number | null }[]).map((x) => ({ ...x, korisnik: im.get(x.korisnik_id), resio: x.resio_id ? im.get(x.resio_id) : null })),
    videlo: (videlo.results as { n: number }[])[0]?.n ?? 0,
    tehnicki: {
      sha256_original: u.poslednja.sha256_original,
      sha256_prethodna: u.poslednja.sha256_prethodna,
      objavljen_otisak: u.d.potvrdjeno ?? u.d.okaceno,
      otkriveni_odgovara: otkrivenoPotpuno,
    },
  });
});

/** Sličica prve strane: uvek od javnog stanja (nikad od originala pre roka, ni za kačioca). */
arhiva.get('/dokumenti/:id/slicica', samoKorisnik, async (c) => {
  const ja = c.get('ja');
  const db = c.env.DB;
  const [u] = await ucitaj(db, 'id = ?', Number(c.req.param('id')));
  if (!u || !mozeKorisnik(ja, u)) throw new Greska(404, 'Nema sličice.');
  const j = javno(u);
  const fid = j.vrsta === 'original' ? u.poslednja.slicica_fajl_id : u.stanja.find((s) => s.id === j.stanjeId)?.slicica_fajl_id;
  if (!fid) throw new Greska(404, 'Nema sličice.');
  const f = await procitajFajl(db, fid);
  if (!f) throw new Greska(404, 'Nema sličice.');
  return odgovorFajla(f);
});

const NE_MOZE_POVUCI = {
  nije_kacilac: [403, 'Dokument može da povuče samo osoba koja ga je okačila.'],
  nije_objavljen: [400, 'Povlači se samo objavljen dokument.'],
  vec_povucen: [400, 'Dokument je već povučen.'],
} as const;

/** Povlačenje ne briše ništa: dokument ostaje vidljiv sa oznakom i razlogom, a preuzimanje se gasi. */
arhiva.post('/dokumenti/:id/povuci', samoKorisnik, async (c) => {
  const ja = c.get('ja');
  const db = c.env.DB;
  const did = Number(c.req.param('id'));
  const unos = (await c.req.json<{ razlog?: unknown }>()).razlog;
  const razlog = typeof unos === 'string' ? unos.trim() : '';
  const [u] = await ucitaj(db, 'id = ?', did);
  if (!u || !mozeKorisnik(ja, u)) throw new Greska(404, 'Dokument ne postoji ili nemate pristup.');
  const ne = mozeDaPovuce(ja, { okacioId: u.d.okacio_id, status: u.d.status, povucen: !!u.d.povucen });
  if (ne) {
    const [status, poruka] = NE_MOZE_POVUCI[ne];
    throw new Greska(status, poruka);
  }
  if (razlog.length < 10 || razlog.length > 500) throw new Greska(400, 'Razlog mora imati od 10 do 500 znakova.');
  const t = sada();
  // Razlog se ne upisuje u log ni u obaveštenje: slobodan tekst može da otkrije sadržaj.
  await upisiLog(db, meta(c), {
    korisnik_id: ja.id, akcija: 'povlacenje_dokumenta', telo_id: u.d.telo_id, dokument_id: did, dokument_broj: u.d.broj, verzija: u.poslednja.broj, pretraga: [`${ja.ime} ${ja.prezime}`],
  }, [
    db.prepare('UPDATE dokument SET povucen = 1, povucen_razlog = ?, povucen_vreme = ? WHERE id = ? AND povucen = 0').bind(razlog, t, did),
    // Članovi tela, pratioci i svi koji su dokument otvarali; svako dobija jedno obaveštenje.
    db.prepare(`INSERT INTO obavestenje (korisnik_id, vrsta, tekst, link, vreme)
      SELECT id, 'povuceno', ?1, ?2, ?3 FROM korisnik WHERE uloga = 'korisnik' AND aktivan = 1 AND id <> ?4 AND id IN (
        SELECT korisnik_id FROM clanstvo WHERE telo_id = ?5 AND do IS NULL
        UNION ${pratiociObjave('?5', '?7', '?6')}
        UNION SELECT korisnik_id FROM pregled WHERE dokument_id = ?6)`)
      .bind(`Повучен је документ ${u.d.broj}.`, `/dokument/${did}`, t, ja.id, u.d.telo_id, did, u.d.sednica_id),
  ]);
  const [u2] = await ucitaj(db, 'id = ?', did);
  const [im, tl] = await Promise.all([imena(db), tela(db)]);
  return c.json({ dokument: korisnickiDokument(u2, ja, im, tl) });
});

arhiva.put('/dokumenti/:id/rok', samoKorisnik, async (c) => {
  const ja = c.get('ja');
  const db = c.env.DB;
  const did = Number(c.req.param('id'));
  const { deo_id, novi_rok } = await c.req.json<{ deo_id: number; novi_rok: string }>();
  const [u] = await ucitaj(db, 'id = ?', did);
  if (!u || !mozeKorisnik(ja, u)) throw new Greska(404, 'Dokument ne postoji.');
  const deo = u.delovi.find((d) => d.id === Number(deo_id));
  if (!deo) throw new Greska(400, 'Deo cenzure ne postoji.');
  const rok = /^\d{4}-\d{2}-\d{2}$/.test(novi_rok) ? `${novi_rok}T00:00:00.000Z` : novi_rok;
  const t = sada();
  const greska = proveriPromenuRoka(ja.id === u.d.okacio_id, rok, t);
  if (greska) throw new Greska(400, greska);
  if (deo.rok <= t) throw new Greska(400, 'Rok ovog dela je već istekao; otkriveni deo se ne može ponovo sakriti.');
  if (rok === deo.rok) throw new Greska(400, 'Novi rok je isti kao postojeći.');
  const otvarali = await sve<{ korisnik_id: number }>(db, 'SELECT DISTINCT korisnik_id FROM pregled WHERE dokument_id = ? AND korisnik_id <> ?', did, ja.id);
  const naredbe = [
    db.prepare('INSERT INTO cenzura_promena (deo_id, stari_rok, novi_rok, vreme, korisnik_id) VALUES (?, ?, ?, ?, ?)').bind(deo.id, deo.rok, rok, t, ja.id),
    ...otvarali.map((o) => zvonce(db, o.korisnik_id, 'promena_roka', `Промењен рок цензуре за документ ${u.d.broj}.`, `/dokument/${did}`)),
  ];
  await upisiLog(db, meta(c), {
    korisnik_id: ja.id, akcija: 'promena_roka_cenzure', telo_id: u.d.telo_id, dokument_id: did, dokument_broj: u.d.broj, verzija: u.poslednja.broj,
    podaci: { deo: u.delovi.indexOf(deo) + 1, stari_rok: deo.rok, novi_rok: rok, smer: rok > deo.rok ? 'produzen' : 'skracen' }, pretraga: [`${ja.ime} ${ja.prezime}`],
  }, naredbe);
  const [u2] = await ucitaj(db, 'id = ?', did);
  const [im, tl] = await Promise.all([imena(db), tela(db)]);
  return c.json({ dokument: korisnickiDokument(u2, ja, im, tl) });
});
