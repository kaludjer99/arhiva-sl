<script lang="ts">
  import Ikona from './Ikona.svelte';
  import { t } from '../lib/pismo.svelte';
  import { api } from '../lib/api';
  import { sesija } from '../lib/sesija.svelte';
  import { datumVreme } from '../lib/format';

  let { objekat, objekatId, lista, mogu_resiti = false, onpromena }: {
    objekat: 'sednica' | 'dokument';
    objekatId: number;
    lista: any[];
    mogu_resiti?: boolean;
    onpromena: () => void;
  } = $props();

  let otvoreno = $state(false);
  let opis = $state('');
  let resavam = $state<number | null>(null);
  let napomena = $state('');
  let greska = $state('');
  let radim = $state(false);

  async function posalji(putanja: string, telo: unknown) {
    radim = true; greska = '';
    try { await api.post(putanja, telo); otvoreno = false; opis = ''; resavam = null; napomena = ''; onpromena(); }
    catch (g: any) { greska = g.message; }
    finally { radim = false; }
  }
</script>

<section class="neslaganja">
  <div class="red">
    <h2 class="red"><Ikona ime="zastava" velicina={20} /> {t('Неслагања унетих података')}</h2>
    <span class="razmak"></span>
    <button class="tiho" onclick={() => (otvoreno = !otvoreno)}><Ikona ime="zastava" velicina={14} /> {t('Пријави неслагање')}</button>
  </div>
  <p class="sitno">{t('Ако се ручно унети подаци (датум, гласања, бројеви) не слажу са документом, пријавите. Обавештење добијају особа која је окачила и особа која је потврдила.')}</p>
  {#if otvoreno}
    <div class="kartica forma">
      <label for="opis-n">{t('Шта се не слаже?')}</label>
      <textarea id="opis-n" rows="3" bind:value={opis}></textarea>
      <button class="glavno" disabled={radim || opis.trim().length < 10} onclick={() => posalji('/neslaganja', { objekat, objekat_id: objekatId, opis })}><Ikona ime="posalji" velicina={14} /> {t('Пошаљи пријаву')}</button>
    </div>
  {/if}
  {#if greska}<p class="traka crvena">{greska}</p>{/if}
  {#each lista as n (n.id)}
    <div class="kartica stavka">
      <div class="red">
        {#if n.status === 'resena'}<span class="oznaka zelena"><Ikona ime="kvacica" velicina={12} /> {t('Решено')}</span>{:else}<span class="oznaka zuta"><Ikona ime="sat" velicina={12} /> {t('Отворено')}</span>{/if}
        <span class="sitno">{n.korisnik}, {datumVreme(n.vreme)}</span>
      </div>
      <p>{n.opis}</p>
      {#if n.status === 'resena'}
        <p class="sitno">{t('Решио/ла')} {n.resio}, {datumVreme(n.reseno)}: {n.napomena}</p>
      {:else if mogu_resiti && n.korisnik_id !== sesija.ja?.korisnik.id}
        {#if resavam === n.id}
          <textarea rows="2" bind:value={napomena} placeholder={t('Како је решено')}></textarea>
          <button disabled={radim || napomena.trim().length < 5} onclick={() => posalji(`/neslaganja/${n.id}/resi`, { napomena })}><Ikona ime="kvacica" velicina={14} /> {t('Означи као решено')}</button>
        {:else}
          <button class="tiho" onclick={() => (resavam = n.id)}><Ikona ime="kvacica" velicina={14} /> {t('Реши')}</button>
        {/if}
      {/if}
    </div>
  {/each}
</section>

<style>
  .neslaganja { margin-top: 2.2rem; display: flex; flex-direction: column; gap: 0.6rem; }
  .neslaganja h2 { margin: 0; }
  .neslaganja > p { margin: 0; }
  .forma, .stavka { display: flex; flex-direction: column; gap: 0.45rem; align-items: flex-start; padding: 0.9rem 1rem; }
  .forma textarea, .stavka textarea { width: 100%; }
  .stavka p { margin: 0; }
</style>
