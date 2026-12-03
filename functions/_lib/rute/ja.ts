import { Hono } from 'hono';
import { sve } from '../db';
import { prijavljen } from '../sesija';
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
