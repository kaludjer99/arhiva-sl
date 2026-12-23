import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import { naredbe, pripremi, type Okruzenje } from './pomoc';

let o: Okruzenje;
let k: Awaited<ReturnType<Okruzenje['prijavi']>>;
let grupa: (naziv: string) => number;
const PG = 4;
beforeAll(async () => {
  o = await pripremi();
  k = await o.prijavi(3);
  const sve = await o.redovi('SELECT id, naziv FROM programska_grupa');
  grupa = (naziv) => sve.find((x) => x.naziv === naziv)!.id;
});
afterAll(() => o.kraj());
const postavi = (grupe: unknown) => k.put(`/tela/${PG}/grupe`, { grupe });
const sednicePG = async () => (await k.get('/fid')).telo.kartice.filter((x: any) => x.vrsta === 'sednica' && x.telo.id === PG).map((x: any) => x.grupa).sort();
const dokumentiPG = async () => (await k.get('/fid')).telo.kartice.filter((x: any) => x.vrsta === 'dokument' && x.telo.id === PG).length;

describe('praćenje programskih grupa', () => {
  it('fid pokazuje samo izabrane grupe i zajedničke objave', async () => {
    expect((await postavi([grupa('Култура')])).telo).toMatchObject({ pratim: true });
    expect(await sednicePG()).toEqual(['Култура']);
    expect(await dokumentiPG()).toBeGreaterThan(0); // saopštenje bez grupe je zajedničko
    await postavi([grupa('Култура'), grupa('Локална самоуправа')]);
    expect(await sednicePG()).toEqual(['Култура', 'Локална самоуправа']);
    await postavi([]);
    expect(await sednicePG()).toEqual([]);
    expect(await dokumentiPG()).toBe(0);
  });

  it('sve grupe je isto što i celo telo; isključivanjem tela nestaje i izbor grupa', async () => {
    const sve = (await o.redovi('SELECT id FROM programska_grupa')).map((x) => x.id);
    const r = (await postavi(sve)).telo;
    expect(r.grupe.every((g: any) => g.pratim)).toBe(true);
    expect((await o.red('SELECT prati FROM pracenje WHERE korisnik_id = 3 AND telo_id = ?', PG)).prati).toBe(1);
    expect(await sednicePG()).toHaveLength(3);
    // Od svih na sve osim jedne.
    await postavi(sve.filter((x) => x !== grupa('Култура')));
    expect(await sednicePG()).toEqual(['Локална самоуправа', 'Просвета и наука']);
    await k.put(`/tela/${PG}/pracenje`, { prati: false });
    const t = (await k.get('/tela')).telo.tela.find((x: any) => x.id === PG);
    expect([t.pratim, t.grupe.some((g: any) => g.pratim)]).toEqual([false, false]);
  });

  it('obaveštenje o objavi i sažetak dobija samo ko prati tu grupu', async () => {
    const s = await o.red('SELECT s.id, s.redni_broj FROM sednica s JOIN grupa_objava g ON g.sednica_id = s.id WHERE g.grupa_id = ?', grupa('Култура'));
    const objavi = async () => {
      await o.db.prepare("UPDATE sednica SET status = 'ceka_potvrdu', okacio_id = 15 WHERE id = ?").bind(s.id).run();
      await o.db.prepare("UPDATE dokument SET status = 'ceka_potvrdu', okacio_id = 15 WHERE sednica_id = ?").bind(s.id).run();
      const r = await (await o.prijavi(10)).post(`/sednice/${s.id}/potvrdi`, { provereno: true });
      expect(r.status, JSON.stringify(r.telo)).toBe(200);
      return (await o.red("SELECT COUNT(*) AS n FROM obavestenje WHERE korisnik_id = 3 AND vrsta = 'objava' AND link = ?", `/sednica/${s.id}`)).n;
    };
    await postavi([grupa('Здравство')]);
    const pre = await objavi();
    const sazetak = async () => { await k.post('/posta/sazetak'); return (await o.red("SELECT telo FROM posta WHERE korisnik_id = 3 AND vrsta = 'sazetak' ORDER BY id DESC LIMIT 1")).telo; };
    expect(await sazetak()).not.toContain(`Programska grupa: sednica ${s.redni_broj}/`);
    await postavi([grupa('Култура')]);
    expect(await objavi()).toBe(pre + 1);
    expect(await sazetak()).toContain(`Programska grupa: sednica ${s.redni_broj}/`);
  });

  it('odbija nepoznatu grupu, telo bez grupa, člana tela i admina', async () => {
    for (const x of [[999], ['1'], 'sve', null]) expect((await postavi(x)).status, JSON.stringify(x)).toBe(400);
    expect((await k.put('/tela/2/grupe', { grupe: [] })).status).toBe(400);
    expect((await (await o.prijavi(4)).put(`/tela/${PG}/grupe`, { grupe: [1] })).status).toBe(400);
    expect((await (await o.prijavi(31)).put(`/tela/${PG}/grupe`, { grupe: [1] })).status).toBe(403);
  });

  it('dopuna postojeće baze daje isto što i nova baza i sme da se ponovi', async () => {
    const tabele = ['programska_grupa', 'grupa_objava', 'seed_pracenje_grupe'];
    const snimi = async () => JSON.stringify(await Promise.all(tabele.map((t) => o.redovi(`SELECT * FROM ${t} ORDER BY id`))));
    const pre = await snimi();
    const dopuna = naredbe(readFileSync('db/dopuna-programske-grupe.sql', 'utf8'));
    for (let i = 0; i < 2; i++) for (const s of dopuna) await o.db.prepare(s).run();
    expect(await snimi()).toBe(pre);
  });
});
