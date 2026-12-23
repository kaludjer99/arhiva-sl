// Ko sme šta. Čiste funkcije bez zavisnosti od Cloudflare-a; server ih poziva na svakoj ruti.

export type Uloga = 'korisnik' | 'admin';
export type StatusObjave = 'nacrt' | 'ceka_potvrdu' | 'objavljena' | 'vracena';

export interface Akter {
  id: number;
  uloga: Uloga;
  aktivan: boolean;
  zakljucan: boolean;
  /** ID-jevi tela čiji je trenutno član (samo za korisnike). */
  tela: number[];
}

export interface ObjekatObjave {
  teloId: number;
  status: StatusObjave;
  okacioId: number;
}

export function mozeDaRadi(a: Akter): boolean {
  return a.aktivan && !a.zakljucan;
}

/** Korisnik može biti član najviše jednog tela u isto vreme. Vraća poruku ili null. */
export function proveriNovoClanstvo(aktivnaTelaKorisnika: number[], teloId: number): string | null {
  if (aktivnaTelaKorisnika.includes(teloId)) return 'Korisnik je već član ovog tela.';
  if (aktivnaTelaKorisnika.length > 0) return 'Korisnik je već član drugog tela. Član može biti samo u jednom telu; prvo ga uklonite iz postojećeg.';
  return null;
}

export function jeClan(a: Akter, teloId: number): boolean {
  return a.uloga === 'korisnik' && a.tela.includes(teloId);
}

/**
 * Da li korisnik sme da vidi sadržaj (sednice ili dokumenta).
 * Admin nikad ne vidi sadržaj. Objavljeno vide svi korisnici.
 * Nacrt vidi samo kačilac. "Čeka potvrdu" i "vraćeno" vide kačilac i članovi tela.
 */
export function mozeDaVidiSadrzaj(a: Akter, o: ObjekatObjave): boolean {
  if (!mozeDaRadi(a) || a.uloga !== 'korisnik') return false;
  switch (o.status) {
    case 'objavljena':
      return true;
    case 'nacrt':
      return o.okacioId === a.id;
    case 'ceka_potvrdu':
    case 'vracena':
      return o.okacioId === a.id || jeClan(a, o.teloId);
  }
}

/** Da li admin vidi metapodatke objekta (bez naslova i sadržaja). Nacrte ne vidi niko osim kačioca. */
export function adminVidiMetapodatke(a: Akter, o: ObjekatObjave): boolean {
  return mozeDaRadi(a) && a.uloga === 'admin' && o.status !== 'nacrt';
}

export function mozeDaKaci(a: Akter, teloId: number): boolean {
  return mozeDaRadi(a) && jeClan(a, teloId);
}

export type RazlogOdbijanja =
  | 'nije_korisnik'
  | 'nije_clan'
  | 'sam_sebi'
  | 'nije_na_potvrdi'
  | 'premalo_clanova';

/** Potvrda ili vraćanje objave: drugi član istog tela, ne kačilac. */
export function mozeDaPotvrdi(a: Akter, o: ObjekatObjave, brojClanovaTela: number): RazlogOdbijanja | null {
  if (!mozeDaRadi(a) || a.uloga !== 'korisnik') return 'nije_korisnik';
  if (o.status !== 'ceka_potvrdu') return 'nije_na_potvrdi';
  if (!jeClan(a, o.teloId)) return 'nije_clan';
  if (o.okacioId === a.id) return 'sam_sebi';
  if (brojClanovaTela < 2) return 'premalo_clanova';
  return null;
}

/** Upravljanje nalozima, članstvom i telima: samo admin. */
export function mozeDaUpravlja(a: Akter): boolean {
  return mozeDaRadi(a) && a.uloga === 'admin';
}

/** Spisak članova tela (sa istorijom) vide članovi tog tela i admini. */
export function mozeDaVidiClanove(a: Akter, teloId: number): boolean {
  if (!mozeDaRadi(a)) return false;
  return a.uloga === 'admin' || jeClan(a, teloId);
}

/** Izvorni fajl (docx, jpg) može da preuzme samo kačilac. */
export function mozeIzvorniFajl(a: Akter, okacioId: number): boolean {
  return mozeDaRadi(a) && a.uloga === 'korisnik' && a.id === okacioId;
}

/** Preuzimanje PDF-a sa žigom: samo ako je kačilac to dozvolio (važi i za njega), i samo dok je dokument objavljen i nije povučen. */
export function mozeDaPreuzme(a: Akter, d: { dozvoljeno: boolean; status: StatusObjave; povucen: boolean }): boolean {
  return mozeDaRadi(a) && a.uloga === 'korisnik' && d.dozvoljeno && d.status === 'objavljena' && !d.povucen;
}

/** Povlačenje: samo kačilac, samo objavljen dokument koji već nije povučen. Vraća razlog odbijanja ili null. */
export function mozeDaPovuce(a: Akter, d: { okacioId: number; status: StatusObjave; povucen: boolean }): 'nije_kacilac' | 'nije_objavljen' | 'vec_povucen' | null {
  if (!mozeDaRadi(a) || a.uloga !== 'korisnik' || a.id !== d.okacioId) return 'nije_kacilac';
  if (d.status !== 'objavljena') return 'nije_objavljen';
  return d.povucen ? 'vec_povucen' : null;
}

/** Ispravka unetog zapisa: samo kačilac, samo objavljena sednica. Potvrda drugog člana nije potrebna (odluka vlasnika projekta). */
export function mozeDaIspravi(a: Akter, o: ObjekatObjave): boolean {
  return mozeDaRadi(a) && a.uloga === 'korisnik' && a.id === o.okacioId && o.status === 'objavljena';
}

/** Prijava neslaganja: bilo koji korisnik koji vidi objekat. */
export function mozeDaPrijaviNeslaganje(a: Akter, o: ObjekatObjave): boolean {
  return mozeDaVidiSadrzaj(a, o) && o.status === 'objavljena';
}
