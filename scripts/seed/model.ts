// Model sadržaja demo dokumenata i pomoćne funkcije. Sva imena i sadržaj su izmišljeni.

/** Deo teksta; ako ima `deo`, pripada cenzurisanom delu sa tom oznakom. */
export interface Run { t: string; deo?: string }

export type Blok =
  | { v: 'naslov'; t: string }
  | { v: 'podnaslov'; t: string }
  | { v: 'meta'; r: Run[] }
  | { v: 'p'; r: Run[] }
  | { v: 'h'; t: string }
  | { v: 'stavka'; r: Run[]; broj?: string }
  | { v: 'tabela'; zaglavlje: string[]; redovi: Run[][]; sirine: number[] }
  | { v: 'potpisi'; potpisi: { uloga: string; ime: string }[] }
  | { v: 'razmak' };

export function p(...delovi: (string | Run)[]): Blok {
  return { v: 'p', r: delovi.map((d) => (typeof d === 'string' ? { t: d } : d)) };
}
export function st(broj: string | undefined, ...delovi: (string | Run)[]): Blok {
  return { v: 'stavka', broj, r: delovi.map((d) => (typeof d === 'string' ? { t: d } : d)) };
}
export function c(t: string, deo: string): Run {
  return { t, deo };
}

export function tekstBlokova(blokovi: Blok[], skriveni: Set<string> = new Set()): string {
  const runs = (r: Run[]) => r.filter((x) => !x.deo || !skriveni.has(x.deo)).map((x) => x.t).join('');
  return blokovi
    .map((b) => {
      switch (b.v) {
        case 'naslov': case 'podnaslov': case 'h': return b.t;
        case 'meta': case 'p': return runs(b.r);
        case 'stavka': return (b.broj ? b.broj + ' ' : '') + runs(b.r);
        case 'tabela': return b.zaglavlje.join(' ') + ' ' + b.redovi.map((r) => r.map((x) => runs([x])).filter(Boolean).join(' ')).join(' ');
        case 'potpisi': return b.potpisi.map((x) => `${x.uloga} ${x.ime}`).join(' ');
        default: return '';
      }
    })
    .filter(Boolean)
    .join('\n');
}

/** Lokalno vreme u Beogradu u UTC ISO. Letnje računanje: 29.3.2026. do 25.10.2026. */
export function lok(dan: string, vreme = '18:00'): string {
  const letnje = dan >= '2026-03-29' && dan < '2026-10-25';
  const [h, m] = vreme.split(':').map(Number);
  const d = new Date(`${dan}T00:00:00Z`);
  d.setUTCHours(h - (letnje ? 2 : 1), m, 0, 0);
  return d.toISOString();
}

export function plusDana(iso: string, dana: number, sati = 0): string {
  return new Date(new Date(iso).getTime() + dana * 86400_000 + sati * 3600_000).toISOString();
}

/** Deterministički generator slučajnih brojeva (mulberry32). */
export function rng(seme: number) {
  let a = seme >>> 0;
  const f = () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
  return {
    sledeci: f,
    ceo: (min: number, max: number) => min + Math.floor(f() * (max - min + 1)),
    izbor: <T>(niz: T[]): T => niz[Math.floor(f() * niz.length)],
    promesaj: <T>(niz: T[]): T[] => {
      const a2 = [...niz];
      for (let i = a2.length - 1; i > 0; i--) {
        const j = Math.floor(f() * (i + 1));
        [a2[i], a2[j]] = [a2[j], a2[i]];
      }
      return a2;
    },
    verovatnoca: (p2: number) => f() < p2,
  };
}
