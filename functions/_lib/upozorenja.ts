// Upozorenja o sumnjivom ponašanju: nastaju na serveru, u istom batch-u sa radnjom koja ih je izazvala.
// Javljaju se svim adminima (zvonce + pošta) i upisuju u log. Nikad ne sadrže naslov dokumenta.
import { uLatinicu } from '../../src/core/pismo';
import { jedan, pre, sada, sve, MINUT, SAT } from './db';
import type { NoviZapis } from './log';
import { DemoPosta, telo as teloMejla, zvonce } from './obavestenja';

export const MAKS_OTVARANJA_SAT = 40;
export const MAKS_NEUSPELIH_PRIJAVA = 5;

export interface PripremljenoUpozorenje { zapisi: NoviZapis[]; naredbe: D1PreparedStatement[] }
const NISTA: PripremljenoUpozorenje = { zapisi: [], naredbe: [] };

interface Osoba { id: number; ime: string; prezime: string }

/** Isto upozorenje za istu osobu se ne ponavlja dok je prethodno nerešeno i mlađe od `razmak`. */
async function pripremi(db: D1Database, vrsta: string, opis: string, k: Osoba, razmak: number): Promise<PripremljenoUpozorenje> {
  const vec = await jedan(db, 'SELECT id FROM upozorenje WHERE vrsta = ? AND korisnik_id = ? AND reseno = 0 AND vreme > ? LIMIT 1', vrsta, k.id, pre(razmak));
  if (vec) return NISTA;
  const admini = await sve<{ id: number; email: string }>(db, `SELECT id, email FROM korisnik WHERE uloga = 'admin' AND aktivan = 1`);
  const posta = new DemoPosta(db);
  const ime = `${k.ime} ${k.prezime}`;
  return {
    zapisi: [{ korisnik_id: null, akcija: 'upozorenje', podaci: { vrsta, korisnik: ime, opis }, pretraga: [ime, 'sistem'] }],
    naredbe: [
      db.prepare('INSERT INTO upozorenje (vrsta, opis, korisnik_id, vreme) VALUES (?, ?, ?, ?)').bind(vrsta, opis, k.id, sada()),
      ...admini.flatMap((a) => [
        zvonce(db, a.id, 'upozorenje', `Упозорење: ${opis}`, '/admin/upozorenja'),
        posta.posalji({
          korisnikId: a.id, adresa: a.email, vrsta: 'upozorenje', naslov: 'Arhiva-SL: upozorenje o sumnjivom ponašanju',
          telo: teloMejla([`Sistem je zabeležio upozorenje: ${uLatinicu(opis)}`, '', 'Detalji su u Arhivi-SL, na strani Upozorenja.']),
        }),
      ]),
    ],
  };
}

/** Poziva se pre upisa novog otvaranja (zato +1). */
export async function proveriOtvaranja(db: D1Database, k: Osoba): Promise<PripremljenoUpozorenje> {
  const r = await jedan<{ n: number }>(db, 'SELECT COUNT(*) AS n FROM pregled WHERE korisnik_id = ? AND vreme > ?', k.id, pre(SAT));
  const n = (r?.n ?? 0) + 1;
  if (n <= MAKS_OTVARANJA_SAT) return NISTA;
  return pripremi(db, 'mnogo_otvaranja', `Корисник је отворио више од ${MAKS_OTVARANJA_SAT} докумената за сат времена.`, k, SAT);
}

/** Prijava iz zemlje iz koje se osoba nije ranije prijavljivala (ako uopšte ima ranijih prijava). */
export async function proveriZemlju(db: D1Database, k: Osoba, zemlja: string | null): Promise<PripremljenoUpozorenje> {
  if (!zemlja) return NISTA;
  const r = await jedan<{ ukupno: number; iste: number | null }>(db,
    `SELECT COUNT(*) AS ukupno, SUM(zemlja = ?) AS iste FROM log WHERE korisnik_id = ? AND akcija = 'prijava'`, zemlja, k.id);
  if (!r?.ukupno || r.iste) return NISTA;
  return pripremi(db, 'nova_zemlja', `Пријава из земље из које се корисник раније није пријављивао (${zemlja}).`, k, SAT);
}

/** Poziva se pre upisa nove neuspešne prijave (zato +1). */
export async function proveriNeuspesnePrijave(db: D1Database, k: Osoba): Promise<PripremljenoUpozorenje> {
  const r = await jedan<{ n: number }>(db, `SELECT COUNT(*) AS n FROM log WHERE korisnik_id = ? AND vreme > ? AND akcija = 'prijava_neuspesna'`, k.id, pre(15 * MINUT));
  if ((r?.n ?? 0) + 1 <= MAKS_NEUSPELIH_PRIJAVA) return NISTA;
  return pripremi(db, 'neuspesne_prijave', `Више од ${MAKS_NEUSPELIH_PRIJAVA} неуспешних пријава за 15 минута.`, k, 15 * MINUT);
}
