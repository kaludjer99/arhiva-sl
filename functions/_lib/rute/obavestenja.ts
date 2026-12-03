// Zvonce, "Moja pošta (demo)" i dnevni sažetak. Nijedno obaveštenje ni mejl ne sadrže naslov ni sadržaj dokumenta.
import { Hono } from 'hono';
import { uLatinicu } from '../../../src/core/pismo';
import { DAN, jedan, pre, sada, sve } from '../db';
import { DemoPosta, telo as teloMejla } from '../obavestenja';
import { prijavljen } from '../sesija';
import { Greska, type App } from '../tipovi';

export const obavestenja = new Hono<App>();
for (const p of ['/obavestenja', '/obavestenja/*', '/posta', '/posta/*']) obavestenja.use(p, prijavljen);

obavestenja.get('/obavestenja', async (c) => {
  const ja = c.get('ja');
  const db = c.env.DB;
  const limit = Math.min(100, Math.max(1, Number(c.req.query('limit') ?? 30)));
  const preId = Number(c.req.query('pre') ?? 0) || Number.MAX_SAFE_INTEGER;
  const [stavke, broj] = await db.batch([
    db.prepare('SELECT id, vrsta, tekst, link, vreme, procitano FROM obavestenje WHERE korisnik_id = ? AND id < ? ORDER BY id DESC LIMIT ?').bind(ja.id, preId, limit + 1),
    db.prepare('SELECT COUNT(*) AS n FROM obavestenje WHERE korisnik_id = ? AND procitano = 0').bind(ja.id),
  ]);
  const S = stavke.results as { id: number }[];
  return c.json({ stavke: S.slice(0, limit), jos: S.length > limit, neprocitano: (broj.results as { n: number }[])[0].n });
});

obavestenja.get('/obavestenja/broj', async (c) => {
  const r = await jedan<{ n: number }>(c.env.DB, 'SELECT COUNT(*) AS n FROM obavestenje WHERE korisnik_id = ? AND procitano = 0', c.get('ja').id);
  return c.json({ neprocitano: r?.n ?? 0 });
});

obavestenja.post('/obavestenja/procitano', async (c) => {
  const ja = c.get('ja');
  const { id } = await c.req.json<{ id?: number }>();
  if (id) await c.env.DB.prepare('UPDATE obavestenje SET procitano = 1 WHERE id = ? AND korisnik_id = ?').bind(Number(id), ja.id).run();
  else await c.env.DB.prepare('UPDATE obavestenje SET procitano = 1 WHERE korisnik_id = ? AND procitano = 0').bind(ja.id).run();
  return c.json({ ok: true });
});

obavestenja.get('/posta', async (c) => {
  const ja = c.get('ja');
  const r = await sve<{ id: number }>(c.env.DB, 'SELECT id, adresa, naslov, telo, vreme, vrsta FROM posta WHERE korisnik_id = ? ORDER BY id DESC LIMIT 100', ja.id);
  return c.json({ adresa: ja.email, poruke: r });
});

/**
 * Dnevni sažetak: šta je objavljeno u telima koja korisnik prati (članstvo ili praćenje).
 * PROTOTIP: u pravom sistemu ga šalje noćni posao svakog jutra; ovde ga korisnik može zatražiti odmah.
 */
obavestenja.post('/posta/sazetak', async (c) => {
  const ja = c.get('ja');
  if (ja.uloga !== 'korisnik') throw new Greska(403, 'Sažetak je za korisnike.');
  const db = c.env.DB;
  const od = pre(14 * DAN); // PROTOTIP: duži period da bi demo sažetak imao sadržaj (pravi pokriva prethodni dan)
  const telaJson = JSON.stringify(ja.tela);
  const pracena = (kol: string) => `(${kol} IN (SELECT value FROM json_each(?)) OR ${kol} IN (SELECT pr.telo_id FROM pracenje pr WHERE pr.korisnik_id = ? AND pr.prati = 1))`;
  const [sednice, dokumenti] = await db.batch([
    db.prepare(`SELECT s.id, s.redni_broj, s.godina, t.naziv, (SELECT COUNT(*) FROM dokument d WHERE d.sednica_id = s.id) AS dok
                FROM sednica s JOIN telo t ON t.id = s.telo_id WHERE s.status = 'objavljena' AND s.potvrdjeno >= ? AND ${pracena('s.telo_id')}
                ORDER BY s.potvrdjeno DESC`).bind(od, telaJson, ja.id),
    db.prepare(`SELECT d.id, d.broj, d.tip, t.naziv FROM dokument d JOIN telo t ON t.id = d.telo_id
                WHERE d.sednica_id IS NULL AND d.status = 'objavljena' AND d.potvrdjeno >= ? AND ${pracena('d.telo_id')}
                ORDER BY d.potvrdjeno DESC`).bind(od, telaJson, ja.id),
  ]);
  const S = sednice.results as { redni_broj: number; godina: number; naziv: string; dok: number }[];
  const D = dokumenti.results as { broj: string; tip: string; naziv: string }[];
  const TIP: Record<string, string> = { zapisnik: 'zapisnik', odluka: 'odluka', prilog: 'prilog', saopstenje: 'saopštenje' };
  const redovi = S.length + D.length === 0
    ? ['U telima koja pratite u poslednjih 14 dana nije bilo novih objava.']
    : [
        'Nove objave u telima koja pratite (poslednjih 14 dana):', '',
        ...S.map((s) => `• ${uLatinicu(s.naziv)}: sednica ${s.redni_broj}/${s.godina}, ${s.dok} dok.`),
        ...D.map((d) => `• ${uLatinicu(d.naziv)}: ${TIP[d.tip] ?? d.tip} ${d.broj}`),
        '', 'Naslovi i sadržaj dokumenata nisu u mejlu; otvorite ih u Arhivi-SL.', '', '[Otvori Arhivu-SL]',
      ];
  await new DemoPosta(db).posalji({ korisnikId: ja.id, adresa: ja.email, vrsta: 'sazetak', naslov: `Arhiva-SL: dnevni sažetak (${S.length + D.length})`, telo: teloMejla(redovi) }).run();
  return c.json({ ok: true, vreme: sada() });
});
