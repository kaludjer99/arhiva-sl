<script lang="ts">
  import { t } from '../lib/pismo.svelte';
  import { api } from '../lib/api';
  import { sesija } from '../lib/sesija.svelte';

  async function postavi(v: 'da' | 'ne') {
    await api.put('/ja/sazetak', { sazetak: v });
    if (sesija.ja) sesija.ja.korisnik.dnevni_sazetak = v;
  }
</script>

{#if sesija.ja?.korisnik.dnevni_sazetak === 'neodluceno'}
  <div class="traka plava sazetak">
    <span>{t('Желите сваког јутра преглед нових докумената мејлом?')}</span>
    <span class="razmak"></span>
    <button class="glavno" onclick={() => postavi('da')}>{t('Укључи')}</button>
    <button class="tiho" onclick={() => postavi('ne')}>{t('Не, хвала')}</button>
  </div>
{/if}

<style>
  .sazetak { display: flex; align-items: center; gap: 0.6rem; flex-wrap: wrap; margin-bottom: 1rem; padding: 0.55rem 0.8rem 0.55rem 1rem; }
</style>
