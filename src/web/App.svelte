<script lang="ts">
  import { ruta, idi, poklopi, poruka } from './lib/ruter.svelte';
  import { sesija, ucitajSesiju } from './lib/sesija.svelte';
  import { kadIstekneSesija } from './lib/api';
  import { t, postaviPismo, podesavanja } from './lib/pismo.svelte';
  import Zaglavlje from './komponente/Zaglavlje.svelte';
  import Prolaz from './strane/Prolaz.svelte';
  import Nalozi from './strane/Nalozi.svelte';
  import Pocetna from './strane/Pocetna.svelte';
  import NijePronadjeno from './strane/NijePronadjeno.svelte';
  import Pregled from './komponente/Pregled.svelte';
  import { pregledStanje, proveriNeizjasnjene } from './lib/pregled.svelte';
  import { jeAdmin } from './lib/sesija.svelte';
  import Tela from './strane/Tela.svelte';
  import Telo from './strane/Telo.svelte';
  import Adresar from './strane/Adresar.svelte';
  import Sednica from './strane/Sednica.svelte';
  import Dokument from './strane/Dokument.svelte';
  import Pretraga from './strane/Pretraga.svelte';
  import Obavestenja from './strane/Obavestenja.svelte';
  import Posta from './strane/Posta.svelte';
  import Profil from './strane/Profil.svelte';
  import Provera from './strane/Provera.svelte';
  import Kacenje from './strane/Kacenje.svelte';
  import Log from './strane/Log.svelte';
  import Integritet from './strane/Integritet.svelte';
  import AdminPocetna from './strane/admin/AdminPocetna.svelte';
  import AdminNalozi from './strane/admin/AdminNalozi.svelte';
  import AdminTela from './strane/admin/AdminTela.svelte';
  import AdminUpozorenja from './strane/admin/AdminUpozorenja.svelte';
  import AdminDokumenti from './strane/admin/AdminDokumenti.svelte';
  import Izvor from './strane/admin/Izvor.svelte';

  postaviPismo(podesavanja.pismo);

  kadIstekneSesija((g) => {
    if (g.kod === 'prolaz') { sesija.prolaz = false; sesija.ja = null; idi('/prolaz', true); }
    else if (g.kod === 'sesija') { sesija.ja = null; idi('/nalozi', true); }
  });

  ucitajSesiju();

  // Dokumentacija je velika, a retko se otvara: učitava se tek na zahtev. Čita se i pre izbora naloga, uz demo lozinku.
  const dokumentacija = $derived(ruta.putanja === '/o-projektu' ? import('./strane/OProjektu.svelte') : null);

  // Rute: [šablon, komponenta]. Sve osim /prolaz, /nalozi i /o-projektu zahteva prijavu.
  const rute: [string, any][] = [
    ['/adresar', Adresar],
    ['/provera', Provera],
    ['/log', Log],
    ['/profil', Profil],
    ['/posta', Posta],
    ['/obavestenja', Obavestenja],
  ];
  // Admin ne vidi sadržaj: nema fid, tela korisnika, sednice ni dokumente.
  const ruteAdmina: [string, any][] = [
    ['/', AdminPocetna],
    ['/admin/nalozi', AdminNalozi],
    ['/admin/tela', AdminTela],
    ['/admin/dokumenti', AdminDokumenti],
    ['/admin/upozorenja', AdminUpozorenja],
    ['/admin/izvor', Izvor],
    ['/integritet', Integritet],
  ];
  const ruteKorisnika: [string, any][] = [
    ['/', Pocetna],
    ['/tela', Tela],
    ['/telo/:id', Telo],
    ['/sednica/:id', Sednica],
    ['/dokument/:id', Dokument],
    ['/pretraga', Pretraga],
    ['/kaci', Kacenje],
  ];

  const izbor = $derived.by(() => {
    for (const [s, k] of [...rute, ...(jeAdmin() ? ruteAdmina : ruteKorisnika)]) {
      const p = poklopi(s, ruta.putanja);
      if (p) return { komponenta: k, parametri: p };
    }
    return { komponenta: NijePronadjeno, parametri: {} };
  });

  // Pregled koji čeka izjašnjenje o čitanju se vraća pri svakom učitavanju aplikacije.
  let provereniNeizjasnjeni = false;
  $effect(() => {
    if (sesija.ja && !jeAdmin() && !provereniNeizjasnjeni) { provereniNeizjasnjeni = true; proveriNeizjasnjene(); }
    if (!sesija.ja) provereniNeizjasnjeni = false;
  });

  // Usmeravanje prema stanju sesije.
  $effect(() => {
    if (!sesija.ucitano) return;
    const p = ruta.putanja;
    if (!sesija.prolaz) { if (p !== '/prolaz') idi('/prolaz', true); return; }
    if (!sesija.ja) { if (p !== '/nalozi' && p !== '/o-projektu') idi('/nalozi', true); return; }
    if (p === '/prolaz' || p === '/nalozi') idi('/', true);
  });
</script>

{#if !sesija.ucitano}
  <div class="ucitavanje">{t('Учитавање…')}</div>
{:else if ruta.putanja === '/prolaz'}
  <Prolaz />
{:else if ruta.putanja === '/nalozi'}
  <Nalozi />
{:else if dokumentacija && sesija.prolaz}
  {#if sesija.ja}<Zaglavlje />{/if}
  <main>
    {#await dokumentacija}
      <div class="ucitavanje">{t('Учитавање…')}</div>
    {:then strana}
      <strana.default />
    {:catch}
      <div class="ucitavanje">{t('Документација није учитана. Освежите страну.')}</div>
    {/await}
  </main>
{:else if sesija.ja}
  <Zaglavlje />
  <main>
    {#key ruta.putanja}
      <izbor.komponenta {...izbor.parametri} />
    {/key}
  </main>
{/if}

{#if sesija.ja && pregledStanje.podaci}
  {#key pregledStanje.podaci.kod}<Pregled podaci={pregledStanje.podaci} />{/key}
{/if}

{#if poruka.tekst}
  <div class="obavest" role="alert">
    <span>{poruka.tekst}</span>
    <button class="tiho" onclick={() => (poruka.tekst = null)}>{t('У реду')}</button>
  </div>
{/if}

<style>
  .ucitavanje { padding: 4rem; text-align: center; color: var(--tekst-2); }
  .obavest {
    position: fixed; left: 50%; bottom: 5.5rem; transform: translateX(-50%); z-index: 1000;
    background: var(--osnova); color: #fff; padding: 0.7rem 0.8rem 0.7rem 1.1rem; border-radius: var(--r);
    display: flex; gap: 1rem; align-items: center; max-width: calc(100vw - 2rem);
  }
  .obavest button { color: #fff; }
  .obavest button:hover { background: var(--osnova-2); }
</style>
