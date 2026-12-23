-- Pravi ga scripts/seed (ne menjati ručno). Pravi samo: programska_grupa, pracenje_grupe, grupa_objava i kopije za demo reset; ostale tabele ne dira.
-- Te tabele vraća na početno stanje (izmene u njima nestaju), pa sme da se pokrene više puta.
-- npx wrangler d1 execute arhiva-sl --remote --file=db/dopuna-programske-grupe.sql
DROP TABLE IF EXISTS grupa_objava;
DROP TABLE IF EXISTS pracenje_grupe;
DROP TABLE IF EXISTS programska_grupa;
CREATE TABLE programska_grupa (
  id INTEGER PRIMARY KEY,
  telo_id INTEGER NOT NULL REFERENCES telo(id),
  naziv TEXT NOT NULL UNIQUE
);
INSERT INTO programska_grupa (id, telo_id, naziv) VALUES
(1, 4, 'Здравство'),
(2, 4, 'Просвета и наука'),
(3, 4, 'Правосуђе'),
(4, 4, 'Економија и јавне финансије'),
(5, 4, 'Пољопривреда'),
(6, 4, 'Заштита животне средине'),
(7, 4, 'Култура'),
(8, 4, 'Социјална политика'),
(9, 4, 'Инфраструктура и енергетика'),
(10, 4, 'Локална самоуправа');
CREATE TABLE pracenje_grupe (
  id INTEGER PRIMARY KEY,
  korisnik_id INTEGER NOT NULL REFERENCES korisnik(id),
  grupa_id INTEGER NOT NULL REFERENCES programska_grupa(id),
  prati INTEGER NOT NULL,
  vreme TEXT NOT NULL,
  UNIQUE (korisnik_id, grupa_id)
);
INSERT INTO pracenje_grupe (id, korisnik_id, grupa_id, prati, vreme) VALUES
(1, 3, 2, 1, '2026-06-01T10:00:00Z'),
(2, 3, 1, 1, '2026-06-01T10:00:00Z');
CREATE TABLE grupa_objava (
  id INTEGER PRIMARY KEY,
  grupa_id INTEGER NOT NULL REFERENCES programska_grupa(id),
  sednica_id INTEGER UNIQUE REFERENCES sednica(id),
  dokument_id INTEGER UNIQUE REFERENCES dokument(id),
  CHECK ((sednica_id IS NULL) <> (dokument_id IS NULL))
);
INSERT INTO grupa_objava (id, grupa_id, sednica_id, dokument_id) VALUES
(1, 2, 6, NULL),
(2, 7, 7, NULL),
(3, 10, 13, NULL);
DROP TABLE IF EXISTS seed_pracenje_grupe;
CREATE TABLE seed_pracenje_grupe AS SELECT * FROM pracenje_grupe;
