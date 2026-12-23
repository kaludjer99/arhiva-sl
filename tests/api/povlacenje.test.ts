import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { POCETNI_HASH, proveriLanac } from '../../src/core/lanac';
import { pripremi, type Okruzenje } from './pomoc';

let o: Okruzenje;
beforeAll(async () => { o = await pripremi(); });
afterAll(() => o.kraj());
const RAZLOG = 'Наведен је погрешан датум скупа.';

describe('povlačenje dokumenta', () => {
  it('samo kačilac, samo objavljeno, uz razlog; odbijeno ne menja ništa', async () => {
    const d = await o.red(`SELECT id, okacio_id, potvrdio_id FROM dokument WHERE status = 'objavljena' AND povucen = 0 LIMIT 1`);
    const kacilac = await o.prijavi(d.okacio_id);
    expect((await (await o.prijavi(d.potvrdio_id)).post(`/dokumenti/${d.id}/povuci`, { razlog: RAZLOG })).status).toBe(403);
    expect((await (await o.prijavi(31)).post(`/dokumenti/${d.id}/povuci`, { razlog: RAZLOG })).status).toBe(403);
    for (const razlog of [undefined, '', '   kratko   ', 'x'.repeat(501), { a: 1 }]) {
      expect((await kacilac.post(`/dokumenti/${d.id}/povuci`, { razlog })).status, JSON.stringify(razlog)).toBe(400);
    }
    const ceka = await o.red(`SELECT id, okacio_id FROM dokument WHERE status = 'ceka_potvrdu' LIMIT 1`);
    expect((await (await o.prijavi(ceka.okacio_id)).post(`/dokumenti/${ceka.id}/povuci`, { razlog: RAZLOG })).status).toBe(400);
    expect((await kacilac.post('/dokumenti/99999/povuci', { razlog: RAZLOG })).status).toBe(404);
    expect((await o.red('SELECT povucen FROM dokument WHERE id = ?', d.id)).povucen).toBe(0);
    expect((await o.red(`SELECT COUNT(*) AS n FROM log WHERE akcija = 'povlacenje_dokumenta' AND korisnik_id = ?`, d.okacio_id)).n).toBe(0);
  });

  it('ostaje vidljiv sa razlogom, preuzimanje se gasi, razlog ne ide u log ni u obaveštenja', async () => {
    const d = await o.red(`SELECT id, okacio_id, telo_id, broj FROM dokument WHERE status = 'objavljena' AND povucen = 0 AND dozvoli_preuzimanje = 1 LIMIT 1`);
    const citalac = (await o.red(`SELECT id FROM korisnik WHERE uloga = 'korisnik' AND aktivan = 1 AND zakljucan = 0 AND id <> ?
      AND id NOT IN (SELECT korisnik_id FROM clanstvo WHERE telo_id = ? AND do IS NULL) LIMIT 1`, d.okacio_id, d.telo_id)).id;
    const k = await o.prijavi(citalac);
    // Ne prati telo i nije član: obaveštenje dobija samo zato što je otvarao dokument.
    expect((await k.put(`/tela/${d.telo_id}/pracenje`, { prati: false })).telo.pratim).toBe(false);
    const pre = (await k.post(`/dokumenti/${d.id}/pregled`)).telo; // otvorio pre povlačenja
    expect(pre.dozvoli_preuzimanje).toBe(true);

    const r = await (await o.prijavi(d.okacio_id)).post(`/dokumenti/${d.id}/povuci`, { razlog: `  ${RAZLOG}  ` });
    expect(r.status).toBe(200);
    expect(r.telo.dokument).toMatchObject({ povucen: true, povucen_razlog: RAZLOG });

    expect((await k.get(`/dokumenti/${d.id}`)).telo.dokument).toMatchObject({ povucen: true, povucen_razlog: RAZLOG });
    // I pregled otvoren pre povlačenja više ne sme da se preuzme.
    expect((await k.post(`/pregledi/${pre.kod}/preuzimanje`, { sha256: 'b'.repeat(64) })).status).toBe(403);

    const obav = await o.redovi(`SELECT korisnik_id, tekst FROM obavestenje WHERE vrsta = 'povuceno' AND link = ?`, `/dokument/${d.id}`);
    const ko = obav.map((x) => x.korisnik_id);
    expect(ko).toContain(citalac);
    expect(ko).not.toContain(d.okacio_id);
    expect(new Set(ko).size).toBe(ko.length);
    const clanovi = await o.redovi(`SELECT c.korisnik_id FROM clanstvo c JOIN korisnik k ON k.id = c.korisnik_id WHERE c.telo_id = ? AND c.do IS NULL AND k.aktivan = 1 AND c.korisnik_id <> ?`, d.telo_id, d.okacio_id);
    for (const c of clanovi) expect(ko).toContain(c.korisnik_id);

    const zapis = await o.red(`SELECT * FROM log WHERE akcija = 'povlacenje_dokumenta' ORDER BY id DESC LIMIT 1`);
    expect(zapis).toMatchObject({ korisnik_id: d.okacio_id, dokument_id: d.id, dokument_broj: d.broj });
    expect(JSON.stringify([zapis, obav])).not.toContain('погрешан');
    expect((await proveriLanac((await o.redovi('SELECT * FROM log ORDER BY id')) as any, POCETNI_HASH)).ispravan).toBe(true);
    expect((await (await o.prijavi(d.okacio_id)).post(`/dokumenti/${d.id}/povuci`, { razlog: RAZLOG })).status).toBe(400);
  });
});
