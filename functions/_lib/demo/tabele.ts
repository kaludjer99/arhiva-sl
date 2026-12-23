// Demo reset: tabele koje posetioci menjaju. Posle seed-a se svaka kopira u seed_<tabela>,
// a reset vraća sadržaj iz kopije. Fajlovi (fajl, fajl_deo) se ne menjaju i ne kopiraju.
// Ovo postoji samo u demo režimu i ne prenosi se u produkciju.

export const TABELE_ZA_RESET = [
  'korisnik', 'telo', 'clanstvo', 'kontakt', 'pracenje', 'pracenje_grupe', 'sednica', 'sednica_verzija', 'tacka', 'glasanje', 'glas', 'dokument', 'odluka_veza',
  'verzija', 'cenzura_deo', 'cenzura_promena', 'cenzura_stanje', 'pregled', 'neslaganje', 'obavestenje', 'posta',
  'fid_videno', 'sesija', 'pokusaj_lozinke', 'log', 'upozorenje', 'sidrenje', 'dokument_fts',
] as const;
