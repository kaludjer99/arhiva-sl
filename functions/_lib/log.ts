// Upis u log sa hash lancem. Akcija i njen zapis u logu idu u isti D1 batch (oba ili nijedno).
// PROTOTIP: upis nije serijalizovan (nema Durable Objecta). Pri istovremenim upisima jedan od dva
// zahteva padne na UNIQUE id i vrati grešku; za demo je to prihvatljivo. U produkciji upis serijalizuje
// baza (PostgreSQL, zaključavanje) ili poseban servis, vidi docs/PRODUKCIJA.md.

import { POCETNI_HASH, hashZapisa, type ZapisZaLanac } from '../../src/core/lanac';
import { normalizuj } from '../../src/core/pismo';
import { jedan, sada } from './db';
import type { MetaZahteva } from './tipovi';

export interface NoviZapis {
  korisnik_id: number | null;
  akcija: string;
  telo_id?: number | null;
  dokument_id?: number | null;
  dokument_broj?: string | null;
  verzija?: number | null;
  podaci?: Record<string, unknown>;
  /** Dodatne reči za pretragu (ime osobe, oznaka tela); ne ulaze u hash. Nikad naslov dokumenta. */
  pretraga?: string[];
}

export async function upisiLog(
  db: D1Database,
  m: MetaZahteva | null,
  z: NoviZapis,
  naredbe: D1PreparedStatement[] = [],
): Promise<{ id: number; hash: string }> {
  return upisiLogove(db, m, [z], naredbe);
}

/** Više zapisa u logu (redom, u lancu) zajedno sa naredbama akcije, u jednom batch-u. */
export async function upisiLogove(
  db: D1Database,
  m: MetaZahteva | null,
  zapisi: NoviZapis[],
  naredbe: D1PreparedStatement[] = [],
): Promise<{ id: number; hash: string }> {
  const prethodni = await jedan<{ id: number; hash: string }>(db, 'SELECT id, hash FROM log ORDER BY id DESC LIMIT 1');
  let id = prethodni?.id ?? 0;
  let prethodniHash = prethodni?.hash ?? POCETNI_HASH;
  const vreme = sada();
  const upisi: D1PreparedStatement[] = [];
  for (const z of zapisi) {
    const zapis: ZapisZaLanac = {
      id: ++id,
      vreme,
      korisnik_id: z.korisnik_id,
      akcija: z.akcija,
      telo_id: z.telo_id ?? null,
      dokument_id: z.dokument_id ?? null,
      dokument_broj: z.dokument_broj ?? null,
      verzija: z.verzija ?? null,
      ip: m?.ip ?? null,
      zemlja: m?.zemlja ?? null,
      uredjaj: m?.uredjaj ?? null,
      podaci: JSON.stringify(z.podaci ?? {}),
    };
    const hash = await hashZapisa(prethodniHash, zapis);
    const pretraga = normalizuj(
      [zapis.akcija.replace(/_/g, ' '), zapis.dokument_broj ?? '', zapis.zemlja ?? '', zapis.uredjaj ?? '', ...(z.pretraga ?? []), zapis.podaci].join(' '),
    );
    upisi.push(
      db.prepare(
        `INSERT INTO log (id, vreme, korisnik_id, akcija, telo_id, dokument_id, dokument_broj, verzija, ip, zemlja, uredjaj, podaci, pretraga, prethodni_hash, hash)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      ).bind(
        zapis.id, zapis.vreme, zapis.korisnik_id, zapis.akcija, zapis.telo_id, zapis.dokument_id, zapis.dokument_broj,
        zapis.verzija, zapis.ip, zapis.zemlja, zapis.uredjaj, zapis.podaci, pretraga, prethodniHash, hash,
      ),
    );
    prethodniHash = hash;
  }
  await db.batch([...naredbe, ...upisi]);
  return { id, hash: prethodniHash };
}
