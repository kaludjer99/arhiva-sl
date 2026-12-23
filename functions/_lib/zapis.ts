// Ručno uneti zapis sednice: čitanje iz tabela i upis ispravljenih vrednosti.
import type { ZapisGlasa, ZapisGlasanja, ZapisSednice, ZapisTacke } from '../../src/core/ispravka';

type RedGlasanja = Omit<ZapisGlasanja, 'poimenicno' | 'ima_odluku' | 'glasovi'> & { tacka_id: number; poimenicno: number; odluka_id: number | null };

export async function procitajZapis(db: D1Database, sid: number): Promise<ZapisSednice> {
  const [s, t, g, gl] = await db.batch([
    db.prepare('SELECT datum, mesto, prisutno_pocetak, predsedavajuci, zapisnicar FROM sednica WHERE id = ?').bind(sid),
    db.prepare(`SELECT id, redni_broj, naziv, COALESCE(opis, '') AS opis, vrsta FROM tacka WHERE sednica_id = ? ORDER BY redni_broj`).bind(sid),
    db.prepare(`SELECT g.id, g.tacka_id, g.redni_broj, g.predmet, g.prisutno, g.za, g.protiv, g.uzdrzani, g.ishod, g.poimenicno, g.odluka_id
                FROM glasanje g JOIN tacka t ON t.id = g.tacka_id WHERE t.sednica_id = ? ORDER BY g.redni_broj`).bind(sid),
    db.prepare(`SELECT x.id, x.glasanje_id, x.glas, COALESCE(k.ime || ' ' || k.prezime, x.ime_gosta, '') AS ime FROM glas x
                JOIN glasanje g ON g.id = x.glasanje_id JOIN tacka t ON t.id = g.tacka_id LEFT JOIN korisnik k ON k.id = x.korisnik_id
                WHERE t.sednica_id = ? ORDER BY x.id`).bind(sid),
  ]);
  const glasovi = gl.results as unknown as (ZapisGlasa & { glasanje_id: number })[];
  const glasanja = g.results as unknown as RedGlasanja[];
  return {
    ...(s.results as unknown as Omit<ZapisSednice, 'tacke'>[])[0],
    tacke: (t.results as unknown as Omit<ZapisTacke, 'glasanja'>[]).map((x) => ({
      ...x,
      glasanja: glasanja.filter((y) => y.tacka_id === x.id).map(({ tacka_id: _, odluka_id, poimenicno, ...y }) => ({
        ...y, poimenicno: !!poimenicno, ima_odluku: odluka_id !== null,
        glasovi: poimenicno ? glasovi.filter((z) => z.glasanje_id === y.id).map((z) => ({ id: z.id, ime: z.ime, glas: z.glas })) : [],
      })),
    })),
  };
}

/** Naredbe samo za redove koji su se promenili. */
export function naredbeIzmene(db: D1Database, sid: number, stari: ZapisSednice, novi: ZapisSednice): D1PreparedStatement[] {
  const n = [db.prepare('UPDATE sednica SET datum = ?, mesto = ?, prisutno_pocetak = ?, predsedavajuci = ?, zapisnicar = ? WHERE id = ?')
    .bind(novi.datum, novi.mesto, novi.prisutno_pocetak, novi.predsedavajuci, novi.zapisnicar, sid)];
  novi.tacke.forEach((t, i) => {
    const st = stari.tacke[i];
    if (t.naziv !== st.naziv || t.opis !== st.opis || t.vrsta !== st.vrsta)
      n.push(db.prepare('UPDATE tacka SET naziv = ?, opis = ?, vrsta = ? WHERE id = ?').bind(t.naziv, t.opis || null, t.vrsta, t.id));
    t.glasanja.forEach((g, j) => {
      const sg = st.glasanja[j];
      if (JSON.stringify(g) === JSON.stringify(sg)) return;
      n.push(db.prepare('UPDATE glasanje SET predmet = ?, prisutno = ?, za = ?, protiv = ?, uzdrzani = ?, ishod = ? WHERE id = ?').bind(g.predmet, g.prisutno, g.za, g.protiv, g.uzdrzani, g.ishod, g.id));
      g.glasovi.forEach((x, k) => { if (x.glas !== sg.glasovi[k].glas) n.push(db.prepare('UPDATE glas SET glas = ? WHERE id = ?').bind(x.glas, x.id)); });
    });
  });
  return n;
}
