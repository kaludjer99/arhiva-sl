<script lang="ts">
  import { t } from '../../lib/pismo.svelte';
  import { api } from '../../lib/api';
  import { datumVreme } from '../../lib/format';
  import Ikona from '../../komponente/Ikona.svelte';

  let upozorenja = $state<any[] | null>(null);
  let greska = $state('');
  let samoNeresena = $state(true);
  const ucitaj = () => api.get<{ upozorenja: any[] }>('/admin/upozorenja').then((r) => (upozorenja = r.upozorenja)).catch((g) => (greska = g.message));
  ucitaj();

  const NAZIV: Record<string, string> = {
    mnogo_otvaranja: 'Много отварања', nova_zemlja: 'Нова земља', neuspesne_prijave: 'Неуспешне пријаве',
  };
  const vidljiva = $derived((upozorenja ?? []).filter((u) => !samoNeresena || !u.reseno));

  async function resi(id: number) {
    greska = '';
    try { await api.post(`/admin/upozorenja/${id}/resi`); await ucitaj(); } catch (g: any) { greska = g.message; }
  }
</script>

<div class="strana uska">
  <h1 class="red"><Ikona ime="upozorenje" velicina={28} /> {t('Упозорења')}</h1>
  <p class="sitno">{t('Више од 40 отварања за сат, пријава из нове земље и више од 5 неуспешних пријава за 15 минута.')}</p>
  <label class="red izbor"><input type="checkbox" bind:checked={samoNeresena} /> {t('Само нерешена')}</label>
  {#if greska}<p class="traka crvena">{greska}</p>{/if}
  {#if upozorenja && !vidljiva.length}
    <p class="traka zelena"><Ikona ime="kvacica" /> {t('Нема нерешених упозорења.')}</p>
  {/if}
  <ul>
    {#each vidljiva as u (u.id)}
      <li class="kartica" class:reseno={u.reseno}>
        <div>
          <div class="red">
            <strong>{u.korisnik ?? t('систем')}</strong>
            <span class="oznaka" class:crvena={!u.reseno}>{t(NAZIV[u.vrsta] ?? u.vrsta)}</span>
            <span class="sitno">{datumVreme(u.vreme)}</span>
          </div>
          <p>{t(u.opis)}</p>
          {#if u.korisnik_id}<a class="sitno" href="/log?osoba={u.korisnik_id}">{t('Прикажи лог особе')}</a>{/if}
        </div>
        {#if u.reseno}<span class="oznaka zelena">{t('Решено')}</span>
        {:else}<button onclick={() => resi(u.id)}><Ikona ime="kvacica" /> {t('Означи као решено')}</button>{/if}
      </li>
    {/each}
  </ul>
</div>

<style>
  ul { list-style: none; padding: 0; margin: 1rem 0 0; display: flex; flex-direction: column; gap: 0.5rem; }
  li { display: flex; gap: 1rem; align-items: flex-start; justify-content: space-between; padding: 0.8rem 1rem; border-color: #e7beb9; }
  li.reseno { border-color: var(--linija); }
  li > div { flex: 1; min-width: 0; }
  @media (max-width: 600px) { li { flex-direction: column; } }
  li p { margin: 0.3rem 0; }
  .izbor { cursor: pointer; font-size: 0.9rem; }
</style>
