// Mali ruter za SPA (history API), sa mogućnošću blokiranja navigacije
// (pregled dokumenta koji zahteva potvrdu čitanja ne sme da se napusti bez izjašnjenja).

export const ruta = $state<{ putanja: string; upit: URLSearchParams }>({
  putanja: location.pathname,
  upit: new URLSearchParams(location.search),
});

type Blokada = () => string | null;
const blokade = new Set<Blokada>();
export const poruka = $state<{ tekst: string | null }>({ tekst: null });

/** Dodaje blokadu; vraća funkciju za uklanjanje. Blokada vraća poruku ako navigacija nije dozvoljena. */
export function blokiraj(b: Blokada): () => void {
  blokade.add(b);
  return () => blokade.delete(b);
}

function proveriBlokade(): string | null {
  for (const b of blokade) {
    const p = b();
    if (p) return p;
  }
  return null;
}

export function idi(putanja: string, zameni = false) {
  const p = proveriBlokade();
  if (p) {
    poruka.tekst = p;
    return;
  }
  if (zameni) history.replaceState(null, '', putanja);
  else history.pushState(null, '', putanja);
  osvezi();
  window.scrollTo(0, 0);
}

function osvezi() {
  ruta.putanja = location.pathname;
  ruta.upit = new URLSearchParams(location.search);
  poslednja = location.pathname + location.search;
}

let poslednja = location.pathname + location.search;
window.addEventListener('popstate', () => {
  const p = proveriBlokade();
  if (p) {
    // Vrati adresu na trenutni pregled.
    history.pushState(null, '', poslednja);
    poruka.tekst = p;
    return;
  }
  osvezi();
});

// Presretanje klikova na unutrašnje linkove.
document.addEventListener('click', (e) => {
  if (e.defaultPrevented || e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
  const a = (e.target as Element).closest('a');
  if (!a || a.target || a.hasAttribute('download')) return;
  const url = new URL(a.href, location.href);
  if (url.origin !== location.origin || url.pathname.startsWith('/api/')) return;
  e.preventDefault();
  idi(url.pathname + url.search);
});

/** Poklapanje šablona '/sednica/:id' sa putanjom. */
export function poklopi(sablon: string, putanja: string): Record<string, string> | null {
  const s = sablon.split('/').filter(Boolean);
  const p = putanja.split('/').filter(Boolean);
  if (s.length !== p.length) return null;
  const par: Record<string, string> = {};
  for (let i = 0; i < s.length; i++) {
    if (s[i].startsWith(':')) par[s[i].slice(1)] = decodeURIComponent(p[i]);
    else if (s[i] !== p[i]) return null;
  }
  return par;
}
