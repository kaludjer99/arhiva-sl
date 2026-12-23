// Pravila adresara: šta kontakt mora da ima i kome odeljku šta pripada. Isto koriste server i forma.
import type { Ishod } from './unos';
import { ispravanMejl, tekst } from './unos';

export const ODELJCI = ['telo', 'okrug', 'opstina', 'programska_grupa', 'tim', 'centar'] as const;
export type Odeljak = (typeof ODELJCI)[number];

/** Tela čiji se članovi ne navode: iz programskih grupa su u adresaru samo sekretari. */
export const TELA_VAN_ADRESARA = ['PG'];

export const NAZIVI_OKRUGA = [
  'Београд', 'Борски', 'Браничевски', 'Зајечарски', 'Западнобачки', 'Златиборски', 'Јабланички', 'Јужнобанатски', 'Јужнобачки', 'Колубарски',
  'Мачвански', 'Моравички', 'Нишавски', 'Пиротски', 'Подунавски', 'Поморавски', 'Пчињски', 'Расински', 'Рашки', 'Севернобанатски', 'Севернобачки',
  'Средњобанатски', 'Сремски', 'Топлички', 'Шумадијски',
];

export interface Funkcija { funkcija: string; jedinica: string | null; telefon: string }
export interface NovKontakt extends Funkcija { odeljak: Odeljak; teloId: number | null; okrug: string | null; ime: string; prezime: string; email: string }

/** Ono što admin upisuje i članu sa nalogom (ime i mejl su iz naloga). */
export function proveriFunkciju(u: Record<string, unknown>): Ishod<Funkcija> {
  const funkcija = tekst(u.funkcija);
  const jedinica = tekst(u.jedinica) || null;
  const telefon = tekst(u.telefon);
  if (funkcija.length < 2 || funkcija.length > 120) return { greska: 'Funkcija mora imati od 2 do 120 znakova.' };
  if (jedinica && jedinica.length > 120) return { greska: 'Naziv može imati najviše 120 znakova.' };
  const cifara = telefon.replace(/\D/g, '').length;
  if (!/^\+?[\d\s/()-]+$/.test(telefon) || cifara < 6 || cifara > 15) return { greska: 'Neispravan broj telefona.' };
  return { podaci: { funkcija, jedinica, telefon } };
}

export function proveriKontakt(u: Record<string, unknown>): Ishod<NovKontakt> {
  const odeljak = u.odeljak as Odeljak;
  if (!ODELJCI.includes(odeljak)) return { greska: 'Izaberite deo adresara.' };
  const ime = tekst(u.ime);
  const prezime = tekst(u.prezime);
  const email = tekst(u.email).toLowerCase();
  if (!ime || !prezime) return { greska: 'Upišite ime i prezime.' };
  if (ime.length > 60 || prezime.length > 60) return { greska: 'Ime i prezime mogu imati najviše po 60 znakova.' };
  if (!ispravanMejl(email)) return { greska: 'Neispravna mejl adresa.' };
  const f = proveriFunkciju(u);
  if (!f.podaci) return { greska: f.greska };
  const teloId = odeljak === 'telo' ? Number(u.telo_id) : null;
  if (teloId !== null && !(Number.isInteger(teloId) && teloId > 0)) return { greska: 'Izaberite telo.' };
  const okrug = odeljak === 'okrug' || odeljak === 'opstina' ? tekst(u.okrug) : null;
  if (okrug !== null && !NAZIVI_OKRUGA.includes(okrug)) return { greska: 'Izaberite okrug.' };
  if (['opstina', 'programska_grupa', 'tim'].includes(odeljak) && !f.podaci.jedinica) {
    return { greska: odeljak === 'opstina' ? 'Upišite opštinu ili grad.' : 'Upišite naziv grupe ili tima.' };
  }
  const jedinica = odeljak === 'okrug' || odeljak === 'centar' ? null : f.podaci.jedinica;
  return { podaci: { ...f.podaci, jedinica, odeljak, teloId, okrug, ime, prezime, email } };
}
