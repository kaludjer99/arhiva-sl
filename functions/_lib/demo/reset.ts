// Demo reset: vraća sve tabele koje posetioci menjaju na stanje posle seed-a (kopije seed_<tabela>).
// Pages nema Cron, pa je noćni reset "lenj": prvi API zahtev posle 02:00 po Beogradu ga pokreće.
// PROTOTIP: postoji samo u demo režimu (DEMO_REZIM = "da"); u produkciji se ništa ne briše.

import { createMiddleware } from 'hono/factory';
import { jedan, sada } from '../db';
import { ponistiKes } from '../katalog';
import { upisiLog } from '../log';
import { nocniPosao } from '../nocni';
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

/**
 * Naredbe koje vraćaju početno stanje, štedljivo prema D1 ograničenjima (besplatan plan: 100.000 upisanih redova dnevno).
 * Ne briše se i ne upisuje sve iznova: briše se samo ono što je posle seed-a dodato, a vraćaju se samo promenjeni redovi
 * (poređenje celih redova sa kopijom seed_<tabela> preko EXCEPT). Ako se ništa nije menjalo, reset ne upisuje ništa.
 * Aktivne sesije posetilaca ostaju (da reset ne odjavi onoga ko je u sistemu), osim sesija naloga koji reset briše:
 * one bi prekršile strani ključ i oborile ceo reset, a ID bi kasnije mogao da dobije neko drugi.
 * dokument_fts se u radu ne menja (kačenje ništa ne čuva), pa se ne dira.
 */
function naredbeReseta(db: D1Database, t: string): D1PreparedStatement[] {
  const n: D1PreparedStatement[] = [db.prepare('PRAGMA defer_foreign_keys = on')];
  for (const tab of TABELE_ZA_RESET) {
    if (tab === 'dokument_fts') continue;
    if (tab === 'log') {
      // Log je samo za dopisivanje: posle seed-a se samo dodaje.
      n.push(db.prepare('DELETE FROM log WHERE id > (SELECT COALESCE(MAX(id), 0) FROM seed_log)'));
      continue;
    }
    // 1. Redovi dodati posle seed-a (za sesije: samo završene, aktivne ostaju).
    if (tab === 'sesija') n.push(db.prepare('DELETE FROM sesija WHERE id NOT IN (SELECT id FROM seed_sesija) AND (ponistena = 1 OR istice <= ? OR korisnik_id NOT IN (SELECT id FROM seed_korisnik))').bind(t));
    else n.push(db.prepare(`DELETE FROM ${tab} WHERE id NOT IN (SELECT id FROM seed_${tab})`));
    // 2. Seed redovi koji su izmenjeni: brišu se i vraćaju iz kopije.
    n.push(db.prepare(`DELETE FROM ${tab} WHERE id IN (SELECT id FROM (SELECT * FROM ${tab} EXCEPT SELECT * FROM seed_${tab}) WHERE id IN (SELECT id FROM seed_${tab}))`));
    n.push(db.prepare(`INSERT INTO ${tab} SELECT * FROM seed_${tab} WHERE id NOT IN (SELECT id FROM ${tab})`));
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
  const r = await db.batch(naredbeReseta(db, t));
  const upisano = r.reduce((z, x) => z + (x.meta.rows_written ?? 0), 0);
  const procitano = r.reduce((z, x) => z + (x.meta.rows_read ?? 0), 0);
  console.log(`demo reset (${razlog}): upisano redova ${upisano}, pročitano ${procitano}`);
  ponistiKes();
  // Nalog koji je pokrenuo reset možda je i sam obrisan (napravljen posle seed-a).
  const postoji = korisnikId !== null && (await jedan(db, 'SELECT id FROM korisnik WHERE id = ?', korisnikId));
  await upisiLog(db, m, { korisnik_id: postoji ? korisnikId : null, akcija: 'demo_reset', podaci: { razlog } });
  await nocniPosao(db);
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
