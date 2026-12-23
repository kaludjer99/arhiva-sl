-- Arhiva-SL: šema baze (prototip, D1/SQLite).
-- Pisano kao standardni SQL koliko je moguće (prelazak na PostgreSQL, vidi docs/PRODUKCIJA.md).
-- SQLite-specifično: INTEGER PRIMARY KEY kao autoinkrement, BLOB za fajlove (PROTOTIP: u produkciji S3 sa Object Lock),
-- FTS5 u db/sqlite_fts.sql. Vremena su ISO 8601 u UTC (tekst).
-- Pravilo: ništa se ne briše. Jedini izuzetak je demo reset (functions/_lib/demo/).

CREATE TABLE korisnik (
  id INTEGER PRIMARY KEY,
  uloga TEXT NOT NULL CHECK (uloga IN ('korisnik', 'admin')),
  ime TEXT NOT NULL,
  prezime TEXT NOT NULL,
  email TEXT NOT NULL UNIQUE,
  aktivan INTEGER NOT NULL DEFAULT 1,
  zakljucan INTEGER NOT NULL DEFAULT 0,
  zakljucan_vreme TEXT,
  zakljucao_id INTEGER,
  kreiran TEXT NOT NULL,
  deaktiviran TEXT,
  pismo TEXT NOT NULL DEFAULT 'cir' CHECK (pismo IN ('cir', 'lat')),
  dnevni_sazetak TEXT NOT NULL DEFAULT 'neodluceno' CHECK (dnevni_sazetak IN ('neodluceno', 'da', 'ne')),
  -- PROTOTIP: pravi tok prijave (pozivnica, lozinka, 2FA) nije deo prototipa; mesto za njega postoji.
  lozinka_hash TEXT,
  totp_tajna TEXT,
  demo_opis TEXT,
  demo_redosled INTEGER
);

CREATE TABLE telo (
  id INTEGER PRIMARY KEY,
  naziv TEXT NOT NULL,
  oznaka TEXT NOT NULL UNIQUE,
  opis TEXT NOT NULL DEFAULT '',
  osnovano TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'aktivno' CHECK (status IN ('aktivno', 'ugaseno'))
);

-- Istorija članstva: od kada do kada. Uklanjanje = upis datuma "do", nikad brisanje reda.
CREATE TABLE clanstvo (
  id INTEGER PRIMARY KEY,
  telo_id INTEGER NOT NULL REFERENCES telo(id),
  korisnik_id INTEGER NOT NULL REFERENCES korisnik(id),
  od TEXT NOT NULL,
  do TEXT,
  dodao_id INTEGER REFERENCES korisnik(id),
  uklonio_id INTEGER REFERENCES korisnik(id)
);
CREATE INDEX clanstvo_korisnik ON clanstvo(korisnik_id);
CREATE INDEX clanstvo_telo ON clanstvo(telo_id);
-- Korisnik je u najviše jednom telu u isto vreme (istorija ranijih članstava ostaje).
CREATE UNIQUE INDEX clanstvo_jedno_telo ON clanstvo(korisnik_id) WHERE do IS NULL;

-- Adresar: ko obavlja koju funkciju i kako se do njega dolazi.
-- odeljak 'telo' sa korisnik_id: član sa nalogom; ime, mejl i članstvo se čitaju iz korisnik i clanstvo, a funkcija važi samo u telu telo_id.
-- Svi ostali redovi su ljudi bez naloga, pa nose ime i mejl. jedinica: opština, programska grupa, tim, plenum ili univerzitet. Uređuje samo admin. Red se ne briše: uklonjen dobija vreme uklanjanja i više se ne prikazuje.
CREATE TABLE kontakt (
  id INTEGER PRIMARY KEY,
  odeljak TEXT NOT NULL CHECK (odeljak IN ('telo', 'okrug', 'opstina', 'programska_grupa', 'tim', 'centar')),
  telo_id INTEGER REFERENCES telo(id),
  korisnik_id INTEGER UNIQUE REFERENCES korisnik(id),
  funkcija TEXT NOT NULL,
  jedinica TEXT,
  okrug TEXT,
  ime TEXT,
  prezime TEXT,
  email TEXT,
  telefon TEXT NOT NULL,
  uklonjen TEXT,
  CHECK ((odeljak = 'telo') = (telo_id IS NOT NULL)),
  CHECK (korisnik_id IS NULL OR (odeljak = 'telo' AND uklonjen IS NULL)),
  CHECK (korisnik_id IS NOT NULL OR (ime IS NOT NULL AND prezime IS NOT NULL AND email IS NOT NULL))
);

-- Praćenje tela koja korisnik nije član (svoje telo se prati uvek, ne upisuje se ovde).
CREATE TABLE pracenje (
  id INTEGER PRIMARY KEY,
  korisnik_id INTEGER NOT NULL REFERENCES korisnik(id),
  telo_id INTEGER NOT NULL REFERENCES telo(id),
  prati INTEGER NOT NULL,
  vreme TEXT NOT NULL,
  UNIQUE (korisnik_id, telo_id)
);

-- Programske grupe unutar tela Programska grupa: prate se pojedinačno.
CREATE TABLE programska_grupa (
  id INTEGER PRIMARY KEY,
  telo_id INTEGER NOT NULL REFERENCES telo(id),
  naziv TEXT NOT NULL UNIQUE
);
-- Red u pracenje za celo telo znači "sve grupe"; ovde su izabrane kada korisnik ne prati sve.
CREATE TABLE pracenje_grupe (
  id INTEGER PRIMARY KEY,
  korisnik_id INTEGER NOT NULL REFERENCES korisnik(id),
  grupa_id INTEGER NOT NULL REFERENCES programska_grupa(id),
  prati INTEGER NOT NULL,
  vreme TEXT NOT NULL,
  UNIQUE (korisnik_id, grupa_id)
);

CREATE TABLE sednica (
  id INTEGER PRIMARY KEY,
  telo_id INTEGER NOT NULL REFERENCES telo(id),
  godina INTEGER NOT NULL,
  redni_broj INTEGER NOT NULL,
  datum TEXT NOT NULL,
  mesto TEXT NOT NULL,
  prisutno_pocetak INTEGER NOT NULL,
  predsedavajuci TEXT NOT NULL,
  zapisnicar TEXT NOT NULL,
  status TEXT NOT NULL CHECK (status IN ('nacrt', 'ceka_potvrdu', 'objavljena', 'vracena')),
  okacio_id INTEGER NOT NULL REFERENCES korisnik(id),
  okaceno TEXT NOT NULL,
  potvrdio_id INTEGER REFERENCES korisnik(id),
  potvrdjeno TEXT,
  razlog_vracanja TEXT,
  UNIQUE (telo_id, godina, redni_broj)
);

CREATE TABLE tacka (
  id INTEGER PRIMARY KEY,
  sednica_id INTEGER NOT NULL REFERENCES sednica(id),
  redni_broj INTEGER NOT NULL,
  naziv TEXT NOT NULL,
  opis TEXT,
  vrsta TEXT NOT NULL CHECK (vrsta IN ('informativna', 'diskusija', 'odlucivanje'))
);

CREATE TABLE glasanje (
  id INTEGER PRIMARY KEY,
  tacka_id INTEGER NOT NULL REFERENCES tacka(id),
  redni_broj INTEGER NOT NULL,
  predmet TEXT NOT NULL,
  prisutno INTEGER NOT NULL,
  za INTEGER NOT NULL,
  protiv INTEGER NOT NULL,
  uzdrzani INTEGER NOT NULL,
  ishod TEXT NOT NULL CHECK (ishod IN ('usvojeno', 'odbijeno')),
  poimenicno INTEGER NOT NULL DEFAULT 0,
  odluka_id INTEGER REFERENCES dokument(id)
);

CREATE TABLE glas (
  id INTEGER PRIMARY KEY,
  glasanje_id INTEGER NOT NULL REFERENCES glasanje(id),
  korisnik_id INTEGER REFERENCES korisnik(id),
  ime_gosta TEXT,
  glas TEXT NOT NULL CHECK (glas IN ('za', 'protiv', 'uzdrzan', 'nije_glasao'))
);

-- Verzije ručno unetog zapisa sednice (samo dodavanje). Tekuće stanje je u sednica/tacka/glasanje/glas;
-- ovde je ceo zapis svake verzije kao JSON (src/core/ispravka.ts). Dok nema ispravke, nema ni redova.
CREATE TABLE sednica_verzija (
  id INTEGER PRIMARY KEY,
  sednica_id INTEGER NOT NULL REFERENCES sednica(id),
  broj INTEGER NOT NULL,
  razlog TEXT,
  vreme TEXT NOT NULL,
  korisnik_id INTEGER NOT NULL REFERENCES korisnik(id),
  zapis TEXT NOT NULL,
  UNIQUE (sednica_id, broj)
);

-- PROTOTIP: fajlovi su u D1, podeljeni na delove (D1 ograničava jednu SQL naredbu na 100 KB).
-- U produkciji: šifrovani u S3 sa Object Lock (docs/PRODUKCIJA.md).
CREATE TABLE fajl (
  id INTEGER PRIMARY KEY,
  mime TEXT NOT NULL,
  ime TEXT NOT NULL,
  velicina INTEGER NOT NULL,
  sha256 TEXT NOT NULL
);

CREATE TABLE fajl_deo (
  id INTEGER PRIMARY KEY,
  fajl_id INTEGER NOT NULL REFERENCES fajl(id),
  redni INTEGER NOT NULL,
  sadrzaj BLOB NOT NULL,
  UNIQUE (fajl_id, redni)
);

CREATE TABLE dokument (
  id INTEGER PRIMARY KEY,
  tip TEXT NOT NULL CHECK (tip IN ('zapisnik', 'odluka', 'prilog', 'saopstenje')),
  broj TEXT NOT NULL UNIQUE,
  naslov TEXT NOT NULL,
  opis TEXT NOT NULL DEFAULT '',
  telo_id INTEGER NOT NULL REFERENCES telo(id),
  sednica_id INTEGER REFERENCES sednica(id),
  -- Za samostalne dokumente; dokument u sednici prati status sednice.
  status TEXT NOT NULL CHECK (status IN ('nacrt', 'ceka_potvrdu', 'objavljena', 'vracena')),
  status_odluke TEXT CHECK (status_odluke IN ('vazeca', 'izmenjena', 'van_snage')),
  povucen INTEGER NOT NULL DEFAULT 0,
  povucen_razlog TEXT,
  povucen_vreme TEXT,
  dozvoli_preuzimanje INTEGER NOT NULL DEFAULT 0,
  zahteva_potvrdu_citanja INTEGER NOT NULL DEFAULT 0,
  okacio_id INTEGER NOT NULL REFERENCES korisnik(id),
  okaceno TEXT NOT NULL,
  potvrdio_id INTEGER REFERENCES korisnik(id),
  potvrdjeno TEXT
);

-- Kojoj programskoj grupi pripada sednica (sa svim dokumentima) ili samostalan dokument. Objava bez reda ovde je zajednička za sve grupe.
CREATE TABLE grupa_objava (
  id INTEGER PRIMARY KEY,
  grupa_id INTEGER NOT NULL REFERENCES programska_grupa(id),
  sednica_id INTEGER UNIQUE REFERENCES sednica(id),
  dokument_id INTEGER UNIQUE REFERENCES dokument(id),
  CHECK ((sednica_id IS NULL) <> (dokument_id IS NULL))
);
CREATE INDEX dokument_telo ON dokument(telo_id);
CREATE INDEX dokument_sednica ON dokument(sednica_id);

CREATE TABLE odluka_veza (
  id INTEGER PRIMARY KEY,
  od_id INTEGER NOT NULL REFERENCES dokument(id),
  ka_id INTEGER NOT NULL REFERENCES dokument(id),
  vrsta TEXT NOT NULL CHECK (vrsta IN ('menja', 'van_snage'))
);

-- Verzija dokumenta. Nikad se ne prepisuje; ispravka je nova verzija.
CREATE TABLE verzija (
  id INTEGER PRIMARY KEY,
  dokument_id INTEGER NOT NULL REFERENCES dokument(id),
  broj INTEGER NOT NULL,
  razlog TEXT,
  okaceno TEXT NOT NULL,
  okacio_id INTEGER NOT NULL REFERENCES korisnik(id),
  -- PDF za pregled (original, ili PDF iz Office fajla).
  pdf_fajl_id INTEGER NOT NULL REFERENCES fajl(id),
  -- Izvorni fajl ako nije PDF (docx, jpg); preuzima ga samo kačilac.
  izvorni_fajl_id INTEGER REFERENCES fajl(id),
  slicica_fajl_id INTEGER REFERENCES fajl(id),
  broj_strana INTEGER NOT NULL,
  sha256_original TEXT NOT NULL,
  sha256_prethodna TEXT,
  cenzurisana INTEGER NOT NULL DEFAULT 0,
  tekst TEXT NOT NULL DEFAULT '',
  UNIQUE (dokument_id, broj)
);

-- Delovi cenzure: svaki sa svojim početnim rokom.
CREATE TABLE cenzura_deo (
  id INTEGER PRIMARY KEY,
  verzija_id INTEGER NOT NULL REFERENCES verzija(id),
  oznaka TEXT NOT NULL,
  pocetni_rok TEXT NOT NULL
);

-- Promene roka (samo dodavanje). Trenutni rok dela = poslednja promena, ili početni rok.
CREATE TABLE cenzura_promena (
  id INTEGER PRIMARY KEY,
  deo_id INTEGER NOT NULL REFERENCES cenzura_deo(id),
  stari_rok TEXT NOT NULL,
  novi_rok TEXT NOT NULL,
  vreme TEXT NOT NULL,
  korisnik_id INTEGER NOT NULL REFERENCES korisnik(id)
);

-- Unapred pripremljena stanja cenzure (PROTOTIP: u produkciji ih pravi server, Deo B1a).
-- otkriveni_delovi: JSON niz ID-jeva cenzura_deo koji su u ovom stanju otkriveni ([] = sve sakriveno).
CREATE TABLE cenzura_stanje (
  id INTEGER PRIMARY KEY,
  verzija_id INTEGER NOT NULL REFERENCES verzija(id),
  otkriveni_delovi TEXT NOT NULL,
  fajl_id INTEGER NOT NULL REFERENCES fajl(id),
  slicica_fajl_id INTEGER REFERENCES fajl(id),
  sha256 TEXT NOT NULL,
  tekst TEXT NOT NULL DEFAULT ''
);

-- Svako otvaranje ili preuzimanje = jedinstven primerak sa ID-jem pregleda.
CREATE TABLE pregled (
  id INTEGER PRIMARY KEY,
  kod TEXT NOT NULL UNIQUE,
  dokument_id INTEGER NOT NULL REFERENCES dokument(id),
  verzija_id INTEGER NOT NULL REFERENCES verzija(id),
  korisnik_id INTEGER NOT NULL REFERENCES korisnik(id),
  vreme TEXT NOT NULL,
  -- 'original' ili ID cenzura_stanje
  stanje TEXT NOT NULL,
  preuzimanje INTEGER NOT NULL DEFAULT 0,
  sha256_primerka TEXT,
  izjasnjenje TEXT CHECK (izjasnjenje IN ('procitao', 'pogledao')),
  izjasnjeno TEXT,
  dosegnuta_strana INTEGER,
  ip TEXT,
  zemlja TEXT,
  uredjaj TEXT
);
CREATE INDEX pregled_dokument ON pregled(dokument_id);
CREATE INDEX pregled_korisnik ON pregled(korisnik_id);

CREATE TABLE neslaganje (
  id INTEGER PRIMARY KEY,
  objekat TEXT NOT NULL CHECK (objekat IN ('sednica', 'dokument')),
  objekat_id INTEGER NOT NULL,
  korisnik_id INTEGER NOT NULL REFERENCES korisnik(id),
  opis TEXT NOT NULL,
  vreme TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'otvorena' CHECK (status IN ('otvorena', 'resena')),
  resio_id INTEGER REFERENCES korisnik(id),
  reseno TEXT,
  napomena TEXT
);

-- Zvonce. Nikad naslov ni sadržaj dokumenta.
CREATE TABLE obavestenje (
  id INTEGER PRIMARY KEY,
  korisnik_id INTEGER NOT NULL REFERENCES korisnik(id),
  vrsta TEXT NOT NULL,
  tekst TEXT NOT NULL,
  link TEXT,
  vreme TEXT NOT NULL,
  procitano INTEGER NOT NULL DEFAULT 0
);
CREATE INDEX obavestenje_korisnik ON obavestenje(korisnik_id);

-- PROTOTIP: mejlovi se ne šalju, nego čuvaju i prikazuju u "Moja pošta (demo)".
CREATE TABLE posta (
  id INTEGER PRIMARY KEY,
  korisnik_id INTEGER NOT NULL REFERENCES korisnik(id),
  adresa TEXT NOT NULL,
  naslov TEXT NOT NULL,
  telo TEXT NOT NULL,
  vreme TEXT NOT NULL,
  vrsta TEXT NOT NULL
);
CREATE INDEX posta_korisnik ON posta(korisnik_id);

-- Fid: koje je kartice korisnik video (oznaka nepročitanog).
CREATE TABLE fid_videno (
  id INTEGER PRIMARY KEY,
  korisnik_id INTEGER NOT NULL REFERENCES korisnik(id),
  kljuc TEXT NOT NULL,
  vreme TEXT NOT NULL,
  UNIQUE (korisnik_id, kljuc)
);

CREATE TABLE sesija (
  id INTEGER PRIMARY KEY,
  token_hash TEXT NOT NULL UNIQUE,
  korisnik_id INTEGER NOT NULL REFERENCES korisnik(id),
  csrf TEXT NOT NULL,
  kreirana TEXT NOT NULL,
  poslednja_aktivnost TEXT NOT NULL,
  istice TEXT NOT NULL,
  ponistena INTEGER NOT NULL DEFAULT 0,
  ip TEXT,
  zemlja TEXT,
  uredjaj TEXT
);

CREATE TABLE pokusaj_lozinke (
  id INTEGER PRIMARY KEY,
  ip TEXT NOT NULL,
  vreme TEXT NOT NULL,
  uspeh INTEGER NOT NULL
);
CREATE INDEX pokusaj_ip ON pokusaj_lozinke(ip, vreme);

-- Log: samo dodavanje. Nema UPDATE ni DELETE nigde u kodu (osim demo reseta).
-- hash = SHA-256(prethodni_hash || kanonski JSON zapisa), vidi src/core/lanac.ts.
CREATE TABLE log (
  id INTEGER PRIMARY KEY,
  vreme TEXT NOT NULL,
  korisnik_id INTEGER REFERENCES korisnik(id),
  akcija TEXT NOT NULL,
  telo_id INTEGER REFERENCES telo(id),
  dokument_id INTEGER REFERENCES dokument(id),
  dokument_broj TEXT,
  verzija INTEGER,
  ip TEXT,
  zemlja TEXT,
  uredjaj TEXT,
  podaci TEXT NOT NULL DEFAULT '{}',
  -- Normalizovan tekst za pretragu (ćirilica u latinicu, bez dijakritika). Ne ulazi u hash.
  pretraga TEXT NOT NULL DEFAULT '',
  prethodni_hash TEXT NOT NULL,
  hash TEXT NOT NULL
);
CREATE INDEX log_vreme ON log(vreme);
CREATE INDEX log_korisnik ON log(korisnik_id, vreme);
CREATE INDEX log_dokument ON log(dokument_id, vreme);
CREATE INDEX log_akcija ON log(akcija, vreme);
CREATE INDEX log_telo ON log(telo_id, vreme);

CREATE TABLE upozorenje (
  id INTEGER PRIMARY KEY,
  vrsta TEXT NOT NULL,
  opis TEXT NOT NULL,
  korisnik_id INTEGER REFERENCES korisnik(id),
  vreme TEXT NOT NULL,
  reseno INTEGER NOT NULL DEFAULT 0
);

-- PROTOTIP: sidrenje je simulirano (nema poziva RFC 3161 službe).
CREATE TABLE sidrenje (
  id INTEGER PRIMARY KEY,
  datum TEXT NOT NULL,
  log_id INTEGER NOT NULL,
  log_hash TEXT NOT NULL,
  verzije_hash TEXT NOT NULL,
  potvrda TEXT NOT NULL,
  simulirano INTEGER NOT NULL DEFAULT 1
);

-- Demo režim: ključ/vrednost (poslednji reset itd.). Ne prenosi se u produkciju.
CREATE TABLE demo_stanje (
  kljuc TEXT PRIMARY KEY,
  vrednost TEXT NOT NULL
);

-- Indeksi za čitanje: vidi db/indeksi.sql (isti sadržaj, za postojeće baze).
CREATE INDEX sednica_telo ON sednica(telo_id);
CREATE INDEX tacka_sednica ON tacka(sednica_id);
CREATE INDEX glasanje_tacka ON glasanje(tacka_id);
CREATE INDEX glas_glasanje ON glas(glasanje_id);
CREATE INDEX verzija_dokument ON verzija(dokument_id);
CREATE INDEX cenzura_deo_verzija ON cenzura_deo(verzija_id);
CREATE INDEX cenzura_promena_deo ON cenzura_promena(deo_id);
CREATE INDEX cenzura_stanje_verzija ON cenzura_stanje(verzija_id);
