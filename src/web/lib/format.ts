export { datum, datumVreme } from '../../core/pomocno';

export const TIP: Record<string, string> = {
  zapisnik: 'Записник',
  odluka: 'Одлука',
  prilog: 'Прилог',
  saopstenje: 'Саопштење',
};

export const STATUS_ODLUKE: Record<string, string> = {
  vazeca: 'Важећа',
  izmenjena: 'Измењена',
  van_snage: 'Ван снаге',
};

export const STATUS_OBJAVE: Record<string, string> = {
  nacrt: 'Нацрт',
  ceka_potvrdu: 'Чека потврду',
  objavljena: 'Објављено',
  vracena: 'Враћено на дораду',
};

export const VRSTA_TACKE: Record<string, string> = {
  informativna: 'информативна',
  diskusija: 'дискусија',
  odlucivanje: 'одлучивање',
};

export const GLAS: Record<string, string> = {
  za: 'за',
  protiv: 'против',
  uzdrzan: 'уздржан/а',
  nije_glasao: 'није гласао/ла',
};

/** "1 гласање", "2 гласања", "5 гласања" */
export function mnozina(n: number, jedan: string, dva: string, pet: string): string {
  const m10 = n % 10;
  const m100 = n % 100;
  if (m10 === 1 && m100 !== 11) return `${n} ${jedan}`;
  if (m10 >= 2 && m10 <= 4 && (m100 < 12 || m100 > 14)) return `${n} ${dva}`;
  return `${n} ${pet}`;
}

/** Danas u formatu YYYY-MM-DD (za <input type=date>). */
export function danasIso(): string {
  return new Date().toISOString().slice(0, 10);
}
