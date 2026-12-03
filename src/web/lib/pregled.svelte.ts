// Stanje otvorenog pregleda dokumenta (jedan u isto vreme, preko cele aplikacije).
import { api } from './api';

export interface PodaciPregleda {
  kod: string;
  vreme: string;
  ime: string;
  dokument: { id: number; broj: string | null; naslov: string; tip: string };
  verzija: { broj: number; ukupno: number; broj_strana: number };
  stanje: 'original' | 'original_kacilac' | 'cenzurisano';
  dozvoli_preuzimanje: boolean;
  zahteva_potvrdu: boolean;
  izjasnjenje: string | null;
}

export const pregledStanje = $state<{ podaci: PodaciPregleda | null; zatvaranja: number; greska: string }>({ podaci: null, zatvaranja: 0, greska: '' });

export async function otvoriDokument(id: number) {
  pregledStanje.greska = '';
  try { pregledStanje.podaci = await api.post<PodaciPregleda>(`/dokumenti/${id}/pregled`); }
  catch (g: any) { pregledStanje.greska = g.message; }
}

export async function otvoriPoKodu(kod: string) {
  try { pregledStanje.podaci = await api.get<PodaciPregleda>(`/pregledi/${kod}`); } catch { /* pregled više ne postoji */ }
}

export function zatvoriPregled() {
  pregledStanje.podaci = null;
  pregledStanje.zatvaranja++;
}

/** Pri učitavanju aplikacije: ako postoji pregled koji čeka izjašnjenje, vrati korisnika u njega. */
export async function proveriNeizjasnjene() {
  const r = await api.get<{ pregledi: { kod: string }[] }>('/neizjasnjeni').catch(() => ({ pregledi: [] }));
  if (r.pregledi[0]) await otvoriPoKodu(r.pregledi[0].kod);
}
