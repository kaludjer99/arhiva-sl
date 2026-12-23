# API

Sve adrese počinju sa `/api`. Odgovori su JSON, osim fajlova. Greška je `{ "greska": "tekst", "kod"?: "prolaz" | "sesija" | "csrf" }`.

Svaka izmena traži zaglavlje `X-Arhiva: 1`, a posle prijave i `X-CSRF` (token iz `/demo/prijava` ili `/ja`). Statusi: 400 neispravan unos, 401 nema prolaza ili sesije, 403 nije dozvoljeno, 404 ne postoji ili nemate pristup, 429 previše pokušaja.

## Ulaz (bez sesije)

| Ruta | Opis |
|---|---|
| `GET /demo/status` | da li je uneta demo lozinka |
| `POST /demo/prolaz` | `{lozinka}` |
| `GET /demo/nalozi` | spisak demo naloga |
| `POST /demo/prijava` | `{korisnik_id}` → `{csrf, uloga}` |
| `POST /demo/odjava` | traži sesiju |

## Svi prijavljeni

| Ruta | Opis |
|---|---|
| `GET /ja` | nalog, tela, CSRF token |
| `PUT /ja/pismo` | `{pismo: "cir" \| "lat"}` |
| `PUT /ja/sazetak` | `{sazetak: "da" \| "ne"}` |
| `GET /ja/uredjaji` | sesije |
| `POST /ja/uredjaji/:id/odjavi` | prekida jednu sesiju |
| `POST /ja/zakljucaj` | zaključava sopstveni nalog |
| `GET /obavestenja?limit=&pre=` | zvonce, najnovije prvo |
| `GET /obavestenja/broj` | broj nepročitanih |
| `POST /obavestenja/procitano` | `{id?}`; bez `id` označava sve |
| `GET /posta` | "Moja pošta (demo)" |
| `GET /tela`, `GET /tela/:id` | tela; članove vide članovi tog tela i admin |
| `GET /adresar` | `{tela: [{id, naziv, oznaka, clanovi}], kontakti}`; svako ima `id, korisnik_id, funkcija, jedinica, ime, prezime, email, telefon`, a kontakt i `odeljak` (`okrug`, `opstina`, `programska_grupa`, `tim`, `centar`) i `okrug` |
| `POST /provera` | `{kod?, sha256?}` → ishod `verna`, `izmenjena`, `ne_postoji` ili `kod` |
| `GET /log` | filteri `osoba, telo, dokument, zemlja, vrsta, od, do, q, sort, strana, limit`; korisnik dobija svoje radnje ili istoriju dokumenta |

`od` i `do` kao `GGGG-MM-DD` su dani po Beogradu, oba uključena.

## Korisnik

| Ruta | Opis |
|---|---|
| `GET /fid?tela=&tip=&period=` | kartice sednica i samostalnih dokumenata |
| `GET /pretraga?q=` | samo javno vidljiv tekst |
| `PUT /tela/:id/pracenje` | `{prati}` |
| `PUT /tela/:id/grupe` | `{grupe: [id]}`, ceo spisak praćenih programskih grupa; sve grupe = praćenje celog tela |
| `GET /sednice/:id` | sednica, tačke, glasanja, dokumenti, verzije zapisa |
| `POST /sednice/:id/ispravi` | `{verzija, razlog, zapis, neslaganja?}`, samo kačilac; važi odmah, 409 ako je zapis u međuvremenu ispravljen |
| `POST /sednice/:id/potvrdi` | `{provereno: true}` |
| `POST /sednice/:id/vrati` | `{razlog}` |
| `POST /sednice/:id/posalji-ponovo` | samo kačilac |
| `GET /dokumenti/:id` | dokument, verzije, veze, neslaganja |
| `GET /dokumenti/:id/slicica` | slika javnog stanja |
| `GET /dokumenti/:id/videlo` | ko je otvarao |
| `GET /dokumenti/:id/izvorni` | izvorni fajl, samo kačilac |
| `PUT /dokumenti/:id/rok` | `{deo_id, novi_rok}`, samo kačilac |
| `POST /dokumenti/:id/povuci` | `{razlog}` (10 do 500 znakova), samo kačilac; dokument ostaje vidljiv, preuzimanje se gasi |
| `POST /dokumenti/:id/pregled` | otvara pregled i vraća njegov ID |
| `GET /pregledi/:kod`, `GET /pregledi/:kod/fajl` | samo sopstveni pregled |
| `POST /pregledi/:kod/izjasnjenje` | `{izjasnjenje: "procitao" \| "pogledao", strana}` |
| `POST /pregledi/:kod/preuzimanje` | `{sha256}` napravljenog primerka |
| `GET /neizjasnjeni` | pregled koji čeka izjašnjenje |
| `POST /neslaganja` | `{objekat: "sednica" \| "dokument", objekat_id, opis}` |
| `POST /neslaganja/:id/resi` | `{napomena}` |
| `POST /posta/sazetak` | šalje dnevni sažetak odmah |

## Admin

Nijedan odgovor ne sadrži naslov, opis, tekst ni fajl dokumenta.

| Ruta | Opis |
|---|---|
| `GET /admin/pregled` | brojevi, upozorenja, poslednje iz loga |
| `GET /admin/nalozi` | nalozi |
| `POST /admin/nalozi` | `{ime, prezime, email, uloga: "korisnik" \| "admin", telo_id?}` → `{id}`; admin ne može biti član tela |
| `POST /admin/adresar` | `{odeljak, telo_id?, okrug?, jedinica?, funkcija, ime, prezime, email, telefon}` → `{id}` |
| `POST /admin/adresar/:id` | ista polja, bez `odeljak`, `telo_id` i `okrug`; samo kontakt bez naloga |
| `POST /admin/adresar/:id/ukloni`, `/vrati` | kontakt bez naloga; red ostaje u bazi |
| `POST /admin/adresar/clan/:korisnik_id` | `{funkcija, jedinica?, telefon}` za člana sa nalogom, u telu u kome je sada |
| `POST /admin/nalozi/:id/zakljucaj` | `{razlog}` |
| `POST /admin/nalozi/:id/otkljucaj`, `/deaktiviraj` | |
| `GET /admin/tela` | tela sa članovima i istorijom |
| `POST /admin/tela` | `{naziv, oznaka, opis?}` → `{id}`; oznaka: 2 do 8 latiničnih slova i cifara |
| `POST /admin/tela/:id/ugasi` | završava članstva; odbija se dok telo ima objave na potvrdi ili doradi |
| `POST /admin/clanstvo` | `{korisnik_id, telo_id}` |
| `POST /admin/clanstvo/:id/ukloni` | završava članstvo |
| `GET /admin/dokumenti` | metapodaci dokumenata |
| `GET /admin/upozorenja`, `POST /admin/upozorenja/:id/resi` | |
| `POST /admin/izvor` | `{kod?, sha256?}` → kome je izdat primerak; upisuje se u log |
| `GET /log/izbori` | vrednosti za filtere |
| `GET /log/lanac?od_id=` | sirov log za proveru lanca, po 2500 zapisa |
| `POST /admin/demo-reset` | samo u demo režimu, najviše jednom u 5 minuta |
