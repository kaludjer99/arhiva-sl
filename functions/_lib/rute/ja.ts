import { Hono } from 'hono';
import { jedan, meta, pre, sada, sve } from '../db';
import { upisiLog } from '../log';
import { DemoPosta, telo as teloMejla, zvonce } from '../obavestenja';
import { uLatinicu } from '../../../src/core/pismo';
import { NEAKTIVNOST_MS, prijavljen } from '../sesija';
import { Greska, type App } from '../tipovi';

export const ja = new Hono<App>();
ja.use('*', prijavljen);

ja.get('/', async (c) => {
  const k = c.get('ja');
  const tela = k.tela.length
    ? await sve<{ id: number; naziv: string; oznaka: string }>(
        c.env.DB, `SELECT id, naziv, oznaka FROM telo WHERE id IN (${k.tela.map(() => '?').join(',')}) ORDER BY naziv`, ...k.tela,
      )
    : [];
  return c.json({
    korisnik: { id: k.id, ime: k.ime, prezime: k.prezime, email: k.email, uloga: k.uloga, pismo: k.pismo, dnevni_sazetak: k.dnevni_sazetak },
    tela,
    csrf: k.csrf,
  });
});

ja.put('/pismo', async (c) => {
  const { pismo } = await c.req.json<{ pismo: string }>();
  if (pismo !== 'cir' && pismo !== 'lat') throw new Greska(400, 'Nepoznato pismo.');
  await c.env.DB.prepare('UPDATE korisnik SET pismo = ? WHERE id = ?').bind(pismo, c.get('ja').id).run();
  return c.json({ ok: true });
});

ja.put('/sazetak', async (c) => {
  const { sazetak } = await c.req.json<{ sazetak: string }>();
  if (sazetak !== 'da' && sazetak !== 'ne') throw new Greska(400, 'Neispravna vrednost.');
  await c.env.DB.prepare('UPDATE korisnik SET dnevni_sazetak = ? WHERE id = ?').bind(sazetak, c.get('ja').id).run();
  return c.json({ ok: true });
});

// ---------------------------------------------------------------- Moji uređaji i zaključavanje
ja.get('/uredjaji', async (c) => {
  const k = c.get('ja');
  const r = await sve<{ id: number; kreirana: string; poslednja_aktivnost: string; istice: string; ponistena: number; ip: string; zemlja: string; uredjaj: string }>(c.env.DB,
    'SELECT id, kreirana, poslednja_aktivnost, istice, ponistena, ip, zemlja, uredjaj FROM sesija WHERE korisnik_id = ? ORDER BY poslednja_aktivnost DESC LIMIT 30', k.id);
  const t = sada();
  return c.json({
    uredjaji: r.map((s) => ({ ...s, ovaj: s.id === k.sesijaId, aktivna: !s.ponistena && s.istice > t && s.poslednja_aktivnost > pre(NEAKTIVNOST_MS) })),
  });
});

ja.post('/uredjaji/:id/odjavi', async (c) => {
  const k = c.get('ja');
  const sid = Number(c.req.param('id'));
  const s = await jedan<{ id: number }>(c.env.DB, 'SELECT id FROM sesija WHERE id = ? AND korisnik_id = ?', sid, k.id);
  if (!s) throw new Greska(404, 'Uređaj ne postoji.');
  await upisiLog(c.env.DB, meta(c), { korisnik_id: k.id, akcija: 'odjava_uredjaja', podaci: { sesija: sid }, pretraga: [`${k.ime} ${k.prezime}`] }, [
    c.env.DB.prepare('UPDATE sesija SET ponistena = 1 WHERE id = ?').bind(sid),
  ]);
  return c.json({ ok: true, ovaj: sid === k.sesijaId });
});

/** "Zaključaj moj nalog": prekida sve sesije; otključava samo admin. */
ja.post('/zakljucaj', async (c) => {
  const k = c.get('ja');
  const db = c.env.DB;
  const admini = await sve<{ id: number; email: string }>(db, `SELECT id, email FROM korisnik WHERE uloga = 'admin' AND aktivan = 1 AND id <> ?`, k.id);
  const posta = new DemoPosta(db);
  await upisiLog(db, meta(c), { korisnik_id: k.id, akcija: 'nalog_zakljucan', podaci: { korisnik: `${k.ime} ${k.prezime}`, sam: true }, pretraga: [`${k.ime} ${k.prezime}`] }, [
    db.prepare('UPDATE korisnik SET zakljucan = 1, zakljucan_vreme = ?, zakljucao_id = ? WHERE id = ?').bind(sada(), k.id, k.id),
    db.prepare('UPDATE sesija SET ponistena = 1 WHERE korisnik_id = ?').bind(k.id),
    posta.posalji({ korisnikId: k.id, adresa: k.email, vrsta: 'zakljucan', naslov: 'Arhiva-SL: zaključali ste svoj nalog', telo: teloMejla(['Zaključali ste svoj nalog u Arhivi-SL. Sve sesije su prekinute.', 'Otključati ga može samo admin.']) }),
    ...admini.flatMap((a) => [
      zvonce(db, a.id, 'zakljucan', `${k.ime} ${k.prezime} је сам/а закључао/ла свој налог.`, '/admin/nalozi'),
      posta.posalji({ korisnikId: a.id, adresa: a.email, vrsta: 'zakljucan', naslov: 'Arhiva-SL: korisnik je zaključao svoj nalog', telo: teloMejla([`${uLatinicu(`${k.ime} ${k.prezime}`)} je zaključao/la svoj nalog. Otključava se u delu Nalozi.`]) }),
    ]),
  ]);
  return c.json({ ok: true });
});
