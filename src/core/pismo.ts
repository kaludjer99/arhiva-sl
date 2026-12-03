// Pismo: transliteracija ćirilice u latinicu i normalizacija za pretragu.
// Srpska ćirilica u latinicu je jednoznačna (ђ→đ, љ→lj, њ→nj, џ→dž...).

const CIR_LAT: Record<string, string> = {
  а: 'a', б: 'b', в: 'v', г: 'g', д: 'd', ђ: 'đ', е: 'e', ж: 'ž', з: 'z', и: 'i', ј: 'j', к: 'k',
  л: 'l', љ: 'lj', м: 'm', н: 'n', њ: 'nj', о: 'o', п: 'p', р: 'r', с: 's', т: 't', ћ: 'ć', у: 'u',
  ф: 'f', х: 'h', ц: 'c', ч: 'č', џ: 'dž', ш: 'š',
  А: 'A', Б: 'B', В: 'V', Г: 'G', Д: 'D', Ђ: 'Đ', Е: 'E', Ж: 'Ž', З: 'Z', И: 'I', Ј: 'J', К: 'K',
  Л: 'L', Љ: 'Lj', М: 'M', Н: 'N', Њ: 'Nj', О: 'O', П: 'P', Р: 'R', С: 'S', Т: 'T', Ћ: 'Ć', У: 'U',
  Ф: 'F', Х: 'H', Ц: 'C', Ч: 'Č', Џ: 'Dž', Ш: 'Š',
};

/** Ćirilica u latinicu. Velika dvoslovna (Љ, Њ, Џ) u reči pisanoj velikim slovima postaju LJ, NJ, DŽ. */
export function uLatinicu(tekst: string): string {
  let izlaz = '';
  for (let i = 0; i < tekst.length; i++) {
    const z = tekst[i];
    const lat = CIR_LAT[z];
    if (lat === undefined) {
      izlaz += z;
      continue;
    }
    if (lat.length === 2 && z === z.toUpperCase()) {
      const sledeci = tekst[i + 1] ?? '';
      const prethodni = tekst[i - 1] ?? '';
      const veliko = (s: string) => s !== s.toLowerCase() && s === s.toUpperCase();
      if (veliko(sledeci) || (sledeci === '' && veliko(prethodni)) || (!/\p{L}/u.test(sledeci) && veliko(prethodni))) {
        izlaz += lat.toUpperCase();
        continue;
      }
    }
    izlaz += lat;
  }
  return izlaz;
}

const DIJAKRITICI: Record<string, string> = { č: 'c', ć: 'c', š: 's', ž: 'z', đ: 'dj' };

/**
 * Normalizacija za pretragu: mala slova, latinica, bez dijakritika.
 * "Одлука", "odluka" i "ODLUKA" daju isto; "Đorđević" i "Djordjevic" daju isto.
 */
export function normalizuj(tekst: string): string {
  return uLatinicu(tekst)
    .toLowerCase()
    .replace(/[čćšžđ]/g, (z) => DIJAKRITICI[z])
    .normalize('NFD')
    .replace(/\p{M}/gu, '')
    .replace(/\s+/g, ' ')
    .trim();
}
