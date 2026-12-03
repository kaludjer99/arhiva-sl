// SQL uslovi vidljivosti za korisnika (isti pravilnik kao src/core/prava.ts mozeDaVidiSadrzaj,
// prenet u SQL da bi se filtriralo u bazi). Testovi proveravaju da se slažu.

import type { PrijavljenKorisnik } from './tipovi';

/** Uslov nad tabelom sa kolonama status, okacio_id, telo_id. Vraća [sql, parametri]. */
export function uslovVidljivosti(ja: PrijavljenKorisnik, alias = ''): [string, unknown[]] {
  const a = alias ? alias + '.' : '';
  return [
    `(${a}status = 'objavljena'
      OR (${a}status IN ('ceka_potvrdu', 'vracena') AND (${a}okacio_id = ? OR ${a}telo_id IN (SELECT value FROM json_each(?))))
      OR (${a}status = 'nacrt' AND ${a}okacio_id = ?))`,
    [ja.id, JSON.stringify(ja.tela), ja.id],
  ];
}

export async function pracenaTela(db: D1Database, ja: PrijavljenKorisnik): Promise<number[]> {
  const r = await db.prepare('SELECT telo_id FROM pracenje WHERE korisnik_id = ? AND prati = 1').bind(ja.id).all<{ telo_id: number }>();
  return [...new Set([...ja.tela, ...(r.results ?? []).map((x) => x.telo_id)])];
}
