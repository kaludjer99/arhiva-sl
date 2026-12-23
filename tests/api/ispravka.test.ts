import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { POCETNI_HASH, proveriLanac } from '../../src/core/lanac';
import { resetuj } from '../../functions/_lib/demo/reset';
import { pripremi, type Okruzenje } from './pomoc';

let o: Okruzenje;
let S: { id: number; okacio_id: number; potvrdio_id: number; telo_id: number };
let prijavio: number;
beforeAll(async () => {
  o = await pripremi();
  const n = await o.red(`SELECT objekat_id, korisnik_id FROM neslaganje WHERE objekat = 'sednica' AND status = 'otvorena'`);
  prijavio = n.korisnik_id;
  S = await o.red('SELECT id, okacio_id, potvrdio_id, telo_id FROM sednica WHERE id = ?', n.objekat_id);
});
afterAll(() => o.kraj());
const RAZLOG = 'У записнику пише другачије место.';
const NOVO = 'Мала сала, други спрат';

describe('ispravka zapisa sednice', () => {
  it('samo kačilac i samo objavljena sednica; loš unos ne menja ništa', async () => {
    const k = await o.prijavi(S.okacio_id);
    const { ispravka } = (await k.get(`/sednice/${S.id}`)).telo;
    expect(ispravka).toMatchObject({ moze: true, verzija: 1 });
    const telo = { verzija: 1, razlog: RAZLOG, zapis: { ...ispravka.zapis, mesto: NOVO }, neslaganja: [] as number[] };
    const p = `/sednice/${S.id}/ispravi`;
    for (const id of [S.potvrdio_id, prijavio]) {
      const x = await o.prijavi(id);
      expect((await x.get(`/sednice/${S.id}`)).telo.ispravka).toEqual({ moze: false, verzija: 1, zapis: null });
      expect((await x.post(p, telo)).status).toBe(403);
    }
    expect((await (await o.prijavi(31)).post(p, telo)).status).toBe(403);
    expect((await k.post(p, { ...telo, razlog: 'kratko' })).status).toBe(400);
    expect((await k.post(p, { ...telo, zapis: ispravka.zapis })).status).toBe(400); // ništa nije promenjeno
    expect((await k.post(p, { ...telo, neslaganja: [2] })).status).toBe(400); // prijava sa drugog objekta
    expect((await k.post(p, { ...telo, neslaganja: 'sve' })).status).toBe(400);
    expect((await k.post(p, { ...telo, verzija: 2 })).status).toBe(409);
    const ceka = await o.red(`SELECT id, okacio_id FROM sednica WHERE status = 'ceka_potvrdu' LIMIT 1`);
    expect((await (await o.prijavi(ceka.okacio_id)).post(`/sednice/${ceka.id}/ispravi`, telo)).status).toBe(400);
    expect((await o.red('SELECT COUNT(*) AS n FROM sednica_verzija')).n).toBe(0);
  });

  it('nova verzija važi odmah, stara ostaje, prijava se zatvara, a sadržaj ne ide u log', async () => {
    const k = await o.prijavi(S.okacio_id);
    const pre = (await k.get(`/sednice/${S.id}`)).telo;
    const n = pre.neslaganja.find((x: any) => x.status === 'otvorena');
    const zapis = structuredClone(pre.ispravka.zapis);
    const g = zapis.tacke.flatMap((t: any) => t.glasanja).find((x: any) => !x.poimenicno);
    zapis.mesto = NOVO; g.prisutno += 1;
    expect((await k.post(`/sednice/${S.id}/ispravi`, { verzija: 1, razlog: RAZLOG, zapis, neslaganja: [n.id] })).status).toBe(200);

    const drugi = await o.prijavi(prijavio);
    const r = (await drugi.get(`/sednice/${S.id}`)).telo;
    expect(r.sednica.mesto).toBe(NOVO);
    expect(r.tacke.flatMap((t: any) => t.glasanja).find((x: any) => x.id === g.id).prisutno).toBe(g.prisutno);
    expect(r.verzije.map((v: any) => v.broj)).toEqual([2, 1]);
    expect(r.verzije[0].razlog).toBe(RAZLOG);
    expect(r.verzije[0].izmene).toContainEqual({ polje: 'mesto', staro: pre.sednica.mesto, novo: NOVO });
    expect(r.verzije[0].izmene).toHaveLength(2);
    expect(r.verzije[1].izmene).toEqual([]);
    expect(r.neslaganja.find((x: any) => x.id === n.id)).toMatchObject({ status: 'resena', resio_id: S.okacio_id });

    const obav = await o.redovi(`SELECT korisnik_id, vrsta, tekst FROM obavestenje WHERE link = ? AND vreme >= ?`, `/sednica/${S.id}`, r.verzije[0].vreme);
    const ko = obav.map((x) => x.korisnik_id);
    expect(new Set(ko).size).toBe(ko.length);
    expect(ko).not.toContain(S.okacio_id);
    expect(ko).toContain(S.potvrdio_id);
    expect(obav.find((x) => x.korisnik_id === prijavio)?.vrsta).toBe('neslaganje');
    const zapisi = await o.redovi(`SELECT * FROM log ORDER BY id DESC LIMIT 6`);
    expect(zapisi.map((x) => x.akcija)).toEqual(expect.arrayContaining(['ispravka_zapisa', 'neslaganje_reseno']));
    expect(zapisi.find((x) => x.akcija === 'ispravka_zapisa')).toMatchObject({ korisnik_id: S.okacio_id, telo_id: S.telo_id, verzija: 2 });
    for (const tajna of [NOVO, RAZLOG]) expect(JSON.stringify([obav, zapisi])).not.toContain(tajna);
    expect((await proveriLanac((await o.redovi('SELECT * FROM log ORDER BY id')) as any, POCETNI_HASH)).ispravan).toBe(true);
  });

  it('poimenični glas se menja i zbir ga prati; treća verzija čuva prethodne dve; reset sve vraća', async () => {
    const pg = await o.red('SELECT g.id, t.sednica_id FROM glasanje g JOIN tacka t ON t.id = g.tacka_id WHERE g.poimenicno = 1 LIMIT 1');
    const okacio = (await o.red('SELECT okacio_id FROM sednica WHERE id = ?', pg.sednica_id)).okacio_id;
    const k = await o.prijavi(okacio);
    for (const [verzija, glas] of [[1, 'nije_glasao'], [2, 'protiv']] as const) {
      const { zapis } = (await k.get(`/sednice/${pg.sednica_id}`)).telo.ispravka;
      const g = zapis.tacke.flatMap((t: any) => t.glasanja).find((x: any) => x.id === pg.id);
      (verzija === 1 ? g.glasovi.find((x: any) => x.glas === 'za') : g.glasovi.find((x: any) => x.glas === 'nije_glasao')).glas = glas;
      expect((await k.post(`/sednice/${pg.sednica_id}/ispravi`, { verzija, razlog: RAZLOG, zapis, neslaganja: [] })).status).toBe(200);
      const zbir = await o.red(`SELECT g.za, g.protiv, (SELECT COUNT(*) FROM glas WHERE glasanje_id = g.id AND glas = 'za') AS z, (SELECT COUNT(*) FROM glas WHERE glasanje_id = g.id AND glas = 'protiv') AS p FROM glasanje g WHERE g.id = ?`, pg.id);
      expect([zbir.za, zbir.protiv]).toEqual([zbir.z, zbir.p]);
    }
    expect((await k.get(`/sednice/${pg.sednica_id}`)).telo.verzije.map((v: any) => v.broj)).toEqual([3, 2, 1]);
    expect(await resetuj(o.db, null, 'rucni', 31)).toBe(true);
    expect((await o.red('SELECT COUNT(*) AS n FROM sednica_verzija')).n).toBe(0);
    for (const t of ['sednica', 'tacka', 'glasanje', 'glas']) expect(await o.redovi(`SELECT * FROM ${t} EXCEPT SELECT * FROM seed_${t}`)).toEqual([]);
  });
});
