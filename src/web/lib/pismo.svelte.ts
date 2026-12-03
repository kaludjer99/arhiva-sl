// Pismo interfejsa: svi tekstovi su pisani ćirilicom; latinica se dobija transliteracijom.
// Sadržaj koji su uneli korisnici (naslovi, imena) prikazuje se kako je unet: ne prolazi kroz t().

import { uLatinicu } from '../../core/pismo';

export const podesavanja = $state<{ pismo: 'cir' | 'lat' }>({
  pismo: (typeof localStorage !== 'undefined' && localStorage.getItem('pismo') === 'lat') ? 'lat' : 'cir',
});

/** Tekst interfejsa (napisan ćirilicom) u izabranom pismu. */
export function t(tekst: string): string {
  return podesavanja.pismo === 'lat' ? uLatinicu(tekst) : tekst;
}

export function postaviPismo(p: 'cir' | 'lat') {
  podesavanja.pismo = p;
  try { localStorage.setItem('pismo', p); } catch { /* privatni režim */ }
  document.documentElement.lang = p === 'lat' ? 'sr-Latn' : 'sr-Cyrl';
  document.title = t('Архива-СЛ');
}
