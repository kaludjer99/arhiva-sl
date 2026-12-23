import { existsSync, readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { uBlokove, uDelove } from './tekst';

describe('tekst dokumentacije', () => {
  it('delovi u redu', () => {
    expect(uDelove('a **b** `c|d` [e](F.md)')).toEqual([
      { v: 'tekst', s: 'a ' }, { v: 'jako', s: 'b' }, { v: 'tekst', s: ' ' }, { v: 'kod', s: 'c|d' }, { v: 'tekst', s: ' ' }, { v: 'link', s: 'e', adresa: 'F.md' },
    ]);
  });

  it('blokovi, i sa CRLF', () => {
    const b = uBlokove('# N\r\n\r\nprvi\r\ndrugi\r\n- a\r\n- b\r\n  nastavak\r\n\r\n1. x\r\n\r\n| A | B |\r\n|---|---|\r\n| `p \\| q` | r |\r\n\r\n```\r\n# kod\r\n```');
    expect(b.map((x) => x.v)).toEqual(['naslov', 'pasus', 'lista', 'lista', 'tabela', 'kod']);
    expect(b[1]).toMatchObject({ delovi: [{ s: 'prvi drugi' }] });
    expect(b[2]).toMatchObject({ redna: false, stavke: [[{ s: 'a' }], [{ s: 'b nastavak' }]] });
    expect(b[3]).toMatchObject({ redna: true });
    expect(b[4]).toMatchObject({ redovi: [[[{ v: 'kod', s: 'p | q' }], [{ s: 'r' }]]] });
    expect(b[5]).toMatchObject({ tekst: '# kod' });
  });

  it('grafike: svaka postoji, a boje i razmaci ne traže stilove koje CSP zabranjuje', () => {
    const slike = uBlokove(readFileSync('docs/O-PROJEKTU.md', 'utf8')).flatMap((b) => (b.v === 'slika' ? [b] : []));
    expect(slike.length).toBe(5);
    for (const s of slike) {
      expect(existsSync(`docs/${s.adresa}`), s.adresa).toBe(true);
      expect(readFileSync(`docs/${s.adresa}`, 'utf8')).not.toMatch(/style=|<style|<script|href=/);
    }
  });

  it('prikazana dokumentacija se čita cela: svaka tabela ima jednak broj ćelija', () => {
    for (const f of ['O-PROJEKTU', 'API', 'BEZBEDNOST', 'SIMULIRANO', 'PRODUKCIJA']) {
      const b = uBlokove(readFileSync(`docs/${f}.md`, 'utf8'));
      expect(b[0], f).toMatchObject({ v: 'naslov', nivo: 1 });
      for (const t of b) if (t.v === 'tabela') for (const r of t.redovi) expect(r.length, `${f}: ${JSON.stringify(r)}`).toBe(t.glava.length);
    }
  });
});
