// Crtanje demo dokumenata: strane kao slike (bez tekstualnog sloja), PDF preko pdf-lib, DOCX, JPG.
// Cenzurisana stanja: delovi teksta se ne crtaju, nego se na njihovom mestu crta crno polje.
import { createCanvas, GlobalFonts, type SKRSContext2D, type Canvas } from '@napi-rs/canvas';
import { PDFDocument } from 'pdf-lib';
import { Document, Packer, Paragraph, TextRun, HeadingLevel, Table, TableRow, TableCell, WidthType, AlignmentType } from 'docx';
import { join } from 'node:path';
import type { Blok, Run } from './model';

const F = 'node_modules/@ibm';
GlobalFonts.registerFromPath(join(F, 'plex-sans/fonts/complete/woff/IBMPlexSans-Regular.woff'), 'PlexSans');
GlobalFonts.registerFromPath(join(F, 'plex-sans/fonts/complete/woff/IBMPlexSans-SemiBold.woff'), 'PlexSansSB');
GlobalFonts.registerFromPath(join(F, 'plex-serif/fonts/complete/woff/IBMPlexSerif-Regular.woff'), 'PlexSerif');
GlobalFonts.registerFromPath(join(F, 'plex-serif/fonts/complete/woff/IBMPlexSerif-SemiBold.woff'), 'PlexSerifSB');

// A4 na 96 dpi.
const W = 794;
const H = 1123;
const M = 78;
const SIRINA = W - 2 * M;

export interface Zaglavlje {
  telo: string;
  broj: string;
  datum: string;
}

interface Rec { t: string; deo?: string; sirina: number }

class Strane {
  strane: Canvas[] = [];
  x!: SKRSContext2D;
  y = 0;
  constructor(private zag: Zaglavlje, private skriveni: Set<string>, private seme: number) {
    this.nova();
  }
  nova() {
    const cv = createCanvas(W, H);
    const x = cv.getContext('2d');
    x.fillStyle = '#ffffff';
    x.fillRect(0, 0, W, H);
    x.fillStyle = '#1b1f26';
    x.textBaseline = 'alphabetic';
    // zaglavlje tela
    x.font = '13px PlexSerifSB';
    x.fillText(this.zag.telo.toUpperCase(), M, 62);
    x.font = '11px PlexSans';
    x.fillStyle = '#4a5160';
    const desno = `Број: ${this.zag.broj}`;
    x.fillText(desno, W - M - x.measureText(desno).width, 62);
    x.strokeStyle = '#1b1f26';
    x.lineWidth = 1;
    x.beginPath(); x.moveTo(M, 74); x.lineTo(W - M, 74); x.stroke();
    x.fillStyle = '#1b1f26';
    this.strane.push(cv);
    this.x = x;
    this.y = 112;
  }
  prostor(h: number) {
    if (this.y + h > H - 90) this.nova();
  }
  font(f: string) { this.x.font = f; }

  /** Prelama reči (sa oznakom dela) u redove. */
  redovi(runs: Run[], sirina: number, font: string): Rec[][] {
    this.x.font = font;
    const reci: Rec[] = [];
    for (const r of runs) {
      for (const deo of r.t.split(/(\s+)/)) {
        if (deo === '') continue;
        reci.push({ t: deo, deo: r.deo, sirina: this.x.measureText(deo).width });
      }
    }
    const redovi: Rec[][] = [[]];
    let w = 0;
    for (const r of reci) {
      const razmak = /^\s+$/.test(r.t);
      if (!razmak && w + r.sirina > sirina && redovi[redovi.length - 1].length) {
        redovi.push([]);
        w = 0;
      }
      if (razmak && redovi[redovi.length - 1].length === 0) continue;
      redovi[redovi.length - 1].push(r);
      w += r.sirina;
    }
    return redovi.map((red) => {
      while (red.length && /^\s+$/.test(red[red.length - 1].t)) red.pop();
      return red;
    });
  }

  crtajRed(red: Rec[], x0: number, y: number, visina: number) {
    let x = x0;
    for (let i = 0; i < red.length; i++) {
      const r = red[i];
      if (r.deo && this.skriveni.has(r.deo)) {
        // crno polje; spaja se sa susednim skrivenim rečima
        const sledeciSkriven = red[i + 1]?.deo === r.deo && this.skriveni.has(r.deo);
        this.x.fillStyle = '#000000';
        this.x.fillRect(x - 1, y - visina * 0.78, r.sirina + (sledeciSkriven ? 1 : 2), visina * 1.0);
        this.x.fillStyle = '#1b1f26';
      } else if (!/^\s+$/.test(r.t)) {
        this.x.fillText(r.t, x, y);
      }
      x += r.sirina;
    }
  }

  pasus(runs: Run[], font = '14px PlexSans', uvlaka = 0, razmakPosle = 10, prefiks?: string) {
    const lh = 22;
    const redovi = this.redovi(runs, SIRINA - uvlaka, font);
    for (let i = 0; i < redovi.length; i++) {
      this.prostor(lh);
      this.x.font = font;
      if (i === 0 && prefiks) this.x.fillText(prefiks, M + uvlaka - 28, this.y);
      this.crtajRed(redovi[i], M + uvlaka, this.y, 16);
      this.y += lh;
    }
    this.y += razmakPosle;
  }

  centar(t: string, font: string, razmakPosle: number) {
    this.prostor(34);
    this.x.font = font;
    const w = this.x.measureText(t).width;
    this.x.fillText(t, (W - w) / 2, this.y);
    this.y += razmakPosle;
  }

  tabela(b: Extract<Blok, { v: 'tabela' }>) {
    const lh = 21;
    const kolone = b.sirine.map((s) => s * SIRINA);
    const crtajRed = (celije: Run[][], font: string, pozadina?: string) => {
      const prelomi = celije.map((cel, i) => this.redovi(cel, kolone[i] - 14, font));
      const visina = Math.max(...prelomi.map((p) => p.length)) * lh + 12;
      this.prostor(visina);
      if (pozadina) { this.x.fillStyle = pozadina; this.x.fillRect(M, this.y, SIRINA, visina); this.x.fillStyle = '#1b1f26'; }
      let x = M;
      prelomi.forEach((redovi, i) => {
        redovi.forEach((red, j) => { this.x.font = font; this.crtajRed(red, x + 7, this.y + 20 + j * lh, 15); });
        x += kolone[i];
      });
      this.x.strokeStyle = '#9aa0aa';
      this.x.lineWidth = 0.8;
      this.x.strokeRect(M, this.y, SIRINA, visina);
      x = M;
      for (let i = 0; i < kolone.length - 1; i++) { x += kolone[i]; this.x.beginPath(); this.x.moveTo(x, this.y); this.x.lineTo(x, this.y + visina); this.x.stroke(); }
      this.y += visina;
    };
    crtajRed(b.zaglavlje.map((t) => [{ t }]), '13px PlexSansSB', '#eceae4');
    for (const red of b.redovi) crtajRed(red.map((cel) => [cel]), "13px PlexSans");
    this.y += 16;
  }

  potpisi(potpisi: { uloga: string; ime: string }[]) {
    this.prostor(130);
    this.y += 30;
    const kolona = SIRINA / Math.max(potpisi.length, 2);
    potpisi.forEach((pt, i) => {
      const x0 = M + SIRINA - kolona * (potpisi.length - i);
      this.x.font = '12px PlexSans';
      this.x.fillStyle = '#4a5160';
      this.x.fillText(pt.uloga, x0 + 10, this.y);
      this.potpisPotez(x0 + 20, this.y + 42, pt.ime.length + i + this.seme);
      this.x.strokeStyle = '#1b1f26';
      this.x.lineWidth = 0.8;
      this.x.beginPath(); this.x.moveTo(x0 + 10, this.y + 56); this.x.lineTo(x0 + kolona - 20, this.y + 56); this.x.stroke();
      this.x.font = '13px PlexSans';
      this.x.fillStyle = '#1b1f26';
      this.x.fillText(pt.ime, x0 + 10, this.y + 76);
    });
    this.y += 100;
  }

  /** Rukom pisan potpis: niz krivih. */
  potpisPotez(x: number, y: number, seme: number) {
    let s = seme * 9301 + 49297;
    const r = () => ((s = (s * 9301 + 49297) % 233280) / 233280);
    this.x.strokeStyle = '#22336b';
    this.x.lineWidth = 1.6;
    this.x.lineCap = 'round';
    this.x.beginPath();
    this.x.moveTo(x, y);
    let cx = x;
    for (let i = 0; i < 6; i++) {
      const nx = cx + 18 + r() * 20;
      this.x.bezierCurveTo(cx + 6, y - 22 - r() * 14, nx - 8, y + 12 + r() * 8, nx, y - 4 + r() * 6);
      cx = nx;
    }
    this.x.stroke();
  }

  zavrsi(): Canvas[] {
    const n = this.strane.length;
    this.strane.forEach((cv, i) => {
      const x = cv.getContext('2d');
      x.font = '11px PlexSans';
      x.fillStyle = '#4a5160';
      const t = `страна ${i + 1} од ${n}`;
      x.fillText(t, (W - x.measureText(t).width) / 2, H - 46);
    });
    return this.strane;
  }
}

export function nacrtaj(blokovi: Blok[], zag: Zaglavlje, skriveni: Set<string>, seme = 1): Canvas[] {
  const s = new Strane(zag, skriveni, seme);
  for (const b of blokovi) {
    switch (b.v) {
      case 'naslov': s.y += 6; s.centar(b.t.toUpperCase(), '21px PlexSerifSB', 30); break;
      case 'podnaslov': s.centar(b.t, '15px PlexSerif', 34); break;
      case 'meta': s.pasus(b.r, '13px PlexSans', 0, 14); break;
      case 'h': s.prostor(50); s.y += 8; s.font('15px PlexSerifSB'); s.x.fillText(b.t, M, s.y); s.y += 26; break;
      case 'p': s.pasus(b.r); break;
      case 'stavka': s.pasus(b.r, '14px PlexSans', 34, 6, b.broj ?? '•'); break;
      case 'tabela': s.tabela(b); break;
      case 'potpisi': s.potpisi(b.potpisi); break;
      case 'razmak': s.y += 16; break;
    }
  }
  return s.zavrsi();
}

export async function uJpeg(cv: Canvas, kvalitet = 72): Promise<Buffer> {
  return cv.encode('jpeg', kvalitet);
}

export async function slicica(cv: Canvas): Promise<Buffer> {
  const s = 240 / cv.width;
  const t = createCanvas(240, Math.round(cv.height * s));
  const x = t.getContext('2d');
  x.drawImage(cv, 0, 0, t.width, t.height);
  return t.encode('jpeg', 70);
}

/** PDF od slika strana; bez tekstualnog sloja i bez metapodataka o sadržaju. */
export async function pdfOdStrana(strane: Buffer[]): Promise<Uint8Array> {
  const pdf = await PDFDocument.create();
  pdf.setProducer('Arhiva-SL');
  pdf.setCreator('Arhiva-SL');
  const datum = new Date('2026-01-01T00:00:00Z');
  pdf.setCreationDate(datum);
  pdf.setModificationDate(datum);
  for (const jpg of strane) {
    const img = await pdf.embedJpg(jpg);
    const strana = pdf.addPage([595.28, 841.89]);
    strana.drawImage(img, { x: 0, y: 0, width: 595.28, height: 841.89 });
  }
  return pdf.save({ useObjectStreams: false });
}

/** "Fotografija" potpisane liste prisutnih (JPG prilog). */
export async function listaPrisutnih(imena: string[], naslov: string): Promise<Canvas> {
  const w = 1100, h = 1500;
  const cv = createCanvas(w, h);
  const x = cv.getContext('2d');
  x.fillStyle = '#5b5348';
  x.fillRect(0, 0, w, h);
  x.save();
  x.translate(w / 2, h / 2);
  x.rotate(-0.025);
  x.fillStyle = '#f4f1ea';
  x.fillRect(-470, -680, 940, 1360);
  x.fillStyle = '#222';
  x.font = '30px PlexSerifSB';
  x.fillText('ЛИСТА ПРИСУТНИХ', -150, -600);
  x.font = '20px PlexSans';
  x.fillText(naslov, -400, -555);
  x.strokeStyle = '#555';
  x.lineWidth = 1;
  let y = -500;
  imena.forEach((ime, i) => {
    x.font = '19px PlexSans';
    x.fillStyle = '#222';
    x.fillText(`${i + 1}.`, -420, y);
    x.fillText(ime, -380, y);
    x.beginPath(); x.moveTo(-420, y + 10); x.lineTo(420, y + 10); x.stroke();
    // potpis
    let s = i * 7919 + 17;
    const r = () => ((s = (s * 9301 + 49297) % 233280) / 233280);
    x.strokeStyle = '#1d2f6b';
    x.lineWidth = 2;
    x.beginPath();
    let cx = 80;
    x.moveTo(cx, y);
    for (let j = 0; j < 5; j++) { const nx = cx + 20 + r() * 25; x.bezierCurveTo(cx + 5, y - 20 - r() * 10, nx - 6, y + 8, nx, y - 3); cx = nx; }
    x.stroke();
    x.strokeStyle = '#555';
    x.lineWidth = 1;
    y += 46;
  });
  x.restore();
  // senka i zrno fotografije
  for (let i = 0; i < 4000; i++) {
    x.fillStyle = `rgba(0,0,0,${Math.random() * 0.05})`;
    x.fillRect(Math.random() * w, Math.random() * h, 2, 2);
  }
  return cv;
}

/** PDF za pregled slike (jedna strana sa slikom). */
export async function pdfOdSlike(jpg: Buffer, sirina: number, visina: number): Promise<Uint8Array> {
  const pdf = await PDFDocument.create();
  pdf.setProducer('Arhiva-SL');
  pdf.setCreator('Arhiva-SL');
  const datum = new Date('2026-01-01T00:00:00Z');
  pdf.setCreationDate(datum);
  pdf.setModificationDate(datum);
  const img = await pdf.embedJpg(jpg);
  const pw = 595.28;
  const ph = (visina / sirina) * pw;
  const strana = pdf.addPage([pw, ph]);
  strana.drawImage(img, { x: 0, y: 0, width: pw, height: ph });
  return pdf.save({ useObjectStreams: false });
}

/** Word dokument sa istim sadržajem (izvorni fajl priloga). */
export async function docx(blokovi: Blok[], zag: Zaglavlje): Promise<Buffer> {
  const tekst = (r: Run[]) => r.map((x) => x.t).join('');
  const deca: (Paragraph | Table)[] = [
    new Paragraph({ children: [new TextRun({ text: zag.telo.toUpperCase(), bold: true })] }),
    new Paragraph({ children: [new TextRun({ text: `Број: ${zag.broj}`, size: 18 })], alignment: AlignmentType.RIGHT }),
  ];
  for (const b of blokovi) {
    if (b.v === 'naslov') deca.push(new Paragraph({ text: b.t.toUpperCase(), heading: HeadingLevel.TITLE, alignment: AlignmentType.CENTER }));
    else if (b.v === 'podnaslov') deca.push(new Paragraph({ text: b.t, alignment: AlignmentType.CENTER }));
    else if (b.v === 'h') deca.push(new Paragraph({ text: b.t, heading: HeadingLevel.HEADING_2 }));
    else if (b.v === 'p' || b.v === 'meta') deca.push(new Paragraph({ text: tekst(b.r) }));
    else if (b.v === 'stavka') deca.push(new Paragraph({ text: `${b.broj ?? '•'} ${tekst(b.r)}` }));
    else if (b.v === 'tabela') {
      deca.push(new Table({
        width: { size: 100, type: WidthType.PERCENTAGE },
        rows: [b.zaglavlje.map((t) => ({ t })), ...b.redovi].map((red, i) => new TableRow({
          children: red.map((cel) => new TableCell({ children: [new Paragraph({ children: [new TextRun({ text: cel.t, bold: i === 0 })] })] })),
        })),
      }));
    } else if (b.v === 'potpisi') {
      for (const pt of b.potpisi) deca.push(new Paragraph({ text: `${pt.uloga}: ${pt.ime}`, alignment: AlignmentType.RIGHT }));
    }
  }
  const d = new Document({ creator: 'Arhiva-SL', styles: { default: { document: { run: { font: 'IBM Plex Sans' } } } }, sections: [{ children: deca }] });
  return Packer.toBuffer(d);
}
