import { api } from './api';

export const zvonceStanje = $state({ neprocitano: 0 });

export async function osveziBroj() {
  try { zvonceStanje.neprocitano = (await api.get<{ neprocitano: number }>('/obavestenja/broj')).neprocitano; } catch { /* nije prijavljen */ }
}

/** Ikonica i boja po vrsti obaveštenja. */
export const VRSTA: Record<string, { ikona: string; boja: string }> = {
  objava: { ikona: 'dokument', boja: 'plava' },
  ceka_potvrdu: { ikona: 'sat', boja: 'zuta' },
  potvrdjeno: { ikona: 'stit_provera', boja: 'zelena' },
  vraceno: { ikona: 'nazad', boja: 'crvena' },
  neslaganje: { ikona: 'zastava', boja: 'zuta' },
  ispravka: { ikona: 'olovka', boja: 'zuta' },
  povuceno: { ikona: 'povuceno', boja: 'crvena' },
  promena_roka: { ikona: 'kalendar', boja: 'akcent' },
  cenzura_istekla: { ikona: 'katanac', boja: 'akcent' },
  rok_istice: { ikona: 'sat', boja: 'zuta' },
  clanstvo: { ikona: 'ljudi', boja: 'plava' },
  novi_uredjaj: { ikona: 'upozorenje', boja: 'zuta' },
  zakljucan: { ikona: 'katanac', boja: 'crvena' },
  upozorenje: { ikona: 'upozorenje', boja: 'crvena' },
  nov_admin: { ikona: 'stit', boja: 'zuta' },
  izvor: { ikona: 'izvor', boja: 'crvena' },
};
