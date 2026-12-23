// Seed: pravi kompletan demo (tela, ljudi, sednice, dokumenti, PDF-ovi, pregledi, log sa lancem)
// i puni D1. Upotreba: npm run seed            (lokalna baza)
//                      npm run seed -- --remote (Cloudflare)
//                      npm run seed -- --samo-sql (samo SQL fajlovi, bez punjenja)
import { createHash } from 'node:crypto';
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { execFileSync } from 'node:child_process';
import { normalizuj, uLatinicu } from '../../src/core/pismo';
import { POCETNI_HASH, hashZapisa, type ZapisZaLanac } from '../../src/core/lanac';
import { trenutniRokovi, vidljivaVerzija } from '../../src/core/cenzura';
import { zbirGlasova } from '../../src/core/pomocno';
import { TABELE_ZA_RESET } from '../../functions/_lib/demo/tabele';
import { lok, plusDana, rng, p, st, tekstBlokova, type Blok } from './model';
import { KORISNICI, TELA, SEDNICE, SAMOSTALNI, GOST, SADA, type SednicaDef, type OdlukaDef, type PrilogDef, type GlasanjeDef } from './podaci';
import { napraviKontakte, PROGRAMSKE_GRUPE } from './adresar';
import { nacrtaj, uJpeg, slicica, pdfOdStrana, pdfOdSlike, listaPrisutnih, docx, type Zaglavlje } from './crtanje';

const R = rng(20261203);
const IZLAZ = join(process.cwd(), 'scripts/seed/out');
mkdirSync(IZLAZ, { recursive: true });
const sha = (b: Uint8Array | Buffer) => createHash('sha256').update(b).digest('hex');

// ---------------------------------------------------------------- tabele u memoriji
type Red = Record<string, unknown>;
const T: Record<string, Red[]> = {};
const dodaj = (tabela: string, red: Red) => { (T[tabela] ??= []).push(red); return red; };
const sledeciId: Record<string, number> = {};
const id = (tabela: string) => (sledeciId[tabela] = (sledeciId[tabela] ?? 0) + 1);

// ---------------------------------------------------------------- fajlovi
interface Fajl { id: number; sha: string; velicina: number }
const fajlovi: { id: number; mime: string; ime: string; podaci: Uint8Array }[] = [];
function fajl(podaci: Uint8Array, mime: string, ime: string): Fajl {
  const f = { id: id('fajl'), mime, ime, podaci };
  fajlovi.push(f);
  return { id: f.id, sha: sha(podaci), velicina: podaci.length };
}

// ---------------------------------------------------------------- korisnici i tela
const teloPo = Object.fromEntries(TELA.map((t) => [t.oznaka, t]));
const kor = Object.fromEntries(KORISNICI.map((k) => [k.id, k]));
const imePrezime = (kid: number) => `${kor[kid].ime} ${kor[kid].prezime}`;
const email = (kid: number) => normalizuj(`${kor[kid].ime}.${kor[kid].prezime}`).replace(/\s/g, '') + '@arhiva-sl.test';
const UREDJAJI = ['Chrome, Windows', 'Firefox, Windows', 'Safari, iOS', 'Chrome, Android', 'Safari, macOS', 'Edge, Windows'];
const uredjajKor: Record<number, string[]> = {};
const ipKor: Record<number, string> = {};

for (const t of TELA) dodaj('telo', { id: t.id, naziv: t.naziv, oznaka: t.oznaka, opis: t.opis, osnovano: t.osnovano, status: 'aktivno' });
for (const k of KORISNICI) {
  dodaj('korisnik', {
    id: k.id, uloga: k.uloga, ime: k.ime, prezime: k.prezime, email: email(k.id),
    aktivan: k.aktivan === false ? 0 : 1, zakljucan: k.zakljucan ? 1 : 0,
    zakljucan_vreme: k.zakljucan ? '2026-11-30T08:15:00Z' : null, zakljucao_id: k.zakljucan ? 32 : null,
    kreiran: k.uloga === 'admin' ? '2023-03-01T09:00:00Z' : '2023-03-01T09:00:00Z', deaktiviran: k.deaktiviran ?? null,
    pismo: 'cir', dnevni_sazetak: 'neodluceno', lozinka_hash: null, totp_tajna: null,
    demo_opis: k.opis ?? null, demo_redosled: k.redosled ?? null,
  });
  uredjajKor[k.id] = R.promesaj(UREDJAJI).slice(0, R.ceo(1, 2));
  ipKor[k.id] = `${R.izbor(['192.0.2', '198.51.100', '203.0.113'])}.${R.ceo(10, 250)}`;
  for (const cl of k.tela) {
    dodaj('clanstvo', {
      id: id('clanstvo'), telo_id: teloPo[cl.oznaka].id, korisnik_id: k.id, od: cl.od.length === 10 ? cl.od + 'T09:00:00Z' : cl.od,
      do: cl.do ?? null, dodao_id: 31, uklonio_id: cl.do ? 31 : null,
    });
  }
}
for (const k of napraviKontakte()) dodaj('kontakt', { ...k });
// Pravilo: niko nije član više od jednog tela u isto vreme.
for (const k of KORISNICI) {
  const t = k.tela.map((c) => ({ od: c.od.length === 10 ? c.od + 'T09:00:00Z' : c.od, do: c.do ?? '9999' })).sort((a, b) => a.od.localeCompare(b.od));
  for (let i = 1; i < t.length; i++) if (t[i].od < t[i - 1].do) throw new Error(`Korisnik ${k.id} je u više tela istovremeno.`);
}
const clanovi = (oznaka: string, kada: string) =>
  KORISNICI.filter((k) => k.tela.some((t) => t.oznaka === oznaka && (t.od.length === 10 ? t.od + 'T09:00:00Z' : t.od) <= kada && (!t.do || t.do > kada))).map((k) => k.id);

// ---------------------------------------------------------------- događaji za log
interface Dogadjaj {
  vreme: string; korisnik_id: number | null; akcija: string; telo_id?: number | null; dokument_id?: number | null;
  dokument_broj?: string | null; verzija?: number | null; podaci?: Record<string, unknown>; zemlja?: string; uredjaj?: string; ip?: string;
}
const dogadjaji: Dogadjaj[] = [];
const dog = (d: Dogadjaj) => dogadjaji.push(d);

// ---------------------------------------------------------------- dokumenti
interface Dok {
  id: number; broj: string; tip: string; naslov: string; teloOz: string; sednicaId: number | null; status: string;
  okacio: number; okaceno: string; potvrdio: number | null; potvrdjeno: string | null;
  verzije: { id: number; broj: number; brojStrana: number; cenzurisana: boolean; okaceno: string; deloviIds: number[]; stanja: { id: number; otkriveni: number[] }[]; delovi: { id: number; oznaka: string; pocetniRok: string }[] }[];
  zahtevaPotvrdu: boolean; dozvoliPreuzimanje: boolean;
}
const dokumenti: Dok[] = [];
const dokPoKljucu: Record<string, Dok> = {};
const brojaci: Record<string, number> = {};
const sledeciBroj = (kljuc: string) => (brojaci[kljuc] = (brojaci[kljuc] ?? 0) + 1);

function zaglavlje(oznaka: string, broj: string, datum: string): Zaglavlje {
  return { telo: teloPo[oznaka].naziv, broj: broj.startsWith('PRIVREMENI') ? 'додељује се при објави' : broj, datum };
}

async function napraviVerziju(
  d: Dok, brojVerzije: number, blokovi: Blok[], format: 'pdf' | 'docx' | 'jpg', okaceno: string, razlog: string | null,
  cenzura: PrilogDef['cenzura'] | undefined, prethodniSha: string | null, slikaImena?: string[],
): Promise<{ sha: string }> {
  const zag = zaglavlje(d.teloOz, d.broj, okaceno);
  let pdf: Uint8Array;
  let izvorni: Fajl | null = null;
  let prvaStrana: Buffer;
  let brojStrana: number;
  let tekst = '';
  if (format === 'jpg') {
    const cv = await listaPrisutnih(slikaImena ?? [], `${teloPo[d.teloOz].naziv}, ${d.naslov}`);
    const jpg = await uJpeg(cv, 78);
    izvorni = fajl(jpg, 'image/jpeg', `${d.broj}.jpg`);
    pdf = await pdfOdSlike(jpg, cv.width, cv.height);
    prvaStrana = await slicica(cv);
    brojStrana = 1;
    tekst = 'Листа присутних ' + (slikaImena ?? []).join(' ');
  } else {
    const strane = nacrtaj(blokovi, zag, new Set(), d.id);
    const jpgovi = await Promise.all(strane.map((s) => uJpeg(s)));
    pdf = await pdfOdStrana(jpgovi);
    prvaStrana = await slicica(strane[0]);
    brojStrana = strane.length;
    tekst = tekstBlokova(blokovi);
    if (format === 'docx') {
      const w = await docx(blokovi, zag);
      izvorni = fajl(w, 'application/vnd.openxmlformats-officedocument.wordprocessingml.document', `${d.broj}.docx`);
    }
  }
  const pdfF = fajl(pdf, 'application/pdf', `${d.broj}-v${brojVerzije}.pdf`);
  const slF = fajl(prvaStrana, 'image/jpeg', `${d.broj}-v${brojVerzije}-slicica.jpg`);
  const shaOriginala = izvorni ? izvorni.sha : pdfF.sha;
  const vid = id('verzija');
  dodaj('verzija', {
    id: vid, dokument_id: d.id, broj: brojVerzije, razlog, okaceno, okacio_id: d.okacio, pdf_fajl_id: pdfF.id,
    izvorni_fajl_id: izvorni?.id ?? null, slicica_fajl_id: slF.id, broj_strana: brojStrana, sha256_original: shaOriginala,
    sha256_prethodna: prethodniSha, cenzurisana: cenzura ? 1 : 0, tekst: '',
  });
  const naslovTekst = `${d.naslov} ${d.broj} ${teloPo[d.teloOz].naziv}`;
  const v: Dok['verzije'][number] = { id: vid, broj: brojVerzije, brojStrana, cenzurisana: !!cenzura, okaceno, deloviIds: [], stanja: [], delovi: [] };
  d.verzije.push(v);
  dodaj('dokument_fts', { tekst: normalizuj(naslovTekst + ' ' + tekst), dokument_id: d.id, verzija_id: vid, stanje: 'original' });

  if (cenzura) {
    const delovi = cenzura.delovi.map((x) => ({ id: id('cenzura_deo'), oznaka: x.oznaka, pocetniRok: x.rok }));
    for (const x of delovi) dodaj('cenzura_deo', { id: x.id, verzija_id: vid, oznaka: x.oznaka, pocetni_rok: x.pocetniRok });
    v.delovi = delovi;
    for (const pr of cenzura.promene ?? []) {
      const deo = delovi.find((x) => x.oznaka === pr.deo)!;
      const prethodne = (T.cenzura_promena ?? []).filter((r) => r.deo_id === deo.id);
      const stari = prethodne.length ? (prethodne[prethodne.length - 1].novi_rok as string) : deo.pocetniRok;
      dodaj('cenzura_promena', { id: id('cenzura_promena'), deo_id: deo.id, stari_rok: stari, novi_rok: pr.novi, vreme: pr.vreme, korisnik_id: d.okacio });
      dog({ vreme: pr.vreme, korisnik_id: d.okacio, akcija: 'promena_roka_cenzure', telo_id: teloPo[d.teloOz].id, dokument_id: d.id, dokument_broj: d.broj, verzija: brojVerzije, podaci: { deo: delovi.indexOf(deo) + 1, stari_rok: stari, novi_rok: pr.novi } });
    }
    // stanja: S0 (sve skriveno), pa redom otkrivanje po početnom roku
    const poRoku = [...delovi].sort((a, b) => a.pocetniRok.localeCompare(b.pocetniRok));
    for (let i = 0; i < poRoku.length; i++) {
      const otkriveni = poRoku.slice(0, i);
      const skriveni = new Set(poRoku.slice(i).map((x) => x.oznaka));
      const strane = nacrtaj(blokovi, zag, skriveni, d.id);
      const jpgovi = await Promise.all(strane.map((s) => uJpeg(s)));
      const spdf = await pdfOdStrana(jpgovi);
      const sF = fajl(spdf, 'application/pdf', `${d.broj}-v${brojVerzije}-s${i}.pdf`);
      const sl = fajl(await slicica(strane[0]), 'image/jpeg', `${d.broj}-v${brojVerzije}-s${i}-slicica.jpg`);
      const sid = id('cenzura_stanje');
      dodaj('cenzura_stanje', { id: sid, verzija_id: vid, otkriveni_delovi: JSON.stringify(otkriveni.map((x) => x.id)), fajl_id: sF.id, slicica_fajl_id: sl.id, sha256: sF.sha, tekst: '' });
      dodaj('dokument_fts', { tekst: normalizuj(naslovTekst + ' ' + tekstBlokova(blokovi, skriveni)), dokument_id: d.id, verzija_id: vid, stanje: String(sid) });
      v.stanja.push({ id: sid, otkriveni: otkriveni.map((x) => x.id) });
    }
  }
  return { sha: shaOriginala };
}

function noviDokument(o: {
  kljuc?: string; tip: string; naslov: string; opis: string; teloOz: string; sednicaId: number | null; status: string;
  okacio: number; okaceno: string; potvrdio: number | null; potvrdjeno: string | null; godina: number;
  zahtevaPotvrdu?: boolean; dozvoliPreuzimanje?: boolean; statusOdluke?: string | null; povucen?: { razlog: string; vreme: string };
  brojSednice?: number;
}): Dok {
  const did = id('dokument');
  let broj: string;
  if (o.status !== 'objavljena') broj = `PRIVREMENI-${did}`;
  else if (o.tip === 'odluka') broj = `${o.teloOz}-${o.godina}-${String(sledeciBroj(`${o.teloOz}-${o.godina}`)).padStart(3, '0')}`;
  else if (o.tip === 'zapisnik') broj = `${o.teloOz}-ZAP-${o.godina}-${String(o.brojSednice).padStart(2, '0')}`;
  else if (o.tip === 'prilog') broj = `${o.teloOz}-PRI-${o.godina}-${String(sledeciBroj(`${o.teloOz}-PRI-${o.godina}`)).padStart(3, '0')}`;
  else broj = `${o.teloOz}-SAO-${o.godina}-${String(sledeciBroj(`${o.teloOz}-SAO-${o.godina}`)).padStart(3, '0')}`;
  dodaj('dokument', {
    id: did, tip: o.tip, broj, naslov: o.naslov, opis: o.opis, telo_id: teloPo[o.teloOz].id, sednica_id: o.sednicaId, status: o.status,
    status_odluke: o.tip === 'odluka' ? (o.statusOdluke ?? 'vazeca') : null,
    povucen: o.povucen ? 1 : 0, povucen_razlog: o.povucen?.razlog ?? null, povucen_vreme: o.povucen?.vreme ?? null,
    dozvoli_preuzimanje: o.dozvoliPreuzimanje ? 1 : 0, zahteva_potvrdu_citanja: o.zahtevaPotvrdu ? 1 : 0,
    okacio_id: o.okacio, okaceno: o.okaceno, potvrdio_id: o.potvrdio, potvrdjeno: o.potvrdjeno,
  });
  const d: Dok = {
    id: did, broj, tip: o.tip, naslov: o.naslov, teloOz: o.teloOz, sednicaId: o.sednicaId, status: o.status, okacio: o.okacio, okaceno: o.okaceno,
    potvrdio: o.potvrdio, potvrdjeno: o.potvrdjeno, verzije: [], zahtevaPotvrdu: !!o.zahtevaPotvrdu, dozvoliPreuzimanje: !!o.dozvoliPreuzimanje,
  };
  dokumenti.push(d);
  if (o.kljuc) dokPoKljucu[o.kljuc] = d;
  return d;
}

function dogObjave(d: Dok) {
  if (d.status === 'nacrt') return;
  const tid = teloPo[d.teloOz].id;
  dog({ vreme: d.okaceno, korisnik_id: d.okacio, akcija: 'kacenje', telo_id: tid, dokument_id: d.id, dokument_broj: d.broj, verzija: 1, podaci: { tip: d.tip, status: d.status === 'nacrt' ? 'nacrt' : 'ceka_potvrdu' } });
  if (d.potvrdjeno) dog({ vreme: d.potvrdjeno, korisnik_id: d.potvrdio, akcija: 'potvrda_objave', telo_id: tid, dokument_id: d.id, dokument_broj: d.broj, verzija: 1, podaci: { tip: d.tip } });
}

// ---------------------------------------------------------------- zapisnik i odluka (sadržaj)
const statusOdluka: Record<string, string> = {};
for (const s of SEDNICE) for (const t of s.tacke) for (const g of t.glasanja ?? []) {
  if (g.odluka?.menja) statusOdluka[g.odluka.menja] = 'izmenjena';
  if (g.odluka?.vanSnage) statusOdluka[g.odluka.vanSnage] = 'van_snage';
}

function ime(ko: number | string) { return typeof ko === 'number' ? imePrezime(ko) : `${ko} (није корисник система)`; }
const GLAS_TEKST: Record<string, string> = { za: 'за', protiv: 'против', uzdrzan: 'уздржан', nije_glasao: 'није гласао' };
const datumTekst = (dan: string) => { const [g, m, d] = dan.split('-').map(Number); return `${d}.${m}.${g}.`; };

function glasovi(g: GlasanjeDef, s: SednicaDef) {
  if (g.poimenicno) {
    const z = zbirGlasova(g.poimenicno.map((x) => x.glas));
    return { za: z.za, protiv: z.protiv, uzdrzani: z.uzdrzani, prisutno: z.prisutno };
  }
  return { za: g.za ?? 0, protiv: g.protiv ?? 0, uzdrzani: g.uzdrzani ?? 0, prisutno: g.prisutno ?? s.prisutno };
}

function zapisnikBlokovi(s: SednicaDef, brojeviOdluka: Record<string, string>): Blok[] {
  const telo = teloPo[s.telo];
  const b: Blok[] = [
    { v: 'naslov', t: 'Записник' },
    { v: 'podnaslov', t: `са ${s.rb}. седнице тела ${telo.naziv} у 2026. години` },
    p(`Седница је одржана ${datumTekst(s.dan)} са почетком у ${s.vreme} часова, место: ${s.mesto}. На почетку седнице присутно је ${s.prisutno} чланова, па постоји кворум. Седницом је председавао/ла ${imePrezime(s.predsedavajuci)}, а записник је водио/ла ${imePrezime(s.zapisnicar)}.`),
    { v: 'h', t: 'Дневни ред' },
    ...s.tacke.map((t, i) => st(`${i + 1}.`, t.naziv)),
  ];
  s.tacke.forEach((t, i) => {
    b.push({ v: 'h', t: `Тачка ${i + 1}. ${t.naziv}` });
    if (t.opis) b.push(p(t.opis));
    else if (!t.glasanja?.length) b.push(p('Није било дискусије.'));
    for (const g of t.glasanja ?? []) {
      const z = glasovi(g, s);
      const usvojeno = (g.ishod ?? 'usvojeno') === 'usvojeno';
      b.push(p(`Гласање: ${g.predmet}. Присутно ${z.prisutno}; за ${z.za}, против ${z.protiv}, уздржано ${z.uzdrzani}. Предлог ${usvojeno ? 'је усвојен' : 'није усвојен'}.`));
      if (g.poimenicno) {
        b.push({ v: 'tabela', zaglavlje: ['Члан', 'Глас'], sirine: [0.7, 0.3], redovi: g.poimenicno.map((x) => [{ t: ime(x.ko) }, { t: GLAS_TEKST[x.glas] }]) });
      }
      if (g.odluka && brojeviOdluka[g.odluka.kljuc]) b.push(p(`Донета је одлука број ${brojeviOdluka[g.odluka.kljuc]}.`));
      else if (g.odluka) b.push(p('Донета је одлука; број се додељује при објави.'));
    }
  });
  b.push(p(`Седница је завршена у ${String(Number(s.vreme.slice(0, 2)) + 2).padStart(2, '0')}${s.vreme.slice(2)} часова.`));
  b.push({ v: 'potpisi', potpisi: [{ uloga: 'Председавајући/а', ime: imePrezime(s.predsedavajuci) }, { uloga: 'Записничар/ка', ime: imePrezime(s.zapisnicar) }] });
  return b;
}

function odlukaBlokovi(o: OdlukaDef, s: SednicaDef, clanoviTeksta: string[], brojMenja?: string, brojVanSnage?: string): Blok[] {
  const telo = teloPo[s.telo];
  const naslov = o.naslov.replace(/^Одлука /, '').replace(/^Закључак /, '').replace(/^Мишљење /, '');
  const vrsta = o.naslov.startsWith('Закључак') ? 'ЗАКЉУЧАК' : o.naslov.startsWith('Мишљење') ? 'МИШЉЕЊЕ' : 'ОДЛУКУ';
  const b: Blok[] = [
    p(`На основу Правилника о раду тела, ${telo.naziv} је на ${s.rb}. седници, одржаној ${datumTekst(s.dan)}, донело/ла`),
    { v: 'naslov', t: vrsta },
    { v: 'podnaslov', t: naslov },
  ];
  clanoviTeksta.forEach((cl, i) => { b.push({ v: 'h', t: `Члан ${i + 1}.` }); b.push(p(cl)); });
  if (brojMenja) b.push(p(`Овом одлуком мења се одлука број ${brojMenja}.`));
  if (brojVanSnage) b.push(p(`Даном објаве ове одлуке ставља се ван снаге одлука број ${brojVanSnage}.`));
  b.push({ v: 'potpisi', potpisi: [{ uloga: 'Председавајући/а', ime: imePrezime(s.predsedavajuci) }] });
  return b;
}

// ---------------------------------------------------------------- sednice
async function sednice() {
  const poDatumu = [...SEDNICE].sort((a, b) => a.dan.localeCompare(b.dan));
  for (const s of poDatumu) {
    const telo = teloPo[s.telo];
    const sid = id('sednica');
    const datum = lok(s.dan, s.vreme);
    const okaceno = s.status === 'objavljena' ? lok(plusDana(datum, s.okacenoPosle ?? 2).slice(0, 10), '10:20') : lok(plusDana(datum, s.okacenoPosle ?? 1).slice(0, 10), '11:05');
    const potvrdjeno = s.status === 'objavljena' ? plusDana(okaceno, 1, R.ceo(-1, 6)) : null;
    dodaj('sednica', {
      id: sid, telo_id: telo.id, godina: 2026, redni_broj: s.rb, datum, mesto: s.mesto, prisutno_pocetak: s.prisutno,
      predsedavajuci: imePrezime(s.predsedavajuci), zapisnicar: imePrezime(s.zapisnicar), status: s.status,
      okacio_id: s.okacio, okaceno, potvrdio_id: s.status === 'objavljena' ? s.potvrdio : null, potvrdjeno, razlog_vracanja: null,
    });
    (s as SednicaDef & { _id?: number })._id = sid;

    // odluke: prvo brojevi (redosled po tačkama)
    const brojeviOdluka: Record<string, string> = {};
    const odlukeDok: { g: GlasanjeDef; d: Dok }[] = [];
    for (const t of s.tacke) for (const g of t.glasanja ?? []) {
      if (!g.odluka) continue;
      const d = noviDokument({
        kljuc: g.odluka.kljuc, tip: 'odluka', naslov: g.odluka.naslov, opis: `Одлука донета на ${s.rb}. седници.`, teloOz: s.telo, sednicaId: sid,
        status: s.status, okacio: s.okacio, okaceno, potvrdio: s.status === 'objavljena' ? s.potvrdio! : null, potvrdjeno, godina: 2026,
        zahtevaPotvrdu: g.odluka.potvrdaCitanja, dozvoliPreuzimanje: g.odluka.dozvoliPreuzimanje, statusOdluke: statusOdluka[g.odluka.kljuc] ?? 'vazeca',
      });
      if (s.status === 'objavljena') brojeviOdluka[g.odluka.kljuc] = d.broj;
      odlukeDok.push({ g, d });
    }

    // zapisnik
    const zap = noviDokument({
      tip: 'zapisnik', naslov: `Записник са ${s.rb}. седнице`, opis: `Записник са седнице одржане ${datumTekst(s.dan)}`, teloOz: s.telo, sednicaId: sid,
      status: s.status, okacio: s.okacio, okaceno, potvrdio: s.status === 'objavljena' ? s.potvrdio! : null, potvrdjeno, godina: 2026, brojSednice: s.rb,
    });
    await napraviVerziju(zap, 1, zapisnikBlokovi(s, brojeviOdluka), 'pdf', okaceno, null, undefined, null);
    dogObjave(zap);

    for (const { g, d } of odlukeDok) {
      const o = g.odluka!;
      const brojMenja = o.menja ? dokPoKljucu[o.menja]?.broj : undefined;
      const brojVanSnage = o.vanSnage ? dokPoKljucu[o.vanSnage]?.broj : undefined;
      const v1 = await napraviVerziju(d, 1, odlukaBlokovi(o, s, o.clanovi, brojMenja, brojVanSnage), 'pdf', okaceno, null, undefined, null);
      dogObjave(d);
      if (o.verzija2) {
        await napraviVerziju(d, 2, odlukaBlokovi(o, s, o.verzija2.clanovi), 'pdf', o.verzija2.dan, o.verzija2.razlog, undefined, v1.sha);
        dog({ vreme: o.verzija2.dan, korisnik_id: s.okacio, akcija: 'nova_verzija', telo_id: telo.id, dokument_id: d.id, dokument_broj: d.broj, verzija: 2 });
        dog({ vreme: plusDana(o.verzija2.dan, 0, 3), korisnik_id: s.potvrdio!, akcija: 'potvrda_objave', telo_id: telo.id, dokument_id: d.id, dokument_broj: d.broj, verzija: 2 });
      }
      if (o.menja && dokPoKljucu[o.menja]) {
        const ka = dokPoKljucu[o.menja];
        dodaj('odluka_veza', { id: id('odluka_veza'), od_id: d.id, ka_id: ka.id, vrsta: 'menja' });
        if (potvrdjeno) dog({ vreme: potvrdjeno, korisnik_id: null, akcija: 'promena_statusa_odluke', telo_id: telo.id, dokument_id: ka.id, dokument_broj: ka.broj, podaci: { novi_status: 'izmenjena', odlukom: d.broj } });
      }
      if (o.vanSnage && dokPoKljucu[o.vanSnage]) {
        const ka = dokPoKljucu[o.vanSnage];
        dodaj('odluka_veza', { id: id('odluka_veza'), od_id: d.id, ka_id: ka.id, vrsta: 'van_snage' });
        if (potvrdjeno) dog({ vreme: potvrdjeno, korisnik_id: null, akcija: 'promena_statusa_odluke', telo_id: telo.id, dokument_id: ka.id, dokument_broj: ka.broj, podaci: { novi_status: 'van_snage', odlukom: d.broj } });
      }
    }

    // tačke i glasanja
    let rbT = 0;
    for (const t of s.tacke) {
      const tid = id('tacka');
      dodaj('tacka', { id: tid, sednica_id: sid, redni_broj: ++rbT, naziv: t.naziv, opis: t.opis ?? null, vrsta: t.vrsta });
      let rbG = 0;
      for (const g of t.glasanja ?? []) {
        const z = glasovi(g, s);
        const gid = id('glasanje');
        dodaj('glasanje', {
          id: gid, tacka_id: tid, redni_broj: ++rbG, predmet: g.predmet, prisutno: z.prisutno, za: z.za, protiv: z.protiv, uzdrzani: z.uzdrzani,
          ishod: g.ishod ?? 'usvojeno', poimenicno: g.poimenicno ? 1 : 0, odluka_id: g.odluka ? dokPoKljucu[g.odluka.kljuc].id : null,
        });
        for (const x of g.poimenicno ?? []) {
          dodaj('glas', { id: id('glas'), glasanje_id: gid, korisnik_id: typeof x.ko === 'number' ? x.ko : null, ime_gosta: typeof x.ko === 'string' ? x.ko : null, glas: x.glas });
        }
      }
    }

    // prilozi
    for (const pr of s.prilozi ?? []) {
      const okacio = pr.okacio ?? s.okacio;
      const d = noviDokument({
        kljuc: pr.kljuc, tip: 'prilog', naslov: pr.naslov, opis: pr.opis, teloOz: s.telo, sednicaId: sid, status: s.status, okacio, okaceno,
        potvrdio: s.status === 'objavljena' ? (s.potvrdio === okacio ? s.okacio : s.potvrdio!) : null, potvrdjeno, godina: 2026, dozvoliPreuzimanje: pr.dozvoliPreuzimanje,
      });
      const imena = pr.format === 'jpg' ? R.promesaj(clanovi(s.telo, datum)).slice(0, s.prisutno).sort((a, b) => kor[a].prezime.localeCompare(kor[b].prezime)).map(imePrezime) : undefined;
      await napraviVerziju(d, 1, pr.blokovi, pr.format, okaceno, null, pr.cenzura, null, imena);
      dogObjave(d);
    }
    process.stdout.write('.');
  }
  for (const sa of SAMOSTALNI) {
    const d = noviDokument({
      kljuc: sa.kljuc, tip: sa.tip, naslov: sa.naslov, opis: sa.opis, teloOz: sa.telo, sednicaId: null, status: 'objavljena', okacio: sa.okacio,
      okaceno: sa.okaceno, potvrdio: sa.potvrdio, potvrdjeno: plusDana(sa.okaceno, 0, 2), godina: 2026, povucen: sa.povucen,
    });
    await napraviVerziju(d, 1, sa.blokovi, 'pdf', sa.okaceno, null, undefined, null);
    dogObjave(d);
    if (sa.povucen) dog({ vreme: sa.povucen.vreme, korisnik_id: sa.okacio, akcija: 'povlacenje_dokumenta', telo_id: teloPo[sa.telo].id, dokument_id: d.id, dokument_broj: d.broj });
  }
  console.log();
}

// ---------------------------------------------------------------- pregledi
const ABC = '2345679ACDEFGHJKMNPQRTUVWXYZ';
const koriscenKod = new Set<string>();
function kod() {
  for (;;) {
    let z = '';
    for (let i = 0; i < 9; i++) z += ABC[Math.floor(R.sledeci() * ABC.length)];
    const k = `${z.slice(0, 3)}-${z.slice(3, 6)}-${z.slice(6)}`;
    if (!koriscenKod.has(k)) { koriscenKod.add(k); return k; }
  }
}

function stanjeZa(d: Dok, v: Dok['verzije'][number], korisnik: number, vreme: string): string {
  if (!v.cenzurisana) return 'original';
  const promene = (T.cenzura_promena ?? []).filter((r) => (r.vreme as string) <= vreme).map((r) => ({ deoId: r.deo_id as number, stariRok: r.stari_rok as string, noviRok: r.novi_rok as string, vreme: r.vreme as string }));
  const vv = vidljivaVerzija(trenutniRokovi(v.delovi, promene), v.stanja.map((s) => ({ id: s.id, otkriveniDelovi: s.otkriveni })), vreme, korisnik === d.okacio);
  return vv.vrsta === 'original' ? 'original' : String(vv.stanjeId);
}

function pregled(d: Dok, v: Dok['verzije'][number], korisnik: number, vreme: string, opcije: { preuzimanje?: boolean; izjasnjenje?: 'procitao' | 'pogledao' } = {}) {
  const k = kod();
  const stanje = stanjeZa(d, v, korisnik, vreme);
  const zemlja = 'RS';
  const uredjaj = R.izbor(uredjajKor[korisnik]);
  let izj = opcije.izjasnjenje ?? null;
  if (d.zahtevaPotvrdu && !izj) izj = R.verovatnoca(0.72) ? 'procitao' : 'pogledao';
  const strana = izj === 'procitao' ? v.brojStrana : izj === 'pogledao' ? R.ceo(1, Math.max(1, v.brojStrana - 1)) : null;
  const izjVreme = izj ? plusDana(vreme, 0, 0.05 + R.sledeci() * 0.3) : null;
  dodaj('pregled', {
    id: id('pregled'), kod: k, dokument_id: d.id, verzija_id: v.id, korisnik_id: korisnik, vreme, stanje, preuzimanje: opcije.preuzimanje ? 1 : 0,
    sha256_primerka: null, izjasnjenje: izj, izjasnjeno: izjVreme, dosegnuta_strana: strana, ip: ipKor[korisnik], zemlja, uredjaj,
  });
  const st = stanje === 'original' ? (v.cenzurisana && korisnik === d.okacio ? 'original_kacilac' : 'original') : 'cenzurisano';
  dog({ vreme, korisnik_id: korisnik, akcija: opcije.preuzimanje ? 'preuzimanje' : 'otvaranje', telo_id: teloPo[d.teloOz].id, dokument_id: d.id, dokument_broj: d.broj, verzija: v.broj, podaci: { kod: k, stanje: st }, uredjaj, ip: ipKor[korisnik] });
  if (izj) dog({ vreme: izjVreme!, korisnik_id: korisnik, akcija: 'izjasnjenje_citanja', telo_id: teloPo[d.teloOz].id, dokument_id: d.id, dokument_broj: d.broj, verzija: v.broj, podaci: { kod: k, izjasnjenje: izj, strana, od: v.brojStrana }, uredjaj, ip: ipKor[korisnik] });
  return k;
}

const aktivniKorisnici = (vreme: string) => KORISNICI.filter((k) => k.uloga === 'korisnik' && (!k.deaktiviran || k.deaktiviran > vreme) && !(k.zakljucan && vreme > '2026-11-30T08:15:00Z')).map((k) => k.id);

function pregledi() {
  const granica = '2026-12-03T08:00:00Z';
  for (const d of dokumenti) {
    if (d.status !== 'objavljena' || !d.potvrdjeno) continue;
    const pravilnik = dokPoKljucu['pravilnik'] === d;
    for (const v of d.verzije) {
      const od = v.broj === 1 ? d.potvrdjeno : plusDana(v.okaceno, 0, 3);
      const kraj = d.verzije.find((x) => x.broj === v.broj + 1)?.okaceno ?? granica;
      let kandidati = aktivniKorisnici(od).filter((x) => x !== 4 || !pravilnik); // Marko još nije pročitao Pravilnik
      kandidati = R.promesaj(kandidati);
      const n = pravilnik ? (v.broj === 1 ? 9 : 19) : R.ceo(5, Math.min(26, kandidati.length));
      const izabrani = pravilnik && v.broj === 2 ? kandidati.filter((x) => ![12, 21, 25].includes(x)).slice(0, n) : kandidati.slice(0, n);
      if (pravilnik && v.broj === 1) for (const x of [12, 21, 25]) if (!izabrani.includes(x)) izabrani.push(x);
      if (!izabrani.includes(d.okacio) && v.broj === 1) izabrani.push(d.okacio);
      const trajanje = (new Date(kraj).getTime() - new Date(od).getTime()) / 86400_000;
      for (const korisnik of izabrani) {
        const dan = Math.min(trajanje - 0.1, Math.pow(R.sledeci(), 2) * Math.min(trajanje, 25));
        const vreme = plusDana(od, Math.max(0.02, dan));
        if (vreme >= granica) continue;
        pregled(d, v, korisnik, vreme, { preuzimanje: d.dozvoliPreuzimanje && R.verovatnoca(0.25) });
        if (R.verovatnoca(0.25)) {
          const v2 = plusDana(vreme, R.ceo(1, 12), R.ceo(0, 8));
          if (v2 < kraj && v2 < granica) pregled(d, v, korisnik, v2);
        }
      }
    }
  }
  // Stefan Pavlović: 46 otvaranja za manje od sat vremena (upozorenje)
  const objavljeni = dokumenti.filter((d) => d.status === 'objavljena' && d.potvrdjeno! < '2026-11-12T00:00:00Z');
  let t = new Date('2026-11-12T20:04:00Z').getTime();
  const izbor = R.promesaj(objavljeni);
  for (let i = 0; i < 46; i++) {
    const d = izbor[i % izbor.length];
    t += R.ceo(35, 70) * 1000;
    pregled(d, d.verzije[d.verzije.length - 1], 6, new Date(t).toISOString(), d.zahtevaPotvrdu ? { izjasnjenje: 'pogledao' } : {});
  }
  upozorenje('mnogo_otvaranja', 'Корисник је отворио 46 докумената за мање од сат времена (праг: 40).', 6, new Date(t + 60_000).toISOString());
}

// ---------------------------------------------------------------- upozorenja, obaveštenja, pošta
function upozorenje(vrsta: string, opis: string, korisnik: number | null, vreme: string, reseno = 0) {
  dodaj('upozorenje', { id: id('upozorenje'), vrsta, opis, korisnik_id: korisnik, vreme, reseno });
  dog({ vreme, korisnik_id: null, akcija: 'upozorenje', podaci: { vrsta, korisnik: korisnik ? imePrezime(korisnik) : null, opis } });
  for (const a of [31, 32]) {
    zvonce(a, 'upozorenje', `Упозорење: ${opis}`, '/admin/upozorenja', vreme);
    posta(a, 'Arhiva-SL: upozorenje o sumnjivom ponašanju', [`Sistem je zabeležio upozorenje: ${uLatinicu(opis)}`, '', 'Detalji su u Arhivi-SL, na strani Upozorenja.'], vreme, 'upozorenje');
  }
}

function zvonce(korisnik: number, vrsta: string, tekst: string, link: string | null, vreme: string, procitano = 0) {
  dodaj('obavestenje', { id: id('obavestenje'), korisnik_id: korisnik, vrsta, tekst, link, vreme, procitano });
}

const POTPIS = '\n\nOvo je automatska poruka sistema Arhiva-SL. Mejl ne sadrži sadržaj dokumenata.';
function posta(korisnik: number, naslov: string, redovi: string[], vreme: string, vrsta: string) {
  dodaj('posta', { id: id('posta'), korisnik_id: korisnik, adresa: email(korisnik), naslov, telo: redovi.join('\n') + POTPIS, vreme, vrsta });
}

function sednicaPoKljucu(kljuc: string) {
  const s = SEDNICE.find((x) => x.kljuc === kljuc)! as SednicaDef & { _id: number };
  return s;
}

function obavestenjaIDogadjaji() {
  // Sednice na potvrdi: ostali članovi tela dobijaju zahtev (zvonce + mejl).
  for (const kljuc of ['koord6', 'fin3']) {
    const s = sednicaPoKljucu(kljuc);
    const r = (T.sednica ?? []).find((x) => x.id === s._id)!;
    const telo = teloPo[s.telo];
    for (const cl of clanovi(s.telo, r.okaceno as string)) {
      if (cl === s.okacio) continue;
      zvonce(cl, 'ceka_potvrdu', `Седница тела ${telo.naziv} (${s.rb}/2026) чека вашу потврду.`, `/sednica/${s._id}`, r.okaceno as string);
      posta(cl, `Arhiva-SL: dokument čeka vašu potvrdu`, [`Novi dokument u telu ${uLatinicu(telo.naziv)} čeka vašu potvrdu.`, '', '[Otvori Arhivu-SL]'], r.okaceno as string, 'ceka_potvrdu');
    }
  }
  // Nacrt
  const nacrt = sednicaPoKljucu('prav3');
  // Potvrđene sednice: kačilac dobija obaveštenje.
  for (const s of SEDNICE.filter((x) => x.status === 'objavljena')) {
    const r = (T.sednica ?? []).find((x) => x.id === (s as SednicaDef & { _id: number })._id)!;
    zvonce(s.okacio, 'potvrdjeno', `Ваша седница тела ${teloPo[s.telo].naziv} (${s.rb}/2026) је потврђена и објављена.`, `/sednica/${r.id}`, r.potvrdjeno as string, r.potvrdjeno! < '2026-11-25' ? 1 : 0);
  }
  // Objava poslednjih sednica: pratioci (članovi tela) dobijaju zvonce.
  for (const kljuc of ['plen3', 'koord5', 'med2']) {
    const s = sednicaPoKljucu(kljuc);
    const r = (T.sednica ?? []).find((x) => x.id === s._id)!;
    for (const cl of clanovi(s.telo, r.potvrdjeno as string)) {
      if (cl === s.okacio) continue;
      zvonce(cl, 'objava', `Објављена седница: ${teloPo[s.telo].naziv}, ${s.rb}/2026.`, `/sednica/${s._id}`, r.potvrdjeno as string, R.verovatnoca(0.5) ? 1 : 0);
    }
  }
  // Promena roka cenzure (ponuda): oni koji su dokument otvarali.
  const ponuda = dokPoKljucu['ponude'];
  const otvarali = [...new Set((T.pregled ?? []).filter((x) => x.dokument_id === ponuda.id && (x.vreme as string) < '2026-11-28T15:40:00Z').map((x) => x.korisnik_id as number))];
  for (const k2 of otvarali) if (k2 !== ponuda.okacio) zvonce(k2, 'promena_roka', `Промењен рок цензуре за документ ${ponuda.broj}.`, `/dokument/${ponuda.id}`, '2026-11-28T15:40:00Z');
  // Istek cenzure: pratioci tela.
  const kontakti = dokPoKljucu['kontakti'];
  dog({ vreme: '2026-11-20T00:00:00Z', korisnik_id: null, akcija: 'cenzura_istekla', telo_id: teloPo.IOS.id, dokument_id: kontakti.id, dokument_broj: kontakti.broj, verzija: 1, podaci: { otkriveno: 'original' } });
  for (const cl of clanovi('IOS', '2026-11-20T00:00:00Z')) zvonce(cl, 'cenzura_istekla', `Истекла цензура: документ ${kontakti.broj} је сада видљив у целости.`, `/dokument/${kontakti.id}`, '2026-11-20T00:00:00Z', 1);
  const incident = dokPoKljucu['incident'];
  dog({ vreme: '2026-11-01T00:00:00Z', korisnik_id: null, akcija: 'cenzura_istekla', telo_id: teloPo.NO.id, dokument_id: incident.id, dokument_broj: incident.broj, verzija: 1, podaci: { otkriveno: 'delimicno', deo: 1 } });
  for (const cl of clanovi('NO', '2026-11-01T00:00:00Z')) zvonce(cl, 'cenzura_istekla', `Делимично откривен документ ${incident.broj}.`, `/dokument/${incident.id}`, '2026-11-01T00:00:00Z', 1);

  // Neslaganja
  const plen3 = sednicaPoKljucu('plen3');
  const n1v = '2026-11-25T19:12:00Z';
  dodaj('neslaganje', { id: id('neslaganje'), objekat: 'sednica', objekat_id: plen3._id, korisnik_id: 4, opis: 'Код гласања о гласању на даљину унето је 7 присутних, а у записнику пише да је двоје чланова отишло после друге тачке, па је присутно било 5.', vreme: n1v, status: 'otvorena', resio_id: null, reseno: null, napomena: null });
  dog({ vreme: n1v, korisnik_id: 4, akcija: 'prijava_neslaganja', telo_id: teloPo.IOP.id, podaci: { objekat: 'sednica', sednica: '3/2026' } });
  for (const k2 of [plen3.okacio, plen3.potvrdio!]) {
    zvonce(k2, 'neslaganje', 'Пријављено неслагање унетих података за седницу проширеног Извршног одбора 3/2026.', `/sednica/${plen3._id}`, n1v);
    posta(k2, 'Arhiva-SL: prijavljeno neslaganje podataka', ['Za sednicu tela Izvršni odbor, prošireni sastav (3/2026), koju ste okačili ili potvrdili, prijavljeno je neslaganje unetih podataka.', '', '[Otvori Arhivu-SL]'], n1v, 'neslaganje');
  }
  const budzet = dokPoKljucu['budzet-koord'];
  const n2v = '2026-09-22T17:40:00Z';
  dodaj('neslaganje', { id: id('neslaganje'), objekat: 'dokument', objekat_id: budzet.id, korisnik_id: 5, opis: 'Код амандмана на буџет унето је 4 за, а мени је у белешкама 5 за.', vreme: n2v, status: 'resena', resio_id: 6, reseno: '2026-09-23T08:10:00Z', napomena: 'Проверено у записнику: за амандман је гласало 4 члана, 1 против, 1 уздржан. Унети подаци су тачни.' });
  dog({ vreme: n2v, korisnik_id: 5, akcija: 'prijava_neslaganja', telo_id: teloPo.IOS.id, dokument_id: budzet.id, dokument_broj: budzet.broj, podaci: { objekat: 'dokument' } });
  dog({ vreme: '2026-09-23T08:10:00Z', korisnik_id: 6, akcija: 'neslaganje_reseno', telo_id: teloPo.IOS.id, dokument_id: budzet.id, dokument_broj: budzet.broj });
  zvonce(5, 'neslaganje', `Ваша пријава неслагања за документ ${budzet.broj} је решена.`, `/dokument/${budzet.id}`, '2026-09-23T08:10:00Z', 1);

  // Članstvo i nalozi
  dog({ vreme: '2026-09-15T09:30:00Z', korisnik_id: 31, akcija: 'clanstvo_uklonjen', telo_id: teloPo.IOS.id, podaci: { korisnik: imePrezime(28) } });
  for (const cl of clanovi('IOS', '2026-09-15T09:31:00Z')) zvonce(cl, 'clanstvo', `Борис Филиповић више није члан сталног састава Извршног одбора.`, '/telo/2', '2026-09-15T09:30:00Z', 1);
  zvonce(28, 'clanstvo', 'Више нисте члан сталног састава Извршног одбора.', '/telo/2', '2026-09-15T09:30:00Z', 1);
  dog({ vreme: '2026-10-01T10:00:00Z', korisnik_id: 31, akcija: 'nalog_deaktiviran', podaci: { korisnik: imePrezime(27) } });
  dog({ vreme: '2026-10-01T10:00:00Z', korisnik_id: 31, akcija: 'clanstvo_uklonjen', telo_id: teloPo.IOP.id, podaci: { korisnik: imePrezime(27) } });

  // Upozorenja
  dog({ vreme: '2026-10-08T19:22:00Z', korisnik_id: 16, akcija: 'prijava', zemlja: 'DE', uredjaj: 'Chrome, Android', ip: '203.0.113.201', podaci: { novi_uredjaj: true } });
  upozorenje('nova_zemlja', 'Пријава из земље из које се корисник раније није пријављивао (DE).', 16, '2026-10-08T19:22:30Z', 1);
  for (let i = 0; i < 6; i++) dog({ vreme: plusDana('2026-11-29T21:10:00Z', 0, i * 0.03), korisnik_id: 30, akcija: 'prijava_neuspesna', zemlja: 'NL', uredjaj: 'Firefox, Linux', ip: '198.51.100.77', podaci: { razlog: 'pogresna_lozinka' } });
  upozorenje('neuspesne_prijave', 'Шест неуспешних пријава за 15 минута.', 30, '2026-11-29T21:20:00Z');
  dog({ vreme: '2026-11-30T08:15:00Z', korisnik_id: 32, akcija: 'nalog_zakljucan', podaci: { korisnik: imePrezime(30), razlog: 'Сумња на покушај неовлашћеног приступа.' } });
  zvonce(30, 'zakljucan', 'Ваш налог је закључан. Откључати га може само админ.', null, '2026-11-30T08:15:00Z');
  posta(30, 'Arhiva-SL: vaš nalog je zaključan', ['Vaš nalog u Arhivi-SL je zaključan i sve sesije su prekinute.', 'Otključati ga može samo admin. Ako niste vi tražili zaključavanje, javite se stalnom sastavu Izvršnog odbora.'], '2026-11-30T08:15:00Z', 'zakljucan');

  // Utvrđivanje izvora (admin Nenad, na primerku koji je otvorio Stefan)
  const primerak = (T.pregled ?? []).find((x) => x.korisnik_id === 6 && x.dokument_id === kontakti.id) ?? (T.pregled ?? []).find((x) => x.korisnik_id === 6)!;
  const dIzvor = dokumenti.find((x) => x.id === primerak.dokument_id)!;
  dog({ vreme: '2026-11-30T10:02:00Z', korisnik_id: 31, akcija: 'utvrdjivanje_izvora', telo_id: teloPo[dIzvor.teloOz].id, dokument_id: dIzvor.id, dokument_broj: dIzvor.broj, podaci: { kod: primerak.kod, nacin: 'kod', rezultat: 'pronadjen' } });
  zvonce(32, 'izvor', `Админ Ненад Илић је покренуо утврђивање извора за примерак ${primerak.kod} (${dIzvor.broj}).`, '/log', '2026-11-30T10:02:00Z');

  // Draft
  dog({ vreme: (T.sednica ?? []).find((x) => x.id === nacrt._id)!.okaceno as string, korisnik_id: 2, akcija: 'nacrt_sacuvan', telo_id: teloPo.NO.id, podaci: { sednica: '3/2026' } });
}

// ---------------------------------------------------------------- prijave (gro loga)
function prijave() {
  const pocetak = new Date('2026-05-25T00:00:00Z').getTime();
  const kraj = new Date('2026-12-03T07:30:00Z').getTime();
  for (let t = pocetak; t < kraj; t += 86400_000) {
    const dan = new Date(t).toISOString().slice(0, 10);
    for (const k of KORISNICI) {
      if (k.uloga === 'admin') { if (!R.verovatnoca(0.25)) continue; }
      else {
        const vreme0 = `${dan}T12:00:00Z`;
        if (!aktivniKorisnici(vreme0).includes(k.id)) continue;
        if (!R.verovatnoca(k.redosled ? 0.45 : 0.28)) continue;
      }
      const vreme = lok(dan, `${R.ceo(8, 22)}:${String(R.ceo(0, 59)).padStart(2, '0')}`);
      if (vreme > SADA) continue;
      const uredjaj = R.izbor(uredjajKor[k.id]);
      dog({ vreme, korisnik_id: k.id, akcija: 'prijava', uredjaj, ip: ipKor[k.id], podaci: { novi_uredjaj: false } });
      if (R.verovatnoca(0.45)) {
        const odj = plusDana(vreme, 0, 0.3 + R.sledeci() * 2.5);
        if (odj < SADA) dog({ vreme: odj, korisnik_id: k.id, akcija: 'odjava', uredjaj, ip: ipKor[k.id] });
      }
      if (R.verovatnoca(0.01)) dog({ vreme: plusDana(vreme, 0, -0.01), korisnik_id: k.id, akcija: 'prijava_neuspesna', uredjaj, ip: ipKor[k.id], podaci: { razlog: 'pogresna_lozinka' } });
    }
  }
  // Admin pregledi loga i provere
  for (let i = 0; i < 40; i++) {
    const t = pocetak + R.sledeci() * (kraj - pocetak);
    dog({ vreme: new Date(t).toISOString(), korisnik_id: R.izbor([31, 32]), akcija: 'pretraga_loga', podaci: { filteri: R.izbor(['osoba', 'dokument', 'period', 'vrsta']) } });
  }
  for (let i = 0; i < 12; i++) {
    const t = pocetak + R.sledeci() * (kraj - pocetak);
    const d = R.izbor(dokumenti.filter((x) => x.status === 'objavljena'));
    dog({ vreme: new Date(t).toISOString(), korisnik_id: R.izbor(aktivniKorisnici(new Date(t).toISOString())), akcija: 'provera_dokumenta', dokument_id: d.id, dokument_broj: d.broj, podaci: { nacin: R.izbor(['kod', 'fajl']), rezultat: 'verna_kopija' } });
  }
}

// ---------------------------------------------------------------- SQL
function vrednost(v: unknown): string {
  if (v === null || v === undefined) return 'NULL';
  if (typeof v === 'number') return String(v);
  if (typeof v === 'boolean') return v ? '1' : '0';
  return `'${String(v).replace(/'/g, "''")}'`;
}

function insertovi(tabela: string, redovi: Red[], maks = 60_000): string[] {
  if (!redovi.length) return [];
  const kolone = Object.keys(redovi[0]);
  const izlaz: string[] = [];
  let tekuci: string[] = [];
  let velicina = 0;
  const glava = `INSERT INTO ${tabela} (${kolone.join(', ')}) VALUES\n`;
  for (const r of redovi) {
    const red = '(' + kolone.map((k) => vrednost(r[k])).join(', ') + ')';
    if (velicina + red.length > maks && tekuci.length) {
      izlaz.push(glava + tekuci.join(',\n') + ';');
      tekuci = [];
      velicina = 0;
    }
    tekuci.push(red);
    velicina += red.length + 2;
  }
  if (tekuci.length) izlaz.push(glava + tekuci.join(',\n') + ';');
  return izlaz;
}

async function napraviLog(): Promise<Red[]> {
  // dnevna sidrenja u 02:00 po Beogradu
  for (let t = new Date('2026-05-26T00:00:00Z').getTime(); t <= new Date(SADA).getTime(); t += 86400_000) {
    const dan = new Date(t).toISOString().slice(0, 10);
    dog({ vreme: lok(dan, '02:00'), korisnik_id: null, akcija: 'sidrenje' });
  }
  dogadjaji.sort((a, b) => a.vreme.localeCompare(b.vreme));
  const redovi: Red[] = [];
  let prethodni = POCETNI_HASH;
  let i = 0;
  const teloOznaka = Object.fromEntries(TELA.map((t) => [t.id, t]));
  for (const d of dogadjaji) {
    i++;
    if (d.akcija === 'sidrenje') {
      const verzijeHash = sha(Buffer.from((T.verzija ?? []).filter((v) => (v.okaceno as string) <= d.vreme).map((v) => v.sha256_original).join('')));
      d.podaci = { log_id: i - 1, log_hash: prethodni, verzije_hash: verzijeHash, tsa: 'simulirano' };
      dodaj('sidrenje', { id: id('sidrenje'), datum: d.vreme, log_id: i - 1, log_hash: prethodni, verzije_hash: verzijeHash, potvrda: 'PROTOTIP: simulirana potvrda vremenskog žiga', simulirano: 1 });
    }
    const korisnik = d.korisnik_id ? kor[d.korisnik_id] : null;
    const zapis: ZapisZaLanac = {
      id: i, vreme: d.vreme, korisnik_id: d.korisnik_id, akcija: d.akcija, telo_id: d.telo_id ?? null, dokument_id: d.dokument_id ?? null,
      dokument_broj: d.dokument_broj ?? null, verzija: d.verzija ?? null,
      ip: d.korisnik_id ? (d.ip ?? ipKor[d.korisnik_id]) : null, zemlja: d.korisnik_id ? (d.zemlja ?? 'RS') : null,
      uredjaj: d.korisnik_id ? (d.uredjaj ?? uredjajKor[d.korisnik_id][0]) : null, podaci: JSON.stringify(d.podaci ?? {}),
    };
    const hash = await hashZapisa(prethodni, zapis);
    const pretraga = normalizuj([
      zapis.akcija.replace(/_/g, ' '), zapis.dokument_broj ?? '', zapis.zemlja ?? '', zapis.uredjaj ?? '',
      korisnik ? `${korisnik.ime} ${korisnik.prezime}` : 'sistem', d.telo_id ? `${teloOznaka[d.telo_id].oznaka} ${teloOznaka[d.telo_id].naziv}` : '', zapis.podaci,
    ].join(' '));
    redovi.push({ ...zapis, pretraga, prethodni_hash: prethodni, hash });
    prethodni = hash;
  }
  return redovi;
}

function ostalo() {
  // Praćenje tela van članstva
  const prati = (k2: number, oz: string) => dodaj('pracenje', { id: id('pracenje'), korisnik_id: k2, telo_id: teloPo[oz].id, prati: 1, vreme: '2026-06-01T10:00:00Z' });
  prati(1, 'SEK'); prati(1, 'PG'); prati(4, 'IOS'); prati(2, 'IOS'); prati(3, 'IOS'); prati(5, 'NO');
  for (const k2 of KORISNICI.filter((x) => x.uloga === 'korisnik' && !x.redosled)) {
    for (const t of R.promesaj(TELA).slice(0, R.ceo(0, 2))) if (!k2.tela.some((c2) => c2.oznaka === t.oznaka)) prati(k2.id, t.oznaka);
  }
  // Programske grupe. PROTOTIP: demo sednice nisu pisane za određenu grupu, pa je raspored samo primer.
  PROGRAMSKE_GRUPE.forEach((naziv, i) => dodaj('programska_grupa', { id: i + 1, telo_id: teloPo.PG.id, naziv }));
  const grupa = (naziv: string) => PROGRAMSKE_GRUPE.indexOf(naziv) + 1;
  for (const [rb, naziv] of [[1, 'Просвета и наука'], [2, 'Култура'], [3, 'Локална самоуправа']] as const) {
    const s = T.sednica.find((x) => x.telo_id === teloPo.PG.id && x.redni_broj === rb)!;
    dodaj('grupa_objava', { id: rb, grupa_id: grupa(naziv), sednica_id: s.id, dokument_id: null });
  }
  ['Просвета и наука', 'Здравство'].forEach((naziv, i) => dodaj('pracenje_grupe', { id: i + 1, korisnik_id: 3, grupa_id: grupa(naziv), prati: 1, vreme: '2026-06-01T10:00:00Z' }));
  // Fid: stariji objavljeni unosi su već viđeni
  for (const k2 of KORISNICI.filter((x) => x.uloga === 'korisnik')) {
    for (const s of T.sednica ?? []) if ((s.potvrdjeno as string | null) && (s.potvrdjeno as string) < '2026-11-15') dodaj('fid_videno', { id: id('fid_videno'), korisnik_id: k2.id, kljuc: `sednica:${s.id}`, vreme: plusDana(s.potvrdjeno as string, 2) });
    for (const d of dokumenti) if (!d.sednicaId && d.potvrdjeno && d.potvrdjeno < '2026-11-15') dodaj('fid_videno', { id: id('fid_videno'), korisnik_id: k2.id, kljuc: `dokument:${d.id}`, vreme: plusDana(d.potvrdjeno, 2) });
  }
}

/** Nove tabele za bazu koja je napunjena pre njihovog uvođenja, sa kopijama za demo reset. Ostale tabele se ne diraju. */
function dopuna(fajl: string, tabele: string[]) {
  const sema = readFileSync('db/schema.sql', 'utf8').replace(/\r\n/g, '\n');
  const zaReset = tabele.filter((t) => (TABELE_ZA_RESET as readonly string[]).includes(t));
  writeFileSync(fajl, [
    `-- Pravi ga scripts/seed (ne menjati ručno). Pravi samo: ${tabele.join(', ')} i kopije za demo reset; ostale tabele ne dira.`,
    '-- Te tabele vraća na početno stanje (izmene u njima nestaju), pa sme da se pokrene više puta.',
    `-- npx wrangler d1 execute arhiva-sl --remote --file=${fajl}`,
    ...[...tabele].reverse().map((t) => `DROP TABLE IF EXISTS ${t};`),
    ...tabele.flatMap((t) => [sema.match(new RegExp(`CREATE TABLE ${t} \\([\\s\\S]*?\\n\\);`))![0], ...insertovi(t, T[t])]),
    ...zaReset.flatMap((t) => [`DROP TABLE IF EXISTS seed_${t};`, `CREATE TABLE seed_${t} AS SELECT * FROM ${t};`]),
  ].join('\n') + '\n');
}

async function main() {
  const t0 = Date.now();
  console.log('Pravim dokumente');
  await sednice();
  pregledi();
  obavestenjaIDogadjaji();
  prijave();
  ostalo();
  const log = await napraviLog();

  const tabelePodataka = [
    'telo', 'korisnik', 'clanstvo', 'kontakt', 'pracenje', 'programska_grupa', 'pracenje_grupe', 'sednica', 'dokument', 'grupa_objava', 'tacka', 'glasanje', 'glas', 'odluka_veza', 'verzija',
    'cenzura_deo', 'cenzura_promena', 'cenzura_stanje', 'pregled', 'neslaganje', 'obavestenje', 'posta', 'fid_videno',
    'upozorenje', 'sidrenje', 'dokument_fts',
  ];
  // fajlovi: zaglavlja u istom fajlu (zbog stranih ključeva), sadržaj u delovima
  const fajlRedovi = fajlovi.map((f) => ({ id: f.id, mime: f.mime, ime: f.ime, velicina: f.podaci.length, sha256: sha(f.podaci) }));
  const delovi: string[] = [];
  const DEO = 40_000;
  let ukupno = 0;
  for (const f of fajlovi) {
    for (let i = 0, r = 0; i < f.podaci.length; i += DEO, r++) {
      const hex = Buffer.from(f.podaci.subarray(i, i + DEO)).toString('hex');
      delovi.push(`INSERT INTO fajl_deo (fajl_id, redni, sadrzaj) VALUES (${f.id}, ${r}, X'${hex}');`);
    }
    ukupno += f.podaci.length;
  }
  const sql1 = ['PRAGMA defer_foreign_keys = on;', ...insertovi('fajl', fajlRedovi)];
  for (const t of tabelePodataka) sql1.push(...insertovi(t, T[t] ?? []));
  sql1.push(...insertovi('log', log, 50_000));
  const snimak = [
    ...TABELE_ZA_RESET.map((t) => `DROP TABLE IF EXISTS seed_${t};`),
    ...TABELE_ZA_RESET.map((t) => `CREATE TABLE seed_${t} AS SELECT * FROM ${t};`),
    `INSERT OR REPLACE INTO demo_stanje (kljuc, vrednost) VALUES ('seed_vreme', ${vrednost(new Date().toISOString())}), ('seed_za_trenutak', ${vrednost(SADA)}), ('poslednji_reset', ${vrednost(new Date().toISOString())});`,
  ];
  dopuna('db/dopuna-adresar.sql', ['kontakt']);
  dopuna('db/dopuna-programske-grupe.sql', ['programska_grupa', 'pracenje_grupe', 'grupa_objava']);
  writeFileSync(join(IZLAZ, '01-podaci.sql'), sql1.join('\n') + '\n');
  writeFileSync(join(IZLAZ, '02-fajlovi.sql'), delovi.join('\n') + '\n');
  writeFileSync(join(IZLAZ, '03-snimak.sql'), snimak.join('\n') + '\n');
  console.log(`Dokumenata: ${dokumenti.length}, verzija: ${T.verzija.length}, fajlova: ${fajlovi.length} (${(ukupno / 1e6).toFixed(1)} MB), pregleda: ${T.pregled.length}, zapisa u logu: ${log.length}`);
  console.log(`SQL je u ${IZLAZ} (${((Date.now() - t0) / 1000).toFixed(1)} s)`);

  if (process.argv.includes('--samo-sql')) return;
  const remote = process.argv.includes('--remote');
  const { napraviSemu, izvrsiFajl } = await import('../db-init.mjs');
  napraviSemu(remote);
  for (const f of ['01-podaci.sql', '02-fajlovi.sql', '03-snimak.sql']) izvrsiFajl(join(IZLAZ, f), remote);
  console.log('Gotovo.');
}

main().catch((e) => { console.error(e); process.exit(1); });

void execFileSync;
