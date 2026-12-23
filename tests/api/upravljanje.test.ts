import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { POCETNI_HASH, proveriLanac } from '../../src/core/lanac';
import { resetuj } from '../../functions/_lib/demo/reset';
import { pripremi, type Okruzenje } from './pomoc';

let o: Okruzenje;
let admin: Awaited<ReturnType<Okruzenje['prijavi']>>;
beforeAll(async () => { o = await pripremi(); admin = await o.prijavi(31); });
afterAll(() => o.kraj());
const nov = (x: Record<string, unknown> = {}) => ({ ime: 'Рада', prezime: 'Новић', email: 'rada.novic@arhiva-sl.test', uloga: 'korisnik', telo_id: null, ...x });

describe('nov nalog', () => {
  it('sa telom: član je, može da se prijavi, dobija poštu; log i članovi tela znaju', async () => {
    const r = await admin.post('/admin/nalozi', nov({ email: '  Rada.Novic@Arhiva-SL.test ', telo_id: 2 }));
    expect(r.status).toBe(200);
    expect(await o.red('SELECT email, uloga, aktivan FROM korisnik WHERE id = ?', r.telo.id)).toEqual({ email: 'rada.novic@arhiva-sl.test', uloga: 'korisnik', aktivan: 1 });
    const k = await o.prijavi(r.telo.id);
    expect((await k.get('/ja')).telo.tela.map((t: any) => t.id)).toEqual([2]);
    expect((await k.get('/posta')).telo.poruke.some((p: any) => p.vrsta === 'nov_nalog')).toBe(true);
    expect((await o.redovi(`SELECT akcija FROM log WHERE korisnik_id = 31 ORDER BY id DESC LIMIT 2`)).map((x) => x.akcija).sort()).toEqual(['clanstvo_dodat', 'nalog_napravljen']);
    expect((await o.red(`SELECT COUNT(*) AS n FROM obavestenje WHERE korisnik_id = 1 AND vrsta = 'clanstvo' AND tekst LIKE 'Рада Новић%'`)).n).toBe(1);
    const spisak = await o.sirovo('GET', '/demo/nalozi', undefined, { Cookie: o.prolaz });
    expect(((await spisak.json()) as any).ostali.some((x: any) => x.id === r.telo.id)).toBe(true);
  });

  it('odbija zauzet mejl, neispravan unos i admina u telu; ništa ne upisuje', async () => {
    const pre = (await o.red('SELECT COUNT(*) AS n FROM korisnik')).n;
    for (const x of [{ email: 'RADA.novic@arhiva-sl.test' }, { ime: ' ' }, { prezime: '' }, { email: 'nije-mejl' }, { uloga: 'gazda', email: 'a@b.test' },
      { uloga: 'admin', telo_id: 2, email: 'c@b.test' }, { telo_id: 999, email: 'd@b.test' }, { ime: 'x'.repeat(61), email: 'e@b.test' }, { ime: { a: 1 }, email: 'f@b.test' }]) {
      expect((await admin.post('/admin/nalozi', nov(x))).status, JSON.stringify(x)).toBe(400);
    }
    expect((await o.red('SELECT COUNT(*) AS n FROM korisnik')).n).toBe(pre);
  });

  it('nov admin ima admin prava i nema telo; drugi admini su obavešteni', async () => {
    const r = await admin.post('/admin/nalozi', nov({ uloga: 'admin', email: 'novi.admin@arhiva-sl.test' }));
    const a = await o.prijavi(r.telo.id);
    expect((await a.get('/admin/pregled')).status).toBe(200);
    expect((await a.get('/fid')).status).toBe(403);
    expect((await o.red(`SELECT COUNT(*) AS n FROM obavestenje WHERE korisnik_id = 32 AND vrsta = 'nov_admin'`)).n).toBe(1);
  });
});

describe('tela', () => {
  it('novo telo se vidi svima, prima članove i odbija zauzetu oznaku', async () => {
    const r = await admin.post('/admin/tela', { naziv: 'Радна група за простор', oznaka: 'rgp', opis: 'Тражи простор.' });
    expect(r.status).toBe(200);
    expect((await admin.post('/admin/clanstvo', { korisnik_id: 28, telo_id: r.telo.id })).status).toBe(200);
    const t = (await (await o.prijavi(4)).get('/tela')).telo.tela.find((x: any) => x.id === r.telo.id);
    expect(t).toMatchObject({ oznaka: 'RGP', status: 'aktivno', clanova: 1 });
    for (const x of [{ naziv: 'Друго', oznaka: 'RGP' }, { naziv: '', oznaka: 'AB' }, { naziv: 'Друго', oznaka: 'A-B' }, { naziv: 'Друго', oznaka: 'ДР' }, { naziv: 'Друго', oznaka: 'A' }]) {
      expect((await admin.post('/admin/tela', x)).status, JSON.stringify(x)).toBe(400);
    }
  });

  it('telo sa nedovršenom objavom se ne gasi', async () => {
    const r = await admin.post('/admin/tela/2/ugasi');
    expect(r.status).toBe(400);
    expect((await o.red('SELECT status FROM telo WHERE id = 2')).status).toBe('aktivno');
  });

  it('gašenje završava članstva, arhiva ostaje vidljiva, telo više ne prima članove', async () => {
    const clanovi = (await o.redovi('SELECT korisnik_id FROM clanstvo WHERE telo_id = 4 AND do IS NULL')).length;
    expect(clanovi).toBeGreaterThan(3);
    expect((await admin.post('/admin/tela/4/ugasi')).status).toBe(200);
    expect((await o.red('SELECT COUNT(*) AS n FROM clanstvo WHERE telo_id = 4 AND do IS NULL')).n).toBe(0);
    expect((await o.red('SELECT COUNT(*) AS n FROM clanstvo WHERE telo_id = 4 AND uklonio_id = 31')).n).toBe(clanovi);
    const k = await o.prijavi(4); // bivši član
    expect((await k.get('/ja')).telo.tela).toEqual([]);
    const t = (await k.get('/tela/4')).telo;
    expect(t.telo.status).toBe('ugaseno');
    expect(t.sednice.length).toBeGreaterThan(0);
    expect((await k.get(`/sednice/${t.sednice[0].id}`)).status).toBe(200);
    expect((await o.red(`SELECT COUNT(*) AS n FROM obavestenje WHERE korisnik_id = 4 AND tekst LIKE '%угашено%'`)).n).toBe(1);
    expect((await admin.post('/admin/tela/4/ugasi')).status).toBe(400);
    expect((await admin.post('/admin/clanstvo', { korisnik_id: 4, telo_id: 4 })).status).toBe(400);
    expect((await admin.post('/admin/nalozi', nov({ email: 'g@b.test', telo_id: 4 }))).status).toBe(400);
    expect((await admin.post('/admin/clanstvo', { korisnik_id: 4, telo_id: 3 })).status).toBe(200);
  });

  it('korisnik ne može ništa od ovoga', async () => {
    const k = await o.prijavi(1);
    expect((await k.post('/admin/nalozi', nov({ email: 'h@b.test' }))).status).toBe(403);
    expect((await k.post('/admin/tela', { naziv: 'Моје тело', oznaka: 'MT' })).status).toBe(403);
    expect((await k.post('/admin/tela/3/ugasi')).status).toBe(403);
  });
});

describe('reset', () => {
  it('uspeva i kad su novi nalozi prijavljeni, i kad ga pokrene nov admin; stare sesije ostaju', async () => {
    const id = (await admin.post('/admin/nalozi', nov({ uloga: 'admin', email: 'reset@arhiva-sl.test' }))).telo.id;
    const a = await o.prijavi(id);
    expect(await resetuj(o.db, null, 'rucni', id)).toBe(true);
    expect((await o.red('SELECT COUNT(*) AS n FROM korisnik')).n).toBe((await o.red('SELECT COUNT(*) AS n FROM seed_korisnik')).n);
    expect((await o.red('SELECT COUNT(*) AS n FROM telo')).n).toBe(5);
    expect((await a.get('/ja')).status).toBe(401);
    expect((await admin.get('/ja')).status).toBe(200);
    expect((await proveriLanac((await o.redovi('SELECT * FROM log ORDER BY id')) as any, POCETNI_HASH)).ispravan).toBe(true);
  });
});
