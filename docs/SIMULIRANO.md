# Šta je u prototipu simulirano

U kodu je svako takvo mesto označeno sa `PROTOTIP:`. Pravo rešenje opisuje [PRODUKCIJA.md](PRODUKCIJA.md).

| Oblast | U prototipu | Šta to znači |
|---|---|---|
| Prijava | zajednička demo lozinka, pa izbor naloga | nema ličnih lozinki, pozivnica ni 2FA |
| Nov nalog | admin ga pravi stvarno, ali se pozivnica ne šalje: nalog se odmah vidi na spisku demo naloga | briše ga noćni reset, kao i nova tela |
| Neuspešne prijave | beleže se samo pokušaji ulaska u zaključan ili deaktiviran nalog | pogrešna demo lozinka nije vezana za osobu, pa ne pravi upozorenje |
| Kačenje | čarobnjak kroz svih šest koraka, ništa se ne šalje ni čuva | novi dokumenti i verzije ne mogu da nastanu |
| Ponovno slanje vraćene sednice | samo je vraća na potvrdu | sadržaj se ne menja |
| Cenzura | cenzurisane verzije su napravljene unapred; server bira koju šalje | nema editora za sakrivanje; izbor po roku je pravi |
| Žig | crta ga pregledač | tehnički vešt korisnik može da dođe do PDF-a bez žiga (samo onog koji sme da vidi) |
| Dosegnuta strana, otisak preuzetog primerka | javlja ih pregledač | server im veruje |
| Fajlovi | nešifrovani, u bazi D1 | nema zaštite od brisanja na nivou skladišta |
| Mejlovi | upisuju se u "Moja pošta (demo)" | ništa se ne šalje napolje |
| Dnevni sažetak | šalje se na dugme i pokriva 14 dana | uključivanje se pamti samo do noćnog reseta; ne stiže sam |
| Noćni posao (sidrenje, istekli rokovi, podsetnik 7 dana ranije) | radi ga prvi zahtev posle 02:00, odmah posle reseta | bez poseta se ne izvršava; otkrivanje posle roka ne zavisi od njega |
| Sidrenje | potvrda vremenskog žiga je izmišljena | ne dokazuje ništa trećoj strani |
| Provera lanca | radi je pregledač admina na zahtev | prekid lanca se vidi na strani "Integritet", ali sam ne pravi upozorenje |
| Upis u log | nije serijalizovan | od dva istovremena upisa jedan može da vrati grešku |
| Zemlja | iz `CF-IPCountry`; lokalno uvek RS | iza VPN-a je zemlja VPN-a |
| Adresar | ljudi, telefoni i mejlovi su izmišljeni; nazivi programskih grupa i plenuma su primeri; tela su dopunjena ljudima bez naloga | članstvo i uređivanje kod admina rade stvarno; broj telefona je isti kod svih |
| Programske grupe | sednice su grupama dodeljene kao primer, a pri kačenju se grupa još ne bira | izbor praćenih grupa, fid, obaveštenja i sažetak rade stvarno |
| Podaci | noćni reset i dugme kod admina vraćaju početno stanje | reset je jedino mesto koje briše podatke |

## Zahtevi koji još nisu urađeni

- Ono što traži Jedinstveni poslovnik (kvorum po telu, veto, rok za zapisnik, uvid Nadzornog odbora u poverljivo): spisak je u [O-PROJEKTU.md](O-PROJEKTU.md).
- Ispravka zapisa menja vrednosti postojećih stavki; tačka, glasanje ili glasač se ne mogu dodati ni ukloniti.
- Prijava neslaganja na dokumentu rešava se napomenom; ispravka zapisa zatvara samo prijave na sednici.
