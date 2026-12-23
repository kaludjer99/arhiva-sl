-- Dopuna postojeće baze bez brisanja podataka (nova baza ovo već dobija iz schema.sql). Može da se pokrene više puta.
-- npx wrangler d1 execute arhiva-sl --remote --file=db/dopuna-sednica-verzija.sql
CREATE TABLE IF NOT EXISTS sednica_verzija (
  id INTEGER PRIMARY KEY,
  sednica_id INTEGER NOT NULL REFERENCES sednica(id),
  broj INTEGER NOT NULL,
  razlog TEXT,
  vreme TEXT NOT NULL,
  korisnik_id INTEGER NOT NULL REFERENCES korisnik(id),
  zapis TEXT NOT NULL,
  UNIQUE (sednica_id, broj)
);
CREATE TABLE IF NOT EXISTS seed_sednica_verzija AS SELECT * FROM sednica_verzija;
