// Numeracija, kodovi pregleda, glasanje, datumi.

/** Broj odluke: OZNAKA-GGGG-NNN, sledeći posle najvećeg postojećeg za to telo i godinu (bez rupa). */
export function sledeciBrojOdluke(oznaka: string, godina: number, postojeci: string[]): string {
  const prefiks = `${oznaka}-${godina}-`;
  const max = postojeci
    .filter((b) => b.startsWith(prefiks))
    .map((b) => Number(b.slice(prefiks.length)))
    .filter((n) => Number.isInteger(n))
    .reduce((m, n) => Math.max(m, n), 0);
  return prefiks + String(max + 1).padStart(3, '0');
}

// Bez slova i cifara koje se lako mešaju (0/O, 1/I/L, 5/S, 8/B).
const ABECEDA_KODA = '2345679ACDEFGHJKMNPQRTUVWXYZ';

/** ID pregleda, npr. 7KQ-4MX-92P. */
export function noviKodPregleda(): string {
  const bajtovi = crypto.getRandomValues(new Uint8Array(9));
  const z = [...bajtovi].map((b) => ABECEDA_KODA[b % ABECEDA_KODA.length]).join('');
  return `${z.slice(0, 3)}-${z.slice(3, 6)}-${z.slice(6, 9)}`;
}

export function jeKodPregleda(s: string): boolean {
  return new RegExp(`^[${ABECEDA_KODA}]{3}-[${ABECEDA_KODA}]{3}-[${ABECEDA_KODA}]{3}$`).test(s);
}

/** Čišćenje unosa koda: velika slova, crtice na mestu. */
export function ocistiKod(s: string): string {
  const z = s.toUpperCase().replace(/[^0-9A-Z]/g, '');
  return z.length === 9 ? `${z.slice(0, 3)}-${z.slice(3, 6)}-${z.slice(6, 9)}` : s.trim().toUpperCase();
}

export type Glas = 'za' | 'protiv' | 'uzdrzan' | 'nije_glasao';

/** Zbir iz poimeničnog glasanja: računa se, ne unosi ručno. */
export function zbirGlasova(glasovi: Glas[]) {
  return {
    za: glasovi.filter((g) => g === 'za').length,
    protiv: glasovi.filter((g) => g === 'protiv').length,
    uzdrzani: glasovi.filter((g) => g === 'uzdrzan').length,
    nijeGlasalo: glasovi.filter((g) => g === 'nije_glasao').length,
    prisutno: glasovi.length,
  };
}

const ZONA = 'Europe/Belgrade';

function delovi(iso: string) {
  const f = new Intl.DateTimeFormat('en-GB', {
    timeZone: ZONA, year: 'numeric', month: 'numeric', day: 'numeric', hour: '2-digit', minute: '2-digit', hourCycle: 'h23',
  });
  const p = Object.fromEntries(f.formatToParts(new Date(iso)).map((x) => [x.type, x.value]));
  return p as Record<string, string>;
}

/** 3.12.2026. */
export function datum(iso: string | null | undefined): string {
  if (!iso) return '';
  const p = delovi(iso);
  return `${Number(p.day)}.${Number(p.month)}.${p.year}.`;
}

/** 3.12.2026. u 14:05 */
export function datumVreme(iso: string | null | undefined, veznik = 'u'): string {
  if (!iso) return '';
  const p = delovi(iso);
  return `${Number(p.day)}.${Number(p.month)}.${p.year}. ${veznik} ${p.hour}:${p.minute}`;
}

/** Datum (YYYY-MM-DD) po beogradskom vremenu; za "da li je prošlo 02:00 danas". */
export function lokalniDan(iso: string): string {
  const p = delovi(iso);
  return `${p.year}-${p.month.padStart(2, '0')}-${p.day.padStart(2, '0')}`;
}

/** Početak dana (00:00 po Beogradu) u UTC; `pomeraj` = broj dana unapred. Radi i preko promene letnjeg vremena. */
export function pocetakDana(dan: string, pomeraj = 0): string {
  const [g, m, d] = dan.split('-').map(Number);
  const ponoc = Date.UTC(g, m - 1, d + pomeraj);
  const cilj = new Date(ponoc).toISOString().slice(0, 10);
  // Beograd je UTC+1 ili UTC+2: ponoć je ona od dve mogućnosti koja lokalno pada u 0 sati traženog dana.
  for (const sati of [2, 1]) {
    const iso = new Date(ponoc - sati * 3600_000).toISOString();
    if (lokalniDan(iso) === cilj && lokalniSat(iso) === 0) return iso;
  }
  return new Date(ponoc).toISOString();
}

/** Vreme po Beogradu za <input type="datetime-local">: YYYY-MM-DDTHH:mm. */
export function lokalnoVreme(iso: string): string {
  const p = delovi(iso);
  return `${lokalniDan(iso)}T${p.hour}:${p.minute}`;
}

/** Obrnuto od lokalnoVreme; prazno ako unos nije ispravan. */
export function lokalnoUIso(s: string): string {
  const ms = Date.parse(`${s}:00.000Z`);
  if (Number.isNaN(ms)) return '';
  for (const sati of [2, 1]) {
    const iso = new Date(ms - sati * 3600_000).toISOString();
    if (lokalnoVreme(iso) === s) return iso;
  }
  return new Date(ms - 3600_000).toISOString();
}

export function lokalniSat(iso: string): number {
  return Number(delovi(iso).hour);
}

/** Skraćeni opis uređaja iz user agenta: "Chrome, Windows". */
export function kratakUredjaj(ua: string | null | undefined): string {
  if (!ua) return 'nepoznat';
  const pregledac = /Edg\//.test(ua) ? 'Edge' : /Firefox\//.test(ua) ? 'Firefox' : /Chrome\//.test(ua) ? 'Chrome' : /Safari\//.test(ua) ? 'Safari' : 'drugi';
  const sistem = /Windows/.test(ua) ? 'Windows' : /Android/.test(ua) ? 'Android' : /iPhone|iPad/.test(ua) ? 'iOS' : /Mac OS X/.test(ua) ? 'macOS' : /Linux/.test(ua) ? 'Linux' : 'drugi';
  return `${pregledac}, ${sistem}`;
}
