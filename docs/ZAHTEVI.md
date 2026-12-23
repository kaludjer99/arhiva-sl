# Arhiva-SL: zahtevi za prototip (Deo A, sažetak master prompta)

Izvor: master prompt korisnika. Ovde je sažet radi lakšeg rada; u slučaju sumnje važi originalni prompt. Odluke donete posle prompta su u `docs/PLAN.md`.

## Opšte
- Prototip samo za prikazivanje: demo nalozi, sistem dolazi napunjen primerima, kačenje isključeno (čarobnjak bez čuvanja), sve ostalo radi.
- Pozadina može biti pojednostavljena (odluka korisnika); sve simulirano: `// PROTOTIP:` u kodu i `docs/SIMULIRANO.md`.
- Tekst interfejsa na srpskom; nigde em crta (U+2014).
- Ćirilica podrazumevano, prekidač za latinicu (transliteracija), pamti se po korisniku; sadržaj se prikazuje kako je unet.
- Pretraga neosetljiva na pismo i dijakritike.
- Datumi `3.12.2026.`, 24h, Europe/Belgrade za prikaz, UTC za čuvanje.

## Principi
- Ništa se ne briše (povlačenje, van snage, deaktivacija). Nema dugmeta za brisanje.
- Svaka akcija u log (append-only, hash lanac).
- Server odlučuje o pravima.
- Original cenzurisanog dokumenta nikad ne napušta server prema nekome bez prava.

## Uloge
- **Korisnik**: član jednog ili više tela; čita sve dokumente svih tela (osim originala cenzure); kači samo za svoja tela; potvrđuje objave drugih članova svog tela; vidi članove svog tela sa istorijom.
- **Admin**: nije korisnik, nije član tela; jedini upravlja nalozima i članstvom, zaključava; NE vidi sadržaj, pregled, sličicu, tekst ni NASLOV dokumenta (samo telo, broj, tip, interni ID, datume); vidi metapodatke i ceo log; prima upozorenja; jedini pokreće utvrđivanje izvora curenja (u log, vidljivo ostalim adminima).
- Gost bez naloga: samo ručno ime u poimeničnom glasanju ("nije korisnik sistema").

## Tela
Puno ime, kratka oznaka (KOORD, PLEN), opis, datum osnivanja, status aktivno/ugašeno (arhiva ostaje vidljiva). Pravi samo admin.

## Adresar i strana o projektu (dodato 23.12.2026)
- Tab "Adresar": sve funkcije svih tela sa imenom i prezimenom, telefonom i mejlom; svi opštinski koordinatori, Stalni izvršni odbor, Sekretarijat, sekretari programskih grupa i ostali.
- Adresar bez članova programskih grupa (samo sekretari); grupe mogu da se sakriju; isti broj telefona svuda; admin uređuje kontakte.
- Glavni meni su ikonice, a naziv se vidi kod izabrane i otvara se pored ikonice pri prelasku mišem.
- Strana o celom projektu, van glavnog menija, kroz izdvojenu ikonicu: ideja, sve funkcije i pravila, za testere i za programere koji preuzimaju projekat (`docs/O-PROJEKTU.md`).

## Model
Korisnik je član najviše jednog tela u isto vreme (baza to sprečava jedinstvenim indeksom nad aktivnim članstvom; istorija ranijih članstava ostaje).

Telo → Sednica → Zapisnik, Tačke (→ Glasanja → Odluka), Prilozi. Dokument može i van sednice.
- Tačka: redni broj, naziv, opis (opciono), vrsta (informativna/diskusija/odlučivanje), 0..n glasanja; tačke bez glasanja bez praznih polja.
- Sednica: telo, redni broj u godini, datum i vreme, mesto/online, prisutni na početku, predsedavajući, zapisničar; status nacrt → čeka potvrdu → objavljena.
- Glasanje: predmet, tačka, prisutni u trenutku, za/protiv/uzdržani, ishod usvojeno/odbijeno (odbijena se beleže jednako), veza ka odluci; poimenično (za/protiv/uzdržan/nije glasao, članovi + ručno dodati gosti; zbir se računa).
- Ručni podaci: oznaka "Uneto ručno. Merodavan je tekst dokumenta."; "Prijavi neslaganje" na sednici i odluci (ide kačiocu i potvrđivaču, otvorena/rešena); ispravka = nova verzija zapisa.
- Odluka: broj `OZNAKA-GGGG-NNN` po telu i godini bez rupa; datum sednice i datum kačenja odvojeno; status važeća/izmenjena/van snage; veze "menja", "stavlja van snage"; obrnuta strana "izmenjena odlukom Z".
- Dokument: tip (zapisnik, odluka, prilog, saopštenje), naslov, opis, telo, sednica, kačio, potvrdio; verzije (SHA-256 originala, SHA-256 prethodne, obavezan razlog, "zamenjena verzijom N"); "Dozvoli preuzimanje" (podrazumevano ne; preuzimanje uvek PDF sa žigom; originalni format samo kačiocu); "Zahteva potvrdu čitanja".

## Kačenje (demo čarobnjak, ništa se ne čuva)
Formati: PDF, Word, Excel, PowerPoint, JPG, PNG; nema audio/video. Koraci: 1 telo i sednica; 2 sednica, tačke, glasanja (čekboks poimenično); 3 fajlovi ("Koristi primer fajla"); 4 cenzura (čekboks + rok, napomena o editoru); 5 opcije; 6 pregled i "Pošalji na potvrdu" → poruka "Ovo je demo. U pravom sistemu dokument bi sada čekao potvrdu drugog člana tela [ime tela]. Ništa nije sačuvano." + link ka primeru koji čeka potvrdu.

## Četiri oka (radi stvarno nad seed primerima)
Čeka potvrdu: vidi samo kačilac i članovi tela. Ostali članovi dobijaju zahtev (zvonce + mejl), prvi koji potvrdi zatvara. Potvrđivač vidi cenzurisanu verziju i čekboks "Proverio/la sam da se uneti podaci slažu sa dokumentom." Odbijanje uz obavezan razlog vraća kačiocu. Kačilac ne može sam sebi. Telo sa jednim članom: upozorenje. Tek posle potvrde: objava, lanac, obaveštenja, fid.

## Cenzura
Rok određuje kačilac; pre roka original vidi samo kačilac (ni članovi, ni potvrđivač, ni admin). Svaki deo svoj rok. Kačilac može skratiti/produžiti; u log i vidljivo svima ("Rok cenzure produžen 2 puta, poslednji put 3.12.2026."). Rok teče i ako kačilac ode. Posle roka automatski sledeće stanje. SHA-256 originala objavljen odmah (tehnički detalji); posle otkrivanja zelena oznaka "Otkriveni original odgovara otisku objavljenom [datum]."
Prototip: unapred pripremljena cenzurisana (slike strana sa crnim poljima) i original; oznaka "Cenzurisano do 15.3.2027."; traka "Delovi ovog dokumenta su sakriveni do [datum]. Original vidi samo osoba koja ga je okačila."; kačilac vidi "Vidite original. Ostali korisnici vide cenzurisanu verziju do [datum]." i "Skrati rok"/"Produži rok". Seed: budući rok, istekla ("Cenzura istekla [datum]. ..."), dva roka ("Delimično otkriveno: preostali delovi skriveni do [datum]"), produžen dva puta.
Sporedna vrata: API, pretraga (samo vidljiv tekst), sličice (cenzurisana), obaveštenja (nikad sadržaj), keš (`no-store`).

## Žig
Svako otvaranje = ID pregleda (npr. `7KQ-4MX-92P`), u log sa korisnikom, vremenom, verzijom, stanjem cenzure. Vidljivo: dijagonalno ime i prezime, datum i vreme, ID; podnožje "Arhiva-SL · [broj] · [ime] · [ID] · strana X/Y"; QR ka "Proveri dokument". ID i u metapodacima PDF-a. Pregled: bez kopiranja, desnog klika i štampe kad preuzimanje nije dozvoljeno. Utvrđivanje izvora (admin): ID ili fajl → ko, kada, broj (ne naslov), verzija, stanje; log + obaveštenje adminima.

## Ko je video i potvrda čitanja
"Videlo 37 osoba" → spisak (ime, telo, prvo i poslednje otvaranje), vidljivo svim korisnicima.
Potvrda čitanja: svako ko otvori mora: "Pročitao/la sam ceo dokument" ili "Samo sam pogledao/la, nisam pročitao/la sve". Ne može se zatvoriti (nema X, Nazad, klik van, Esc); traka dole uvek vidljiva; navigacija blokirana sa porukom "Pre zatvaranja izjasnite se da li ste pročitali dokument."; `beforeunload`; pri sledećem učitavanju isti pregled. Pre poslednje strane upozorenje "Niste prošli kroz sve strane dokumenta. Da li ste sigurni?"; dosegnuta strana u log. Status ✓ pročitao / ◐ pogledao. Nova verzija: ponovo; "potvrdio/la prethodnu verziju (v1)".

## Log
Sve akcije (prijave uspešne i neuspešne, odjava, otvaranje, preuzimanje, kačenje, potvrda, odbijanje, verzija, status odluke, rok cenzure, prelazak cenzure, izjašnjenje sa stranom, neslaganje, nalozi i članstvo, zaključavanje, utvrđivanje izvora, provera dokumenta, sidrenje, upozorenja). Polja: vreme UTC, ko, akcija, objekat (telo, dokument ID i broj, verzija), IP, zemlja (`CF-IPCountry`), uređaj, JSON.
Lanac `hash = SHA-256(prethodni_hash || kanonski_JSON)`, strana "Integritet" (zeleno / mesto prekida). Sidrenje jednom dnevno.
Pretraga (admin): filteri osoba, telo, dokument, vrsta (višestruko), period (danas, 7, 30, prilagođeno), zemlja; slobodan tekst; straničenje, sortiranje; klik filtrira; "Prikaži istoriju" na osobi i dokumentu; CSV. Korisnici: sopstvene akcije i istorija dokumenta.

## Provera i bezbednost naloga
"Proveri dokument": fajl, kod ili QR → ✓ "Ovo je verna kopija dokumenta [broj], verzija N, okačenog [datum] od tela [telo]." / ⚠ "Dokument postoji u arhivi, ali ovaj fajl nije njegova verna kopija (izmenjen je)." / ✗ "Ovaj dokument ne postoji u arhivi." + "Tehnički detalji". Korisnik ne saznaje kome je primerak izdat.
Oznaka "✓ Verodostojan dokument · okačeno 3.12.2026. u 14:05 · potvrdio/la [ime]".
Upozorenja: više od 40 otvaranja za sat, nova zemlja, više od 5 neuspešnih prijava za 15 min, prekid lanca ili neuspelo sidrenje.
Zaključavanje: korisnik sam ("Zaključaj moj nalog", "Ovo nisam ja" iz mejla), admin bilo koji; poništava sesije; otključava samo admin. "Moji uređaji". Nalog se nikad ne briše.

## Fid i obaveštenja
Fid: kartica = sednica kao celina ili samostalan dokument; telo, tip, datum, brojevi, sličica (trenutno stanje), oznake (cenzurisano do, potvrda čitanja, nova verzija, van snage), nepročitano. Svoje telo uvek praćeno; ostala po izboru ("Prati"). Filteri: sva tela, tip, period.
Kanali: zvonce, mejl (samo gde piše). Nikad naslov ni sadržaj u obaveštenju.
Tabela: objava → pratioci (fid, zvonce, sažetak); čeka potvrdu → ostali članovi (zvonce, mejl); odbijen → kačilac (zvonce, mejl); potvrđen → kačilac (zvonce); nova verzija/van snage → pratioci + oni koji su otvarali (fid, zvonce); istekla cenzura → pratioci (fid, zvonce); promenjen rok → oni koji su otvarali (zvonce); rok ističe za 7 dana → kačilac (zvonce); neslaganje → kačilac i potvrđivač (zvonce, mejl); član dodat/uklonjen → članovi tela (zvonce); nov uređaj, zaključan nalog, lozinka → korisnik (zvonce, mejl); sumnjivo ponašanje, lanac, sidrenje → admini (zvonce, mejl).
Dnevni sažetak: podrazumevano isključen, traka "Želite svakog jutra pregled novih dokumenata mejlom? [Uključi] [Ne, hvala]" + podešavanje.
Mejlovi: "Moja pošta (demo)".

## Prijava u prototipu
Zajednička `DEMO_PASSWORD` (ograničenje pokušaja po IP-ju), zatim spisak demo naloga sa ulogom i rečenicom šta je zanimljivo, prijava jednim klikom. Sesija `HttpOnly; Secure; SameSite=Strict`, u bazi, 8 h neaktivnosti + apsolutni istek; CSRF; CSP bez `unsafe-inline`; nijedan spoljni resurs; `no-store`, `nosniff`.

## Izgled
Ozbiljno, institucionalno. Tamnoplava/grafitna, toplo bela pozadina, jedna prigušena akcentna (tamnozlatna ili bordo). Zelena samo verodostojnost i potvrde, žuta upozorenja, crvena kritično. IBM Plex Sans (tekst) i IBM Plex Serif (naslovi, brojevi odluka), lokalno. Mnogo praznog prostora, čiste tabele, bez senki i gradijenata. Prilagođeno telefonu, prvo računar.

## Demo podaci
5 tela (Izvršni odbor, prošireni sastav; Izvršni odbor, stalni sastav; Nadzorni odbor; Programska grupa; Sekretarijat; svaki korisnik u jednom), oko 30 korisnika, 2 admina, članstvo u više tela, deaktiviran nalog, promena članstva; 12 do 15 sednica kroz mesece; tačke sa i bez glasanja; više glasanja po sednici, poimenično, odbijeno, gost; odluke sa vezama menja i van snage; cenzura: budući rok, istekla, dva roka, produžen dva puta; dve verzije sa razlogom; povučen dokument; potvrda čitanja sa mešanim statusima; dve sednice na potvrdi; otvorena i rešena prijava neslaganja; nekoliko hiljada zapisa loga sa upozorenjima; dnevna sidrenja; ćirilični PDF-ovi (zaglavlje, broj, datum, tačke, glasanje, potpisi), jedan Word prilog, jedna slika. Sve izmišljeno.

## Kontrolna lista prihvatanja
- Admin nijednim API pozivom ne dobija sadržaj, tekst, sličicu ni naslov.
- Pre roka original samo kačiocu; pretraga, sličice, mejlovi, metapodaci ne otkrivaju cenzurisano.
- Cenzura jasno označena i do kada; posle roka original sam.
- Kačenje ne upisuje ništa; svi primeri postoje posle seed-a.
- Noćni reset vraća demo u početno stanje.
- Promena roka na dokumentu i u logu.
- Objava tek posle potvrde drugog člana.
- Svako otvaranje: jedinstven ID pregleda i žig sa imenom.
- "Proveri dokument": tačan od tri odgovora.
- Pregled sa potvrdom čitanja ne može da se zatvori bez izjašnjenja; vraća se pri sledećem dolasku.
- Lanac loga otkriva ručno izmenjen zapis.
- Nijedan endpoint ne briše dokument, verziju, zapis loga ni nalog (osim demo reseta).
- Tačke bez glasanja uredno prikazane.
- "одлука" nalazi "odluka" i obrnuto.
- Nijedan zahtev na spoljni domen.
