import { Hono } from 'hono';
import { sve } from '../db';
import { prijavljen } from '../sesija';
import type { App } from '../tipovi';

export const adresar = new Hono<App>();

interface Clan { id: number | null; telo_id: number; funkcija: string; jedinica: string | null; ime: string; prezime: string; email: string; telefon: string | null }
interface Kontakt extends Omit<Clan, 'id' | 'telo_id'> { odeljak: string; okrug: string | null }

/**
 * Funkcije i kontakti, za sve prijavljene (i admine). Članovi sa nalogom se čitaju iz članstva, pa promena kod admina
 * važi odmah: ko promeni telo, u novom je običan član dok mu se ne upiše funkcija. Istorija članstva ostaje vidljiva
 * samo članovima tog tela. Ugašena tela i ugašeni nalozi se ne prikazuju.
 */
adresar.get('/adresar', prijavljen, async (c) => {
  const db = c.env.DB;
  const [tela, clanovi, kontakti] = await Promise.all([
    sve<{ id: number; naziv: string; oznaka: string }>(db, "SELECT id, naziv, oznaka FROM telo WHERE status = 'aktivno' ORDER BY id"),
    sve<Clan>(db,
      `SELECT f.id, c.telo_id, COALESCE(f.funkcija, 'Члан') AS funkcija, f.jedinica, k.ime, k.prezime, k.email, kt.telefon
       FROM clanstvo c JOIN korisnik k ON k.id = c.korisnik_id
       LEFT JOIN kontakt kt ON kt.korisnik_id = k.id
       LEFT JOIN kontakt f ON f.korisnik_id = k.id AND f.telo_id = c.telo_id
       WHERE c.do IS NULL AND k.aktivan = 1
       UNION ALL
       SELECT id, telo_id, funkcija, jedinica, ime, prezime, email, telefon FROM kontakt WHERE odeljak = 'telo' AND korisnik_id IS NULL`),
    sve<Kontakt>(db, "SELECT odeljak, funkcija, jedinica, okrug, ime, prezime, email, telefon FROM kontakt WHERE odeljak <> 'telo' ORDER BY id"),
  ]);
  // Redosled funkcija je redosled unosa (koordinator, zamenik, ...); novi članovi bez upisane funkcije idu na kraj.
  const redom = (a: Clan, b: Clan) => (a.id ?? Infinity) === (b.id ?? Infinity) ? a.prezime.localeCompare(b.prezime, 'sr') : (a.id ?? Infinity) - (b.id ?? Infinity);
  return c.json({
    tela: tela.map((t) => ({ ...t, clanovi: clanovi.filter((k) => k.telo_id === t.id).sort(redom).map(({ telo_id: _, id: __, ...k }) => k) })),
    kontakti,
  });
});
