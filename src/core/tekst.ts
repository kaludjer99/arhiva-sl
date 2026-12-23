// Mali deo Markdown-a za stranu "O projektu", koja prikazuje fajlove iz docs/. Vraća podatke, ne HTML.
// Podržano: naslovi, pasusi, liste, tabele, kod, slika u sopstvenom redu, i u redu **podebljano**, `kod` i [link](adresa).

export type Deo = { v: 'tekst' | 'jako' | 'kod'; s: string } | { v: 'link'; s: string; adresa: string };
export type BlokTeksta =
  | { v: 'naslov'; nivo: number; tekst: string }
  | { v: 'pasus'; delovi: Deo[] }
  | { v: 'lista'; redna: boolean; stavke: Deo[][] }
  | { v: 'tabela'; glava: Deo[][]; redovi: Deo[][][] }
  | { v: 'kod'; tekst: string }
  | { v: 'slika'; opis: string; adresa: string };

export function uDelove(red: string): Deo[] {
  return red.split(/(`[^`]+`|\*\*[^*]+\*\*|\[[^\]]+\]\([^)]+\))/).filter(Boolean).map((s): Deo => {
    if (s.length > 2 && s.startsWith('`') && s.endsWith('`')) return { v: 'kod', s: s.slice(1, -1) };
    if (s.length > 4 && s.startsWith('**') && s.endsWith('**')) return { v: 'jako', s: s.slice(2, -2) };
    const l = s.match(/^\[([^\]]+)\]\(([^)]+)\)$/);
    return l ? { v: 'link', s: l[1], adresa: l[2] } : { v: 'tekst', s };
  });
}

/** Ćelije reda tabele; "\|" je uspravna crta u tekstu, a ne granica ćelije. */
const celije = (red: string) => red.trim().replace(/^\||\|$/g, '').split(/(?<!\\)\|/).map((c) => uDelove(c.trim().replace(/\\\|/g, '|')));
const STAVKA = /^\s*(?:-|\d+\.)\s+/;

export function uBlokove(izvor: string): BlokTeksta[] {
  const redovi = izvor.replace(/\r\n/g, '\n').split('\n');
  const izlaz: BlokTeksta[] = [];
  let i = 0;
  while (i < redovi.length) {
    const r = redovi[i];
    const naslov = r.match(/^(#{1,4})\s+(.+)$/);
    const slika = r.match(/^!\[([^\]]+)\]\(([^)]+)\)\s*$/);
    if (!r.trim()) i++;
    else if (naslov) { izlaz.push({ v: 'naslov', nivo: naslov[1].length, tekst: naslov[2] }); i++; }
    else if (slika) { izlaz.push({ v: 'slika', opis: slika[1], adresa: slika[2] }); i++; }
    else if (r.startsWith('```')) {
      const kod: string[] = [];
      for (i++; i < redovi.length && !redovi[i].startsWith('```'); i++) kod.push(redovi[i]);
      i++;
      izlaz.push({ v: 'kod', tekst: kod.join('\n') });
    } else if (r.startsWith('|')) {
      const t: string[] = [];
      for (; i < redovi.length && redovi[i].startsWith('|'); i++) t.push(redovi[i]);
      izlaz.push({ v: 'tabela', glava: celije(t[0]), redovi: t.slice(2).map(celije) });
    } else if (STAVKA.test(r)) {
      const stavke: string[] = [];
      for (; i < redovi.length && redovi[i].trim() && (STAVKA.test(redovi[i]) || /^\s/.test(redovi[i])); i++) {
        if (STAVKA.test(redovi[i])) stavke.push(redovi[i].replace(STAVKA, ''));
        else stavke[stavke.length - 1] += ' ' + redovi[i].trim();
      }
      izlaz.push({ v: 'lista', redna: /^\s*\d/.test(r), stavke: stavke.map(uDelove) });
    } else {
      const p: string[] = [r];
      for (i++; i < redovi.length && redovi[i].trim() && !/^(#{1,4}\s|```|\||!\[)/.test(redovi[i]) && !STAVKA.test(redovi[i]); i++) p.push(redovi[i]);
      izlaz.push({ v: 'pasus', delovi: uDelove(p.join(' ')) });
    }
  }
  return izlaz;
}
