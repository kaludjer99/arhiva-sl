// Učitavanje dokumenata sa verzijama i stanjem cenzure, i pretvaranje u odgovore po ulozi.
// Pravilo: korisnički DTO može da sadrži naslov i opis; admin DTO (adminDokument) ih nikad ne sadrži.

import { opisiCenzuru, trenutniRokovi, vidljivaVerzija, type DeoSaRokom, type OpisCenzure, type VidljivaVerzija } from '../../src/core/cenzura';
import { mozeDaVidiSadrzaj, type StatusObjave } from '../../src/core/prava';
import { sada, sve } from './db';
import type { PrijavljenKorisnik } from './tipovi';

export interface RedDokumenta {
  id: number; tip: string; broj: string; naslov: string; opis: string; telo_id: number; sednica_id: number | null;
  status: StatusObjave; status_odluke: string | null; povucen: number; povucen_razlog: string | null; povucen_vreme: string | null;
  dozvoli_preuzimanje: number; zahteva_potvrdu_citanja: number; okacio_id: number; okaceno: string;
  potvrdio_id: number | null; potvrdjeno: string | null;
}

export interface RedVerzije {
  id: number; dokument_id: number; broj: number; razlog: string | null; okaceno: string; okacio_id: number;
  pdf_fajl_id: number; izvorni_fajl_id: number | null; slicica_fajl_id: number | null; broj_strana: number;
  sha256_original: string; sha256_prethodna: string | null; cenzurisana: number;
}

export interface Stanje { id: number; verzija_id: number; otkriveni: number[]; fajl_id: number; slicica_fajl_id: number | null; sha256: string }

export interface UcitanDokument {
  d: RedDokumenta;
  verzije: RedVerzije[];
  poslednja: RedVerzije;
  delovi: DeoSaRokom[];
  promene: { deo_id: number; stari_rok: string; novi_rok: string; vreme: string }[];
  stanja: Stanje[];
  opis: OpisCenzure;
}

const KOLONE_DOK = `id, tip, broj, naslov, opis, telo_id, sednica_id, status, status_odluke, povucen, povucen_razlog, povucen_vreme,
  dozvoli_preuzimanje, zahteva_potvrdu_citanja, okacio_id, okaceno, potvrdio_id, potvrdjeno`;

/** Učitava dokumente po uslovu (SQL nad tabelom dokument) sa verzijama i cenzurom; 5 upita ukupno. */
export async function ucitaj(db: D1Database, uslov: string, ...params: unknown[]): Promise<UcitanDokument[]> {
  const dok = await sve<RedDokumenta>(db, `SELECT ${KOLONE_DOK} FROM dokument WHERE ${uslov}`, ...params);
  if (!dok.length) return [];
  const ids = JSON.stringify(dok.map((d) => d.id));
  const [verzije, delovi, promene, stanja] = await db.batch([
    db.prepare(`SELECT id, dokument_id, broj, razlog, okaceno, okacio_id, pdf_fajl_id, izvorni_fajl_id, slicica_fajl_id, broj_strana,
                sha256_original, sha256_prethodna, cenzurisana FROM verzija WHERE dokument_id IN (SELECT value FROM json_each(?)) ORDER BY broj`).bind(ids),
    db.prepare(`SELECT cd.id, cd.verzija_id, cd.oznaka, cd.pocetni_rok FROM cenzura_deo cd JOIN verzija v ON v.id = cd.verzija_id
                WHERE v.dokument_id IN (SELECT value FROM json_each(?))`).bind(ids),
    db.prepare(`SELECT cp.deo_id, cp.stari_rok, cp.novi_rok, cp.vreme FROM cenzura_promena cp JOIN cenzura_deo cd ON cd.id = cp.deo_id
                JOIN verzija v ON v.id = cd.verzija_id WHERE v.dokument_id IN (SELECT value FROM json_each(?)) ORDER BY cp.vreme`).bind(ids),
    db.prepare(`SELECT cs.id, cs.verzija_id, cs.otkriveni_delovi, cs.fajl_id, cs.slicica_fajl_id, cs.sha256 FROM cenzura_stanje cs
                JOIN verzija v ON v.id = cs.verzija_id WHERE v.dokument_id IN (SELECT value FROM json_each(?))`).bind(ids),
  ]);
  const t = sada();
  const V = verzije.results as unknown as RedVerzije[];
  const D = delovi.results as unknown as { id: number; verzija_id: number; oznaka: string; pocetni_rok: string }[];
  const P = promene.results as unknown as UcitanDokument['promene'];
  const S = (stanja.results as unknown as (Omit<Stanje, 'otkriveni'> & { otkriveni_delovi: string })[]).map((s) => ({ ...s, otkriveni: JSON.parse(s.otkriveni_delovi) as number[] }));
  return dok.map((d) => {
    const vz = V.filter((v) => v.dokument_id === d.id);
    const poslednja = vz[vz.length - 1];
    const svojiDelovi = D.filter((x) => x.verzija_id === poslednja.id);
    const svojePromene = P.filter((p) => svojiDelovi.some((x) => x.id === p.deo_id));
    const sd = trenutniRokovi(
      svojiDelovi.map((x) => ({ id: x.id, oznaka: x.oznaka, pocetniRok: x.pocetni_rok })),
      svojePromene.map((p) => ({ deoId: p.deo_id, stariRok: p.stari_rok, noviRok: p.novi_rok, vreme: p.vreme })),
    );
    return { d, verzije: vz, poslednja, delovi: sd, promene: svojePromene, stanja: S.filter((s) => s.verzija_id === poslednja.id), opis: opisiCenzuru(sd, t) };
  });
}

export function akterObjekta(u: UcitanDokument) {
  return { teloId: u.d.telo_id, status: u.d.status, okacioId: u.d.okacio_id };
}

export function mozeKorisnik(ja: PrijavljenKorisnik, u: UcitanDokument) {
  return mozeDaVidiSadrzaj(ja, akterObjekta(u));
}

/** Šta korisnik vidi od poslednje verzije (u trenutku zahteva). */
export function vidljivo(u: UcitanDokument, korisnikId: number, verzija: RedVerzije = u.poslednja): VidljivaVerzija {
  const istaVerzija = verzija.id === u.poslednja.id;
  if (!verzija.cenzurisana) return { vrsta: 'original', razlog: 'bez_cenzure' };
  // Starija cenzurisana verzija: njeni rokovi se ovde ne učitavaju, pa original dobija samo kačilac (u demo podacima ih nema).
  if (!istaVerzija) return korisnikId === u.d.okacio_id ? { vrsta: 'original', razlog: 'kacilac' } : { vrsta: 'stanje', stanjeId: -1 };
  return vidljivaVerzija(u.delovi, u.stanja.map((s) => ({ id: s.id, otkriveniDelovi: s.otkriveni })), sada(), korisnikId === u.d.okacio_id);
}

/** Javno stanje (za sličice i pretragu): kao da pita neko ko nije kačilac. */
export function javno(u: UcitanDokument): VidljivaVerzija {
  return vidljivo(u, -1);
}

export function kljucStanja(v: VidljivaVerzija): string {
  return v.vrsta === 'original' ? 'original' : String(v.stanjeId);
}

export type Imena = Map<number, string>;
// D1 štednja: imena i tela se retko menjaju, a traže ih skoro sve strane, pa se drže u memoriji izolata 60 s.
const KES_MS = 60_000;
let imenaKes: { vreme: number; m: Imena } | null = null;
let telaKes: { vreme: number; m: Map<number, Telo> } | null = null;
/** Posle novog naloga, promene tela ili reseta. Drugi izolati vide promenu najkasnije za 60 s. */
export function ponistiKes() { imenaKes = null; telaKes = null; }

export async function imena(db: D1Database): Promise<Imena> {
  if (imenaKes && Date.now() - imenaKes.vreme < KES_MS) return imenaKes.m;
  const r = await sve<{ id: number; ime: string; prezime: string }>(db, 'SELECT id, ime, prezime FROM korisnik');
  imenaKes = { vreme: Date.now(), m: new Map(r.map((k) => [k.id, `${k.ime} ${k.prezime}`])) };
  return imenaKes.m;
}

export interface Telo { id: number; naziv: string; oznaka: string; status: string }
export async function tela(db: D1Database): Promise<Map<number, Telo>> {
  if (telaKes && Date.now() - telaKes.vreme < KES_MS) return telaKes.m;
  const r = await sve<Telo>(db, 'SELECT id, naziv, oznaka, status FROM telo');
  telaKes = { vreme: Date.now(), m: new Map(r.map((t) => [t.id, t])) };
  return telaKes.m;
}

function osoba(im: Imena, id: number | null) {
  return id ? { id, ime: im.get(id) ?? 'nepoznat' } : null;
}

/** Korisnički prikaz dokumenta (sme da sadrži naslov). */
export function korisnickiDokument(u: UcitanDokument, ja: PrijavljenKorisnik, im: Imena, tl: Map<number, Telo>) {
  const v = vidljivo(u, ja.id);
  const jeKacilac = ja.id === u.d.okacio_id;
  return {
    id: u.d.id,
    broj: u.d.broj.startsWith('PRIVREMENI') ? null : u.d.broj,
    tip: u.d.tip,
    naslov: u.d.naslov,
    opis: u.d.opis,
    telo: tl.get(u.d.telo_id),
    sednica_id: u.d.sednica_id,
    status: u.d.status,
    status_odluke: u.d.status_odluke,
    povucen: !!u.d.povucen,
    povucen_razlog: u.d.povucen_razlog,
    povucen_vreme: u.d.povucen_vreme,
    dozvoli_preuzimanje: !!u.d.dozvoli_preuzimanje,
    zahteva_potvrdu_citanja: !!u.d.zahteva_potvrdu_citanja,
    okacio: osoba(im, u.d.okacio_id),
    okaceno: u.d.okaceno,
    potvrdio: osoba(im, u.d.potvrdio_id),
    potvrdjeno: u.d.potvrdjeno,
    verzija: { broj: u.poslednja.broj, ukupno: u.verzije.length, okaceno: u.poslednja.okaceno, razlog: u.poslednja.razlog, broj_strana: u.poslednja.broj_strana },
    ima_izvorni: !!u.poslednja.izvorni_fajl_id,
    cenzura: u.opis.cenzurisana
      ? {
          ...u.opis,
          vidim: v.vrsta === 'original' ? (v.razlog === 'kacilac' && u.opis.otkriveno !== 'potpuno' ? 'original_kacilac' : 'original') : 'cenzurisano',
          // Rokove po delovima vidi samo kačilac; ostali vide samo "do kada".
          delovi: jeKacilac ? u.delovi.map((d) => ({ id: d.id, oznaka: d.oznaka, rok: d.rok, broj_promena: d.brojPromena })) : undefined,
          produzen: u.promene.filter((p) => p.novi_rok > p.stari_rok).length,
          skracen: u.promene.filter((p) => p.novi_rok < p.stari_rok).length,
        }
      : null,
    ja_sam_kacilac: jeKacilac,
  };
}

/** Admin prikaz: bez naslova, opisa, teksta, sličice i fajla. */
export function adminDokument(u: UcitanDokument, im: Imena, tl: Map<number, Telo>) {
  return {
    id: u.d.id,
    broj: u.d.broj.startsWith('PRIVREMENI') ? null : u.d.broj,
    tip: u.d.tip,
    telo: tl.get(u.d.telo_id),
    sednica_id: u.d.sednica_id,
    status: u.d.status,
    status_odluke: u.d.status_odluke,
    povucen: !!u.d.povucen,
    okacio: osoba(im, u.d.okacio_id),
    okaceno: u.d.okaceno,
    potvrdio: osoba(im, u.d.potvrdio_id),
    potvrdjeno: u.d.potvrdjeno,
    verzija: u.poslednja.broj,
    cenzurisan: u.opis.cenzurisana,
    cenzurisano_do: u.opis.cenzurisanoDo,
  };
}

/** Sastavlja fajl iz delova. D1 vraća BLOB kao niz brojeva ili ArrayBuffer, zavisno od okruženja. */
export async function procitajFajl(db: D1Database, fajlId: number): Promise<{ bajtovi: Uint8Array; mime: string; ime: string; sha256: string } | null> {
  const [meta, delovi] = await db.batch([
    db.prepare('SELECT mime, ime, sha256 FROM fajl WHERE id = ?').bind(fajlId),
    db.prepare('SELECT sadrzaj FROM fajl_deo WHERE fajl_id = ? ORDER BY redni').bind(fajlId),
  ]);
  const m = (meta.results as { mime: string; ime: string; sha256: string }[])[0];
  if (!m) return null;
  const komadi = (delovi.results as { sadrzaj: ArrayBuffer | number[] }[]).map((d) => (Array.isArray(d.sadrzaj) ? Uint8Array.from(d.sadrzaj) : new Uint8Array(d.sadrzaj)));
  const ukupno = komadi.reduce((s, k) => s + k.length, 0);
  const b = new Uint8Array(ukupno);
  let o = 0;
  for (const k of komadi) { b.set(k, o); o += k.length; }
  return { bajtovi: b, mime: m.mime, ime: m.ime, sha256: m.sha256 };
}

export function odgovorFajla(f: { bajtovi: Uint8Array; mime: string }, ime?: string): Response {
  const h = new Headers({
    'Content-Type': f.mime,
    'Cache-Control': 'no-store',
    'X-Content-Type-Options': 'nosniff',
    'Content-Security-Policy': "default-src 'none'; frame-ancestors 'none'",
  });
  if (ime) h.set('Content-Disposition', `attachment; filename="${ime}"`);
  return new Response(f.bajtovi as unknown as BodyInit, { headers: h });
}
