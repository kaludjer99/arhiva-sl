// Noćni posao: sidrenje loga, istekle cenzure i podsetnik da rok uskoro ističe.
// PROTOTIP: pokreće se posle demo reseta (Pages nema Cron); u produkciji je to zakazani posao, nezavisan od reseta.
// Samo prelazak stanja cenzure NE zavisi od ovoga: server ga računa pri svakom zahtevu (src/core/cenzura.ts).
import { sha256Hex } from '../../src/core/lanac';
import { datum } from '../../src/core/pomocno';
import { DAN, jedan, sada, sve } from './db';
import { ucitaj } from './katalog';
import { upisiLogove, type NoviZapis } from './log';
import { zvonce } from './obavestenja';
import { pratiociObjave } from './vidljivost';

export async function nocniPosao(db: D1Database, t = sada()): Promise<void> {
  const naredbe: D1PreparedStatement[] = [];
  const zapisi: NoviZapis[] = [];

  const od = (await jedan<{ vrednost: string }>(db, "SELECT vrednost FROM demo_stanje WHERE kljuc = 'seed_za_trenutak'"))?.vrednost ?? t;
  const uskoro = new Date(new Date(t).getTime() + 7 * DAN).toISOString();
  const dokumenti = await ucitaj(db, `status = 'objavljena' AND id IN (SELECT dokument_id FROM verzija WHERE cenzurisana = 1)`);
  for (const u of dokumenti) {
    const link = `/dokument/${u.d.id}`;
    const istekli = u.delovi.filter((d) => d.rok > od && d.rok <= t);
    if (istekli.length) {
      const potpuno = u.opis.otkriveno === 'potpuno';
      const tekst = potpuno ? `Истекла цензура: документ ${u.d.broj} је сада видљив у целости.` : `Делимично откривен документ ${u.d.broj}.`;
      zapisi.push({
        korisnik_id: null, akcija: 'cenzura_istekla', telo_id: u.d.telo_id, dokument_id: u.d.id, dokument_broj: u.d.broj, verzija: u.poslednja.broj,
        podaci: { otkriveno: potpuno ? 'original' : 'delimicno', rok: istekli.map((d) => d.rok).sort().pop() }, pretraga: ['sistem'],
      });
      naredbe.push(db.prepare(
        `INSERT INTO obavestenje (korisnik_id, vrsta, tekst, link, vreme)
         SELECT korisnik_id, 'cenzura_istekla', ?1, ?2, ?3 FROM (
           SELECT korisnik_id FROM clanstvo WHERE telo_id = ?4 AND do IS NULL UNION ${pratiociObjave('?4', '?5', '?6')})`,
      ).bind(tekst, link, t, u.d.telo_id, u.d.sednica_id, u.d.id));
    }
    const sledeci = u.delovi.map((d) => d.rok).filter((r) => r > t && r <= uskoro).sort()[0];
    if (sledeci) naredbe.push(zvonce(db, u.d.okacio_id, 'rok_istice', `Рок цензуре за документ ${u.d.broj} истиче ${datum(sledeci)}`, link));
  }

  // Sidrenje pokriva sve zapise pre njega. PROTOTIP: potvrda vremenskog žiga je simulirana.
  const poslednji = await jedan<{ id: number; hash: string }>(db, 'SELECT id, hash FROM log ORDER BY id DESC LIMIT 1');
  if (poslednji) {
    const verzije = await sve<{ sha256_original: string }>(db, 'SELECT sha256_original FROM verzija WHERE okaceno <= ? ORDER BY id', t);
    const verzijeHash = await sha256Hex(verzije.map((v) => v.sha256_original).join(''));
    zapisi.unshift({ korisnik_id: null, akcija: 'sidrenje', podaci: { log_id: poslednji.id, log_hash: poslednji.hash, verzije_hash: verzijeHash, tsa: 'simulirano' }, pretraga: ['sistem'] });
    naredbe.push(db.prepare('INSERT INTO sidrenje (datum, log_id, log_hash, verzije_hash, potvrda, simulirano) VALUES (?, ?, ?, ?, ?, 1)')
      .bind(t, poslednji.id, poslednji.hash, verzijeHash, 'PROTOTIP: simulirana potvrda vremenskog žiga'));
  }
  if (zapisi.length || naredbe.length) await upisiLogove(db, null, zapisi, naredbe);
}
