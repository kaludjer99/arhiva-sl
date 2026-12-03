// Hash lanac loga: hash = SHA-256(prethodni_hash || kanonski JSON zapisa).
// Ista funkcija se koristi na serveru (upis), u seed skripti i u pregledaču (strana "Integritet").

export const POCETNI_HASH = '0'.repeat(64);

export interface ZapisZaLanac {
  id: number;
  vreme: string;
  korisnik_id: number | null;
  akcija: string;
  telo_id: number | null;
  dokument_id: number | null;
  dokument_broj: string | null;
  verzija: number | null;
  ip: string | null;
  zemlja: string | null;
  uredjaj: string | null;
  podaci: string;
}

/** Kanonski JSON: ključevi sortirani, bez razmaka. */
export function kanonskiJson(vrednost: unknown): string {
  if (vrednost === null || typeof vrednost !== 'object') return JSON.stringify(vrednost ?? null);
  if (Array.isArray(vrednost)) return '[' + vrednost.map(kanonskiJson).join(',') + ']';
  const obj = vrednost as Record<string, unknown>;
  return (
    '{' +
    Object.keys(obj)
      .filter((k) => obj[k] !== undefined)
      .sort()
      .map((k) => JSON.stringify(k) + ':' + kanonskiJson(obj[k]))
      .join(',') +
    '}'
  );
}

export function kanonskiZapis(z: ZapisZaLanac): string {
  return kanonskiJson({
    id: z.id,
    vreme: z.vreme,
    korisnik_id: z.korisnik_id,
    akcija: z.akcija,
    telo_id: z.telo_id,
    dokument_id: z.dokument_id,
    dokument_broj: z.dokument_broj,
    verzija: z.verzija,
    ip: z.ip,
    zemlja: z.zemlja,
    uredjaj: z.uredjaj,
    podaci: z.podaci,
  });
}

export function uHex(buf: ArrayBuffer): string {
  return [...new Uint8Array(buf)].map((b) => b.toString(16).padStart(2, '0')).join('');
}

export async function sha256Hex(podaci: string | ArrayBuffer | Uint8Array): Promise<string> {
  const bajtovi = typeof podaci === 'string' ? new TextEncoder().encode(podaci) : podaci;
  return uHex(await crypto.subtle.digest('SHA-256', bajtovi as BufferSource));
}

export async function hashZapisa(prethodni: string, z: ZapisZaLanac): Promise<string> {
  return sha256Hex(prethodni + kanonskiZapis(z));
}

export interface ZapisSaHashom extends ZapisZaLanac {
  prethodni_hash: string;
  hash: string;
}

export type RezultatProvere =
  | { ispravan: true; provereno: number; poslednjiHash: string }
  | { ispravan: false; provereno: number; prekidKodId: number; razlog: string };

/**
 * Proverava niz zapisa redom. `ocekivaniPrethodni` je hash poslednjeg zapisa pre ovog niza
 * (POCETNI_HASH za sam početak), pa se provera može raditi u delovima.
 */
export async function proveriLanac(
  zapisi: ZapisSaHashom[],
  ocekivaniPrethodni: string = POCETNI_HASH,
): Promise<RezultatProvere> {
  let prethodni = ocekivaniPrethodni;
  let n = 0;
  for (const z of zapisi) {
    if (z.prethodni_hash !== prethodni) {
      return { ispravan: false, provereno: n, prekidKodId: z.id, razlog: 'Prethodni hash ne odgovara prethodnom zapisu.' };
    }
    const izracunat = await hashZapisa(prethodni, z);
    if (izracunat !== z.hash) {
      return { ispravan: false, provereno: n, prekidKodId: z.id, razlog: 'Sadržaj zapisa je izmenjen posle upisa.' };
    }
    prethodni = z.hash;
    n++;
  }
  return { ispravan: true, provereno: n, poslednjiHash: prethodni };
}
