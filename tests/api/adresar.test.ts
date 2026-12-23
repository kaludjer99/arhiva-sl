import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import { OKRUZI, TELEFON } from '../../scripts/seed/adresar';
import { NAZIVI_OKRUGA } from '../../src/core/adresar';
import { resetuj } from '../../functions/_lib/demo/reset';
import { naredbe, pripremi, type Okruzenje } from './pomoc';

let o: Okruzenje;
beforeAll(async () => { o = await pripremi(); });
afterAll(() => o.kraj());

const sviLjudi = (a: any) => [...a.tela.flatMap((t: any) => t.clanovi), ...a.kontakti];

describe('adresar', () => {
  it('traži demo lozinku i prijavu', async () => {
    expect((await o.sirovo('GET', '/adresar')).status).toBe(401);
    expect((await o.sirovo('GET', '/adresar', undefined, { Cookie: o.prolaz })).status).toBe(401);
  });

  it('korisnik i admin vide sve funkcije, svako sa imenom, telefonom i mejlom', async () => {
    const a = (await (await o.prijavi(1)).get('/adresar')).telo;
    expect((await (await o.prijavi(31)).get('/adresar')).telo).toEqual(a);
    expect(a.tela.map((t: any) => t.oznaka)).toEqual(['IOP', 'IOS', 'NO', 'SEK']);
    for (const t of a.tela) expect(t.clanovi.length, t.oznaka).toBeGreaterThan(1);

    // Sastav prema Poslovniku.
    const telo = (oz: string) => a.tela.find((t: any) => t.oznaka === oz).clanovi;
    expect(telo('IOS')).toHaveLength(15);
    expect(telo('IOS').slice(0, 2).map((k: any) => k.funkcija)).toEqual(['Координатор Извршног одбора', 'Заменик координатора']);
    const poUniverzitetu = (u: string) => telo('SEK').filter((k: any) => k.jedinica === u).length;
    expect(['Универзитет у Београду', 'Универзитет у Новом Саду', 'Универзитет у Нишу', 'Универзитет у Крагујевцу'].map(poUniverzitetu)).toEqual([5, 3, 2, 1]);
    const plenumi = [...new Set(telo('NO').map((k: any) => k.jedinica))];
    for (const x of plenumi) expect(telo('NO').filter((k: any) => k.jedinica === x), String(x)).toHaveLength(2);
    // Svaka programska grupa ima sekretara i zaduženog člana Sekretarijata.
    const grupe = a.kontakti.filter((k: any) => k.odeljak === 'programska_grupa').map((k: any) => k.jedinica);
    for (const g of grupe) expect(telo('SEK').filter((k: any) => k.funkcija.includes(`„${g}“`)), g).toHaveLength(1);
    expect(a.kontakti.filter((k: any) => k.odeljak === 'tim')).toHaveLength(2);

    const opstine = Object.entries(OKRUZI).flatMap(([okrug, s]) => s.split(', ').map((x) => `${okrug}/${x}`));
    expect(opstine).toHaveLength(161); // 144 jedinice lokalne samouprave i 17 beogradskih opština
    expect(new Set(opstine).size).toBe(161);
    expect(a.kontakti.filter((k: any) => k.odeljak === 'opstina').map((k: any) => `${k.okrug}/${k.jedinica}`)).toEqual(opstine);
    expect(a.kontakti.filter((k: any) => k.odeljak === 'okrug').map((k: any) => k.okrug)).toEqual(NAZIVI_OKRUGA);
    expect(a.kontakti.filter((k: any) => k.odeljak === 'centar')).toHaveLength(7);

    const ljudi = sviLjudi(a);
    expect(ljudi).toHaveLength((await o.red('SELECT COUNT(*) AS n FROM kontakt')).n); // prikazano je sve što je u bazi
    for (const k of ljudi) {
      expect(k.ime && k.prezime && k.funkcija, JSON.stringify(k)).toBeTruthy();
      expect(k.email).toMatch(/^[a-z.]+@arhiva-sl\.test$/); // samo izmišljene adrese
      expect(k.telefon).toBe(TELEFON); // i samo nepostojeći broj
    }
    expect(new Set(ljudi.map((k: any) => k.email)).size).toBe(ljudi.length);
  });

  it('admin dodaje, menja, uklanja i vraća kontakt; u logu nema upisanog teksta', async () => {
    const admin = await o.prijavi(31);
    const nov = { odeljak: 'opstina', okrug: 'Борски', jedinica: 'Бор', funkcija: 'Заменик координатора', ime: 'Тест', prezime: 'Тестић', email: 'Test.Testic@arhiva-sl.test', telefon: '060/123-456' };
    const { id } = (await admin.post('/admin/adresar', nov)).telo;
    const nadji = async () => (await admin.get('/adresar')).telo.kontakti.find((k: any) => k.id === id);
    expect(await nadji()).toMatchObject({ ...nov, email: 'test.testic@arhiva-sl.test' });

    // Odeljak i okrug se izmenom ne menjaju.
    expect((await admin.post(`/admin/adresar/${id}`, { ...nov, telefon: '+381 60 000 0001', okrug: 'Београд', odeljak: 'centar' })).status).toBe(200);
    expect(await nadji()).toMatchObject({ odeljak: 'opstina', okrug: 'Борски', telefon: '+381 60 000 0001' });

    expect((await admin.post(`/admin/adresar/${id}/ukloni`)).status).toBe(200);
    expect(await nadji()).toBeUndefined();
    expect((await admin.post(`/admin/adresar/${id}`, nov)).status).toBe(404);
    expect((await admin.post(`/admin/adresar/${id}/vrati`)).status).toBe(200);
    expect(await nadji()).toBeTruthy();

    const log = await o.redovi("SELECT akcija, podaci, pretraga FROM log WHERE akcija LIKE 'kontakt_%' ORDER BY id");
    expect(log.map((x) => x.akcija)).toEqual(['kontakt_dodat', 'kontakt_izmenjen', 'kontakt_uklonjen', 'kontakt_vracen']);
    expect(JSON.stringify(log)).not.toMatch(/Тест|test\.|000 0001|123-456|Заменик|Бор"/);
  });

  it('uređuje samo admin, a neispravan unos ništa ne upisuje', async () => {
    const korisnik = await o.prijavi(1);
    const admin = await o.prijavi(31);
    const dobar = { odeljak: 'centar', funkcija: 'Члан тима', ime: 'А', prezime: 'Б', email: 'a@b.test', telefon: '060 000 000' };
    const pre = await o.redovi('SELECT * FROM kontakt');
    const kontakt = pre.find((k) => !k.korisnik_id)!;
    for (const p of ['/admin/adresar', `/admin/adresar/${kontakt.id}`, `/admin/adresar/${kontakt.id}/ukloni`, `/admin/adresar/${kontakt.id}/vrati`, '/admin/adresar/clan/12']) {
      expect((await korisnik.post(p, dobar)).status, p).toBe(403);
    }
    for (const x of [{ odeljak: 'nesto' }, { ime: ' ' }, { email: 'nije' }, { telefon: 'pozovi me' }, { telefon: '12' }, { funkcija: '' }, { odeljak: 'okrug', okrug: 'Непостојећи' },
      { odeljak: 'opstina', okrug: 'Борски' }, { odeljak: 'telo' }, { odeljak: 'telo', telo_id: 4 }, { odeljak: 'telo', telo_id: 99 }, { odeljak: 'tim' }]) {
      expect((await admin.post('/admin/adresar', { ...dobar, ...x })).status, JSON.stringify(x)).toBe(400);
    }
    // Član sa nalogom se ne menja ni ne uklanja kao običan kontakt.
    const saNalogom = pre.find((k) => k.korisnik_id)!;
    expect((await admin.post(`/admin/adresar/${saNalogom.id}/ukloni`)).status).toBe(404);
    expect(await o.redovi('SELECT * FROM kontakt')).toEqual(pre);
  });

  it('prati članstvo: uklonjen član nestaje, nov se pojavljuje bez telefona dok ga admin ne upiše', async () => {
    const admin = await o.prijavi(31);
    const clanovi = async (oznaka: string) => (await admin.get('/adresar')).telo.tela.find((t: any) => t.oznaka === oznaka).clanovi;
    const nov = await admin.post('/admin/nalozi', { ime: 'Љубица', prezime: 'Нова', email: 'ljubica.nova@arhiva-sl.test', uloga: 'korisnik', telo_id: 5 });
    const nova = async () => (await clanovi('SEK')).find((x: any) => x.korisnik_id === nov.telo.id);
    expect(await nova()).toMatchObject({ funkcija: 'Члан', telefon: null });
    for (const funkcija of ['Члан, веза', 'Члан, нова веза']) {
      expect((await admin.post(`/admin/adresar/clan/${nov.telo.id}`, { funkcija, jedinica: 'Универзитет у Нишу', telefon: TELEFON })).status).toBe(200);
      expect(await nova()).toMatchObject({ ime: 'Љубица', funkcija, jedinica: 'Универзитет у Нишу', telefon: TELEFON });
    }

    // Funkcija ne prelazi u drugo telo; telefon prelazi. Upis u novom telu važi tamo.
    const koordinator = await o.red('SELECT id FROM clanstvo WHERE korisnik_id = 12 AND do IS NULL');
    await admin.post(`/admin/clanstvo/${koordinator.id}/ukloni`);
    expect((await clanovi('IOS')).map((x: any) => x.korisnik_id)).not.toContain(12);
    expect((await admin.post('/admin/adresar/clan/12', { funkcija: 'Члан', telefon: TELEFON })).status).toBe(404);
    expect((await admin.post('/admin/clanstvo', { korisnik_id: 12, telo_id: 5 })).status).toBe(200);
    const milos = async () => (await clanovi('SEK')).find((x: any) => x.korisnik_id === 12);
    expect(await milos()).toMatchObject({ funkcija: 'Члан', telefon: TELEFON });
    await admin.post('/admin/adresar/clan/12', { funkcija: 'Члан за везу', telefon: TELEFON });
    expect(await milos()).toMatchObject({ funkcija: 'Члан за везу' });

    // Ugašeno telo nije u adresaru.
    await o.db.prepare("UPDATE telo SET status = 'ugaseno' WHERE id = 3").run();
    expect((await admin.get('/adresar')).telo.tela.map((t: any) => t.oznaka)).toEqual(['IOP', 'IOS', 'SEK']);
  });

  it('demo reset vraća adresar na početno stanje', async () => {
    expect(await o.redovi('SELECT * FROM kontakt EXCEPT SELECT * FROM seed_kontakt')).not.toEqual([]);
    expect(await resetuj(o.db, null, 'nocni', null)).toBe(true);
    expect(await o.redovi('SELECT * FROM kontakt ORDER BY id')).toEqual(await o.redovi('SELECT * FROM seed_kontakt ORDER BY id'));
  });

  it('dopuna postojeće baze daje isto što i nova baza i sme da se ponovi', async () => {
    const pre = await o.redovi('SELECT * FROM kontakt ORDER BY id');
    for (const t of ['kontakt', 'seed_kontakt']) await o.db.prepare(`DROP TABLE ${t}`).run();
    const dopuna = naredbe(readFileSync('db/dopuna-adresar.sql', 'utf8'));
    for (let i = 0; i < 2; i++) for (const s of dopuna) await o.db.prepare(s).run();
    for (const t of ['kontakt', 'seed_kontakt']) expect(await o.redovi(`SELECT * FROM ${t} ORDER BY id`), t).toEqual(pre);
  });
});
