import type { Context } from 'hono';
import type { Akter } from '../../src/core/prava';

export interface Env {
  DB: D1Database;
  DEMO_PASSWORD?: string;
  DEMO_REZIM?: string;
}

export interface PrijavljenKorisnik extends Akter {
  ime: string;
  prezime: string;
  email: string;
  pismo: 'cir' | 'lat';
  dnevni_sazetak: 'neodluceno' | 'da' | 'ne';
  sesijaId: number;
  csrf: string;
}

export interface Varijable {
  ja: PrijavljenKorisnik;
}

export type App = { Bindings: Env; Variables: Varijable };
export type Ctx = Context<App>;

export interface MetaZahteva {
  ip: string | null;
  zemlja: string | null;
  uredjaj: string;
}

export class Greska extends Error {
  constructor(public status: 400 | 401 | 403 | 404 | 409 | 429, poruka: string, public kod?: string) {
    super(poruka);
  }
}
