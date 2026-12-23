import { createHash } from 'node:crypto';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { pripremi, type Okruzenje } from './pomoc';

let o: Okruzenje;
let dok: any; // cenzurisan do 2027, kačilac 3 (Jelena, SEK)
const dan = (n: number) => new Date(Date.now() + n * 86400_000).toISOString().slice(0, 10);
const sha = (b: Uint8Array) => createHash('sha256').update(b).digest('hex');
beforeAll(async () => {
  o = await pripremi({ fajlovi: true });
  dok = await o.red(`SELECT d.id, d.broj, d.okacio_id, v.id AS verzija, v.sha256_original, cd.id AS deo, cd.oznaka FROM dokument d JOIN verzija v ON v.dokument_id = d.id JOIN cenzura_deo cd ON cd.verzija_id = v.id WHERE d.naslov LIKE 'Упоредни преглед понуда%'`);
  // Test ne sme da zavisi od današnjeg datuma: poslednja promena roka je uvek u budućnosti.
  await o.db.prepare('UPDATE cenzura_promena SET novi_rok = ? WHERE id = (SELECT MAX(id) FROM cenzura_promena WHERE deo_id = ?)').bind(`${dan(60)}T00:00:00.000Z`, dok.deo).run();
});
afterAll(() => o.kraj());

async function otvori(k: Awaited<ReturnType<Okruzenje['prijavi']>>, id = dok.id) {
  const p = await k.post(`/dokumenti/${id}/pregled`);
  const f = await k.get(p.telo.fajl.replace('/api', ''));
  return { pregled: p.telo, fajl: f };
}

describe('cenzura', () => {
  it('pre roka original dobija samo kačilac; ni član istog tela', async () => {
    const kacilac = await otvori(await o.prijavi(3));
    expect(kacilac.pregled.stanje).toBe('original_kacilac');
    expect(sha(kacilac.fajl.telo)).toBe(dok.sha256_original);
    for (const id of [11, 4]) {
      const x = await otvori(await o.prijavi(id));
      expect(x.pregled.stanje).toBe('cenzurisano');
      expect(x.fajl.status).toBe(200);
      expect(sha(x.fajl.telo)).not.toBe(dok.sha256_original);
      expect(x.fajl.zaglavlja.get('cache-control')).toBe('no-store');
    }
  });

  it('tuđi pregled originala se ne može preuzeti po kodu', async () => {
    const { pregled } = await otvori(await o.prijavi(3));
    const drugi = await o.prijavi(11);
    expect((await drugi.get(`/pregledi/${pregled.kod}`)).status).toBe(404);
    expect((await drugi.get(`/pregledi/${pregled.kod}/fajl`)).status).toBe(404);
  });

  it('pretraga ne nalazi skriven tekst, ni za kačioca', async () => {
    for (const id of [3, 4]) {
      const k = await o.prijavi(id);
      expect((await k.get('/pretraga?q=' + encodeURIComponent('Опрема плус'))).telo.rezultati.map((x: any) => x.id)).not.toContain(dok.id);
      expect((await k.get('/pretraga?q=' + encodeURIComponent('Упоредни преглед'))).telo.rezultati.map((x: any) => x.id)).toContain(dok.id);
    }
  });

  it('naziv skrivenog dela vidi samo kačilac, ni istorija ga ne otkriva', async () => {
    const drugi = await o.prijavi(4);
    for (const p of [`/dokumenti/${dok.id}`, `/log?dokument=${dok.id}`]) expect(JSON.stringify((await drugi.get(p)).telo), p).not.toContain(dok.oznaka);
    expect(JSON.stringify((await (await o.prijavi(3)).get(`/dokumenti/${dok.id}`)).telo)).toContain(dok.oznaka);
  });

  it('rok menja samo kačilac; promena se vidi na dokumentu i u logu', async () => {
    expect((await (await o.prijavi(11)).put(`/dokumenti/${dok.id}/rok`, { deo_id: dok.deo, novi_rok: dan(90) })).status).toBe(400);
    const k = await o.prijavi(3);
    const pre = (await k.get(`/dokumenti/${dok.id}`)).telo.dokument.cenzura.brojPromenaRoka;
    expect((await k.put(`/dokumenti/${dok.id}/rok`, { deo_id: dok.deo, novi_rok: dan(90) })).status).toBe(200);
    const posle = (await (await o.prijavi(4)).get(`/dokumenti/${dok.id}`)).telo.dokument.cenzura;
    expect(posle.brojPromenaRoka).toBe(pre + 1);
    expect(posle.cenzurisanoDo).toBe(`${dan(90)}T00:00:00.000Z`);
    expect((await o.red(`SELECT COUNT(*) AS n FROM log WHERE akcija = 'promena_roka_cenzure' AND dokument_id = ? AND korisnik_id = 3`, dok.id)).n).toBeGreaterThan(2);
  });

  it('posle isteka roka original je javan bez ikakve radnje, i pretražuje se', async () => {
    await o.db.prepare('INSERT INTO cenzura_promena (deo_id, stari_rok, novi_rok, vreme, korisnik_id) VALUES (?, ?, ?, ?, 3)').bind(dok.deo, 'x', new Date(Date.now() - 1000).toISOString(), new Date(Date.now() + 1000).toISOString()).run();
    const k = await o.prijavi(4);
    const x = await otvori(k);
    expect(sha(x.fajl.telo)).toBe(dok.sha256_original);
    expect((await k.get('/pretraga?q=' + encodeURIComponent('Опрема плус'))).telo.rezultati.map((r: any) => r.id)).toContain(dok.id);
  });
});

describe('pretraga', () => {
  it('ne zavisi od pisma', async () => {
    const k = await o.prijavi(4);
    const ids = async (q: string) => (await k.get('/pretraga?q=' + encodeURIComponent(q))).telo.rezultati.map((x: any) => x.id);
    const a = await ids('одлука');
    expect(a.length).toBeGreaterThan(5);
    expect(await ids('odluka')).toEqual(a);
    expect(await ids('ODLUKA')).toEqual(a);
  });
});

describe('proveri dokument', () => {
  it('verna kopija, izmenjen fajl, nepostojeći fajl; ne otkriva kome je izdat', async () => {
    const k = await o.prijavi(4);
    const { pregled } = await otvori(k);
    const p = async (telo: unknown) => (await k.post('/provera', telo)).telo;
    expect((await p({ sha256: dok.sha256_original })).ishod).toBe('verna');
    const izmenjen = await p({ sha256: 'a'.repeat(64), kod: pregled.kod });
    expect(izmenjen.ishod).toBe('izmenjena');
    expect(JSON.stringify(izmenjen)).not.toMatch(/Марко|Marko|korisnik/);
    expect((await p({ sha256: 'a'.repeat(64) })).ishod).toBe('ne_postoji');
  });
});

describe('preuzimanje', () => {
  it('dozvoljeno samo kad je kačilac dozvolio; otisak primerka se pamti', async () => {
    const da = await o.red(`SELECT id FROM dokument WHERE dozvoli_preuzimanje = 1 AND povucen = 0 AND status = 'objavljena' LIMIT 1`);
    const ne = await o.red(`SELECT id, okacio_id FROM dokument WHERE dozvoli_preuzimanje = 0 AND status = 'objavljena' LIMIT 1`);
    const k = await o.prijavi(4);
    const a = (await k.post(`/dokumenti/${da.id}/pregled`)).telo;
    expect((await k.post(`/pregledi/${a.kod}/preuzimanje`, { sha256: 'b'.repeat(64) })).status).toBe(200);
    expect((await o.red('SELECT sha256_primerka AS s FROM pregled WHERE kod = ?', a.kod)).s).toBe('b'.repeat(64));
    for (const id of [4, ne.okacio_id]) {
      const x = await o.prijavi(id);
      const b = (await x.post(`/dokumenti/${ne.id}/pregled`)).telo;
      expect(b.dozvoli_preuzimanje).toBe(false);
      expect((await x.post(`/pregledi/${b.kod}/preuzimanje`, { sha256: 'b'.repeat(64) })).status).toBe(403);
    }
  });
});
