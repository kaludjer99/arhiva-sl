# Arhiva-SL

Prototip zatvorene arhive zapisnika, odluka i priloga. Služi samo za prikazivanje: ljudi, tela i dokumenti su izmišljeni, a podaci se svake noći vraćaju na početno stanje.

- **Ceo projekat, sve funkcije i uputstvo za testere:** [docs/O-PROJEKTU.md](docs/O-PROJEKTU.md) (ista strana je na sajtu, iza ikonice knjige)
- Zahtevi: [docs/ZAHTEVI.md](docs/ZAHTEVI.md)
- Šta je samo simulirano: [docs/SIMULIRANO.md](docs/SIMULIRANO.md)
- API: [docs/API.md](docs/API.md)
- Bezbednost: [docs/BEZBEDNOST.md](docs/BEZBEDNOST.md)
- Pravi sistem (drugi stek): [docs/PRODUKCIJA.md](docs/PRODUKCIJA.md)
- Plan rada: [docs/PLAN.md](docs/PLAN.md)

## Pokretanje na novom računaru

Potreban je Node 22 (`.node-version`).

1. `npm ci`
2. Napravite fajl `.dev.vars` sa jednim redom: `DEMO_PASSWORD=izaberite-lozinku` (ne ide u git).
3. `npm run seed` pravi demo podatke i puni lokalnu bazu. **Briše postojeću lokalnu bazu.**
4. `npm run dev`, pa otvorite `http://localhost:8788`.

## Komande

| Komanda | Šta radi |
|---|---|
| `npm run dev` | build i lokalni server na portu 8788 |
| `npm test` | svi testovi (pravila i API nad privremenom D1 bazom u memoriji) |
| `npm run test:pravila` | samo brzi testovi iz `src/core` |
| `npm run test:api` | samo API testovi |
| `npm run check` | provera tipova (TypeScript fajlovi; `.svelte` fajlove proverava samo build) |
| `npm run seed` | demo podaci u lokalnu bazu |
| `npm run seed -- --samo-sql` | samo SQL fajlovi u `scripts/seed/out` |

## Postavljanje na Cloudflare

Potrebna je prijava: `npx wrangler login`. Baza `arhiva-sl` je već upisana u `wrangler.toml`.

1. Lozinka, jednom: `npx wrangler pages secret put DEMO_PASSWORD`
2. Podaci: `npm run seed -- --remote`. **Briše udaljenu bazu i puni je iznova.** Potrebno je kad se promeni šema ili `scripts/seed`.
   Dopuna bez brisanja, za bazu napunjenu pre uvođenja ispravke zapisa, adresara i programskih grupa: `npx wrangler d1 execute arhiva-sl --remote --file=db/dopuna-sednica-verzija.sql`, pa isto sa `db/dopuna-adresar.sql` i `db/dopuna-programske-grupe.sql` (ta dva fajla pravi `npm run seed`). Oni svoje tabele vraćaju na početno stanje, pa se pokreće samo onaj koji bazi nedostaje. Pokreće se **pre** postavljanja novog koda.
3. Aplikacija: `npm run deploy`

## Struktura

| Putanja | Sadržaj |
|---|---|
| `src/core` | pravila bez zavisnosti: prava, cenzura, hash lanac, pismo, datumi |
| `functions/_lib` | server (Hono): rute, sesije, log, upozorenja, noćni posao, demo reset |
| `src/web` | interfejs (Svelte 5) |
| `db` | šema baze |
| `scripts/seed` | demo podaci i crtanje PDF-ova |
| `tests/api` | API testovi (kontrolna lista prihvatanja) |

Tekst interfejsa se piše ćirilicom i prolazi kroz `t()`, koji po potrebi pravi latinicu.
