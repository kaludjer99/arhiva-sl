// Cenzura: koje stanje dokumenta vidi koji korisnik u datom trenutku.
// Odluka se donosi u trenutku zahteva (nema posebnog mehanizma prelaza).

export interface DeoCenzure {
  id: number;
  oznaka: string;
  pocetniRok: string; // ISO
}

export interface PromenaRoka {
  deoId: number;
  stariRok: string;
  noviRok: string;
  vreme: string;
}

export interface StanjeCenzure {
  id: number;
  otkriveniDelovi: number[];
}

export interface DeoSaRokom extends DeoCenzure {
  rok: string;
  brojPromena: number;
  poslednjaPromena: string | null;
}

/** Trenutni rok svakog dela: poslednja promena po vremenu, inače početni rok. */
export function trenutniRokovi(delovi: DeoCenzure[], promene: PromenaRoka[]): DeoSaRokom[] {
  return delovi.map((d) => {
    const svoje = promene.filter((p) => p.deoId === d.id).sort((a, b) => a.vreme.localeCompare(b.vreme));
    const poslednja = svoje[svoje.length - 1];
    return {
      ...d,
      rok: poslednja ? poslednja.noviRok : d.pocetniRok,
      brojPromena: svoje.length,
      poslednjaPromena: poslednja ? poslednja.vreme : null,
    };
  });
}

export type VidljivaVerzija =
  | { vrsta: 'original'; razlog: 'bez_cenzure' | 'istekla' | 'kacilac' }
  | { vrsta: 'stanje'; stanjeId: number };

export interface OpisCenzure {
  cenzurisana: boolean;
  /** 'ne' = sve sakriveno, 'delimicno', 'potpuno' = original javan */
  otkriveno: 'ne' | 'delimicno' | 'potpuno';
  /** Najkasniji rok među delovima koji su još skriveni (do kada traje cenzura). */
  cenzurisanoDo: string | null;
  /** Najraniji sledeći rok (kad se nešto sledeće otkriva). */
  sledeciRok: string | null;
  /** Kad je cenzura potpuno istekla (najkasniji rok), ako jeste. */
  isteklo: string | null;
  brojPromenaRoka: number;
  poslednjaPromenaRoka: string | null;
}

export function opisiCenzuru(delovi: DeoSaRokom[], sada: string): OpisCenzure {
  if (delovi.length === 0) {
    return {
      cenzurisana: false, otkriveno: 'potpuno', cenzurisanoDo: null, sledeciRok: null, isteklo: null,
      brojPromenaRoka: 0, poslednjaPromenaRoka: null,
    };
  }
  const skriveni = delovi.filter((d) => d.rok > sada);
  const rokovi = skriveni.map((d) => d.rok).sort();
  const sviRokovi = delovi.map((d) => d.rok).sort();
  const promene = delovi.map((d) => d.poslednjaPromena).filter((x): x is string => !!x).sort();
  return {
    cenzurisana: true,
    otkriveno: skriveni.length === 0 ? 'potpuno' : skriveni.length === delovi.length ? 'ne' : 'delimicno',
    cenzurisanoDo: rokovi.length ? rokovi[rokovi.length - 1] : null,
    sledeciRok: rokovi.length ? rokovi[0] : null,
    isteklo: skriveni.length === 0 ? sviRokovi[sviRokovi.length - 1] : null,
    brojPromenaRoka: delovi.reduce((s, d) => s + d.brojPromena, 0),
    poslednjaPromenaRoka: promene.length ? promene[promene.length - 1] : null,
  };
}

/**
 * Koju verziju sme da dobije korisnik.
 * - kačilac uvek dobija original;
 * - svi ostali (članovi, potvrđivač, admin nikad ne dobija fajl) dobijaju stanje koje otkriva
 *   najviše delova, ali samo onih čiji je rok istekao; ako je sve isteklo, original.
 */
export function vidljivaVerzija(
  delovi: DeoSaRokom[],
  stanja: StanjeCenzure[],
  sada: string,
  jeKacilac: boolean,
): VidljivaVerzija {
  if (delovi.length === 0) return { vrsta: 'original', razlog: 'bez_cenzure' };
  if (jeKacilac) return { vrsta: 'original', razlog: 'kacilac' };
  const istekli = new Set(delovi.filter((d) => d.rok <= sada).map((d) => d.id));
  if (istekli.size === delovi.length) return { vrsta: 'original', razlog: 'istekla' };
  const dozvoljena = stanja.filter((s) => s.otkriveniDelovi.every((id) => istekli.has(id)));
  if (dozvoljena.length === 0) throw new Error('Nema stanja sa svim delovima sakrivenim (S0).');
  dozvoljena.sort((a, b) => b.otkriveniDelovi.length - a.otkriveniDelovi.length);
  return { vrsta: 'stanje', stanjeId: dozvoljena[0].id };
}

/** Javno vidljivo stanje (ono koje vide svi osim kačioca): koristi se za pretragu i sličice. */
export function javnoStanje(delovi: DeoSaRokom[], stanja: StanjeCenzure[], sada: string): VidljivaVerzija {
  return vidljivaVerzija(delovi, stanja, sada, false);
}

/** Promena roka: samo kačilac, i novi rok mora biti u budućnosti. */
export function proveriPromenuRoka(jeKacilac: boolean, noviRok: string, sada: string): string | null {
  if (!jeKacilac) return 'Rok cenzure može da menja samo osoba koja je okačila dokument.';
  if (!/^\d{4}-\d{2}-\d{2}/.test(noviRok)) return 'Neispravan datum.';
  if (noviRok <= sada) return 'Novi rok mora biti u budućnosti.';
  return null;
}
