// Žig na stranama pregleda. PROTOTIP: crta ga pregledač (u produkciji server, vidi docs/PRODUKCIJA.md).
import QRCode from 'qrcode';

export interface PodaciZiga {
  ime: string;
  vreme: string; // već formatirano
  kod: string;
  broj: string;
  strana: number;
  ukupno: number;
  adresaProvere: string;
  natpisStrana: string; // "страна" / "strana"
}

const FONT = '"IBM Plex Sans", system-ui, sans-serif';

export function nacrtajZig(cv: HTMLCanvasElement, z: PodaciZiga) {
  const ctx = cv.getContext('2d')!;
  const W = cv.width;
  const H = cv.height;

  // 1) Dijagonalni žig, ponovljen preko cele strane.
  const tekst = `${z.ime} · ${z.vreme} · ${z.kod}`;
  const vel = Math.round(W / 34);
  ctx.save();
  ctx.font = `600 ${vel}px ${FONT}`;
  ctx.fillStyle = 'rgba(120, 32, 32, 0.14)';
  ctx.textBaseline = 'middle';
  ctx.translate(W / 2, H / 2);
  ctx.rotate(-Math.atan2(H, W));
  const sirinaTeksta = ctx.measureText(tekst).width + vel * 3;
  const dijagonala = Math.hypot(W, H);
  const korak = vel * 5.5;
  for (let y = -dijagonala / 2, red = 0; y < dijagonala / 2; y += korak, red++) {
    const pomak = (red % 2) * (sirinaTeksta / 2);
    for (let x = -dijagonala / 2 - pomak; x < dijagonala / 2; x += sirinaTeksta) ctx.fillText(tekst, x, y);
  }
  ctx.restore();

  // 2) Podnožje.
  const vp = Math.round(W * 0.034);
  ctx.save();
  ctx.fillStyle = 'rgba(255, 255, 255, 0.94)';
  ctx.fillRect(0, H - vp, W, vp);
  ctx.fillStyle = 'rgba(30, 40, 56, 0.85)';
  ctx.font = `500 ${Math.round(vp * 0.42)}px ${FONT}`;
  ctx.textBaseline = 'middle';
  ctx.fillText(`Arhiva-SL · ${z.broj} · ${z.ime} · ${z.kod} · ${z.natpisStrana} ${z.strana}/${z.ukupno}`, Math.round(W * 0.05), H - vp / 2);
  ctx.restore();

  // 3) QR kod ka "Proveri dokument".
  const qr = QRCode.create(z.adresaProvere, { errorCorrectionLevel: 'M' });
  const n = qr.modules.size;
  const strana = Math.round(W * 0.085);
  const m = strana / (n + 2);
  const x0 = W - strana - Math.round(W * 0.03);
  const y0 = H - vp - strana - Math.round(W * 0.012);
  ctx.save();
  ctx.fillStyle = '#fff';
  ctx.fillRect(x0, y0, strana, strana);
  ctx.fillStyle = '#1e2838';
  for (let r = 0; r < n; r++) for (let c = 0; c < n; c++) if (qr.modules.get(r, c)) ctx.fillRect(x0 + (c + 1) * m, y0 + (r + 1) * m, Math.ceil(m), Math.ceil(m));
  ctx.restore();
}
