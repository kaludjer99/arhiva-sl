# Bezbednost prototipa

Prototip nije za prave podatke. Ograničenja su u [SIMULIRANO.md](SIMULIRANO.md).

## Ko šta vidi

Pravila su u `src/core/prava.ts`, a proverava ih server na svakoj ruti.

| | Kačilac | Član tela | Ostali korisnici | Admin |
|---|---|---|---|---|
| Nacrt | da | ne | ne | ne |
| Čeka potvrdu, vraćeno | da | da | ne | samo metapodaci |
| Objavljeno | da | da | da | samo metapodaci |
| Original pre isteka cenzure | da | ne | ne | ne |
| Naziv sakrivenog dela | da | ne | ne | ne |
| Kome je izdat primerak | ne | ne | ne | da, uz upis u log |

Adresar (ime, funkcija, telefon i mejl trenutnih članova tela, koordinatora i ostalih) vide svi prijavljeni, a uređuje ga samo admin. Istoriju članstva i dalje vide samo članovi tog tela i admin.

Metapodaci su: telo, broj, tip, interni ID, datumi, ko je okačio i potvrdio, stanje.

## Sporedna vrata

- **Log** čitaju admini, pa u njega ne ulazi slobodan tekst korisnika (razlog vraćanja, opis neslaganja, napomena), naslov ni naziv sakrivenog dela. Svaki novi zapis mora da poštuje isto pravilo.
- **Pretraga** vraća dokument samo ako je pogodak u trenutno javnom stanju. Zato ni kačilac ne može da pretražuje sakriven tekst.
- **Sličica** je uvek od javnog stanja.
- **Obaveštenja i mejlovi** sadrže telo, tip, broj i link, nikad naslov.
- **Fajlovi** se šalju sa `no-store`, a pregled može da otvori samo onaj ko ga je napravio.

## Sesije i zahtevi

- Kolačić sesije je `HttpOnly; Secure; SameSite=Strict`. U bazi je samo njegov SHA-256.
- Sesija ističe posle 8 sati neaktivnosti, a najkasnije posle 24 sata.
- Izmene traže zaglavlje `X-Arhiva` i, uz prijavu, CSRF token.
- Deset pogrešnih demo lozinki sa iste adrese za 15 minuta blokira nove pokušaje.
- CSP ne dozvoljava `unsafe-inline` ni spoljne domene (`public/_headers`).

## Upozorenja adminima

Nastaju u `functions/_lib/upozorenja.ts`: više od 40 otvaranja za sat, prijava iz nove zemlje, više od 5 neuspešnih prijava za 15 minuta. Isto upozorenje za istu osobu se ne ponavlja dok je prethodno sveže i nerešeno.

## Log

Svaki zapis sadrži SHA-256 prethodnog. Zapis i radnja idu u istu transakciju. Kod nigde ne menja i ne briše log, osim demo reseta. Lanac otkriva naknadnu izmenu, ali ne i zamenu celog lanca: za to služi sidrenje van sistema, koje je ovde simulirano.

## Šta proveravaju testovi

`tests/api` pokriva: admin ne dobija naslove, opise ni slobodan tekst; original pre roka dobija samo kačilac; pretraga ne otkriva sakriveno; četiri oka; potvrdu čitanja; upozorenja; zaključavanje; otkrivanje izmenjenog zapisa; da nijedna ruta ne briše; i da reset vraća početno stanje.

Ne pokrivaju interfejs: zabranu kopiranja i štampe, izgled žiga i blokadu zatvaranja pregleda treba proveriti ručno.
