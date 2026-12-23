// Pregled dokumenta sa žigom, izjašnjenje o čitanju, preuzimanje, spisak "ko je video".
// PROTOTIP: žig crta pregledač preko PDF-a koji server vrati (u produkciji server pravi primerak sa žigom,
// vidi docs/PRODUKCIJA.md). Server ipak beleži svaki pregled sa ID-jem, stanjem cenzure i hešom preuzetog primerka.
import { Hono } from 'hono';
import { jeKodPregleda, noviKodPregleda } from '../../../src/core/pomocno';
import { jedan, meta, sada, sve } from '../db';
import { upisiLog, upisiLogove } from '../log';
import { mozeDaPreuzme, mozeIzvorniFajl } from '../../../src/core/prava';
import { proveriOtvaranja } from '../upozorenja';
import { kljucStanja, mozeKorisnik, odgovorFajla, procitajFajl, ucitaj, vidljivo, type UcitanDokument } from '../katalog';
import { prijavljen, samoKorisnik } from '../sesija';
import { Greska, type App, type PrijavljenKorisnik } from '../tipovi';

export const pregled = new Hono<App>();
for (const p of ['/dokumenti/:id/pregled', '/dokumenti/:id/videlo', '/dokumenti/:id/izvorni', '/pregledi/*', '/neizjasnjeni']) pregled.use(p, prijavljen, samoKorisnik);

interface RedPregleda {
  id: number; kod: string; dokument_id: number; verzija_id: number; korisnik_id: number; vreme: string; stanje: string;
  preuzimanje: number; izjasnjenje: string | null; dosegnuta_strana: number | null;
}

const smePreuzeti = (ja: PrijavljenKorisnik, u: UcitanDokument) =>
  mozeDaPreuzme(ja, { dozvoljeno: !!u.d.dozvoli_preuzimanje, status: u.d.status, povucen: !!u.d.povucen });

function opisPregleda(p: RedPregleda, u: UcitanDokument, ja: PrijavljenKorisnik, ranijeIzjasnjenje: string | null = null) {
  const v = u.verzije.find((x) => x.id === p.verzija_id)!;
  const cenzurisano = p.stanje !== 'original';
  return {
    kod: p.kod,
    vreme: p.vreme,
    ime: `${ja.ime} ${ja.prezime}`,
    dokument: { id: u.d.id, broj: u.d.broj.startsWith('PRIVREMENI') ? null : u.d.broj, naslov: u.d.naslov, tip: u.d.tip },
    verzija: { broj: v.broj, ukupno: u.verzije.length, broj_strana: v.broj_strana },
    stanje: cenzurisano ? 'cenzurisano' : v.cenzurisana && ja.id === u.d.okacio_id && u.opis.otkriveno !== 'potpuno' ? 'original_kacilac' : 'original',
    dozvoli_preuzimanje: smePreuzeti(ja, u),
    zahteva_potvrdu: !!u.d.zahteva_potvrdu_citanja && u.d.status === 'objavljena',
    // Ko se već izjasnio o ovoj verziji, ne mora ponovo (nova verzija traži novo izjašnjenje).
    izjasnjenje: p.izjasnjenje ?? ranijeIzjasnjenje,
    fajl: `/api/pregledi/${p.kod}/fajl`,
  };
}

async function dokumentZa(db: D1Database, ja: PrijavljenKorisnik, did: number) {
  const [u] = await ucitaj(db, 'id = ?', did);
  if (!u || !mozeKorisnik(ja, u)) throw new Greska(404, 'Dokument ne postoji ili nemate pristup.');
  return u;
}

async function ranijeIzjasnjenje(db: D1Database, korisnikId: number, verzijaId: number) {
  const r = await jedan<{ izjasnjenje: string }>(db,
    `SELECT izjasnjenje FROM pregled WHERE korisnik_id = ? AND verzija_id = ? AND izjasnjenje IS NOT NULL ORDER BY izjasnjenje = 'procitao' DESC LIMIT 1`, korisnikId, verzijaId);
  return r?.izjasnjenje ?? null;
}

async function mojPregled(db: D1Database, ja: PrijavljenKorisnik, kod: string) {
  if (!jeKodPregleda(kod)) throw new Greska(404, 'Pregled ne postoji.');
  const p = await jedan<RedPregleda>(db, 'SELECT * FROM pregled WHERE kod = ? AND korisnik_id = ?', kod, ja.id);
  if (!p) throw new Greska(404, 'Pregled ne postoji.');
  return p;
}

/** Otvaranje: novi ID pregleda. Ako dokument zahteva potvrdu čitanja a raniji pregled iste verzije nema izjašnjenje, vraća taj pregled. */
pregled.post('/dokumenti/:id/pregled', async (c) => {
  const ja = c.get('ja');
  const db = c.env.DB;
  const u = await dokumentZa(db, ja, Number(c.req.param('id')));
  if (u.d.zahteva_potvrdu_citanja && u.d.status === 'objavljena') {
    const otvoren = await jedan<RedPregleda>(db,
      'SELECT * FROM pregled WHERE dokument_id = ? AND verzija_id = ? AND korisnik_id = ? AND izjasnjenje IS NULL ORDER BY id DESC LIMIT 1', u.d.id, u.poslednja.id, ja.id);
    if (otvoren) return c.json(opisPregleda(otvoren, u, ja));
  }
  const v = vidljivo(u, ja.id);
  const stanje = kljucStanja(v);
  const m = meta(c);
  const kod = noviKodPregleda();
  const t = sada();
  const st = v.vrsta === 'original' ? (u.poslednja.cenzurisana && ja.id === u.d.okacio_id && u.opis.otkriveno !== 'potpuno' ? 'original_kacilac' : 'original') : 'cenzurisano';
  const upozorenje = await proveriOtvaranja(db, ja);
  await upisiLogove(db, m, [{
    korisnik_id: ja.id, akcija: 'otvaranje', telo_id: u.d.telo_id, dokument_id: u.d.id, dokument_broj: u.d.broj, verzija: u.poslednja.broj,
    podaci: { kod, stanje: st }, pretraga: [`${ja.ime} ${ja.prezime}`, kod],
  }, ...upozorenje.zapisi], [
    db.prepare(`INSERT INTO pregled (kod, dokument_id, verzija_id, korisnik_id, vreme, stanje, ip, zemlja, uredjaj) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`)
      .bind(kod, u.d.id, u.poslednja.id, ja.id, t, stanje, m.ip, m.zemlja, m.uredjaj),
    ...upozorenje.naredbe,
  ]);
  const p = await jedan<RedPregleda>(db, 'SELECT * FROM pregled WHERE kod = ?', kod);
  return c.json(opisPregleda(p!, u, ja, await ranijeIzjasnjenje(db, ja.id, u.poslednja.id)));
});

/** Ponovno otvaranje postojećeg pregleda (npr. posle osvežavanja strane, dok čeka izjašnjenje). */
pregled.get('/pregledi/:kod', async (c) => {
  const ja = c.get('ja');
  const p = await mojPregled(c.env.DB, ja, c.req.param('kod'));
  const u = await dokumentZa(c.env.DB, ja, p.dokument_id);
  return c.json(opisPregleda(p, u, ja, await ranijeIzjasnjenje(c.env.DB, ja.id, p.verzija_id)));
});

/** PDF u stanju zabeleženom pri otvaranju. Original pre roka dobija samo kačilac (stanje je izračunato na serveru). */
pregled.get('/pregledi/:kod/fajl', async (c) => {
  const ja = c.get('ja');
  const db = c.env.DB;
  const p = await mojPregled(db, ja, c.req.param('kod'));
  const u = await dokumentZa(db, ja, p.dokument_id);
  const v = u.verzije.find((x) => x.id === p.verzija_id)!;
  let fajlId = v.pdf_fajl_id;
  if (p.stanje !== 'original') {
    const s = await jedan<{ fajl_id: number }>(db, 'SELECT fajl_id FROM cenzura_stanje WHERE id = ? AND verzija_id = ?', Number(p.stanje), v.id);
    if (!s) throw new Greska(404, 'Fajl ne postoji.');
    fajlId = s.fajl_id;
  } else if (v.cenzurisana && ja.id !== u.d.okacio_id && vidljivo(u, ja.id, v).vrsta !== 'original') {
    throw new Greska(403, 'Original je dostupan samo osobi koja je okačila dokument dok traje cenzura.');
  }
  const f = await procitajFajl(db, fajlId);
  if (!f) throw new Greska(404, 'Fajl ne postoji.');
  return odgovorFajla(f);
});

pregled.post('/pregledi/:kod/izjasnjenje', async (c) => {
  const ja = c.get('ja');
  const db = c.env.DB;
  const p = await mojPregled(db, ja, c.req.param('kod'));
  const { izjasnjenje, strana } = await c.req.json<{ izjasnjenje: string; strana: number }>();
  if (izjasnjenje !== 'procitao' && izjasnjenje !== 'pogledao') throw new Greska(400, 'Neispravno izjašnjenje.');
  if (p.izjasnjenje) return c.json({ ok: true });
  const u = await dokumentZa(db, ja, p.dokument_id);
  const v = u.verzije.find((x) => x.id === p.verzija_id)!;
  const s = Math.max(1, Math.min(v.broj_strana, Math.floor(Number(strana) || 1)));
  await upisiLog(db, meta(c), {
    korisnik_id: ja.id, akcija: 'izjasnjenje_citanja', telo_id: u.d.telo_id, dokument_id: u.d.id, dokument_broj: u.d.broj, verzija: v.broj,
    podaci: { kod: p.kod, izjasnjenje, strana: s, od: v.broj_strana }, pretraga: [`${ja.ime} ${ja.prezime}`, p.kod],
  }, [db.prepare('UPDATE pregled SET izjasnjenje = ?, izjasnjeno = ?, dosegnuta_strana = ? WHERE id = ?').bind(izjasnjenje, sada(), s, p.id)]);
  return c.json({ ok: true });
});

/** Pregledač je napravio PDF sa žigom; server pamti SHA-256 primerka (za utvrđivanje izvora po fajlu). */
pregled.post('/pregledi/:kod/preuzimanje', async (c) => {
  const ja = c.get('ja');
  const db = c.env.DB;
  const p = await mojPregled(db, ja, c.req.param('kod'));
  const u = await dokumentZa(db, ja, p.dokument_id);
  if (!smePreuzeti(ja, u)) throw new Greska(403, 'Preuzimanje ovog dokumenta nije dozvoljeno.');
  const { sha256 } = await c.req.json<{ sha256: string }>();
  if (!/^[0-9a-f]{64}$/.test(String(sha256))) throw new Greska(400, 'Neispravan otisak.');
  const v = u.verzije.find((x) => x.id === p.verzija_id)!;
  await upisiLog(db, meta(c), {
    korisnik_id: ja.id, akcija: 'preuzimanje', telo_id: u.d.telo_id, dokument_id: u.d.id, dokument_broj: u.d.broj, verzija: v.broj,
    podaci: { kod: p.kod, sha256 }, pretraga: [`${ja.ime} ${ja.prezime}`, p.kod],
  }, [db.prepare('UPDATE pregled SET preuzimanje = 1, sha256_primerka = ? WHERE id = ?').bind(sha256, p.id)]);
  return c.json({ ok: true });
});

/** Izvorni fajl (Word, slika): samo osoba koja ga je okačila. */
pregled.get('/dokumenti/:id/izvorni', async (c) => {
  const ja = c.get('ja');
  const db = c.env.DB;
  const u = await dokumentZa(db, ja, Number(c.req.param('id')));
  if (!mozeIzvorniFajl(ja, u.d.okacio_id) || !u.poslednja.izvorni_fajl_id) throw new Greska(403, 'Izvorni fajl preuzima samo osoba koja je okačila dokument.');
  const f = await procitajFajl(db, u.poslednja.izvorni_fajl_id);
  if (!f) throw new Greska(404, 'Fajl ne postoji.');
  await upisiLog(db, meta(c), {
    korisnik_id: ja.id, akcija: 'preuzimanje_izvornog', telo_id: u.d.telo_id, dokument_id: u.d.id, dokument_broj: u.d.broj, verzija: u.poslednja.broj,
    pretraga: [`${ja.ime} ${ja.prezime}`],
  });
  return odgovorFajla(f, f.ime);
});

/** Ko je video: ime, telo, prvo i poslednje otvaranje; kod potvrde čitanja i status. */
pregled.get('/dokumenti/:id/videlo', async (c) => {
  const ja = c.get('ja');
  const db = c.env.DB;
  const u = await dokumentZa(db, ja, Number(c.req.param('id')));
  const redovi = await sve<{ korisnik_id: number; ime: string; prezime: string; verzija_id: number; vreme: string; izjasnjenje: string | null; telo: string | null }>(db,
    `SELECT p.korisnik_id, k.ime, k.prezime, p.verzija_id, p.vreme, p.izjasnjenje,
            (SELECT t.naziv FROM clanstvo c JOIN telo t ON t.id = c.telo_id WHERE c.korisnik_id = k.id ORDER BY c.do IS NOT NULL, c.od DESC LIMIT 1) AS telo
     FROM pregled p JOIN korisnik k ON k.id = p.korisnik_id WHERE p.dokument_id = ? ORDER BY p.vreme`, u.d.id);
  const brojVerzije = new Map(u.verzije.map((v) => [v.id, v.broj]));
  const po = new Map<number, { ime: string; telo: string | null; prvo: string; poslednje: string; otvaranja: number; status: string | null; prethodna: number | null }>();
  for (const r of redovi) {
    const x = po.get(r.korisnik_id) ?? { ime: `${r.ime} ${r.prezime}`, telo: r.telo, prvo: r.vreme, poslednje: r.vreme, otvaranja: 0, status: null, prethodna: null };
    x.poslednje = r.vreme;
    x.otvaranja++;
    if (r.izjasnjenje) {
      if (r.verzija_id === u.poslednja.id) { if (x.status !== 'procitao') x.status = r.izjasnjenje; }
      else x.prethodna = Math.max(x.prethodna ?? 0, brojVerzije.get(r.verzija_id) ?? 0);
    }
    po.set(r.korisnik_id, x);
  }
  const lista = [...po.values()].sort((a, b) => b.poslednje.localeCompare(a.poslednje));
  return c.json({ zahteva_potvrdu: !!u.d.zahteva_potvrdu_citanja, verzija: u.poslednja.broj, ukupno: lista.length, lista });
});

/** Otvoreni pregledi koji čekaju izjašnjenje (aplikacija vraća korisnika u pregled pri učitavanju). */
pregled.get('/neizjasnjeni', async (c) => {
  const ja = c.get('ja');
  const r = await sve<{ kod: string; dokument_id: number }>(c.env.DB,
    `SELECT p.kod, p.dokument_id FROM pregled p JOIN dokument d ON d.id = p.dokument_id
     WHERE p.korisnik_id = ? AND p.izjasnjenje IS NULL AND d.zahteva_potvrdu_citanja = 1 AND d.status = 'objavljena'
       AND p.verzija_id = (SELECT MAX(v.id) FROM verzija v WHERE v.dokument_id = d.id)
       AND NOT EXISTS (SELECT 1 FROM pregled p2 WHERE p2.korisnik_id = p.korisnik_id AND p2.verzija_id = p.verzija_id AND p2.izjasnjenje IS NOT NULL)
     ORDER BY p.id DESC LIMIT 1`, ja.id);
  return c.json({ pregledi: r });
});
