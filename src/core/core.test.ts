import { describe, expect, it } from 'vitest';
import { normalizuj, uLatinicu } from './pismo';
import { POCETNI_HASH, hashZapisa, proveriLanac, type ZapisSaHashom } from './lanac';
import { opisiCenzuru, trenutniRokovi, vidljivaVerzija, proveriPromenuRoka } from './cenzura';
import { mozeDaPotvrdi, mozeDaVidiSadrzaj, adminVidiMetapodatke, type Akter } from './prava';
import { pocetakDana, sledeciBrojOdluke, noviKodPregleda, jeKodPregleda, zbirGlasova, datum, datumVreme, ocistiKod } from './pomocno';

describe('pismo', () => {
  it('transliteruje ćirilicu', () => {
    expect(uLatinicu('Љубица Њежић, џемпер')).toBe('Ljubica Nježić, džemper');
    expect(uLatinicu('ЉУБИЦА')).toBe('LJUBICA');
    expect(uLatinicu('Одлука KOORD-2026-014')).toBe('Odluka KOORD-2026-014');
  });
  it('pretraga je neosetljiva na pismo i dijakritike', () => {
    expect(normalizuj('одлука')).toBe(normalizuj('odluka'));
    expect(normalizuj('ODLUKA')).toBe('odluka');
    expect(normalizuj('Ђорђевић')).toBe(normalizuj('Djordjevic'));
    expect(normalizuj('Čačak')).toBe('cacak');
  });
});

describe('lanac', () => {
  const osnova = (id: number, akcija: string) => ({
    id, vreme: `2026-12-0${id}T10:00:00Z`, korisnik_id: 1, akcija, telo_id: null, dokument_id: null,
    dokument_broj: null, verzija: null, ip: null, zemlja: 'RS', uredjaj: null, podaci: '{}',
  });
  async function napravi(n: number): Promise<ZapisSaHashom[]> {
    const zapisi: ZapisSaHashom[] = [];
    let prethodni = POCETNI_HASH;
    for (let i = 1; i <= n; i++) {
      const z = osnova(i, 'prijava');
      const hash = await hashZapisa(prethodni, z);
      zapisi.push({ ...z, prethodni_hash: prethodni, hash });
      prethodni = hash;
    }
    return zapisi;
  }
  it('ispravan lanac prolazi', async () => {
    const r = await proveriLanac(await napravi(5));
    expect(r.ispravan).toBe(true);
  });
  it('otkriva ručno izmenjen zapis', async () => {
    const z = await napravi(5);
    z[2] = { ...z[2], akcija: 'otvaranje' };
    const r = await proveriLanac(z);
    expect(r).toMatchObject({ ispravan: false, prekidKodId: 3 });
  });
  it('otkriva izbačen zapis', async () => {
    const z = await napravi(5);
    z.splice(1, 1);
    const r = await proveriLanac(z);
    expect(r).toMatchObject({ ispravan: false, prekidKodId: 3 });
  });
});

describe('cenzura', () => {
  const delovi = [
    { id: 1, oznaka: 'imena', pocetniRok: '2026-11-01T00:00:00Z' },
    { id: 2, oznaka: 'lokacija', pocetniRok: '2027-03-15T00:00:00Z' },
  ];
  const stanja = [
    { id: 10, otkriveniDelovi: [] },
    { id: 11, otkriveniDelovi: [1] },
  ];
  const sada = '2026-12-03T12:00:00Z';
  it('delimično otkriveno: drugi korisnik vidi stanje sa otkrivenim prvim delom', () => {
    const r = trenutniRokovi(delovi, []);
    expect(vidljivaVerzija(r, stanja, sada, false)).toEqual({ vrsta: 'stanje', stanjeId: 11 });
    expect(opisiCenzuru(r, sada)).toMatchObject({ otkriveno: 'delimicno', cenzurisanoDo: '2027-03-15T00:00:00Z' });
  });
  it('kačilac vidi original', () => {
    expect(vidljivaVerzija(trenutniRokovi(delovi, []), stanja, sada, true)).toEqual({ vrsta: 'original', razlog: 'kacilac' });
  });
  it('produžen rok vraća sakriven deo', () => {
    const r = trenutniRokovi(delovi, [{ deoId: 1, stariRok: '2026-11-01T00:00:00Z', noviRok: '2027-01-01T00:00:00Z', vreme: '2026-10-20T00:00:00Z' }]);
    expect(vidljivaVerzija(r, stanja, sada, false)).toEqual({ vrsta: 'stanje', stanjeId: 10 });
    expect(opisiCenzuru(r, sada).brojPromenaRoka).toBe(1);
  });
  it('posle svih rokova original je javan', () => {
    const r = trenutniRokovi(delovi, []);
    expect(vidljivaVerzija(r, stanja, '2027-04-01T00:00:00Z', false)).toEqual({ vrsta: 'original', razlog: 'istekla' });
  });
  it('promena roka samo za kačioca i u budućnost', () => {
    expect(proveriPromenuRoka(false, '2027-01-01', sada)).not.toBeNull();
    expect(proveriPromenuRoka(true, '2026-01-01', sada)).not.toBeNull();
    expect(proveriPromenuRoka(true, '2027-01-01', sada)).toBeNull();
  });
});

describe('prava', () => {
  const clan: Akter = { id: 1, uloga: 'korisnik', aktivan: true, zakljucan: false, tela: [5] };
  const drugi: Akter = { id: 2, uloga: 'korisnik', aktivan: true, zakljucan: false, tela: [5] };
  const stranac: Akter = { id: 3, uloga: 'korisnik', aktivan: true, zakljucan: false, tela: [6] };
  const admin: Akter = { id: 9, uloga: 'admin', aktivan: true, zakljucan: false, tela: [] };
  const naPotvrdi = { teloId: 5, status: 'ceka_potvrdu' as const, okacioId: 1 };
  it('kačilac ne potvrđuje sam sebi, drugi član može', () => {
    expect(mozeDaPotvrdi(clan, naPotvrdi, 3)).toBe('sam_sebi');
    expect(mozeDaPotvrdi(drugi, naPotvrdi, 3)).toBeNull();
    expect(mozeDaPotvrdi(stranac, naPotvrdi, 3)).toBe('nije_clan');
    expect(mozeDaPotvrdi(admin, naPotvrdi, 3)).toBe('nije_korisnik');
    expect(mozeDaPotvrdi(drugi, naPotvrdi, 1)).toBe('premalo_clanova');
  });
  it('na potvrdi vide samo članovi tela; admin nikad sadržaj', () => {
    expect(mozeDaVidiSadrzaj(drugi, naPotvrdi)).toBe(true);
    expect(mozeDaVidiSadrzaj(stranac, naPotvrdi)).toBe(false);
    expect(mozeDaVidiSadrzaj(admin, { ...naPotvrdi, status: 'objavljena' })).toBe(false);
    expect(adminVidiMetapodatke(admin, { ...naPotvrdi, status: 'objavljena' })).toBe(true);
  });
  it('zaključan nalog ne vidi ništa', () => {
    expect(mozeDaVidiSadrzaj({ ...drugi, zakljucan: true }, { ...naPotvrdi, status: 'objavljena' })).toBe(false);
  });
});

describe('pomoćno', () => {
  it('numeracija bez rupa', () => {
    expect(sledeciBrojOdluke('KOORD', 2026, ['KOORD-2026-001', 'KOORD-2026-013', 'PLEN-2026-020', 'KOORD-2025-044'])).toBe('KOORD-2026-014');
    expect(sledeciBrojOdluke('PLEN', 2027, [])).toBe('PLEN-2027-001');
  });
  it('kod pregleda', () => {
    const k = noviKodPregleda();
    expect(jeKodPregleda(k)).toBe(true);
    expect(ocistiKod(k.toLowerCase().replace(/-/g, ' '))).toBe(k);
  });
  it('zbir poimeničnog glasanja', () => {
    expect(zbirGlasova(['za', 'za', 'protiv', 'uzdrzan', 'nije_glasao'])).toEqual({ za: 2, protiv: 1, uzdrzani: 1, nijeGlasalo: 1, prisutno: 5 });
  });
  it('datumi po Beogradu', () => {
    expect(datum('2026-12-03T13:05:00Z')).toBe('3.12.2026.');
    expect(datumVreme('2026-12-03T13:05:00Z')).toBe('3.12.2026. u 14:05');
    expect(datum('2026-07-01T23:30:00Z')).toBe('2.7.2026.');
  });
});

import { proveriNovoClanstvo } from './prava';
describe('članstvo u jednom telu', () => {
  it('ne dozvoljava drugo telo', () => {
    expect(proveriNovoClanstvo([], 2)).toBeNull();
    expect(proveriNovoClanstvo([3], 2)).toMatch(/drugog tela/);
    expect(proveriNovoClanstvo([2], 2)).toMatch(/već član ovog/);
  });
});

describe('dan po Beogradu', () => {
  it('ponoć zimi, leti i na dan promene vremena', () => {
    expect(pocetakDana('2026-12-03')).toBe('2026-12-02T23:00:00.000Z');
    expect(pocetakDana('2026-07-01')).toBe('2026-06-30T22:00:00.000Z');
    expect(pocetakDana('2026-03-29')).toBe('2026-03-28T23:00:00.000Z');
    expect(pocetakDana('2026-03-29', 1)).toBe('2026-03-29T22:00:00.000Z');
    expect(pocetakDana('2026-12-31', 1)).toBe('2026-12-31T23:00:00.000Z');
  });
});
