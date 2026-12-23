# Arhiva-SL prototip: plan rada (odobren)

## Context

Korisnik je dao master prompt za prototip Arhive-SL (zatvorena arhiva zapisnika, odluka i priloga). Prototip služi samo za **prikazivanje**: ljudi se prijave demo nalozima i klikću da vide kako sistem izgleda i otprilike radi. Korisnik je eksplicitno rekao: ne treba plaćeni Cloudflare plan, i "ove stvari u pozadini se ne moraju ovako dešavati". Dakle: sve vidljivo radi uverljivo, a pozadina (šifrovanje, serijalizovan lanac, pravo sidrenje, serverski/forenzički žig) se pojednostavljuje i označava sa `PROTOTIP:`.

Repo `C:\Users\kalud\source\repos\arhiva-sl` je prazan (samo `.gitignore`, `docs/PLAN.md`), povezan sa `github.com/kaludjer99/arhiva-sl`, grana `main`. Wrangler 4.170 je prijavljen na Cloudflare nalog. Node 22.

Odluke korisnika: hosting na **Cloudflare Pages (`*.pages.dev`)**, besplatan plan; **commit i push na main posle svake faze**.

## Stek

- **Cloudflare Pages**: Vite build (Svelte 5 SPA, TypeScript) u `dist/`, API kao **Pages Functions** sa **Hono** (`functions/api/[[route]].ts`, adapter `hono/cloudflare-pages`).
- **D1** (binding u `wrangler.toml`) za sve podatke, uključujući demo fajlove kao BLOB (PDF-ovi oko 200 do 500 KB); **FTS5** za pretragu dokumenata i loga, sa normalizovanom kolonom (ćirilica u latinicu, bez dijakritika).
- Pages nema Cron: **noćni reset je "lenj"**: middleware pri prvom zahtevu posle 02:00 po Beogradu proveri `demo_stanje.poslednji_reset` i vrati podatke na početak (D1 `batch`). Plus dugme kod admina.
- Frontend biblioteke u build-u (bez CDN-a): pdfjs-dist, pdf-lib + @pdf-lib/fontkit, qrcode, jsQR; fontovi IBM Plex Sans/Serif lokalno.
- Besplatan plan: 10 ms CPU po zahtevu, 50 D1 upita po zahtevu. Zato Worker samo čita/upisuje i proverava prava; crtanje žiga, hash fajla, CSV, puna provera lanca rade u pregledaču.

## Struktura

```
src/core/          čista pravila: prava (ko sme šta), izbor stanja cenzure po roku, numeracija, transliteracija i normalizacija, hash lanca; vitest testovi
functions/api/     Hono rute (auth, fid, tela, sednice, dokumenti, pregled, potvrde, obaveštenja, pošta, log, admin, provera, demo)
functions/_lib/    db pomoćnici, sesije, CSRF, log upis, serijalizatori po ulozi (admin DTO bez naslova/sadržaja), lenj reset
src/web/           Svelte SPA: ruter, stranice, komponente, i18n rečnik (ćirilica) + transliteracija, pregled dokumenta sa žigom
db/schema.sql      šema (standardni SQL; SQLite-specifično, npr. FTS5, izdvojeno u db/sqlite_fts.sql)
scripts/seed/      Node: generisanje sadržaja, crtanje strana (@napi-rs/canvas) u PDF (pdf-lib), DOCX (docx), JPG, log sa lancem, SQL fajlovi u serijama, punjenje preko `wrangler d1 execute`
docs/              PRODUKCIJA.md (Deo B doslovno), SIMULIRANO.md, API.md (OpenAPI), BEZBEDNOST.md, PLAN.md
```

## Ključna rešenja (vidljivo ponašanje)

1. **Prava na serveru.** Svaka ruta proverava ulogu i članstvo funkcijama iz `src/core`. Admin rute vraćaju poseban DTO bez polja naslov/opis/sadržaj/sličica; admin ne može da dobije fajl. Original cenzurisanog dokumenta se vraća samo nalogu koji ga je okačio dok rok ne istekne; pretraga indeksira samo vidljivo stanje; sličice samo od cenzurisane verzije; `Cache-Control: no-store` na fajlovima.
2. **Cenzura**: svaka cenzurisana verzija ima unapred pripremljene fajlove po stanjima (S0, S1, original) i rokove; `core` bira stanje u trenutku zahteva. "Skrati/Produži rok" upisuje događaj (tabela promena roka), log, i na dokumentu piše "Rok promenjen N puta, poslednji put ...".
3. **Pregled i žig**: `POST /api/dokumenti/:id/pregled` pravi ID pregleda (`7KQ-4MX-92P`), upisuje pregled i log, vraća ime, vreme i stanje. Frontend renderuje PDF pdf.js-om i crta preko svake strane dijagonalni žig, podnožje i QR (`PROTOTIP:` u produkciji server). Preuzimanje (ako je dozvoljeno): pdf-lib u pregledaču pravi PDF sa istim žigom i ID-jem u metapodacima, SHA-256 primerka se šalje serveru i čuva uz pregled. Desni klik i štampa onemogućeni kad preuzimanje nije dozvoljeno.
4. **Potvrda čitanja**: server beleži otvoren pregled bez izjašnjenja; pregled nema X/Esc/klik van; ruter blokira navigaciju sa porukom; `beforeunload`; pri svakom učitavanju aplikacija pita `/api/ja/neizjasnjeni` i vraća korisnika u pregled. "Pročitao sam ceo" pre poslednje strane daje upozorenje; u log ide dosegnuta strana. Spisak "ko je video" sa ✓ / ◐ / "potvrdio/la prethodnu verziju (v1)".
5. **Četiri oka**: dve sednice iz seed-a čekaju potvrdu; drugi član potvrđuje (čekboks) ili odbija (razlog); onaj ko je kačio ne može sebi. Zvonce + pošta.
6. **Log**: svaki upis računa `hash = SHA-256(prethodni_hash || kanonski JSON)` u Workeru (bez Durable Objecta; `PROTOTIP:` trke se ignorišu). Pretraga sa filterima, slobodnim tekstom, straničenjem, klik filtrira; CSV u pregledaču. Strana "Integritet" proverava ceo lanac u pregledaču i pokazuje mesto prekida. Sidrenje: simulirani dnevni zapisi.
7. **Proveri dokument**: unos koda sa žiga ili fajl (hash i QR računa pregledač, fajl se ne šalje); tri ishoda. Admin "utvrđivanje izvora": isti ulaz, odgovor ko/kada/broj dokumenta/verzija, upis u log i obaveštenje ostalim adminima.
8. **Pošta (demo)**: interfejs `PosiljalacPoste` sa implementacijom koja upisuje u tabelu; strana "Moja pošta (demo)". Dnevni sažetak se generiše pri lenjom noćnom koraku za one koji su ga uključili.
9. **Prijava**: `DEMO_PASSWORD` (Pages tajna) sa ograničenjem pokušaja po IP-ju u D1; zatim lista demo naloga sa opisom šta je zanimljivo; sesija u D1, kolačić `HttpOnly; Secure; SameSite=Strict`, CSRF token; "Zaključaj moj nalog", "Moji uređaji", admin zaključavanje/otključavanje. CSP bez `unsafe-inline` preko `public/_headers`.
10. **Reset**: seed upisuje granicu (najveći ID po tabeli) i snimak menjanih kolona; reset briše redove iznad granice i vraća snimak. Kod izdvojen u `functions/_lib/demo/`.
11. **Pismo**: svi tekstovi interfejsa ćirilicom u `src/web/i18n/sr.ts`; latinica transliteracijom; izbor se pamti po korisniku. Datumi `3.12.2026.`, Europe/Belgrade. Bez kurziva, bez em crte.

## Faze (commit i push na main posle svake)

1. **Osnova**: projekat (Vite+Svelte, Pages Functions, Hono, D1 lokalno), šema, `src/core` sa testovima, demo lozinka, strana demo naloga, sesije, CSRF, CSP, log sa lancem; `docs/PRODUKCIJA.md`.
2. **Seed**: 6 tela, oko 30 korisnika, 2 admina, istorija članstva, deaktiviran nalog, 12 do 15 sednica, tačke sa i bez glasanja, poimenično/odbijeno glasanje, gost, odluke sa vezama, 4 primera cenzure, dve verzije, povučen dokument, potvrda čitanja sa statusima, 2 sednice na potvrdi, 1 nacrt, neslaganja, nekoliko hiljada zapisa loga sa upozorenjima, simulirana sidrenja; ćirilični PDF-ovi, DOCX i JPG prilog; `npm run seed` (lokalno i `--remote`).
3. **Fid i sadržaj**: fid (sednica kao kartica, sličice, oznake, filteri, praćenje), tela i članovi, sednica sa tačkama i glasanjima, odluke i veze, verzije, cenzura sa trakama i promenom roka, pretraga.
4. **Pregled**: pregled sa žigom, preuzimanje, ko je video, potvrda čitanja bez zatvaranja, oznaka verodostojnosti i tehnički detalji.
5. **Potvrde i obaveštenja**: četiri oka, prijava neslaganja, zvonce, Moja pošta, traka za dnevni sažetak.
6. **Admin i kontrola**: nalozi i članstvo, log i pretraga, CSV, Integritet, utvrđivanje izvora, Proveri dokument, zaključavanje, uređaji, upozorenja.
7. **Čarobnjak, reset, dizajn**: čarobnjak za kačenje (6 koraka, ništa se ne čuva), lenj reset i dugme, ćirilica/latinica, telefon, završni izgled (grafitno/tamnoplavo, toplo bela, prigušena zlatna).
8. **Završnica**: testovi kontrolne liste 14.6 (posebno: admin nikad ne dobija naslov ni sadržaj; original samo onome ko je kačio), `README.md` (D1, tajna, seed, `wrangler pages deploy`), `docs/SIMULIRANO.md`, `docs/API.md`, `docs/BEZBEDNOST.md`, postavljanje na `arhiva-sl.pages.dev`.

## Verifikacija

- `npm test` (vitest): pravila prava, izbor stanja cenzure, numeracija, transliteracija/pretraga ("одлука" = "odluka"), lanac otkriva izmenjen zapis.
- Testovi API-ja nad lokalnom D1: prolaz kroz sve admin rute i provera da se nijedan naslov iz seed-a ne pojavljuje u odgovorima; original pre roka samo za onoga ko je kačio; nijedna ruta ne briše (osim demo reseta).
- `npx wrangler pages dev` + seed lokalno, pa klikanje kroz demo naloge u ugrađenom pregledaču: fid, sednica, pregled sa žigom, potvrda čitanja (pokušaj zatvaranja), četiri oka, cenzura (oba naloga), log, Proveri dokument (pravi, izmenjen, nepostojeći fajl), reset.
- Mreža u pregledaču: nijedan zahtev ka spoljnom domenu.
- Posle postavljanja: isti brzi prolaz na `*.pages.dev`.

## Napomene

- Stanje 23.12.2026: faze 1 do 7 su gotove, a iz faze 8 testovi i dokumentacija. Šta još nije urađeno: `docs/SIMULIRANO.md`.
- Demo lozinku korisnik postavlja sam (`wrangler pages secret put DEMO_PASSWORD`); ne ide u repo.
- Istoriju članstva korisnik vidi samo za svoje telo; trenutne članove svih tela, sa kontaktima, vidi u Adresaru (odluka korisnika); interfejs bez kurziva (IBM Plex nema srpske kurzivne oblike).
- `docs/PLAN.md` u repou se ažurira na ovu verziju u fazi 1.
