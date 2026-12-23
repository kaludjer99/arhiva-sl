import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { pripremi, type Okruzenje } from './pomoc';

let o: Okruzenje;
beforeAll(async () => { o = await pripremi(); });
afterAll(() => o.kraj());

describe('admin ne vidi sadržaj', () => {
  const rute = ['/admin/pregled', '/admin/nalozi', '/admin/tela', '/admin/dokumenti', '/admin/upozorenja', '/log?limit=5000&csv=1', '/log/izbori', '/log/lanac', '/log/lanac?od_id=2500',
    '/obavestenja?limit=100', '/posta', '/tela', '/tela/1', '/tela/2', '/ja', '/ja/uredjaji'];

  it('nijedna dozvoljena ruta ne vraća naslov, opis, predmet glasanja ni naziv skrivenog dela', async () => {
    const admin = await o.prijavi(31);
    // Radnje korisnika sa slobodnim tekstom koji sadrži naslov: ni to ne sme da stigne do admina.
    const naslov = (await o.red(`SELECT naslov FROM dokument WHERE tip = 'odluka' AND status = 'objavljena' LIMIT 1`)).naslov as string;
    const ceka = await o.red(`SELECT id FROM sednica WHERE status = 'ceka_potvrdu' AND telo_id = 2`);
    expect((await (await o.prijavi(1)).post(`/sednice/${ceka.id}/vrati`, { razlog: `Pogrešno: ${naslov}` })).status).toBe(200);
    const obj = await o.red(`SELECT id FROM sednica WHERE status = 'objavljena' LIMIT 1`);
    expect((await (await o.prijavi(4)).post('/neslaganja', { objekat: 'sednica', objekat_id: obj.id, opis: `Ne slaže se ${naslov}` })).status).toBe(200);

    // D1 dozvoljava najviše 5 delova u UNION, pa jedan upit po koloni.
    const kolone = ['dokument.naslov', 'dokument.opis', 'dokument.povucen_razlog', 'tacka.naziv', 'tacka.opis', 'glasanje.predmet', 'cenzura_deo.oznaka',
      'verzija.razlog', 'neslaganje.opis', 'neslaganje.napomena', 'sednica.razlog_vracanja', 'sednica_verzija.razlog'].map((x) => x.split('.'));
    const nadjeno = await Promise.all(kolone.map(([tab, kol]) => o.redovi(`SELECT DISTINCT ${kol} AS x FROM ${tab}`)));
    const tajne = [...new Set(nadjeno.flat().map((r) => r.x as string | null).filter((x): x is string => !!x && x.length > 5))];
    expect(tajne.length).toBeGreaterThan(80);
    for (const ruta of rute) {
      const r = await admin.get(ruta);
      expect(r.status, ruta).toBe(200);
      const tekst = JSON.stringify(r.telo);
      expect(tajne.filter((x) => tekst.includes(JSON.stringify(x).slice(1, -1))), ruta).toEqual([]);
    }
  });

  it('rute sa sadržajem odbijaju admina', async () => {
    const admin = await o.prijavi(31);
    for (const p of ['/fid', '/pretraga?q=odluka', '/sednice/1', '/dokumenti/1', '/dokumenti/1/slicica', '/dokumenti/1/videlo', '/dokumenti/1/izvorni', '/neizjasnjeni', '/pregledi/222-222-222', '/pregledi/222-222-222/fajl'])
      expect((await admin.get(p)).status, p).toBe(403);
    expect((await admin.post('/dokumenti/1/pregled')).status).toBe(403);
  });

  it('metapodaci: bez nacrta i bez privremenog broja', async () => {
    const d = (await (await o.prijavi(31)).get('/admin/dokumenti')).telo.dokumenti as any[];
    expect(d.length).toBeGreaterThan(30);
    expect(d.some((x) => x.status === 'nacrt')).toBe(false);
    expect(d.some((x) => String(x.broj).startsWith('PRIVREMENI'))).toBe(false);
    expect(Object.keys(d[0])).not.toContain('naslov');
  });

  it('korisnik ne može na admin rute ni na sirovi log', async () => {
    const k = await o.prijavi(4);
    for (const p of ['/admin/pregled', '/admin/nalozi', '/admin/dokumenti', '/admin/upozorenja', '/log/lanac', '/log/izbori']) expect((await k.get(p)).status, p).toBe(403);
    expect((await k.post('/admin/demo-reset')).status).toBe(403);
    expect((await k.post('/admin/izvor', { kod: '222-222-222' })).status).toBe(403);
  });
});

describe('utvrđivanje izvora', () => {
  it('vraća osobu i broj, upisuje u log i javlja drugom adminu', async () => {
    const p = await o.red('SELECT p.kod, p.korisnik_id, d.naslov FROM pregled p JOIN dokument d ON d.id = p.dokument_id LIMIT 1');
    const pre = await o.red(`SELECT COUNT(*) AS n FROM obavestenje WHERE korisnik_id = 32 AND vrsta = 'izvor'`);
    const r = await (await o.prijavi(31)).post('/admin/izvor', { kod: p.kod });
    expect(r.telo.korisnik.id).toBe(p.korisnik_id);
    expect(JSON.stringify(r.telo)).not.toContain(p.naslov);
    expect((await o.red('SELECT akcija FROM log ORDER BY id DESC LIMIT 1')).akcija).toBe('utvrdjivanje_izvora');
    expect((await o.red(`SELECT COUNT(*) AS n FROM obavestenje WHERE korisnik_id = 32 AND vrsta = 'izvor'`)).n).toBe(pre.n + 1);
  });
});

describe('filter perioda u logu', () => {
  it('"do" uključuje ceo izabrani dan po Beogradu', async () => {
    const r = await (await o.prijavi(31)).get('/log?od=2026-11-12&do=2026-11-12&limit=5000&csv=1');
    const n = await o.red(`SELECT COUNT(*) AS n FROM log WHERE vreme >= '2026-11-11T23:00:00.000Z' AND vreme < '2026-11-12T23:00:00.000Z'`);
    expect(n.n).toBeGreaterThan(40);
    expect(r.telo.redovi.length).toBe(n.n);
  });
});
