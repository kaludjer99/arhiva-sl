import { Hono } from 'hono';
import { HTTPException } from 'hono/http-exception';
import { Greska, type App } from './tipovi';
import { demo, imaProlaz } from './rute/demo';
import { ja } from './rute/ja';
import { fid } from './rute/fid';
import { arhiva } from './rute/arhiva';
import { adresar } from './rute/adresar';
import { potvrde } from './rute/potvrde';
import { pregled } from './rute/pregled';
import { obavestenja } from './rute/obavestenja';
import { admin } from './rute/admin';
import { log } from './rute/log';
import { provera } from './rute/provera';
import { lenjiReset } from './demo/reset';

export const app = new Hono<App>().basePath('/api');

// Bezbednosna zaglavlja za sve API odgovore. Dokumenti se nikad ne keširaju.
app.use('*', async (c, next) => {
  // Izmene samo iz naše aplikacije: prilagođeno zaglavlje ne može da se pošalje sa drugog sajta bez CORS dozvole.
  if (c.req.method !== 'GET' && c.req.method !== 'HEAD' && c.req.header('X-Arhiva') !== '1') {
    throw new Greska(403, 'Zahtev odbijen.');
  }
  await next();
  c.header('Cache-Control', 'no-store');
  c.header('X-Content-Type-Options', 'nosniff');
  c.header('Referrer-Policy', 'no-referrer');
  c.header('Content-Security-Policy', "default-src 'none'; frame-ancestors 'none'");
});

// PROTOTIP: noćni reset demo podataka pri prvom zahtevu posle 02:00 (Pages nema Cron).
app.use('*', lenjiReset);

app.route('/demo', demo);

// Sve ostalo zahteva demo lozinku (prolaz), a zatim i sesiju (u svakoj grupi ruta).
app.use('*', imaProlaz);
app.route('/ja', ja);
app.route('/', fid);
app.route('/', arhiva);
app.route('/', adresar);
app.route('/', potvrde);
app.route('/', pregled);
app.route('/', obavestenja);
app.route('/', admin);
app.route('/', log);
app.route('/', provera);

app.notFound((c) => c.json({ greska: 'Nepostojeća adresa.' }, 404));

app.onError((err, c) => {
  if (err instanceof Greska) return c.json({ greska: err.message, kod: err.kod }, err.status);
  if (err instanceof HTTPException) return c.json({ greska: err.message }, err.status);
  console.error(err);
  return c.json({ greska: 'Greška na serveru.' }, 500);
});
