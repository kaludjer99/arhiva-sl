// Klijent za API. Izmene nose X-Arhiva i CSRF token iz sesije.

let csrf = '';
export function postaviCsrf(t: string) { csrf = t; }

export class ApiGreska extends Error {
  constructor(public status: number, poruka: string, public kod?: string) { super(poruka); }
}

type Slusalac = (g: ApiGreska) => void;
let naIstekuSesije: Slusalac = () => {};
export function kadIstekneSesija(f: Slusalac) { naIstekuSesije = f; }

async function zahtev<T>(metod: string, putanja: string, telo?: unknown): Promise<T> {
  const zaglavlja: Record<string, string> = { 'X-Arhiva': '1' };
  if (telo !== undefined) zaglavlja['Content-Type'] = 'application/json';
  if (metod !== 'GET' && csrf) zaglavlja['X-CSRF'] = csrf;
  const r = await fetch('/api' + putanja, {
    method: metod,
    headers: zaglavlja,
    body: telo !== undefined ? JSON.stringify(telo) : undefined,
    credentials: 'same-origin',
    cache: 'no-store',
  });
  const tip = r.headers.get('Content-Type') ?? '';
  if (!r.ok) {
    const j: { greska?: string; kod?: string } = tip.includes('json') ? ((await r.json().catch(() => ({}))) as { greska?: string; kod?: string }) : {};
    const g = new ApiGreska(r.status, j.greska ?? `Greška ${r.status}`, j.kod);
    if (r.status === 401) naIstekuSesije(g);
    throw g;
  }
  if (tip.includes('json')) return r.json() as Promise<T>;
  return (await r.arrayBuffer()) as T;
}

export const api = {
  get: <T>(p: string) => zahtev<T>('GET', p),
  post: <T>(p: string, telo: unknown = {}) => zahtev<T>('POST', p, telo),
  put: <T>(p: string, telo: unknown = {}) => zahtev<T>('PUT', p, telo),
  bajtovi: (p: string) => zahtev<ArrayBuffer>('GET', p),
};
