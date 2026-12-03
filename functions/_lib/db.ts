import { kratakUredjaj } from '../../src/core/pomocno';
import type { Ctx, MetaZahteva } from './tipovi';

export function sada(): string {
  return new Date().toISOString();
}

export function pre(ms: number, od = Date.now()): string {
  return new Date(od - ms).toISOString();
}

export const SAT = 3600_000;
export const MINUT = 60_000;
export const DAN = 24 * SAT;

export async function sve<T = Record<string, unknown>>(db: D1Database, sql: string, ...params: unknown[]): Promise<T[]> {
  const r = await db.prepare(sql).bind(...params).all<T>();
  return r.results ?? [];
}

export async function jedan<T = Record<string, unknown>>(db: D1Database, sql: string, ...params: unknown[]): Promise<T | null> {
  return (await db.prepare(sql).bind(...params).first<T>()) ?? null;
}

export function meta(c: Ctx): MetaZahteva {
  const h = c.req.raw.headers;
  return {
    ip: h.get('CF-Connecting-IP') ?? '127.0.0.1',
    zemlja: h.get('CF-IPCountry') ?? 'RS', // PROTOTIP: lokalno nema CF-IPCountry
    uredjaj: kratakUredjaj(h.get('User-Agent')),
  };
}

/** Lista ID-jeva u SQL obliku za IN (...) sa parametrima. */
export function mesta(n: number): string {
  return Array.from({ length: n }, () => '?').join(',');
}
