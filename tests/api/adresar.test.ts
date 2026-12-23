import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import { OKRUZI } from '../../scripts/seed/adresar';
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
    expect(a.tela.map((t: any) => t.oznaka)).toEqual(['IOP', 'IOS', 'NO', 'PG', 'SEK']);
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
    expect(a.kontakti.filter((k: any) => k.odeljak === 'okrug').map((k: any) => k.okrug)).toEqual(Object.keys(OKRUZI));
    expect(a.kontakti.filter((k: any) => k.odeljak === 'centar')).toHaveLength(7);

    const ljudi = sviLjudi(a);
    for (const k of ljudi) {
      expect(k.ime && k.prezime && k.funkcija, JSON.stringify(k)).toBeTruthy();
      expect(k.email).toMatch(/^[a-z.]+@arhiva-sl\.test$/); // samo izmišljene adrese
      expect(k.telefon).toMatch(/^\+381 60 000 \d{4}$/); // i samo nepostojeći brojevi
    }
    for (const polje of ['email', 'telefon']) expect(new Set(ljudi.map((k: any) => k[polje])).size, polje).toBe(ljudi.length);
  });

  it('prati članstvo: uklonjen član nestaje, nov se pojavljuje bez telefona', async () => {
    const admin = await o.prijavi(31);
    const imena = async (oznaka: string) => (await admin.get('/adresar')).telo.tela.find((t: any) => t.oznaka === oznaka).clanovi;
    const pre = await imena('PG');
    const clan = await o.red(`SELECT c.id, k.email FROM clanstvo c JOIN korisnik k ON k.id = c.korisnik_id WHERE c.telo_id = 4 AND c.do IS NULL LIMIT 1`);
    expect(pre.map((x: any) => x.email)).toContain(clan.email);
    expect((await admin.post(`/admin/clanstvo/${clan.id}/ukloni`)).status).toBe(200);
    expect((await imena('PG')).map((x: any) => x.email)).not.toContain(clan.email);

    const nov = await admin.post('/admin/nalozi', { ime: 'Љубица', prezime: 'Нова', email: 'ljubica.nova@arhiva-sl.test', uloga: 'korisnik', telo_id: 4 });
    expect(nov.status).toBeLessThan(300);
    expect((await imena('PG')).find((x: any) => x.email === 'ljubica.nova@arhiva-sl.test')).toMatchObject({ funkcija: 'Члан', telefon: null });

    // Funkcija ne prelazi u drugo telo; telefon prelazi.
    const koordinator = await o.red('SELECT id, korisnik_id FROM clanstvo WHERE korisnik_id = 12 AND do IS NULL');
    await admin.post(`/admin/clanstvo/${koordinator.id}/ukloni`);
    expect((await admin.post('/admin/clanstvo', { korisnik_id: 12, telo_id: 4 })).status).toBeLessThan(300);
    expect((await imena('PG')).find((x: any) => x.email.startsWith('milos.todorovic'))).toMatchObject({ funkcija: 'Члан', telefon: expect.stringMatching(/^\+381/) });
    expect((await imena('IOS')).map((x: any) => x.funkcija)).not.toContain('Координатор Извршног одбора');

    // Ugašeno telo nije u adresaru.
    await o.db.prepare("UPDATE telo SET status = 'ugaseno' WHERE id = 4").run();
    expect((await admin.get('/adresar')).telo.tela.map((t: any) => t.oznaka)).not.toContain('PG');
  });

  it('dopuna postojeće baze daje isto što i nova baza i sme da se ponovi', async () => {
    const pre = await o.redovi('SELECT * FROM kontakt ORDER BY id');
    await o.db.prepare('DROP TABLE kontakt').run();
    const dopuna = naredbe(readFileSync('db/dopuna-adresar.sql', 'utf8'));
    for (let i = 0; i < 2; i++) for (const s of dopuna) await o.db.prepare(s).run();
    expect(await o.redovi('SELECT * FROM kontakt ORDER BY id')).toEqual(pre);
  });
});
