import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { POCETNI_HASH, proveriLanac } from '../../src/core/lanac';
import { resetuj } from '../../functions/_lib/demo/reset';
import { TABELE_ZA_RESET } from '../../functions/_lib/demo/tabele';
import { pripremi, type Okruzenje } from './pomoc';

let o: Okruzenje;
beforeAll(async () => { o = await pripremi(); });
afterAll(() => o.kraj());
const lanac = async () => proveriLanac((await o.redovi('SELECT * FROM log ORDER BY id')) as any, POCETNI_HASH);
const snimak = async (t: string, pref = '') => JSON.stringify(await o.redovi(`SELECT * FROM ${pref}${t} ORDER BY id`));

describe('pristup', () => {
  it('bez lozinke, sesije, zaglavlja ili CSRF tokena nema ničega', async () => {
    expect((await o.sirovo('GET', '/demo/nalozi')).status).toBe(401);
    expect((await o.sirovo('GET', '/fid', undefined, { Cookie: o.prolaz })).status).toBe(401);
    expect((await o.sirovo('POST', '/demo/prolaz', {}, { 'X-Arhiva': '0' })).status).toBe(403);
    const k = await o.prijavi(4);
    expect((await o.sirovo('PUT', '/ja/pismo', { pismo: 'lat' }, { Cookie: k.Cookie })).status).toBe(403);
  });
});

describe('četiri oka', () => {
  it('kačilac i član drugog tela ne mogu da potvrde; drugi član može, i tek tada je objavljeno', async () => {
    const s = await o.red(`SELECT id, okacio_id, telo_id FROM sednica WHERE status = 'ceka_potvrdu' AND telo_id = 2`);
    const strani = await o.prijavi(4);
    expect((await strani.get(`/sednice/${s.id}`)).status).toBe(404);
    expect((await strani.post(`/sednice/${s.id}/potvrdi`, { provereno: true })).status).toBe(403);
    expect((await (await o.prijavi(s.okacio_id)).post(`/sednice/${s.id}/potvrdi`, { provereno: true })).status).toBe(403);
    const clan = await o.prijavi(1);
    expect((await clan.post(`/sednice/${s.id}/potvrdi`, {})).status).toBe(400);
    expect((await clan.post(`/sednice/${s.id}/potvrdi`, { provereno: true })).status).toBe(200);
    expect((await strani.get(`/sednice/${s.id}`)).status).toBe(200);
    // Brojevi odluka: bez rupa.
    const brojevi = (await o.redovi(`SELECT broj FROM dokument WHERE tip = 'odluka' AND telo_id = 2 AND status = 'objavljena'`)).map((x) => Number(x.broj.slice(-3))).sort((a, b) => a - b);
    expect(brojevi).toEqual(brojevi.map((_, i) => i + 1));
  });
});

describe('potvrda čitanja', () => {
  it('otvoren pregled se vraća dok se osoba ne izjasni', async () => {
    const d = await o.red(`SELECT id FROM dokument WHERE zahteva_potvrdu_citanja = 1 AND status = 'objavljena' LIMIT 1`);
    const k = await o.prijavi(4);
    const p = (await k.post(`/dokumenti/${d.id}/pregled`)).telo;
    expect(p.zahteva_potvrdu).toBe(true);
    expect((await k.get('/neizjasnjeni')).telo.pregledi[0].kod).toBe(p.kod);
    expect((await k.post(`/dokumenti/${d.id}/pregled`)).telo.kod).toBe(p.kod);
    expect((await k.post(`/pregledi/${p.kod}/izjasnjenje`, { izjasnjenje: 'pogledao', strana: 1 })).status).toBe(200);
    expect((await k.get('/neizjasnjeni')).telo.pregledi).toEqual([]);
    expect((await k.post(`/dokumenti/${d.id}/pregled`)).telo.kod).not.toBe(p.kod);
  });
});

describe('upozorenja nastaju u radu', () => {
  const broj = async (vrsta: string, id: number) => (await o.red('SELECT COUNT(*) AS n FROM upozorenje WHERE vrsta = ? AND korisnik_id = ?', vrsta, id)).n as number;

  it('više od 40 otvaranja za sat: jedno upozorenje, obaveštenje svakom adminu', async () => {
    const d = await o.red(`SELECT id FROM dokument WHERE zahteva_potvrdu_citanja = 0 AND status = 'objavljena' LIMIT 1`);
    const k = await o.prijavi(9);
    for (let i = 0; i < 40; i++) await k.post(`/dokumenti/${d.id}/pregled`);
    expect(await broj('mnogo_otvaranja', 9)).toBe(0);
    await k.post(`/dokumenti/${d.id}/pregled`);
    await k.post(`/dokumenti/${d.id}/pregled`);
    expect(await broj('mnogo_otvaranja', 9)).toBe(1);
    const z = await o.redovi(`SELECT korisnik_id, link FROM obavestenje WHERE vrsta = 'upozorenje' AND vreme > ?`, new Date(Date.now() - 60_000).toISOString());
    expect(z.map((x) => x.korisnik_id).sort()).toEqual([31, 32]);
  });

  it('prijava iz nove zemlje; iz poznate ne', async () => {
    await o.prijavi(10);
    expect(await broj('nova_zemlja', 10)).toBe(0);
    await o.prijavi(10, { 'CF-IPCountry': 'JP' });
    expect(await broj('nova_zemlja', 10)).toBe(1);
  });

  it('šesta neuspešna prijava za 15 minuta', async () => {
    const pre = await broj('neuspesne_prijave', 30); // jedna postoji iz demo podataka
    for (let i = 0; i < 5; i++) expect((await o.sirovo('POST', '/demo/prijava', { korisnik_id: 30 }, { Cookie: o.prolaz })).status).toBe(403);
    expect(await broj('neuspesne_prijave', 30)).toBe(pre);
    await o.sirovo('POST', '/demo/prijava', { korisnik_id: 30 }, { Cookie: o.prolaz });
    expect(await broj('neuspesne_prijave', 30)).toBe(pre + 1);
  });
});

describe('zaključavanje', () => {
  it('"Ovo nisam ja" prekida sesije; otključava samo admin', async () => {
    const k = await o.prijavi(12, { 'User-Agent': 'Firefox/1 Linux' });
    const mejl = (await k.get('/posta')).telo.poruke.find((p: any) => p.vrsta === 'novi_uredjaj');
    expect(mejl.telo.split('\n')).toContain('[Ovo nisam ja]');
    expect((await k.post('/ja/zakljucaj')).status).toBe(200);
    expect((await k.get('/ja')).status).toBe(401);
    await expect(o.prijavi(12)).rejects.toThrow('403');
    expect((await (await o.prijavi(31)).post('/admin/nalozi/12/otkljucaj')).status).toBe(200);
    await o.prijavi(12);
  });
});

describe('log i reset', () => {
  it('lanac je ispravan posle svih radnji, a otkriva ručnu izmenu u bazi', async () => {
    expect((await lanac()).ispravan).toBe(true);
    const z = await o.red('SELECT podaci FROM log WHERE id = 100');
    await o.db.prepare(`UPDATE log SET podaci = '{"x":1}' WHERE id = 100`).run();
    expect(await lanac()).toMatchObject({ ispravan: false, prekidKodId: 100 });
    await o.db.prepare('UPDATE log SET podaci = ? WHERE id = 100').bind(z.podaci).run();
  });

  it('nijedna ruta ne briše (osim demo reseta)', () => {
    const fajlovi = (d: string): string[] => readdirSync(d, { withFileTypes: true }).flatMap((f) => (f.isDirectory() ? fajlovi(join(d, f.name)) : [join(d, f.name)]));
    const krivi = fajlovi('functions').filter((f) => !/[\\/]demo[\\/]reset\.ts$/.test(f) && /DELETE\s+FROM|DROP\s+TABLE|REPLACE\s+INTO|\.delete\(/i.test(readFileSync(f, 'utf8')));
    expect(krivi).toEqual([]);
    const log = fajlovi('functions').filter((f) => /UPDATE\s+log\b/i.test(readFileSync(f, 'utf8')));
    expect(log).toEqual([]);
  });

  it('reset vraća početno stanje, a noćni posao dodaje sidrenje i istekle rokove', async () => {
    // Rok koji je istekao posle pripreme podataka: u kopiji, da ga reset vrati.
    const deo = await o.red(`SELECT cd.id, d.id AS dok, d.broj FROM cenzura_deo cd JOIN verzija v ON v.id = cd.verzija_id JOIN dokument d ON d.id = v.dokument_id WHERE cd.pocetni_rok LIKE '2027-03-15%'`);
    const juce = new Date(Date.now() - 86400_000).toISOString();
    await o.db.prepare('UPDATE seed_cenzura_deo SET pocetni_rok = ? WHERE id = ?').bind(juce, deo.id).run();
    await o.db.prepare("UPDATE demo_stanje SET vrednost = '2026-01-01T00:00:00.000Z' WHERE kljuc = 'seed_za_trenutak'").run();

    expect(await resetuj(o.db, null, 'nocni', null)).toBe(true);
    // Noćni posao dopisuje samo u ove tabele; sesije aktivnih posetilaca ostaju.
    const dopisuje = ['log', 'sidrenje', 'obavestenje', 'sesija', 'dokument_fts'];
    for (const t of TABELE_ZA_RESET.filter((x) => !dopisuje.includes(x))) expect(await snimak(t), t).toBe(await snimak(t, 'seed_'));
    const novi = await o.redovi('SELECT akcija, dokument_id FROM log WHERE id > (SELECT MAX(id) FROM seed_log) ORDER BY id');
    expect(novi.slice(0, 2).map((x) => x.akcija)).toEqual(['demo_reset', 'sidrenje']);
    expect(novi.some((x) => x.akcija === 'cenzura_istekla' && x.dokument_id === deo.dok)).toBe(true);
    const s = await o.red('SELECT log_id, log_hash FROM sidrenje ORDER BY id DESC LIMIT 1');
    expect((await o.red('SELECT hash FROM log WHERE id = ?', s.log_id)).hash).toBe(s.log_hash);
    expect((await o.red(`SELECT COUNT(*) AS n FROM obavestenje WHERE vrsta = 'cenzura_istekla' AND link = ?`, `/dokument/${deo.dok}`)).n).toBeGreaterThan(0);
    expect((await lanac()).ispravan).toBe(true);
  });
});
