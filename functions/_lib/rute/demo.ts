// Demo prijava: zajednička demo lozinka (kolačić "prolaz"), pa izbor demo naloga jednim klikom.
// PROTOTIP: pravi tok (pozivnica, lozinka, obavezna 2FA) je opisan u docs/PRODUKCIJA.md.

import { Hono } from 'hono';
import { getCookie, setCookie } from 'hono/cookie';
import { createMiddleware } from 'hono/factory';
import { uHex } from '../../../src/core/lanac';
import { jedan, meta, pre, sada, sve, MINUT } from '../db';
import { upisiLog, upisiLogove } from '../log';
import { proveriNeuspesnePrijave, proveriZemlju } from '../upozorenja';
import { napraviSesiju, opcijeKolacica, obrisiKolacicSesije, prijavljen } from '../sesija';
import { DemoPosta, telo, zvonce } from '../obavestenja';
import { Greska, type App, type Env } from '../tipovi';

const KOLACIC_PROLAZA = 'prolaz';
const MAKS_NEUSPELIH = 10;
const PROZOR_MS = 15 * MINUT;

async function oznakaProlaza(env: Env): Promise<string> {
  const lozinka = env.DEMO_PASSWORD;
  if (!lozinka) throw new Greska(403, 'Demo lozinka nije podešena na serveru (DEMO_PASSWORD).');
  const kljuc = await crypto.subtle.importKey('raw', new TextEncoder().encode(lozinka), { name: 'HMAC', hash: 'SHA-256' }, false, ['sign']);
  return uHex(await crypto.subtle.sign('HMAC', kljuc, new TextEncoder().encode('arhiva-sl-prolaz-v1')));
}

function jednakoVreme(a: string, b: string): boolean {
  if (a.length !== b.length) return false;
  let r = 0;
  for (let i = 0; i < a.length; i++) r |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return r === 0;
}

/** Bez demo lozinke ne vidi se ništa, ni spisak demo naloga. */
export const imaProlaz = createMiddleware<App>(async (c, next) => {
  const k = getCookie(c, KOLACIC_PROLAZA);
  if (!k || !jednakoVreme(k, await oznakaProlaza(c.env))) throw new Greska(401, 'Unesite demo lozinku.', 'prolaz');
  await next();
});

export const demo = new Hono<App>();

demo.get('/status', async (c) => {
  const k = getCookie(c, KOLACIC_PROLAZA);
  const prolaz = !!k && !!c.env.DEMO_PASSWORD && jednakoVreme(k, await oznakaProlaza(c.env));
  return c.json({ prolaz, demo: c.env.DEMO_REZIM === 'da' });
});

demo.post('/prolaz', async (c) => {
  const m = meta(c);
  const ip = m.ip ?? 'nepoznat';
  const neuspeli = await jedan<{ n: number }>(
    c.env.DB,
    'SELECT COUNT(*) AS n FROM pokusaj_lozinke WHERE ip = ? AND uspeh = 0 AND vreme > ?',
    ip, pre(PROZOR_MS),
  );
  if ((neuspeli?.n ?? 0) >= MAKS_NEUSPELIH) {
    throw new Greska(429, 'Previše neuspelih pokušaja. Pokušajte ponovo za 15 minuta.');
  }
  const telo = await c.req.json<{ lozinka?: string }>().catch(() => ({}) as { lozinka?: string });
  const ocekivano = await oznakaProlaza(c.env);
  const kljuc = await crypto.subtle.importKey('raw', new TextEncoder().encode(String(telo.lozinka ?? '')), { name: 'HMAC', hash: 'SHA-256' }, false, ['sign']);
  const dobijeno = uHex(await crypto.subtle.sign('HMAC', kljuc, new TextEncoder().encode('arhiva-sl-prolaz-v1')));
  const uspeh = jednakoVreme(dobijeno, ocekivano);
  await c.env.DB.prepare('INSERT INTO pokusaj_lozinke (ip, vreme, uspeh) VALUES (?, ?, ?)').bind(ip, sada(), uspeh ? 1 : 0).run();
  if (!uspeh) throw new Greska(403, 'Pogrešna demo lozinka.');
  setCookie(c, KOLACIC_PROLAZA, ocekivano, { ...opcijeKolacica, maxAge: 30 * 24 * 3600 });
  return c.json({ ok: true });
});

demo.get('/nalozi', imaProlaz, async (c) => {
  const nalozi = await sve<{
    id: number; uloga: string; ime: string; prezime: string; demo_opis: string; aktivan: number; zakljucan: number; tela: string | null;
  }>(
    c.env.DB,
    `SELECT k.id, k.uloga, k.ime, k.prezime, k.demo_opis, k.aktivan, k.zakljucan,
            (SELECT group_concat(t.naziv, ', ') FROM clanstvo cl JOIN telo t ON t.id = cl.telo_id
              WHERE cl.korisnik_id = k.id AND cl.do IS NULL) AS tela
     FROM korisnik k WHERE k.demo_redosled IS NOT NULL ORDER BY k.demo_redosled`,
  );
  const ostali = await sve<{ id: number; uloga: string; ime: string; prezime: string; aktivan: number; zakljucan: number; tela: string | null }>(
    c.env.DB,
    `SELECT k.id, k.uloga, k.ime, k.prezime, k.aktivan, k.zakljucan,
            (SELECT group_concat(t.naziv, ', ') FROM clanstvo cl JOIN telo t ON t.id = cl.telo_id
              WHERE cl.korisnik_id = k.id AND cl.do IS NULL) AS tela
     FROM korisnik k WHERE k.demo_redosled IS NULL ORDER BY k.uloga DESC, k.prezime, k.ime`,
  );
  return c.json({ istaknuti: nalozi, ostali });
});

demo.post('/prijava', imaProlaz, async (c) => {
  const { korisnik_id } = await c.req.json<{ korisnik_id: number }>();
  const m = meta(c);
  const k = await jedan<{ id: number; ime: string; prezime: string; email: string; aktivan: number; zakljucan: number; uloga: string }>(
    c.env.DB, 'SELECT id, ime, prezime, email, aktivan, zakljucan, uloga FROM korisnik WHERE id = ?', Number(korisnik_id),
  );
  if (!k) throw new Greska(404, 'Nalog ne postoji.');
  const imePrezime = `${k.ime} ${k.prezime}`;
  if (!k.aktivan || k.zakljucan) {
    const u = await proveriNeuspesnePrijave(c.env.DB, k);
    await upisiLogove(c.env.DB, m, [{
      korisnik_id: k.id, akcija: 'prijava_neuspesna',
      podaci: { razlog: k.zakljucan ? 'zakljucan' : 'deaktiviran' }, pretraga: [imePrezime],
    }, ...u.zapisi], u.naredbe);
    throw new Greska(403, k.zakljucan ? 'Nalog je zaključan. Otključati ga može samo admin.' : 'Nalog je deaktiviran.');
  }
  // Novi uređaj: ako se nikad nije prijavio sa ovog uređaja, javlja se zvoncem i mejlom (ne može da se isključi).
  const poznat = await jedan<{ n: number }>(
    c.env.DB, 'SELECT COUNT(*) AS n FROM sesija WHERE korisnik_id = ? AND uredjaj = ?', k.id, m.uredjaj,
  );
  const { csrf } = await napraviSesiju(c, c.env.DB, k.id, m);
  const naredbe: D1PreparedStatement[] = [];
  if (!poznat?.n) {
    naredbe.push(
      zvonce(c.env.DB, k.id, 'novi_uredjaj', `Пријава са новог уређаја (${m.uredjaj}).`, '/profil'),
      new DemoPosta(c.env.DB).posalji({
        korisnikId: k.id, adresa: k.email, vrsta: 'novi_uredjaj',
        naslov: 'Arhiva-SL: prijava sa novog uređaja',
        telo: telo([
          `Neko se upravo prijavio na vaš nalog sa novog uređaja: ${m.uredjaj}, zemlja ${m.zemlja ?? 'nepoznata'}.`,
          '',
          'Ako ste to bili vi, ne morate ništa da radite.',
          'Ako niste, dugme ispod odmah zaključava nalog i odjavljuje sve uređaje:',
          '[Ovo nisam ja]',
        ]),
      }),
    );
  }
  const u = await proveriZemlju(c.env.DB, k, m.zemlja);
  await upisiLogove(c.env.DB, m, [
    { korisnik_id: k.id, akcija: 'prijava', podaci: { novi_uredjaj: !poznat?.n }, pretraga: [imePrezime] }, ...u.zapisi,
  ], [...naredbe, ...u.naredbe]);
  return c.json({ ok: true, csrf, uloga: k.uloga });
});

demo.post('/odjava', prijavljen, async (c) => {
  const ja = c.get('ja');
  await upisiLog(c.env.DB, meta(c), { korisnik_id: ja.id, akcija: 'odjava', pretraga: [`${ja.ime} ${ja.prezime}`] }, [
    c.env.DB.prepare('UPDATE sesija SET ponistena = 1 WHERE id = ?').bind(ja.sesijaId),
  ]);
  obrisiKolacicSesije(c);
  return c.json({ ok: true });
});
