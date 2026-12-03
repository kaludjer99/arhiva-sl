// Čitanje fajla u pregledaču za "Proveri dokument" i "Utvrđivanje izvora": fajl se nikad ne šalje serveru,
// šalje se samo SHA-256 i ID pregleda (iz metapodataka PDF-a ili iz QR koda na slici).
import { uHex } from '../../core/lanac';

const KOD = /([2345679ACDEFGHJKMNPQRTUVWXYZ]{3}-[2345679ACDEFGHJKMNPQRTUVWXYZ]{3}-[2345679ACDEFGHJKMNPQRTUVWXYZ]{3})/;

export interface ProcitanFajl { ime: string; velicina: number; sha256: string; kod: string | null; izvorKoda: 'metapodaci' | 'qr' | null }

export async function procitajFajl(f: File): Promise<ProcitanFajl> {
  const bajtovi = new Uint8Array(await f.arrayBuffer());
  const sha256 = uHex(await crypto.subtle.digest('SHA-256', bajtovi));
  let kod: string | null = null;
  let izvorKoda: ProcitanFajl['izvorKoda'] = null;
  if (f.type === 'application/pdf' || f.name.toLowerCase().endsWith('.pdf')) {
    try {
      const { PDFDocument } = await import('pdf-lib');
      const doc = await PDFDocument.load(bajtovi, { ignoreEncryption: true, updateMetadata: false });
      const m = `${doc.getKeywords() ?? ''} ${doc.getSubject() ?? ''}`.match(KOD);
      if (m) { kod = m[1]; izvorKoda = 'metapodaci'; }
    } catch { /* nije ispravan PDF */ }
  } else if (f.type.startsWith('image/')) {
    try {
      const slika = await createImageBitmap(f);
      const cv = document.createElement('canvas');
      const s = Math.min(1, 1600 / Math.max(slika.width, slika.height));
      cv.width = Math.round(slika.width * s); cv.height = Math.round(slika.height * s);
      const ctx = cv.getContext('2d', { willReadFrequently: true })!;
      ctx.drawImage(slika, 0, 0, cv.width, cv.height);
      const { default: jsQR } = await import('jsqr');
      const qr = jsQR(ctx.getImageData(0, 0, cv.width, cv.height).data, cv.width, cv.height);
      const m = qr?.data.match(KOD);
      if (m) { kod = m[1]; izvorKoda = 'qr'; }
    } catch { /* slika bez QR koda */ }
  }
  return { ime: f.name, velicina: f.size, sha256, kod, izvorKoda };
}

/** ID iz unetog teksta ili adrese sa QR koda (…/provera?kod=XXX-XXX-XXX). */
export function izdvojiKod(tekst: string): string | null {
  const v = tekst.toUpperCase();
  const iz = v.match(KOD)?.[1];
  if (iz) return iz;
  // Ručno ukucan ID: dozvoljeni su razmaci, mala slova i izostavljene crtice.
  const z = v.replace(/[^0-9A-Z]/g, '');
  if (z.length !== 9) return null;
  const k = `${z.slice(0, 3)}-${z.slice(3, 6)}-${z.slice(6)}`;
  return k.match(KOD)?.[1] ?? null;
}
