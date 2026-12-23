// Admin: nalozi, članstvo, zaključavanje, upozorenja, utvrđivanje izvora.
// Pravilo: nijedan odgovor ove grupe ne sadrži naslov, opis, tekst ni fajl dokumenta (samo broj, tip, telo, ID, datume).
import { Hono } from 'hono';
import { adminVidiMetapodatke, proveriNovoClanstvo } from '../../../src/core/prava';
import { proveriNalog, proveriTelo } from '../../../src/core/unos';
import { jeKodPregleda, lokalniDan } from '../../../src/core/pomocno';
import { uLatinicu } from '../../../src/core/pismo';
import { DAN, jedan, meta, pre, sada, sve } from '../db';
import { adminDokument, akterObjekta, imena, ponistiKes, tela, ucitaj } from '../katalog';
import { upisiLog, upisiLogove, type NoviZapis } from '../log';
import { DemoPosta, telo as teloMejla, zvonce } from '../obavestenja';
import { prijavljen, samoAdmin } from '../sesija';
import { Greska, type App } from '../tipovi';
import { resetuj } from '../demo/reset';

export const admin = new Hono<App>();
admin.use('/admin/*', prijavljen, samoAdmin);

const imeJa = (ja: { ime: string; prezime: string }) => `${ja.ime} ${ja.prezime}`;

admin.get('/admin/pregled', async (c) => {
  const db = c.env.DB;
  const danas = pre(DAN);
  const [brojevi, upozorenja, poslednji, sidrenje, reset] = await db.batch([
    db.prepare(`SELECT
      (SELECT COUNT(*) FROM korisnik WHERE uloga = 'korisnik' AND aktivan = 1) AS korisnici,
      (SELECT COUNT(*) FROM korisnik WHERE zakljucan = 1) AS zakljucani,
      (SELECT COUNT(*) FROM telo WHERE status = 'aktivno') AS tela,
      (SELECT COUNT(*) FROM dokument WHERE status = 'objavljena') AS dokumenti,
      (SELECT COUNT(*) FROM sednica WHERE status = 'ceka_potvrdu') AS ceka_potvrdu,
      (SELECT COUNT(*) FROM log WHERE akcija = 'otvaranje' AND vreme >= ?) AS otvaranja_dan,
      (SELECT COUNT(*) FROM log WHERE akcija = 'prijava_neuspesna' AND vreme >= ?) AS neuspesne_dan,
      (SELECT MAX(id) FROM log) AS zapisa`).bind(danas, danas),
    db.prepare(`SELECT u.id, u.vrsta, u.opis, u.vreme, u.korisnik_id, k.ime || ' ' || k.prezime AS korisnik FROM upozorenje u LEFT JOIN korisnik k ON k.id = u.korisnik_id WHERE u.reseno = 0 ORDER BY u.vreme DESC LIMIT 10`),
    db.prepare(`SELECT l.id, l.vreme, l.akcija, l.dokument_broj, l.zemlja, k.ime || ' ' || k.prezime AS korisnik, t.oznaka AS telo FROM log l LEFT JOIN korisnik k ON k.id = l.korisnik_id LEFT JOIN telo t ON t.id = l.telo_id ORDER BY l.id DESC LIMIT 12`),
    db.prepare('SELECT datum, log_id, simulirano FROM sidrenje ORDER BY id DESC LIMIT 1'),
    db.prepare("SELECT vrednost FROM demo_stanje WHERE kljuc = 'poslednji_reset'"),
  ]);
  return c.json({
    brojevi: (brojevi.results as unknown[])[0],
    upozorenja: upozorenja.results,
    poslednji: poslednji.results,
    sidrenje: (sidrenje.results as unknown[])[0] ?? null,
    poslednji_reset: (reset.results as { vrednost: string }[])[0]?.vrednost ?? null,
    demo: c.env.DEMO_REZIM === 'da',
  });
});

// ---------------------------------------------------------------- nalozi
admin.get('/admin/nalozi', async (c) => {
  const r = await sve(c.env.DB,
    `SELECT k.id, k.uloga, k.ime, k.prezime, k.email, k.aktivan, k.zakljucan, k.zakljucan_vreme, k.kreiran, k.deaktiviran,
            (SELECT t.id || '|' || t.naziv || '|' || t.oznaka FROM clanstvo c JOIN telo t ON t.id = c.telo_id WHERE c.korisnik_id = k.id AND c.do IS NULL) AS telo,
            (SELECT MAX(s.kreirana) FROM sesija s WHERE s.korisnik_id = k.id) AS poslednja_prijava,
            (SELECT COUNT(*) FROM sesija s WHERE s.korisnik_id = k.id AND s.ponistena = 0 AND s.istice > ?) AS sesija
     FROM korisnik k ORDER BY k.uloga DESC, k.prezime, k.ime`, sada());
  return c.json({
    nalozi: (r as { telo: string | null }[]).map((x) => {
      const [id, naziv, oznaka] = x.telo ? x.telo.split('|') : [];
      return { ...x, telo: x.telo ? { id: Number(id), naziv, oznaka } : null };
    }),
  });
});

const sledeciId = async (db: D1Database, tabela: 'korisnik' | 'telo') =>
  ((await jedan<{ id: number }>(db, `SELECT COALESCE(MAX(id), 0) + 1 AS id FROM ${tabela}`))!).id;

/** PROTOTIP: nema pozivnice ni lozinke; nalog se odmah pojavljuje na spisku demo naloga. */
admin.post('/admin/nalozi', async (c) => {
  const ja = c.get('ja');
  const db = c.env.DB;
  const { podaci: n, greska } = proveriNalog(await c.req.json<Record<string, unknown>>());
  if (!n) throw new Greska(400, greska);
  if (await jedan(db, 'SELECT id FROM korisnik WHERE email = ?', n.email)) throw new Greska(400, 'Nalog sa ovom mejl adresom već postoji.');
  const t = n.teloId === null ? null : await jedan<{ id: number; naziv: string; oznaka: string; status: string }>(db, 'SELECT id, naziv, oznaka, status FROM telo WHERE id = ?', n.teloId);
  if (n.teloId !== null && t?.status !== 'aktivno') throw new Greska(400, 'Telo ne postoji ili je ugašeno.');
  const id = await sledeciId(db, 'korisnik');
  const ime = `${n.ime} ${n.prezime}`;
  const vreme = sada();
  const posta = new DemoPosta(db);
  const zapisi: NoviZapis[] = [{ korisnik_id: ja.id, akcija: 'nalog_napravljen', podaci: { korisnik: ime, uloga: n.uloga }, pretraga: [imeJa(ja), ime] }];
  const naredbe = [
    db.prepare('INSERT INTO korisnik (id, uloga, ime, prezime, email, kreiran) VALUES (?, ?, ?, ?, ?, ?)').bind(id, n.uloga, n.ime, n.prezime, n.email, vreme),
    posta.posalji({ korisnikId: id, adresa: n.email, vrsta: 'nov_nalog', naslov: 'Arhiva-SL: napravljen vam je nalog', telo: teloMejla(['Admin vam je napravio nalog u Arhivi-SL.', '', '[Otvori Arhivu-SL]']) }),
  ];
  if (t) {
    const clanovi = await sve<{ korisnik_id: number }>(db, 'SELECT korisnik_id FROM clanstvo WHERE telo_id = ? AND do IS NULL', t.id);
    zapisi.push({ korisnik_id: ja.id, akcija: 'clanstvo_dodat', telo_id: t.id, podaci: { korisnik: ime }, pretraga: [imeJa(ja), ime, t.oznaka] });
    naredbe.push(
      db.prepare('INSERT INTO clanstvo (telo_id, korisnik_id, od, dodao_id) VALUES (?, ?, ?, ?)').bind(t.id, id, vreme, ja.id),
      ...clanovi.map((x) => zvonce(db, x.korisnik_id, 'clanstvo', `${ime} је нови члан тела ${t.naziv}.`, `/telo/${t.id}`)),
    );
  }
  if (n.uloga === 'admin') {
    const admini = await sve<{ id: number; email: string }>(db, `SELECT id, email FROM korisnik WHERE uloga = 'admin' AND aktivan = 1 AND id <> ?`, ja.id);
    naredbe.push(...admini.flatMap((a) => [
      zvonce(db, a.id, 'nov_admin', `Направљен је нов админ налог: ${ime}.`, '/admin/nalozi'),
      posta.posalji({ korisnikId: a.id, adresa: a.email, vrsta: 'nov_admin', naslov: 'Arhiva-SL: napravljen je nov admin nalog', telo: teloMejla([`${uLatinicu(imeJa(ja))} je napravio/la admin nalog: ${uLatinicu(ime)}.`]) }),
    ]));
  }
  await upisiLogove(db, meta(c), zapisi, naredbe);
  ponistiKes();
  return c.json({ ok: true, id });
});

admin.post('/admin/nalozi/:id/zakljucaj', async (c) => {
  const ja = c.get('ja');
  const db = c.env.DB;
  const kid = Number(c.req.param('id'));
  const { razlog } = await c.req.json<{ razlog?: string }>();
  const k = await jedan<{ id: number; ime: string; prezime: string; email: string; zakljucan: number }>(db, 'SELECT id, ime, prezime, email, zakljucan FROM korisnik WHERE id = ?', kid);
  if (!k) throw new Greska(404, 'Nalog ne postoji.');
  if (k.id === ja.id) throw new Greska(400, 'Sopstveni nalog zaključavate iz "Moji uređaji".');
  if (k.zakljucan) throw new Greska(400, 'Nalog je već zaključan.');
  const t = sada();
  const tekst = String(razlog ?? '').trim().slice(0, 300) || 'Bez navedenog razloga.';
  await upisiLog(db, meta(c), { korisnik_id: ja.id, akcija: 'nalog_zakljucan', podaci: { korisnik: `${k.ime} ${k.prezime}`, razlog: tekst }, pretraga: [imeJa(ja), `${k.ime} ${k.prezime}`] }, [
    db.prepare('UPDATE korisnik SET zakljucan = 1, zakljucan_vreme = ?, zakljucao_id = ? WHERE id = ?').bind(t, ja.id, k.id),
    db.prepare('UPDATE sesija SET ponistena = 1 WHERE korisnik_id = ? AND ponistena = 0').bind(k.id),
    zvonce(db, k.id, 'zakljucan', 'Ваш налог је закључан. Откључава га администратор.', null),
    new DemoPosta(db).posalji({ korisnikId: k.id, adresa: k.email, vrsta: 'zakljucan', naslov: 'Arhiva-SL: vaš nalog je zaključan', telo: teloMejla(['Vaš nalog u Arhivi-SL je zaključan i sve sesije su prekinute.', 'Otključati ga može samo admin.']) }),
  ]);
  return c.json({ ok: true });
});

admin.post('/admin/nalozi/:id/otkljucaj', async (c) => {
  const ja = c.get('ja');
  const db = c.env.DB;
  const k = await jedan<{ id: number; ime: string; prezime: string; zakljucan: number }>(db, 'SELECT id, ime, prezime, zakljucan FROM korisnik WHERE id = ?', Number(c.req.param('id')));
  if (!k || !k.zakljucan) throw new Greska(400, 'Nalog nije zaključan.');
  await upisiLog(db, meta(c), { korisnik_id: ja.id, akcija: 'nalog_otkljucan', podaci: { korisnik: `${k.ime} ${k.prezime}` }, pretraga: [imeJa(ja), `${k.ime} ${k.prezime}`] }, [
    db.prepare('UPDATE korisnik SET zakljucan = 0, zakljucan_vreme = NULL, zakljucao_id = NULL WHERE id = ?').bind(k.id),
    zvonce(db, k.id, 'zakljucan', 'Ваш налог је откључан.', null),
  ]);
  return c.json({ ok: true });
});

/** Deaktivacija: nalog se nikad ne briše; članstvo se zatvara, sesije prekidaju. */
admin.post('/admin/nalozi/:id/deaktiviraj', async (c) => {
  const ja = c.get('ja');
  const db = c.env.DB;
  const k = await jedan<{ id: number; ime: string; prezime: string; aktivan: number; uloga: string }>(db, 'SELECT id, ime, prezime, aktivan, uloga FROM korisnik WHERE id = ?', Number(c.req.param('id')));
  if (!k || !k.aktivan) throw new Greska(400, 'Nalog nije aktivan.');
  if (k.uloga === 'admin') throw new Greska(400, 'Admin nalog se u prototipu ne deaktivira.');
  const t = sada();
  await upisiLog(db, meta(c), { korisnik_id: ja.id, akcija: 'nalog_deaktiviran', podaci: { korisnik: `${k.ime} ${k.prezime}` }, pretraga: [imeJa(ja), `${k.ime} ${k.prezime}`] }, [
    db.prepare('UPDATE korisnik SET aktivan = 0, deaktiviran = ? WHERE id = ?').bind(t, k.id),
    db.prepare('UPDATE clanstvo SET do = ?, uklonio_id = ? WHERE korisnik_id = ? AND do IS NULL').bind(t, ja.id, k.id),
    db.prepare('UPDATE sesija SET ponistena = 1 WHERE korisnik_id = ? AND ponistena = 0').bind(k.id),
  ]);
  return c.json({ ok: true });
});

// ---------------------------------------------------------------- tela i članstvo
admin.get('/admin/tela', async (c) => {
  const db = c.env.DB;
  const [tela, clanstva, slobodni] = await db.batch([
    db.prepare('SELECT id, naziv, oznaka, osnovano, status FROM telo ORDER BY id'),
    db.prepare(`SELECT c.id, c.telo_id, c.korisnik_id, c.od, c.do, k.ime, k.prezime, k.aktivan, k.zakljucan FROM clanstvo c JOIN korisnik k ON k.id = c.korisnik_id ORDER BY c.do IS NOT NULL, k.prezime`),
    db.prepare(`SELECT id, ime, prezime FROM korisnik k WHERE uloga = 'korisnik' AND aktivan = 1 AND NOT EXISTS (SELECT 1 FROM clanstvo c WHERE c.korisnik_id = k.id AND c.do IS NULL) ORDER BY prezime`),
  ]);
  const C = clanstva.results as { telo_id: number; do: string | null }[];
  return c.json({
    tela: (tela.results as { id: number }[]).map((t) => ({ ...t, clanovi: C.filter((x) => x.telo_id === t.id && !x.do), bivsi: C.filter((x) => x.telo_id === t.id && x.do) })),
    slobodni: slobodni.results,
  });
});

admin.post('/admin/tela', async (c) => {
  const ja = c.get('ja');
  const db = c.env.DB;
  const { podaci: n, greska } = proveriTelo(await c.req.json<Record<string, unknown>>());
  if (!n) throw new Greska(400, greska);
  if (await jedan(db, 'SELECT id FROM telo WHERE oznaka = ?', n.oznaka)) throw new Greska(400, 'Telo sa ovom oznakom već postoji (oznake se ne ponavljaju, ni posle gašenja).');
  const id = await sledeciId(db, 'telo');
  await upisiLog(db, meta(c), { korisnik_id: ja.id, akcija: 'telo_napravljeno', telo_id: id, podaci: { naziv: n.naziv, oznaka: n.oznaka }, pretraga: [imeJa(ja)] }, [
    db.prepare('INSERT INTO telo (id, naziv, oznaka, opis, osnovano) VALUES (?, ?, ?, ?, ?)').bind(id, n.naziv, n.oznaka, n.opis, lokalniDan(sada())),
  ]);
  ponistiKes();
  return c.json({ ok: true, id });
});

/** Gašenje: telo i njegova arhiva ostaju vidljivi, a članstva se završavaju da bi članovi mogli u drugo telo. */
admin.post('/admin/tela/:id/ugasi', async (c) => {
  const ja = c.get('ja');
  const db = c.env.DB;
  const t = await jedan<{ id: number; naziv: string; oznaka: string; status: string }>(db, 'SELECT id, naziv, oznaka, status FROM telo WHERE id = ?', Number(c.req.param('id')));
  if (!t || t.status !== 'aktivno') throw new Greska(400, 'Telo ne postoji ili je već ugašeno.');
  // Bez članova niko ne bi mogao da potvrdi ili dovrši započete objave.
  const ceka = await jedan<{ n: number }>(db,
    `SELECT (SELECT COUNT(*) FROM sednica WHERE telo_id = ?1 AND status IN ('ceka_potvrdu', 'vracena'))
          + (SELECT COUNT(*) FROM dokument WHERE telo_id = ?1 AND sednica_id IS NULL AND status IN ('ceka_potvrdu', 'vracena')) AS n`, t.id);
  if (ceka?.n) throw new Greska(400, 'Telo ima objave koje čekaju potvrdu ili doradu. Ugasite ga kada budu završene.');
  const clanovi = await sve<{ korisnik_id: number }>(db, 'SELECT korisnik_id FROM clanstvo WHERE telo_id = ? AND do IS NULL', t.id);
  await upisiLog(db, meta(c), { korisnik_id: ja.id, akcija: 'telo_ugaseno', telo_id: t.id, podaci: { naziv: t.naziv, zavrsenih_clanstava: clanovi.length }, pretraga: [imeJa(ja), t.oznaka] }, [
    db.prepare(`UPDATE telo SET status = 'ugaseno' WHERE id = ?`).bind(t.id),
    db.prepare('UPDATE clanstvo SET do = ?, uklonio_id = ? WHERE telo_id = ? AND do IS NULL').bind(sada(), ja.id, t.id),
    ...clanovi.map((x) => zvonce(db, x.korisnik_id, 'clanstvo', `Тело ${t.naziv} је угашено и ваше чланство је завршено. Архива тела остаје видљива.`, `/telo/${t.id}`)),
  ]);
  ponistiKes();
  return c.json({ ok: true });
});

admin.post('/admin/clanstvo', async (c) => {
  const ja = c.get('ja');
  const db = c.env.DB;
  const { korisnik_id, telo_id } = await c.req.json<{ korisnik_id: number; telo_id: number }>();
  const k = await jedan<{ id: number; ime: string; prezime: string; uloga: string; aktivan: number }>(db, 'SELECT id, ime, prezime, uloga, aktivan FROM korisnik WHERE id = ?', Number(korisnik_id));
  const t = await jedan<{ id: number; naziv: string; oznaka: string; status: string }>(db, 'SELECT id, naziv, oznaka, status FROM telo WHERE id = ?', Number(telo_id));
  if (!k || !t) throw new Greska(404, 'Korisnik ili telo ne postoji.');
  if (k.uloga !== 'korisnik' || !k.aktivan) throw new Greska(400, 'Član tela može biti samo aktivan korisnik (admin nije član tela).');
  if (t.status !== 'aktivno') throw new Greska(400, 'Telo je ugašeno.');
  const aktivna = (await sve<{ telo_id: number }>(db, 'SELECT telo_id FROM clanstvo WHERE korisnik_id = ? AND do IS NULL', k.id)).map((x) => x.telo_id);
  const greska = proveriNovoClanstvo(aktivna, t.id);
  if (greska) throw new Greska(400, greska);
  const clanovi = await sve<{ korisnik_id: number }>(db, 'SELECT korisnik_id FROM clanstvo WHERE telo_id = ? AND do IS NULL', t.id);
  await upisiLog(db, meta(c), { korisnik_id: ja.id, akcija: 'clanstvo_dodat', telo_id: t.id, podaci: { korisnik: `${k.ime} ${k.prezime}` }, pretraga: [imeJa(ja), `${k.ime} ${k.prezime}`, t.oznaka] }, [
    db.prepare('INSERT INTO clanstvo (telo_id, korisnik_id, od, dodao_id) VALUES (?, ?, ?, ?)').bind(t.id, k.id, sada(), ja.id),
    zvonce(db, k.id, 'clanstvo', `Додати сте у тело ${t.naziv}.`, `/telo/${t.id}`),
    ...clanovi.map((x) => zvonce(db, x.korisnik_id, 'clanstvo', `${k.ime} ${k.prezime} је нови члан тела ${t.naziv}.`, `/telo/${t.id}`)),
  ]);
  return c.json({ ok: true });
});

admin.post('/admin/clanstvo/:id/ukloni', async (c) => {
  const ja = c.get('ja');
  const db = c.env.DB;
  const cl = await jedan<{ id: number; telo_id: number; korisnik_id: number; do: string | null; ime: string; prezime: string; naziv: string; oznaka: string }>(db,
    `SELECT c.id, c.telo_id, c.korisnik_id, c.do, k.ime, k.prezime, t.naziv, t.oznaka FROM clanstvo c JOIN korisnik k ON k.id = c.korisnik_id JOIN telo t ON t.id = c.telo_id WHERE c.id = ?`, Number(c.req.param('id')));
  if (!cl || cl.do) throw new Greska(400, 'Članstvo ne postoji ili je već završeno.');
  const ostali = await sve<{ korisnik_id: number }>(db, 'SELECT korisnik_id FROM clanstvo WHERE telo_id = ? AND do IS NULL AND korisnik_id <> ?', cl.telo_id, cl.korisnik_id);
  await upisiLog(db, meta(c), { korisnik_id: ja.id, akcija: 'clanstvo_uklonjen', telo_id: cl.telo_id, podaci: { korisnik: `${cl.ime} ${cl.prezime}` }, pretraga: [imeJa(ja), `${cl.ime} ${cl.prezime}`, cl.oznaka] }, [
    db.prepare('UPDATE clanstvo SET do = ?, uklonio_id = ? WHERE id = ?').bind(sada(), ja.id, cl.id),
    zvonce(db, cl.korisnik_id, 'clanstvo', `Више нисте члан тела ${cl.naziv}.`, `/telo/${cl.telo_id}`),
    ...ostali.map((x) => zvonce(db, x.korisnik_id, 'clanstvo', `${cl.ime} ${cl.prezime} више није члан тела ${cl.naziv}.`, `/telo/${cl.telo_id}`)),
  ]);
  return c.json({ ok: true });
});

// ---------------------------------------------------------------- dokumenti (samo metapodaci)
admin.get('/admin/dokumenti', async (c) => {
  const ja = c.get('ja');
  const db = c.env.DB;
  const docs = (await ucitaj(db, "status <> 'nacrt'")).filter((u) => adminVidiMetapodatke(ja, akterObjekta(u)));
  const [im, tl] = await Promise.all([imena(db), tela(db)]);
  return c.json({ dokumenti: docs.map((u) => adminDokument(u, im, tl)).sort((a, b) => b.okaceno.localeCompare(a.okaceno) || b.id - a.id) });
});

// ---------------------------------------------------------------- upozorenja
admin.get('/admin/upozorenja', async (c) => {
  const r = await sve(c.env.DB, `SELECT u.id, u.vrsta, u.opis, u.vreme, u.reseno, u.korisnik_id, k.ime || ' ' || k.prezime AS korisnik FROM upozorenje u LEFT JOIN korisnik k ON k.id = u.korisnik_id ORDER BY u.reseno, u.vreme DESC LIMIT 200`);
  return c.json({ upozorenja: r });
});

admin.post('/admin/upozorenja/:id/resi', async (c) => {
  const ja = c.get('ja');
  const db = c.env.DB;
  const u = await jedan<{ id: number; vrsta: string; reseno: number }>(db, 'SELECT id, vrsta, reseno FROM upozorenje WHERE id = ?', Number(c.req.param('id')));
  if (!u || u.reseno) throw new Greska(400, 'Upozorenje ne postoji ili je već rešeno.');
  await upisiLog(db, meta(c), { korisnik_id: ja.id, akcija: 'upozorenje_reseno', podaci: { upozorenje: u.id, vrsta: u.vrsta }, pretraga: [imeJa(ja)] }, [
    db.prepare('UPDATE upozorenje SET reseno = 1 WHERE id = ?').bind(u.id),
  ]);
  return c.json({ ok: true });
});

// ---------------------------------------------------------------- utvrđivanje izvora
/** Po ID-ju pregleda (sa žiga, QR-a ili iz metapodataka PDF-a) ili po SHA-256 preuzetog primerka. Upisuje se u log i javlja ostalim adminima. */
admin.post('/admin/izvor', async (c) => {
  const ja = c.get('ja');
  const db = c.env.DB;
  const { kod, sha256 } = await c.req.json<{ kod?: string; sha256?: string }>();
  const k = String(kod ?? '').toUpperCase().trim();
  const h = String(sha256 ?? '').toLowerCase().trim();
  if (!jeKodPregleda(k) && !/^[0-9a-f]{64}$/.test(h)) throw new Greska(400, 'Unesite ID pregleda (npr. 7KQ-4MX-92P) ili izaberite fajl.');
  const p = await jedan<{
    kod: string; vreme: string; stanje: string; preuzimanje: number; izjasnjenje: string | null; ip: string | null; zemlja: string | null; uredjaj: string | null;
    korisnik_id: number; ime: string; prezime: string; email: string; dokument_id: number; broj: string; tip: string; telo: string; oznaka: string; telo_id: number; verzija: number; nacin: string;
  }>(db,
    `SELECT p.kod, p.vreme, p.stanje, p.preuzimanje, p.izjasnjenje, p.ip, p.zemlja, p.uredjaj, p.korisnik_id, k.ime, k.prezime, k.email,
            d.id AS dokument_id, d.broj, d.tip, t.naziv AS telo, t.oznaka, t.id AS telo_id, v.broj AS verzija,
            CASE WHEN p.kod = ? THEN 'kod' ELSE 'fajl' END AS nacin
     FROM pregled p JOIN korisnik k ON k.id = p.korisnik_id JOIN dokument d ON d.id = p.dokument_id JOIN telo t ON t.id = d.telo_id JOIN verzija v ON v.id = p.verzija_id
     WHERE p.kod = ? OR (? <> '' AND p.sha256_primerka = ?) LIMIT 1`, k, k, h, h);
  const nacin = p?.nacin ?? (jeKodPregleda(k) ? 'kod' : 'fajl');
  const admini = await sve<{ id: number; email: string }>(db, `SELECT id, email FROM korisnik WHERE uloga = 'admin' AND aktivan = 1 AND id <> ?`, ja.id);
  const posta = new DemoPosta(db);
  const opis = p ? `${p.broj} (ID ${p.kod})` : (k || `SHA-256 ${h.slice(0, 12)}…`);
  await upisiLog(db, meta(c), {
    korisnik_id: ja.id, akcija: 'utvrdjivanje_izvora', telo_id: p?.telo_id ?? null, dokument_id: p?.dokument_id ?? null, dokument_broj: p?.broj ?? null, verzija: p?.verzija ?? null,
    podaci: { kod: p?.kod ?? (k || null), nacin, pronadjen: !!p, korisnik: p ? `${p.ime} ${p.prezime}` : null }, pretraga: [imeJa(ja), p ? `${p.ime} ${p.prezime}` : ''],
  }, admini.flatMap((a) => [
    zvonce(db, a.id, 'izvor', `${ja.ime} ${ja.prezime} је покренуо/ла утврђивање извора: ${opis}.`, '/log?vrsta=utvrdjivanje_izvora'),
    posta.posalji({ korisnikId: a.id, adresa: a.email, vrsta: 'izvor', naslov: 'Arhiva-SL: pokrenuto utvrđivanje izvora', telo: teloMejla([`Admin ${uLatinicu(`${ja.ime} ${ja.prezime}`)} je pokrenuo/la utvrđivanje izvora za ${uLatinicu(opis)}.`, 'Detalji su u logu.']) }),
  ]));
  if (!p) return c.json({ pronadjen: false });
  return c.json({
    pronadjen: true, nacin,
    primerak: { kod: p.kod, vreme: p.vreme, preuzet: !!p.preuzimanje, stanje: p.stanje === 'original' ? 'original' : 'cenzurisano', izjasnjenje: p.izjasnjenje, ip: p.ip, zemlja: p.zemlja, uredjaj: p.uredjaj },
    korisnik: { id: p.korisnik_id, ime: `${p.ime} ${p.prezime}`, email: p.email },
    dokument: { id: p.dokument_id, broj: p.broj, tip: p.tip, telo: p.telo, verzija: p.verzija },
  });
});

// ---------------------------------------------------------------- demo reset
/** PROTOTIP: ručni reset demo podataka (isto što i noćni). Ne postoji u produkciji. */
admin.post('/admin/demo-reset', async (c) => {
  if (c.env.DEMO_REZIM !== 'da') throw new Greska(404, 'Nepostojeća adresa.');
  // D1 štednja: ručni reset najviše jednom u 5 minuta (svaki čita sve tabele radi poređenja).
  const posl = await jedan<{ vrednost: string }>(c.env.DB, "SELECT vrednost FROM demo_stanje WHERE kljuc = 'poslednji_reset'");
  if (posl && posl.vrednost > pre(5 * 60_000)) throw new Greska(429, 'Demo je upravo vraćen na početno stanje. Pokušajte ponovo za nekoliko minuta.');
  const ok = await resetuj(c.env.DB, meta(c), 'rucni', c.get('ja').id);
  return c.json({ ok });
});
