-- Indeksi za čitanje (D1 naplaćuje i ograničava pročitane redove, a upit bez indeksa čita celu tabelu).
-- IF NOT EXISTS: isti fajl se može pustiti i nad postojećom bazom.
CREATE INDEX IF NOT EXISTS sednica_telo ON sednica(telo_id);
CREATE INDEX IF NOT EXISTS tacka_sednica ON tacka(sednica_id);
CREATE INDEX IF NOT EXISTS glasanje_tacka ON glasanje(tacka_id);
CREATE INDEX IF NOT EXISTS glas_glasanje ON glas(glasanje_id);
CREATE INDEX IF NOT EXISTS verzija_dokument ON verzija(dokument_id);
CREATE INDEX IF NOT EXISTS cenzura_deo_verzija ON cenzura_deo(verzija_id);
CREATE INDEX IF NOT EXISTS cenzura_promena_deo ON cenzura_promena(deo_id);
CREATE INDEX IF NOT EXISTS cenzura_stanje_verzija ON cenzura_stanje(verzija_id);
