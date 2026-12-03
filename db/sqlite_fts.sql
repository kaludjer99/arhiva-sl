-- SQLite-specifično: FTS5 indeks za pretragu dokumenata.
-- Jedan red po stanju koje može biti javno vidljivo (original verzije ili stanje cenzure).
-- Pretraga vraća kandidate, a server zadržava samo one čije je stanje trenutno javno (src/core/cenzura.ts),
-- pa tekst sakrivenih delova nikad ne izlazi kroz pretragu.
-- tekst je normalizovan (ćirilica u latinicu, bez dijakritika), vidi src/core/pismo.ts.
CREATE VIRTUAL TABLE dokument_fts USING fts5(
  tekst,
  dokument_id UNINDEXED,
  verzija_id UNINDEXED,
  stanje UNINDEXED,
  tokenize = 'unicode61 remove_diacritics 2'
);
