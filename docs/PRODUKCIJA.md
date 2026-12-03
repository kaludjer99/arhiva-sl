# Arhiva-SL: produkciona specifikacija (Deo B)

Ovaj dokument opisuje pravi sistem, koji će biti napisan na drugom steku i na drugom serveru. Prototip na Cloudflare-u (Deo A) služi samo za prikazivanje; njegov API, model podataka i frontend su pravljeni tako da se mogu preneti ovamo bez prepisivanja logike. Šta je u prototipu samo simulirano: `docs/SIMULIRANO.md`.

## B1. Šta se menja u odnosu na prototip

| Oblast | Prototip | Produkcija |
|---|---|---|
| 2FA | nema | **obavezna za sve**: aplikacija za kodove (TOTP) i sigurnosni ključevi / passkey (WebAuthn); za admine samo sigurnosni ključ |
| Prijava | zajednička demo lozinka i izbor demo naloga | pozivnica od admina, jednokratni link za lozinku, PBKDF2/Argon2, ograničenje pokušaja |
| Kačenje | isključeno, samo prikaz čarobnjaka | potpuno, sa proverom tipa fajla po sadržaju i ograničenjem veličine |
| Konverzija Office → PDF | nema (demo fajlovi su već PDF) | uvek automatski, Gotenberg u izolovanom kontejneru bez pristupa mreži |
| Cenzura | unapred pripremljene verzije, samo prikaz | potpuni mehanizam iz B1a |
| Žig | crta ga pregledač preko strane (prototip) | server rasterizuje i utiskuje vidljivi i **forenzički žig u pikselima** otporan na fotografisanje i kompresiju |
| Glavni ključ | nema šifrovanja u prototipu | KMS / HashiCorp Vault; rezervna kopija ključa podeljena **Šamirovom šemom 3 od 5** među osobama od poverenja (ne iz istog tela, ne iz istog grada) |
| Sidrenje | simulirano | više nezavisnih TSA službi; po potrebi kvalifikovani pružalac ako zatreba pravna težina |
| Skladište | D1 (prototip) | S3-kompatibilno sa **Object Lock** (WORM) |
| Rezervne kopije | nema | dnevne, šifrovane, kod drugog provajdera u drugoj zemlji, pravilo 3-2-1, mesečna proba vraćanja |
| Brisanje arhive | ne postoji | i dalje ne postoji u aplikaciji; radi se isključivo sistemski, van aplikacije, po proceduri |

### B1a. Kako cenzura stvarno radi

- Onaj ko kači u editoru (u pregledaču) označava pravougaonike po stranama; svaki pravougaonik ima svoj rok (podrazumevano isti za sve).
- Server (MuPDF) za svaki skup rokova d1 < d2 < ... < dn pravi stanja S0 (sve sakriveno), S1, ..., Sn = original. U svakom stanju osim originala strane sa cenzurom se rasterizuju i oblasti se popunjavaju na pikselima: tekst ispod fizički ne postoji, nema tekstualnog sloja, metapodaci PDF-a se brišu.
- Za pretragu se za svako stanje čuva samo tekst van sakrivenih oblasti; sličice se prave od trenutnog stanja.
- Zakazani posao prelazi na sledeće stanje kad rok istekne: menja aktivno stanje, indeks pretrage, upisuje u log, šalje obaveštenja.
- Hash originala se objavljuje odmah (commitment), pa se pri otkrivanju može dokazati da je original isti.
- Nikad ne preklapati cenzuru preko originala u pregledaču.

## B2. Preporučeni stek

- **Backend: Go.** Jedan binarni fajl, brz, odlična kriptografija u standardnoj biblioteci, malo zavisnosti.
- **Baza: PostgreSQL** (log sa lancem u posebnoj šemi, uloga baze bez prava na UPDATE/DELETE nad logom).
- **Fajlovi:** S3-kompatibilno skladište sa Object Lock.
- **Prijava: Keycloak** (2FA, WebAuthn, politike lozinki, zaključavanje).
- **Konverzija: Gotenberg.** **Cenzura i žig: MuPDF.**
- **Frontend: SvelteKit** (preuzima komponente iz prototipa).
- **Hosting:** iznajmljeni server u EU (npr. Nemačka ili Finska); rezervne kopije kod drugog provajdera u drugoj zemlji.

## B3. Alternative

| Deo | Prvi izbor | Alternative |
|---|---|---|
| Backend | Go | Kotlin/Java + Spring Boot (ako tim zna Javu), C# + .NET, TypeScript + NestJS (isti jezik kao frontend), Rust (najbezbedniji, najsporiji razvoj) |
| Baza | PostgreSQL | MariaDB, samo ako tim već radi sa njom |
| Skladište | S3 sa Object Lock kod EU provajdera | sopstveni server sa Garage ili SeaweedFS (proveriti podršku za zaštitu od brisanja) |
| Prijava | Keycloak | Authentik, Zitadel, Ory |
| Office → PDF | Gotenberg | OnlyOffice konverter (vernije Word formatiranje) |
| Cenzura i žig | MuPDF | PDFium; qpdf + ImageMagick |
| Frontend | SvelteKit | React/Next.js, Vue/Nuxt, Angular |
| Hosting | Nemačka, Finska | Švajcarska, Holandija, Francuska |
| Vremenski žigovi | besplatne RFC 3161 službe | komercijalni kvalifikovani pružaoci |

Najvažnije pravilo izbora: tim koji će sistem održavati godinama mora dobro da zna jezik.

## B4. Operativna bezbednost

- Pristup serveru imaju najmanje dve osobe (nikad samo jedna), svaki ulazak se beleži i javlja ostalima.
- Iskrena napomena: ko ima potpunu kontrolu nad serverom dok sistem radi, tehnički može doći do sadržaja, jer server mora da vidi dokument da bi napravio žig i cenzuru. Zato je broj takvih ljudi minimalan, a njihovi pristupi su vidljivi.
- Redovno ažuriranje, skeniranje zavisnosti, nezavisna bezbednosna provera pre puštanja u rad.
- Plan za incidente: šta se radi kad se sumnja na curenje, krađu naloga, kompromitovan server (zaključavanje, rotacija ključeva, obnova iz kopije).
- Dugoročno čuvanje: svaki dokument se dodatno čuva u **PDF/A** formatu.
- GDPR: evidencija obrade ličnih podataka, rok čuvanja logova, prava korisnika.

## B5. Kasnije (nije deo prve verzije)

- kalendar sednica i dnevni red unapred
- digitalni potpis zapisnika (predsedavajući i zapisničar)
- predlog vrednosti glasanja čitanjem teksta dokumenta, isključivo lokalno na serveru, uz ljudsku potvrdu
- statistika po telima
