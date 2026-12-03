<script lang="ts">
  import { podesavanja, postaviPismo } from '../lib/pismo.svelte';
  import { sesija } from '../lib/sesija.svelte';
  import { api } from '../lib/api';

  async function promeni(p: 'cir' | 'lat') {
    postaviPismo(p);
    if (sesija.ja) {
      sesija.ja.korisnik.pismo = p;
      await api.put('/ja/pismo', { pismo: p }).catch(() => {});
    }
  }
</script>

<div class="prekidac" role="group" aria-label="Pismo / Писмо">
  <button class:aktivno={podesavanja.pismo === 'cir'} onclick={() => promeni('cir')} aria-pressed={podesavanja.pismo === 'cir'}>Ћир</button>
  <button class:aktivno={podesavanja.pismo === 'lat'} onclick={() => promeni('lat')} aria-pressed={podesavanja.pismo === 'lat'}>Lat</button>
</div>

<style>
  .prekidac { display: inline-flex; border: 1px solid var(--linija-jaka); border-radius: var(--r); overflow: hidden; }
  button { border: none; border-radius: 0; padding: 0.3em 0.7em; font-size: 0.82rem; background: transparent; color: inherit; }
  button.aktivno { background: var(--akcent-svetao); color: var(--akcent); }
</style>
