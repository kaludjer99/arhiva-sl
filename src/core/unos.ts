// Provera unosa za nov nalog i novo telo. Vraća sređene podatke ili poruku o grešci.
export type Ishod<T> = { podaci: T; greska?: undefined } | { greska: string; podaci?: undefined };

export const tekst = (v: unknown) => (typeof v === 'string' ? v.replace(/\s+/g, ' ').trim() : '');

export const ispravanMejl = (email: string) => email.length <= 120 && /^[^\s@<>"',;]+@[^\s@<>"',;]+\.[^\s@<>"',;.]+$/.test(email);

export interface NovNalog { ime: string; prezime: string; email: string; uloga: 'korisnik' | 'admin'; teloId: number | null }

export function proveriNalog(u: Record<string, unknown>): Ishod<NovNalog> {
  const ime = tekst(u.ime);
  const prezime = tekst(u.prezime);
  const email = tekst(u.email).toLowerCase();
  if (!ime || !prezime) return { greska: 'Upišite ime i prezime.' };
  if (ime.length > 60 || prezime.length > 60) return { greska: 'Ime i prezime mogu imati najviše po 60 znakova.' };
  if (!ispravanMejl(email)) return { greska: 'Neispravna mejl adresa.' };
  if (u.uloga !== 'korisnik' && u.uloga !== 'admin') return { greska: 'Izaberite ulogu.' };
  const teloId = u.telo_id ? Number(u.telo_id) : null;
  if (teloId !== null && !Number.isInteger(teloId)) return { greska: 'Neispravno telo.' };
  if (u.uloga === 'admin' && teloId !== null) return { greska: 'Admin ne može biti član tela.' };
  return { podaci: { ime, prezime, email, uloga: u.uloga, teloId } };
}

export interface NovoTelo { naziv: string; oznaka: string; opis: string }

/** Oznaka ulazi u brojeve dokumenata (OZNAKA-GGGG-NNN), pa sme da ima samo latinična slova bez kvačica i cifre. */
export function proveriTelo(u: Record<string, unknown>): Ishod<NovoTelo> {
  const naziv = tekst(u.naziv);
  const oznaka = tekst(u.oznaka).toUpperCase();
  const opis = tekst(u.opis);
  if (naziv.length < 3 || naziv.length > 120) return { greska: 'Naziv tela mora imati od 3 do 120 znakova.' };
  if (!/^[A-Z][A-Z0-9]{1,7}$/.test(oznaka)) return { greska: 'Oznaka ima od 2 do 8 znakova: latinična slova bez kvačica i cifre, prvo je slovo.' };
  if (opis.length > 500) return { greska: 'Opis može imati najviše 500 znakova.' };
  return { podaci: { naziv, oznaka, opis } };
}
