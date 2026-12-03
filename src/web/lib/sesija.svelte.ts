import { api, postaviCsrf } from './api';
import { postaviPismo } from './pismo.svelte';

export interface Ja {
  korisnik: {
    id: number; ime: string; prezime: string; email: string;
    uloga: 'korisnik' | 'admin'; pismo: 'cir' | 'lat'; dnevni_sazetak: 'neodluceno' | 'da' | 'ne';
  };
  tela: { id: number; naziv: string; oznaka: string }[];
  csrf: string;
}

export const sesija = $state<{ ja: Ja | null; ucitano: boolean; prolaz: boolean }>({ ja: null, ucitano: false, prolaz: false });

export async function ucitajSesiju() {
  const s = await api.get<{ prolaz: boolean }>('/demo/status');
  sesija.prolaz = s.prolaz;
  if (s.prolaz) {
    try {
      const ja = await api.get<Ja>('/ja');
      sesija.ja = ja;
      postaviCsrf(ja.csrf);
      postaviPismo(ja.korisnik.pismo);
    } catch {
      sesija.ja = null;
    }
  }
  sesija.ucitano = true;
}

export function jeAdmin() {
  return sesija.ja?.korisnik.uloga === 'admin';
}
