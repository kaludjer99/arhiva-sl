// Demo reset: vraća sve tabele koje posetioci menjaju na stanje posle seed-a (kopije seed_<tabela>).
// Pages nema Cron, pa je noćni reset "lenj": prvi API zahtev posle 02:00 po Beogradu ga pokreće.
// PROTOTIP: postoji samo u demo režimu (DEMO_REZIM = "da"); u produkciji se ništa ne briše.

import { createMiddleware } from 'hono/factory';
import { jedan, sada } from '../db';
import { upisiLog } from '../log';
import type { App, MetaZahteva } from '../tipovi';
import { TABELE_ZA_RESET } from './tabele';

/** Poslednji trenutak 02:00 po Beogradu (UTC ISO) pre `sad`. */
export function poslednjaGranicaResetovanja(sad = new Date()): string {
  const delovi = Object.fromEntries(
    new Intl.DateTimeFormat('en-GB', { timeZone: 'Europe/Belgrade', year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', hourCycle: 'h23' })
      .formatToParts(sad).map((p) => [p.type, p.value]),
  );
  // Pomeraj Beograda u odnosu na UTC u ovom trenutku (1 ili 2 sata).
  const lokalno = Date.UTC(+delovi.year, +delovi.month - 1, +delovi.day, +delovi.hour, +delovi.minute);
  const pomeraj = Math.round((lokalno - Math.floor(sad.getTime() / 60_000) * 60_000) / 3600_000);
  let granica = Date.UTC(+delovi.year, +delovi.month - 1, +delovi.day, 2, 0) - pomeraj * 3600_000;
  if (granica > sad.getTime()) granica -= 24 * 3600_000;
  return new Date(granica).toISOString();
}

/** Naredbe koje vraćaju početno stanje. Aktivne sesije posetilaca ostaju (da reset ne odjavi onoga ko je u sistemu). */
function naredbeReseta(db: D1Database, t: string): D1PreparedStatement[] {
  const n: D1PreparedStatement[] = [db.prepare('PRAGMA defer_foreign_keys = on')];
  for (const tab of TABELE_ZA_RESET) {
    if (tab === 'sesija') {
      n.push(db.prepare('DELETE FROM sesija WHERE id IN (SELECT id FROM seed_sesija) OR ponistena = 1 OR istice <= ?').bind(t));
      n.push(db.prepare('INSERT INTO sesija SELECT * FROM seed_sesija'));
    } else if (tab === 'dokument_fts') {
      n.push(db.prepare('DELETE FROM dokument_fts'));
      n.push(db.prepare('INSERT INTO dokument_fts (tekst, dokument_id, verzija_id, stanje) SELECT tekst, dokument_id, verzija_id, stanje FROM seed_dokument_fts'));
    } else {
      n.push(db.prepare(`DELETE FROM ${tab}`));
      n.push(db.prepare(`INSERT INTO ${tab} SELECT * FROM seed_${tab}`));
    }
  }
  return n;
}

/**
 * Izvršava reset ako je `ocekivaniPoslednji` i dalje upisan (sprečava dvostruki reset pri istovremenim zahtevima).
 * Posle vraćanja upisuje zapis "demo_reset" na kraj (vraćenog) lanca loga.
 */
export async function resetuj(db: D1Database, m: MetaZahteva | null, razlog: 'nocni' | 'rucni', korisnikId: number | null): Promise<boolean> {
  const t = sada();
  const stari = await jedan<{ vrednost: string }>(db, "SELECT vrednost FROM demo_stanje WHERE kljuc = 'poslednji_reset'");
  const zauzmi = await db.prepare("UPDATE demo_stanje SET vrednost = ? WHERE kljuc = 'poslednji_reset' AND vrednost = ?").bind(t, stari?.vrednost ?? '').run();
  if (!zauzmi.meta.changes) return false;
  await db.batch(naredbeReseta(db, t));
  // Korisnik koji je resetovao možda više ne postoji u vraćenim podacima samo ako je nov; demo nalozi uvek postoje.
  await upisiLog(db, m, { korisnik_id: korisnikId, akcija: 'demo_reset', podaci: { razlog } });
  sledecaProvera = 0;
  return true;
}

// Keš u izolatu: koliko dugo ne treba ponovo čitati demo_stanje.
let sledecaProvera = 0;

export const lenjiReset = createMiddleware<App>(async (c, next) => {
  if (c.env.DEMO_REZIM === 'da' && Date.now() >= sledecaProvera) {
    const db = c.env.DB;
    const granica = poslednjaGranicaResetovanja();
    const r = await jedan<{ vrednost: string }>(db, "SELECT vrednost FROM demo_stanje WHERE kljuc = 'poslednji_reset'");
    if (r && r.vrednost < granica) await resetuj(db, null, 'nocni', null);
    // Sledeća granica je najviše za 24 sata; proveravamo češće (svakih 10 minuta) zbog više izolata.
    sledecaProvera = Date.now() + 10 * 60_000;
  }
  await next();
});
