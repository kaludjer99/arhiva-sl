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

// Praćenje: svoje telo uvek, druga tela po izboru, a programske grupe i pojedinačno.
// Objava koja nije dodeljena nijednoj grupi stiže svakome ko prati bar jednu grupu tog tela.
const nijeDrugaGrupa = (sednica: string, dokument: string) =>
  `NOT EXISTS (SELECT 1 FROM grupa_objava o WHERE (o.sednica_id = ${sednica} OR o.dokument_id = ${dokument}) AND o.grupa_id <> pg.grupa_id)`;

/** Uslov "korisnik prati ovu objavu" nad tabelom sednica ili dokument (ime ili alias). Vraća [sql, parametri]. */
export function uslovPracenja(ja: PrijavljenKorisnik, vrsta: 'sednica' | 'dokument', a: string = vrsta): [string, unknown[]] {
  return [
    `(${a}.telo_id IN (SELECT value FROM json_each(?))
      OR ${a}.telo_id IN (SELECT telo_id FROM pracenje WHERE korisnik_id = ? AND prati = 1)
      OR EXISTS (SELECT 1 FROM pracenje_grupe pg JOIN programska_grupa g ON g.id = pg.grupa_id
                 WHERE pg.korisnik_id = ? AND pg.prati = 1 AND g.telo_id = ${a}.telo_id
                   AND ${vrsta === 'sednica' ? nijeDrugaGrupa(`${a}.id`, 'NULL') : nijeDrugaGrupa(`${a}.sednica_id`, `${a}.id`)}))`,
    [JSON.stringify(ja.tela), ja.id, ja.id],
  ];
}

/** Upit za ID-jeve pratilaca jedne objave (bez članova tela). Argumenti su mesta parametara, npr. '?5'. */
export function pratiociObjave(telo: string, sednica: string, dokument = 'NULL'): string {
  return `SELECT korisnik_id FROM pracenje WHERE telo_id = ${telo} AND prati = 1
    UNION SELECT pg.korisnik_id FROM pracenje_grupe pg JOIN programska_grupa g ON g.id = pg.grupa_id
      WHERE pg.prati = 1 AND g.telo_id = ${telo} AND ${nijeDrugaGrupa(sednica, dokument)}`;
}
