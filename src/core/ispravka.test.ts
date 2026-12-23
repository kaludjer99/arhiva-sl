import { describe, expect, it } from 'vitest';
import { primeniIspravku, razlike, type ZapisSednice } from './ispravka';
import { lokalnoVreme, lokalnoUIso } from './pomocno';

const zapis = (): ZapisSednice => ({
  datum: '2026-05-30T15:00:00.000Z', mesto: 'Сала', prisutno_pocetak: 7, predsedavajuci: 'А', zapisnicar: 'Б',
  tacke: [{ id: 1, redni_broj: 1, naziv: 'Прва', opis: '', vrsta: 'odlucivanje', glasanja: [
    { id: 10, redni_broj: 1, predmet: 'Обично', prisutno: 7, za: 5, protiv: 1, uzdrzani: 1, ishod: 'usvojeno', poimenicno: false, ima_odluku: true, glasovi: [] },
    { id: 11, redni_broj: 2, predmet: 'Поименично', prisutno: 2, za: 1, protiv: 1, uzdrzani: 0, ishod: 'odbijeno', poimenicno: true, ima_odluku: false, glasovi: [{ id: 1, ime: 'В', glas: 'za' }, { id: 2, ime: 'Г', glas: 'protiv' }] },
  ] }],
});
const primeni = (menjaj: (z: any) => void) => { const z = structuredClone(zapis()); menjaj(z); return primeniIspravku(zapis(), z, 2026, '2026-12-23T12:00:00.000Z'); };

describe('ispravka zapisa', () => {
  it('bez promene nema razlika; isti trenutak u drugom zapisu nije izmena', () => {
    expect(razlike(zapis(), primeni((z) => { z.datum = '2026-05-30T15:00:00Z'; }).novi!)).toEqual([]);
  });
  it('poimenično: zbir se računa iz spiska, a poslati brojevi se zanemaruju', () => {
    const r = primeni((z) => { const g = z.tacke[0].glasanja[1]; g.glasovi[1].glas = 'za'; g.za = 99; });
    expect(razlike(zapis(), r.novi!)).toEqual([
      { tacka: 1, glasanje: 2, polje: 'za', staro: 1, novo: 2 },
      { tacka: 1, glasanje: 2, polje: 'protiv', staro: 1, novo: 0 },
      { tacka: 1, glasanje: 2, osoba: 'Г', polje: 'glas', staro: 'protiv', novo: 'za' },
    ]);
  });
  it('odbija neispravan unos', () => {
    const lose: ((z: any) => void)[] = [
      (z) => { z.datum = 'juče'; }, (z) => { z.datum = '2027-01-01T10:00:00Z'; }, (z) => { z.datum = '2025-12-31T10:00:00Z'; },
      (z) => { z.mesto = ' '; }, (z) => { z.prisutno_pocetak = -1; }, (z) => { z.prisutno_pocetak = '7'; }, (z) => { z.prisutno_pocetak = 1.5; },
      (z) => { z.tacke = []; }, (z) => { z.tacke[0].id = 2; }, (z) => { z.tacke[0].glasanja.pop(); }, (z) => { z.tacke[0].vrsta = 'x'; },
      (z) => { z.tacke[0].glasanja[0].za = 7; }, (z) => { z.tacke[0].glasanja[0].ishod = 'odbijeno'; }, (z) => { z.tacke[0].glasanja[1].glasovi[0].glas = 'možda'; },
    ];
    for (const f of lose) expect(primeni(f).greska, f.toString()).toBeTruthy();
    expect(primeniIspravku(zapis(), null, 2026, '2026-12-23T12:00:00.000Z').greska).toBeTruthy();
  });
  it('unos i prikaz vremena su po Beogradu, leti i zimi', () => {
    for (const [iso, lok] of [['2026-05-30T15:00:00.000Z', '2026-05-30T17:00'], ['2026-11-19T17:30:00.000Z', '2026-11-19T18:30'], ['2026-06-30T22:15:00.000Z', '2026-07-01T00:15']]) {
      expect(lokalnoVreme(iso)).toBe(lok);
      expect(lokalnoUIso(lok)).toBe(iso);
    }
    expect(lokalnoUIso('')).toBe('');
  });
});
