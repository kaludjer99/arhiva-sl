// Ispravka ručno unetih podataka sednice = nova verzija zapisa. Čiste funkcije: server ih koristi za upis, klijent za prikaz.
// Ispravljaju se vrednosti postojećih stavki; tačke, glasanja i glasači se ne dodaju i ne brišu.
import { lokalniDan, zbirGlasova, type Glas } from './pomocno';

export interface ZapisGlasa { id: number; ime: string; glas: Glas }
export interface ZapisGlasanja {
  id: number; redni_broj: number; predmet: string; prisutno: number; za: number; protiv: number; uzdrzani: number;
  ishod: 'usvojeno' | 'odbijeno'; poimenicno: boolean; ima_odluku: boolean; glasovi: ZapisGlasa[];
}
export interface ZapisTacke { id: number; redni_broj: number; naziv: string; opis: string; vrsta: string; glasanja: ZapisGlasanja[] }
export interface ZapisSednice { datum: string; mesto: string; prisutno_pocetak: number; predsedavajuci: string; zapisnicar: string; tacke: ZapisTacke[] }

/** Jedna promenjena vrednost. `tacka` i `glasanje` su redni brojevi, `osoba` je ime glasača. */
export interface Izmena { tacka?: number; glasanje?: number; osoba?: string; polje: string; staro: string | number; novo: string | number }

const GLASOVI: string[] = ['za', 'protiv', 'uzdrzan', 'nije_glasao'];
const VRSTE: string[] = ['informativna', 'diskusija', 'odlucivanje'];

class Neispravno extends Error {}

function tekst(v: unknown, naziv: string, maks: number, obavezno = true): string {
  if (typeof v !== 'string') throw new Neispravno(`Neispravan unos: ${naziv}.`);
  const s = v.trim();
  if (obavezno && !s) throw new Neispravno(`Polje ne može biti prazno: ${naziv}.`);
  if (s.length > maks) throw new Neispravno(`Predugačak unos (najviše ${maks} znakova): ${naziv}.`);
  return s;
}
function broj(v: unknown, naziv: string): number {
  if (typeof v !== 'number' || !Number.isInteger(v) || v < 0 || v > 10_000) throw new Neispravno(`Mora biti ceo broj od 0 naviše: ${naziv}.`);
  return v;
}
function izbor<T extends string>(v: unknown, dozvoljeno: string[], naziv: string): T {
  if (typeof v !== 'string' || !dozvoljeno.includes(v)) throw new Neispravno(`Neispravan izbor: ${naziv}.`);
  return v as T;
}
/** Stavke unosa moraju da odgovaraju postojećim (isti ID-jevi), da se ispravkom ništa ne izgubi. */
function upari<S extends { id: number }>(stare: S[], unos: unknown): [S, Record<string, unknown>][] {
  if (!Array.isArray(unos) || unos.length !== stare.length) throw new Neispravno('Zapis nije potpun. Osvežite stranu i pokušajte ponovo.');
  return stare.map((s) => {
    const n = unos.find((x) => x && typeof x === 'object' && x.id === s.id);
    if (!n) throw new Neispravno('Zapis nije potpun. Osvežite stranu i pokušajte ponovo.');
    return [s, n];
  });
}

export function primeniIspravku(stari: ZapisSednice, unos: unknown, godina: number, sada: string): { novi: ZapisSednice; greska?: undefined } | { greska: string; novi?: undefined } {
  try {
    if (!unos || typeof unos !== 'object') throw new Neispravno('Neispravan unos.');
    const u = unos as Record<string, unknown>;
    const ms = typeof u.datum === 'string' ? Date.parse(u.datum) : NaN;
    if (Number.isNaN(ms)) throw new Neispravno('Neispravan datum.');
    // Isti trenutak u drugom zapisu nije izmena.
    const datum = ms === Date.parse(stari.datum) ? stari.datum : new Date(ms).toISOString();
    if (datum > sada) throw new Neispravno('Datum sednice ne može biti u budućnosti.');
    if (Number(lokalniDan(datum).slice(0, 4)) !== godina) throw new Neispravno('Godina sednice ne može da se menja, jer ulazi u brojeve dokumenata.');
    const novi: ZapisSednice = {
      datum,
      mesto: tekst(u.mesto, 'mesto', 200),
      prisutno_pocetak: broj(u.prisutno_pocetak, 'prisutno na početku'),
      predsedavajuci: tekst(u.predsedavajuci, 'predsedavajući/a', 120),
      zapisnicar: tekst(u.zapisnicar, 'zapisničar/ka', 120),
      tacke: upari(stari.tacke, u.tacke).map(([st, nt]) => ({
        id: st.id, redni_broj: st.redni_broj,
        naziv: tekst(nt.naziv, `naziv tačke ${st.redni_broj}`, 300),
        opis: tekst(nt.opis, `opis tačke ${st.redni_broj}`, 5000, false),
        vrsta: izbor(nt.vrsta, VRSTE, `vrsta tačke ${st.redni_broj}`),
        glasanja: upari(st.glasanja, nt.glasanja).map(([sg, ng]) => {
          const gde = `tačka ${st.redni_broj}, glasanje ${sg.redni_broj}`;
          const glasovi = sg.poimenicno ? upari(sg.glasovi, ng.glasovi).map(([sx, nx]) => ({ ...sx, glas: izbor<Glas>(nx.glas, GLASOVI, `glas, ${gde}`) })) : [];
          // Poimenično: zbir se računa iz spiska, a poslati brojevi se zanemaruju.
          const z = sg.poimenicno ? zbirGlasova(glasovi.map((x) => x.glas)) : null;
          const g: ZapisGlasanja = {
            ...sg, glasovi,
            predmet: tekst(ng.predmet, `predmet, ${gde}`, 500),
            prisutno: z ? z.prisutno : broj(ng.prisutno, `prisutno, ${gde}`),
            za: z ? z.za : broj(ng.za, `za, ${gde}`),
            protiv: z ? z.protiv : broj(ng.protiv, `protiv, ${gde}`),
            uzdrzani: z ? z.uzdrzani : broj(ng.uzdrzani, `uzdržano, ${gde}`),
            ishod: izbor(ng.ishod, ['usvojeno', 'odbijeno'], `ishod, ${gde}`),
          };
          if (g.za + g.protiv + g.uzdrzani > g.prisutno) throw new Neispravno(`Zbir glasova je veći od broja prisutnih: ${gde}.`);
          if (g.ishod !== sg.ishod && sg.ima_odluku) throw new Neispravno(`Ishod se ne može promeniti jer je na osnovu glasanja doneta odluka: ${gde}.`);
          return g;
        }),
      })),
    };
    return { novi };
  } catch (g) {
    if (g instanceof Neispravno) return { greska: g.message };
    throw g;
  }
}

/** Sve promenjene vrednosti između dve verzije istog zapisa. */
export function razlike(stari: ZapisSednice, novi: ZapisSednice): Izmena[] {
  const izlaz: Izmena[] = [];
  const uporedi = <T extends object>(a: T, b: T, polja: (keyof T & string)[], gde: Partial<Izmena> = {}) => {
    for (const p of polja) if (a[p] !== b[p]) izlaz.push({ ...gde, polje: p, staro: a[p] as string | number, novo: b[p] as string | number });
  };
  uporedi(stari, novi, ['datum', 'mesto', 'prisutno_pocetak', 'predsedavajuci', 'zapisnicar']);
  for (const a of stari.tacke) {
    const b = novi.tacke.find((x) => x.id === a.id);
    if (!b) continue;
    uporedi(a, b, ['naziv', 'opis', 'vrsta'], { tacka: a.redni_broj });
    for (const g of a.glasanja) {
      const h = b.glasanja.find((x) => x.id === g.id);
      if (!h) continue;
      const gde = { tacka: a.redni_broj, glasanje: g.redni_broj };
      uporedi(g, h, ['predmet', 'prisutno', 'za', 'protiv', 'uzdrzani', 'ishod'], gde);
      for (const x of g.glasovi) {
        const y = h.glasovi.find((q) => q.id === x.id);
        if (y) uporedi(x, y, ['glas'], { ...gde, osoba: x.ime });
      }
    }
  }
  return izlaz;
}
