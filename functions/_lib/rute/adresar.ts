import { Hono } from 'hono';
import { proveriFunkciju, proveriKontakt, TELA_VAN_ADRESARA } from '../../../src/core/adresar';
import { jedan, mesta, meta, sada, sve } from '../db';
import { upisiLog } from '../log';
import { prijavljen, samoAdmin } from '../sesija';
import { Greska, type App } from '../tipovi';

export const adresar = new Hono<App>();

interface Clan {
  id: number | null; korisnik_id: number | null; telo_id: number; funkcija: string; jedinica: string | null;
  ime: string; prezime: string; email: string; telefon: string | null;
}
interface Kontakt extends Omit<Clan, 'telo_id'> { odeljak: string; okrug: string | null }

/**
 * Funkcije i kontakti, za sve prijavljene (i admine). Članovi sa nalogom se čitaju iz članstva, pa promena kod admina
 * važi odmah: ko promeni telo, u novom je običan član dok mu se ne upiše funkcija. Istorija članstva ostaje vidljiva
 * samo članovima tog tela. Ne prikazuju se ugašena tela, ugašeni nalozi ni članovi programske grupe.
 */
adresar.get('/adresar', prijavljen, async (c) => {
  const db = c.env.DB;
  const [tela, clanovi, kontakti] = await Promise.all([
    sve<{ id: number; naziv: string; oznaka: string }>(db, `SELECT id, naziv, oznaka FROM telo WHERE status = 'aktivno' AND oznaka NOT IN (${mesta(TELA_VAN_ADRESARA.length)}) ORDER BY id`, ...TELA_VAN_ADRESARA),
    sve<Clan>(db,
      `SELECT f.id, k.id AS korisnik_id, c.telo_id, COALESCE(f.funkcija, 'Члан') AS funkcija, f.jedinica, k.ime, k.prezime, k.email, kt.telefon
       FROM clanstvo c JOIN korisnik k ON k.id = c.korisnik_id
       LEFT JOIN kontakt kt ON kt.korisnik_id = k.id
       LEFT JOIN kontakt f ON f.korisnik_id = k.id AND f.telo_id = c.telo_id
       WHERE c.do IS NULL AND k.aktivan = 1
       UNION ALL
       SELECT id, NULL, telo_id, funkcija, jedinica, ime, prezime, email, telefon FROM kontakt WHERE odeljak = 'telo' AND korisnik_id IS NULL AND uklonjen IS NULL`),
    sve<Kontakt>(db, "SELECT id, NULL AS korisnik_id, odeljak, funkcija, jedinica, okrug, ime, prezime, email, telefon FROM kontakt WHERE odeljak <> 'telo' AND uklonjen IS NULL ORDER BY id"),
  ]);
  // Redosled funkcija je redosled unosa (koordinator, zamenik, ...); novi članovi bez upisane funkcije idu na kraj.
  const redom = (a: Clan, b: Clan) => (a.id ?? Infinity) === (b.id ?? Infinity) ? a.prezime.localeCompare(b.prezime, 'sr') : (a.id ?? Infinity) - (b.id ?? Infinity);
  return c.json({
    tela: tela.map((t) => ({ ...t, clanovi: clanovi.filter((k) => k.telo_id === t.id).sort(redom).map(({ telo_id: _, ...k }) => k) })),
    kontakti,
  });
});

// Uređivanje: samo admin. U log ide koji kontakt i koja polja, bez upisanog teksta (ime, mejl, telefon, funkcija).
adresar.use('/admin/adresar', prijavljen, samoAdmin);
adresar.use('/admin/adresar/*', prijavljen, samoAdmin);

interface Upisan { id: number; odeljak: string; telo_id: number | null; korisnik_id: number | null; uklonjen: string | null; [polje: string]: unknown }

/** Kontakt bez naloga. Ljude sa nalogom menjaju nalog i članstvo, a ovde samo funkcija i telefon. */
async function bezNaloga(db: D1Database, id: string, uklonjen = false): Promise<Upisan> {
  const k = await jedan<Upisan>(db, 'SELECT * FROM kontakt WHERE id = ? AND korisnik_id IS NULL', Number(id));
  if (!k || !!k.uklonjen !== uklonjen) throw new Greska(404, 'Kontakt ne postoji. Osvežite stranu.');
  return k;
}

async function proveriTeloAdresara(db: D1Database, id: number | null) {
  if (id === null) return;
  const t = await jedan<{ oznaka: string }>(db, "SELECT oznaka FROM telo WHERE id = ? AND status = 'aktivno'", id);
  if (!t || TELA_VAN_ADRESARA.includes(t.oznaka)) throw new Greska(400, 'Telo nije u adresaru.');
}

adresar.post('/admin/adresar', async (c) => {
  const db = c.env.DB;
  const { podaci: n, greska } = proveriKontakt(await c.req.json<Record<string, unknown>>());
  if (!n) throw new Greska(400, greska);
  await proveriTeloAdresara(db, n.teloId);
  const id = (await jedan<{ n: number }>(db, 'SELECT COALESCE(MAX(id), 0) + 1 AS n FROM kontakt'))!.n;
  await upisiLog(db, meta(c), { korisnik_id: c.get('ja').id, akcija: 'kontakt_dodat', telo_id: n.teloId, podaci: { kontakt: id, odeljak: n.odeljak } }, [
    db.prepare('INSERT INTO kontakt (id, odeljak, telo_id, funkcija, jedinica, okrug, ime, prezime, email, telefon) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)')
      .bind(id, n.odeljak, n.teloId, n.funkcija, n.jedinica, n.okrug, n.ime, n.prezime, n.email, n.telefon),
  ]);
  return c.json({ ok: true, id });
});

/** Član sa nalogom: funkcija, jedinica i telefon u telu u kome je sada. */
adresar.post('/admin/adresar/clan/:id', async (c) => {
  const db = c.env.DB;
  const { podaci: n, greska } = proveriFunkciju(await c.req.json<Record<string, unknown>>());
  if (!n) throw new Greska(400, greska);
  const k = await jedan<{ id: number; telo_id: number }>(db, 'SELECT k.id, c.telo_id FROM korisnik k JOIN clanstvo c ON c.korisnik_id = k.id AND c.do IS NULL WHERE k.id = ? AND k.aktivan = 1', Number(c.req.param('id')));
  if (!k) throw new Greska(404, 'Osoba više nije član tela. Osvežite stranu.');
  await proveriTeloAdresara(db, k.telo_id);
  const staro = await jedan<Upisan>(db, 'SELECT * FROM kontakt WHERE korisnik_id = ?', k.id);
  const polja = (['funkcija', 'jedinica', 'telefon'] as const).filter((p) => staro?.[p] !== n[p]);
  if (staro?.telo_id === k.telo_id && !polja.length) return c.json({ ok: true });
  await upisiLog(db, meta(c), { korisnik_id: c.get('ja').id, akcija: 'kontakt_izmenjen', telo_id: k.telo_id, podaci: { clan: k.id, polja: polja.join(', ') } }, [
    staro
      ? db.prepare('UPDATE kontakt SET telo_id = ?, funkcija = ?, jedinica = ?, telefon = ? WHERE id = ?').bind(k.telo_id, n.funkcija, n.jedinica, n.telefon, staro.id)
      : db.prepare("INSERT INTO kontakt (odeljak, telo_id, korisnik_id, funkcija, jedinica, telefon) VALUES ('telo', ?, ?, ?, ?, ?)").bind(k.telo_id, k.id, n.funkcija, n.jedinica, n.telefon),
  ]);
  return c.json({ ok: true });
});

adresar.post('/admin/adresar/:id/ukloni', async (c) => {
  const db = c.env.DB;
  const k = await bezNaloga(db, c.req.param('id'));
  await upisiLog(db, meta(c), { korisnik_id: c.get('ja').id, akcija: 'kontakt_uklonjen', telo_id: k.telo_id, podaci: { kontakt: k.id, odeljak: k.odeljak } }, [
    db.prepare('UPDATE kontakt SET uklonjen = ? WHERE id = ?').bind(sada(), k.id),
  ]);
  return c.json({ ok: true });
});

adresar.post('/admin/adresar/:id/vrati', async (c) => {
  const db = c.env.DB;
  const k = await bezNaloga(db, c.req.param('id'), true);
  await upisiLog(db, meta(c), { korisnik_id: c.get('ja').id, akcija: 'kontakt_vracen', telo_id: k.telo_id, podaci: { kontakt: k.id, odeljak: k.odeljak } }, [
    db.prepare('UPDATE kontakt SET uklonjen = NULL WHERE id = ?').bind(k.id),
  ]);
  return c.json({ ok: true });
});

/** Izmena kontakta bez naloga. Odeljak, telo i okrug ostaju isti: ko promeni mesto, unosi se tamo, a ovde uklanja. */
adresar.post('/admin/adresar/:id', async (c) => {
  const db = c.env.DB;
  const k = await bezNaloga(db, c.req.param('id'));
  const { podaci: n, greska } = proveriKontakt({ ...(await c.req.json<Record<string, unknown>>()), odeljak: k.odeljak, telo_id: k.telo_id, okrug: k.okrug });
  if (!n) throw new Greska(400, greska);
  const polja = (['funkcija', 'jedinica', 'ime', 'prezime', 'email', 'telefon'] as const).filter((p) => k[p] !== n[p]);
  if (!polja.length) return c.json({ ok: true });
  await upisiLog(db, meta(c), { korisnik_id: c.get('ja').id, akcija: 'kontakt_izmenjen', telo_id: k.telo_id, podaci: { kontakt: k.id, odeljak: k.odeljak, polja: polja.join(', ') } }, [
    db.prepare('UPDATE kontakt SET funkcija = ?, jedinica = ?, ime = ?, prezime = ?, email = ?, telefon = ? WHERE id = ?').bind(n.funkcija, n.jedinica, n.ime, n.prezime, n.email, n.telefon, k.id),
  ]);
  return c.json({ ok: true });
});
