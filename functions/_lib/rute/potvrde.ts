// Četiri oka (potvrda drugog člana tela) i prijave neslaganja.
// Razlozi, opisi i napomene se NE upisuju u log: log čita admin, a slobodan tekst može da otkrije naslov ili sadržaj.
import { Hono } from 'hono';
import { primeniIspravku, razlike } from '../../../src/core/ispravka';
import { mozeDaIspravi, mozeDaPotvrdi, mozeDaPrijaviNeslaganje } from '../../../src/core/prava';
import { sledeciBrojOdluke } from '../../../src/core/pomocno';
import { uLatinicu } from '../../../src/core/pismo';
import { jedan, meta, sada, sve } from '../db';
import { upisiLogove, type NoviZapis } from '../log';
import { DemoPosta, telo as teloMejla, zvonce } from '../obavestenja';
import { prijavljen, samoKorisnik } from '../sesija';
import { Greska, type App } from '../tipovi';
import { naredbeIzmene, procitajZapis } from '../zapis';

export const potvrde = new Hono<App>();
for (const p of ['/sednice/*', '/neslaganja', '/neslaganja/*']) potvrde.use(p, prijavljen, samoKorisnik);

interface RedSednice { id: number; telo_id: number; godina: number; redni_broj: number; status: 'nacrt' | 'ceka_potvrdu' | 'objavljena' | 'vracena'; okacio_id: number; potvrdio_id: number | null }

async function sednicaZaPotvrdu(db: D1Database, sid: number) {
  const s = await jedan<RedSednice>(db, 'SELECT id, telo_id, godina, redni_broj, status, okacio_id, potvrdio_id FROM sednica WHERE id = ?', sid);
  if (!s) throw new Greska(404, 'Sednica ne postoji.');
  const n = await jedan<{ n: number }>(db, 'SELECT COUNT(*) AS n FROM clanstvo WHERE telo_id = ? AND do IS NULL', s.telo_id);
  const t = await jedan<{ naziv: string; oznaka: string }>(db, 'SELECT naziv, oznaka FROM telo WHERE id = ?', s.telo_id);
  return { s, brojClanova: n?.n ?? 0, telo: t! };
}

const PORUKE: Record<string, string> = {
  nije_korisnik: 'Potvrdu daje samo korisnik.',
  nije_clan: 'Objavu potvrđuje član istog tela.',
  sam_sebi: 'Ne možete potvrditi sopstveno kačenje; potvrđuje drugi član tela.',
  nije_na_potvrdi: 'Ova sednica ne čeka potvrdu.',
  premalo_clanova: 'Telo ima samo jednog člana sa nalogom; objava nije moguća dok telo nema bar dva člana.',
};

potvrde.post('/sednice/:id/potvrdi', async (c) => {
  const ja = c.get('ja');
  const db = c.env.DB;
  const { provereno } = await c.req.json<{ provereno?: boolean }>();
  if (!provereno) throw new Greska(400, 'Potvrdite da ste proverili da se uneti podaci slažu sa dokumentom.');
  const { s, brojClanova, telo } = await sednicaZaPotvrdu(db, Number(c.req.param('id')));
  const razlog = mozeDaPotvrdi(ja, { teloId: s.telo_id, status: s.status, okacioId: s.okacio_id }, brojClanova);
  if (razlog) throw new Greska(403, PORUKE[razlog]);
  const t = sada();
  // Brojevi se dodeljuju tek pri objavi, pa vraćena ili odbijena kačenja ne prave rupe u numeraciji.
  const docs = await sve<{ id: number; tip: string; broj: string }>(db, 'SELECT id, tip, broj FROM dokument WHERE sednica_id = ? ORDER BY id', s.id);
  const postojeci = await sve<{ broj: string }>(db, 'SELECT broj FROM dokument WHERE telo_id = ?', s.telo_id);
  const zauzeti = postojeci.map((p) => p.broj);
  const naredbe: D1PreparedStatement[] = [];
  const zapisi: NoviZapis[] = [];
  const imeJa = `${ja.ime} ${ja.prezime}`;
  const odluke = docs.filter((d) => d.tip === 'odluka');
  const ostali = docs.filter((d) => d.tip !== 'odluka');
  for (const d of [...odluke, ...ostali]) {
    let broj = d.broj;
    if (broj.startsWith('PRIVREMENI')) {
      if (d.tip === 'odluka') broj = sledeciBrojOdluke(telo.oznaka, s.godina, zauzeti);
      else if (d.tip === 'zapisnik') broj = `${telo.oznaka}-ZAP-${s.godina}-${String(s.redni_broj).padStart(2, '0')}`;
      else broj = sledeciBrojOdluke(`${telo.oznaka}-PRI`, s.godina, zauzeti);
      zauzeti.push(broj);
    }
    naredbe.push(db.prepare(`UPDATE dokument SET broj = ?, status = 'objavljena', potvrdio_id = ?, potvrdjeno = ? WHERE id = ?`).bind(broj, ja.id, t, d.id));
    zapisi.push({ korisnik_id: ja.id, akcija: 'potvrda_objave', telo_id: s.telo_id, dokument_id: d.id, dokument_broj: broj, verzija: 1, podaci: { tip: d.tip, sednica: `${s.redni_broj}/${s.godina}` }, pretraga: [imeJa, telo.oznaka] });
  }
  naredbe.push(db.prepare(`UPDATE sednica SET status = 'objavljena', potvrdio_id = ?, potvrdjeno = ?, razlog_vracanja = NULL WHERE id = ?`).bind(ja.id, t, s.id));
  // Prvi koji potvrdi zatvara zahtev za sve.
  naredbe.push(db.prepare(`UPDATE obavestenje SET procitano = 1 WHERE vrsta = 'ceka_potvrdu' AND link = ?`).bind(`/sednica/${s.id}`));
  naredbe.push(zvonce(db, s.okacio_id, 'potvrdjeno', `Ваша седница тела ${telo.naziv} (${s.redni_broj}/${s.godina}) је потврђена и објављена.`, `/sednica/${s.id}`));
  const pratioci = await sve<{ id: number }>(db,
    `SELECT korisnik_id AS id FROM clanstvo WHERE telo_id = ? AND do IS NULL
     UNION SELECT korisnik_id FROM pracenje WHERE telo_id = ? AND prati = 1`, s.telo_id, s.telo_id);
  for (const p of pratioci) if (p.id !== ja.id && p.id !== s.okacio_id) naredbe.push(zvonce(db, p.id, 'objava', `Објављена седница: ${telo.naziv}, ${s.redni_broj}/${s.godina}.`, `/sednica/${s.id}`));
  await upisiLogove(db, meta(c), zapisi, naredbe);
  return c.json({ ok: true });
});

potvrde.post('/sednice/:id/vrati', async (c) => {
  const ja = c.get('ja');
  const db = c.env.DB;
  const { razlog: tekst } = await c.req.json<{ razlog?: string }>();
  const razlogTekst = String(tekst ?? '').trim();
  if (razlogTekst.length < 5) throw new Greska(400, 'Upišite razlog vraćanja (bar nekoliko reči).');
  const { s, brojClanova, telo } = await sednicaZaPotvrdu(db, Number(c.req.param('id')));
  const razlog = mozeDaPotvrdi(ja, { teloId: s.telo_id, status: s.status, okacioId: s.okacio_id }, brojClanova);
  if (razlog) throw new Greska(403, PORUKE[razlog]);
  const okacio = await jedan<{ email: string }>(db, 'SELECT email FROM korisnik WHERE id = ?', s.okacio_id);
  const naredbe = [
    db.prepare(`UPDATE sednica SET status = 'vracena', razlog_vracanja = ? WHERE id = ?`).bind(razlogTekst.slice(0, 1000), s.id),
    db.prepare(`UPDATE dokument SET status = 'vracena' WHERE sednica_id = ?`).bind(s.id),
    db.prepare(`UPDATE obavestenje SET procitano = 1 WHERE vrsta = 'ceka_potvrdu' AND link = ?`).bind(`/sednica/${s.id}`),
    zvonce(db, s.okacio_id, 'vraceno', `Ваша седница тела ${telo.naziv} (${s.redni_broj}/${s.godina}) враћена је на дораду.`, `/sednica/${s.id}`),
    new DemoPosta(db).posalji({
      korisnikId: s.okacio_id, adresa: okacio!.email, vrsta: 'vraceno', naslov: 'Arhiva-SL: vaš dokument je vraćen na doradu',
      telo: teloMejla([`Dokument koji ste okačili u telu ${uLatinicu(telo.naziv)} vraćen je na doradu. Razlog je naveden u Arhivi-SL.`, '', '[Otvori Arhivu-SL]']),
    }),
  ];
  await upisiLogove(db, meta(c), [{ korisnik_id: ja.id, akcija: 'vracanje_na_doradu', telo_id: s.telo_id, podaci: { sednica: `${s.redni_broj}/${s.godina}` }, pretraga: [`${ja.ime} ${ja.prezime}`, telo.oznaka] }], naredbe);
  return c.json({ ok: true });
});

/** PROTOTIP: u pravom sistemu kačilac menja dokument pa šalje ponovo; ovde se samo vraća na potvrdu. */
potvrde.post('/sednice/:id/posalji-ponovo', async (c) => {
  const ja = c.get('ja');
  const db = c.env.DB;
  const { s, telo } = await sednicaZaPotvrdu(db, Number(c.req.param('id')));
  if (s.okacio_id !== ja.id || s.status !== 'vracena') throw new Greska(403, 'Ponovo može da pošalje samo osoba koja je okačila vraćenu sednicu.');
  const clanovi = await sve<{ id: number; email: string }>(db, `SELECT k.id, k.email FROM clanstvo c JOIN korisnik k ON k.id = c.korisnik_id WHERE c.telo_id = ? AND c.do IS NULL AND k.id <> ?`, s.telo_id, ja.id);
  const posta = new DemoPosta(db);
  const naredbe = [
    db.prepare(`UPDATE sednica SET status = 'ceka_potvrdu' WHERE id = ?`).bind(s.id),
    db.prepare(`UPDATE dokument SET status = 'ceka_potvrdu' WHERE sednica_id = ?`).bind(s.id),
    ...clanovi.flatMap((k) => [
      zvonce(db, k.id, 'ceka_potvrdu', `Седница тела ${telo.naziv} (${s.redni_broj}/${s.godina}) чека вашу потврду.`, `/sednica/${s.id}`),
      posta.posalji({ korisnikId: k.id, adresa: k.email, vrsta: 'ceka_potvrdu', naslov: 'Arhiva-SL: dokument čeka vašu potvrdu', telo: teloMejla([`Novi dokument u telu ${uLatinicu(telo.naziv)} čeka vašu potvrdu.`, '', '[Otvori Arhivu-SL]']) }),
    ]),
  ];
  await upisiLogove(db, meta(c), [{ korisnik_id: ja.id, akcija: 'ponovno_slanje', telo_id: s.telo_id, podaci: { sednica: `${s.redni_broj}/${s.godina}` }, pretraga: [`${ja.ime} ${ja.prezime}`, telo.oznaka] }], naredbe);
  return c.json({ ok: true });
});

// ---------------------------------------------------------------- ispravka zapisa
/** Nova verzija ručno unetih podataka. Važi odmah; prethodne verzije ostaju. Fajlovi dokumenata se ne diraju. */
potvrde.post('/sednice/:id/ispravi', async (c) => {
  const ja = c.get('ja');
  const db = c.env.DB;
  const sid = Number(c.req.param('id'));
  const u = await c.req.json<{ verzija?: unknown; razlog?: unknown; zapis?: unknown; neslaganja?: unknown }>();
  const s = await jedan<RedSednice & { okaceno: string }>(db, 'SELECT id, telo_id, godina, redni_broj, status, okacio_id, potvrdio_id, okaceno FROM sednica WHERE id = ?', sid);
  if (!s) throw new Greska(404, 'Sednica ne postoji.');
  if (s.okacio_id !== ja.id) throw new Greska(403, 'Zapis ispravlja samo osoba koja je okačila sednicu.');
  if (!mozeDaIspravi(ja, { teloId: s.telo_id, status: s.status, okacioId: s.okacio_id })) throw new Greska(400, 'Ispravlja se samo zapis objavljene sednice.');
  const razlog = typeof u.razlog === 'string' ? u.razlog.trim() : '';
  if (razlog.length < 10 || razlog.length > 500) throw new Greska(400, 'Razlog mora imati od 10 do 500 znakova.');
  const tekuca = (await jedan<{ broj: number | null }>(db, 'SELECT MAX(broj) AS broj FROM sednica_verzija WHERE sednica_id = ?', sid))?.broj ?? null;
  if (u.verzija !== (tekuca ?? 1)) throw new Greska(409, 'Zapis je u međuvremenu ispravljen. Osvežite stranu i pokušajte ponovo.');

  const t = sada();
  const stari = await procitajZapis(db, sid);
  const { novi, greska } = primeniIspravku(stari, u.zapis, s.godina, t);
  if (!novi) throw new Greska(400, greska);
  const izmene = razlike(stari, novi);
  if (!izmene.length) throw new Greska(400, 'Ništa nije promenjeno.');

  const ids = u.neslaganja ?? [];
  if (!Array.isArray(ids) || !ids.every((x) => Number.isInteger(x))) throw new Greska(400, 'Neispravan spisak prijava.');
  const otvorene = await sve<{ id: number; korisnik_id: number }>(db, `SELECT id, korisnik_id FROM neslaganje WHERE objekat = 'sednica' AND objekat_id = ? AND status = 'otvorena'`, sid);
  const resene = otvorene.filter((n) => ids.includes(n.id));
  if (resene.length !== new Set(ids).size) throw new Greska(400, 'Prijava ne postoji ili je već rešena.');

  const broj = (tekuca ?? 1) + 1;
  const link = `/sednica/${sid}`;
  const telo = (await jedan<{ naziv: string; oznaka: string }>(db, 'SELECT naziv, oznaka FROM telo WHERE id = ?', s.telo_id))!;
  const verzija = (br: number, raz: string | null, vreme: string, ko: number, zapis: unknown) =>
    db.prepare('INSERT INTO sednica_verzija (sednica_id, broj, razlog, vreme, korisnik_id, zapis) VALUES (?, ?, ?, ?, ?, ?)').bind(sid, br, raz, vreme, ko, JSON.stringify(zapis));
  const prijavili = [...new Set(resene.map((n) => n.korisnik_id))].filter((x) => x !== ja.id);
  const sednica = `${s.redni_broj}/${s.godina}`;
  const pretraga = [`${ja.ime} ${ja.prezime}`, telo.oznaka];
  // UNIQUE (sednica_id, broj) obara ceo upis ako su dve ispravke stigle istovremeno.
  await upisiLogove(db, meta(c), [
    { korisnik_id: ja.id, akcija: 'ispravka_zapisa', telo_id: s.telo_id, verzija: broj, podaci: { sednica, izmenjenih_podataka: izmene.length }, pretraga },
    ...resene.map(() => ({ korisnik_id: ja.id, akcija: 'neslaganje_reseno', telo_id: s.telo_id, podaci: { objekat: 'sednica', broj: sednica }, pretraga })),
  ], [
    ...(tekuca === null ? [verzija(1, null, s.okaceno, s.okacio_id, stari)] : []),
    verzija(broj, razlog, t, ja.id, novi),
    ...naredbeIzmene(db, sid, stari, novi),
    ...resene.map((n) => db.prepare(`UPDATE neslaganje SET status = 'resena', resio_id = ?, reseno = ?, napomena = ? WHERE id = ?`).bind(ja.id, t, `Запис је исправљен, верзија ${broj}.`, n.id)),
    ...prijavili.map((k) => zvonce(db, k, 'neslaganje', `Ваша пријава неслагања је решена: исправљен је запис седнице ${telo.naziv}, ${sednica}.`, link)),
    // Potvrđivač, članovi, pratioci i svi koji su sednicu otvarali; svako dobija jedno obaveštenje.
    db.prepare(`INSERT INTO obavestenje (korisnik_id, vrsta, tekst, link, vreme)
      SELECT id, 'ispravka', ?1, ?2, ?3 FROM korisnik WHERE uloga = 'korisnik' AND aktivan = 1 AND id <> ?4 AND id NOT IN (SELECT value FROM json_each(?5)) AND (id = ?6 OR id IN (
        SELECT korisnik_id FROM clanstvo WHERE telo_id = ?7 AND do IS NULL
        UNION SELECT korisnik_id FROM pracenje WHERE telo_id = ?7 AND prati = 1
        UNION SELECT korisnik_id FROM fid_videno WHERE kljuc = ?8))`)
      .bind(`Исправљен је запис седнице: ${telo.naziv}, ${sednica} (верзија ${broj}).`, link, t, ja.id, JSON.stringify(prijavili), s.potvrdio_id ?? -1, s.telo_id, `sednica:${sid}`),
  ]);
  return c.json({ ok: true, verzija: broj });
});

// ---------------------------------------------------------------- neslaganja
potvrde.post('/neslaganja', async (c) => {
  const ja = c.get('ja');
  const db = c.env.DB;
  const { objekat, objekat_id, opis } = await c.req.json<{ objekat: string; objekat_id: number; opis: string }>();
  const tekst = String(opis ?? '').trim();
  if (tekst.length < 10) throw new Greska(400, 'Opišite šta se ne slaže (bar jedna rečenica).');
  if (objekat !== 'sednica' && objekat !== 'dokument') throw new Greska(400, 'Neispravan objekat.');
  const o = objekat === 'sednica'
    ? await jedan<{ telo_id: number; status: 'objavljena'; okacio_id: number; potvrdio_id: number | null; oznaka: string; naziv: string; opisO: string; broj: string | null }>(db,
      `SELECT s.telo_id, s.status, s.okacio_id, s.potvrdio_id, t.oznaka, t.naziv, s.redni_broj || '/' || s.godina AS opisO, NULL AS broj FROM sednica s JOIN telo t ON t.id = s.telo_id WHERE s.id = ?`, Number(objekat_id))
    : await jedan<{ telo_id: number; status: 'objavljena'; okacio_id: number; potvrdio_id: number | null; oznaka: string; naziv: string; opisO: string; broj: string | null }>(db,
      `SELECT d.telo_id, d.status, d.okacio_id, d.potvrdio_id, t.oznaka, t.naziv, d.broj AS opisO, d.broj FROM dokument d JOIN telo t ON t.id = d.telo_id WHERE d.id = ?`, Number(objekat_id));
  if (!o || !mozeDaPrijaviNeslaganje(ja, { teloId: o.telo_id, status: o.status, okacioId: o.okacio_id })) throw new Greska(404, 'Objekat ne postoji.');
  const primaoci = await sve<{ id: number; email: string }>(db, 'SELECT id, email FROM korisnik WHERE id IN (?, ?)', o.okacio_id, o.potvrdio_id ?? -1);
  const posta = new DemoPosta(db);
  const link = objekat === 'sednica' ? `/sednica/${objekat_id}` : `/dokument/${objekat_id}`;
  const naziv = objekat === 'sednica' ? `седницу тела ${o.naziv} ${o.opisO}` : `документ ${o.opisO}`;
  const naredbe = [
    db.prepare('INSERT INTO neslaganje (objekat, objekat_id, korisnik_id, opis, vreme) VALUES (?, ?, ?, ?, ?)').bind(objekat, Number(objekat_id), ja.id, tekst.slice(0, 2000), sada()),
    ...primaoci.filter((p) => p.id !== ja.id).flatMap((p) => [
      zvonce(db, p.id, 'neslaganje', `Пријављено неслагање унетих података за ${naziv}.`, link),
      posta.posalji({ korisnikId: p.id, adresa: p.email, vrsta: 'neslaganje', naslov: 'Arhiva-SL: prijavljeno neslaganje podataka', telo: teloMejla([`Za ${uLatinicu(naziv)}, koji ste okačili ili potvrdili, prijavljeno je neslaganje unetih podataka.`, '', '[Otvori Arhivu-SL]']) }),
    ]),
  ];
  await upisiLogove(db, meta(c), [{
    korisnik_id: ja.id, akcija: 'prijava_neslaganja', telo_id: o.telo_id, dokument_id: objekat === 'dokument' ? Number(objekat_id) : null, dokument_broj: o.broj,
    podaci: { objekat, broj: o.opisO }, pretraga: [`${ja.ime} ${ja.prezime}`, o.oznaka],
  }], naredbe);
  return c.json({ ok: true });
});

potvrde.post('/neslaganja/:id/resi', async (c) => {
  const ja = c.get('ja');
  const db = c.env.DB;
  const { napomena } = await c.req.json<{ napomena?: string }>();
  const n = await jedan<{ id: number; objekat: string; objekat_id: number; korisnik_id: number; status: string }>(db, 'SELECT * FROM neslaganje WHERE id = ?', Number(c.req.param('id')));
  if (!n || n.status !== 'otvorena') throw new Greska(404, 'Prijava ne postoji ili je već rešena.');
  const o = await jedan<{ okacio_id: number; potvrdio_id: number | null; telo_id: number; broj: string | null }>(db,
    n.objekat === 'sednica' ? 'SELECT okacio_id, potvrdio_id, telo_id, NULL AS broj FROM sednica WHERE id = ?' : 'SELECT okacio_id, potvrdio_id, telo_id, broj FROM dokument WHERE id = ?', n.objekat_id);
  if (!o || (ja.id !== o.okacio_id && ja.id !== o.potvrdio_id)) throw new Greska(403, 'Prijavu rešava osoba koja je okačila ili potvrdila objavu.');
  const tekst = String(napomena ?? '').trim();
  if (tekst.length < 5) throw new Greska(400, 'Upišite kako je prijava rešena.');
  const link = n.objekat === 'sednica' ? `/sednica/${n.objekat_id}` : `/dokument/${n.objekat_id}`;
  await upisiLogove(db, meta(c), [{ korisnik_id: ja.id, akcija: 'neslaganje_reseno', telo_id: o.telo_id, dokument_id: n.objekat === 'dokument' ? n.objekat_id : null, dokument_broj: o.broj, podaci: { objekat: n.objekat }, pretraga: [`${ja.ime} ${ja.prezime}`] }], [
    db.prepare(`UPDATE neslaganje SET status = 'resena', resio_id = ?, reseno = ?, napomena = ? WHERE id = ?`).bind(ja.id, sada(), tekst.slice(0, 2000), n.id),
    zvonce(db, n.korisnik_id, 'neslaganje', 'Ваша пријава неслагања је решена.', link),
  ]);
  return c.json({ ok: true });
});
