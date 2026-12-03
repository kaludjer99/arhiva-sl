// Zvonce i mejl. Pravilo: nijedno obaveštenje ne sadrži naslov, isečak ni sadržaj dokumenta,
// samo telo, tip, broj i link.

import { sada } from './db';

export interface Poruka {
  korisnikId: number;
  adresa: string;
  naslov: string;
  telo: string;
  vrsta: string;
}

/** Servis za slanje mejlova. U produkciji: SMTP ili API provajdera (docs/PRODUKCIJA.md). */
export interface PosiljalacPoste {
  posalji(p: Poruka): D1PreparedStatement;
}

/** PROTOTIP: "Pošta": mejl se ne šalje, nego čuva i prikazuje u "Moja pošta (demo)". */
export class DemoPosta implements PosiljalacPoste {
  constructor(private db: D1Database) {}
  posalji(p: Poruka): D1PreparedStatement {
    return this.db
      .prepare('INSERT INTO posta (korisnik_id, adresa, naslov, telo, vreme, vrsta) VALUES (?, ?, ?, ?, ?, ?)')
      .bind(p.korisnikId, p.adresa, p.naslov, p.telo, sada(), p.vrsta);
  }
}

export function zvonce(db: D1Database, korisnikId: number, vrsta: string, tekst: string, link: string | null): D1PreparedStatement {
  return db
    .prepare('INSERT INTO obavestenje (korisnik_id, vrsta, tekst, link, vreme) VALUES (?, ?, ?, ?, ?)')
    .bind(korisnikId, vrsta, tekst, link, sada());
}

export const POTPIS_MEJLA = '\n\nOvo je automatska poruka sistema Arhiva-SL. Mejl ne sadrži sadržaj dokumenata.';

export function telo(redovi: string[]): string {
  return redovi.join('\n') + POTPIS_MEJLA;
}
