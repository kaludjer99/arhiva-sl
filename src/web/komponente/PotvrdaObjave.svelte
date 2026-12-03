<script lang="ts">
  import Ikona from './Ikona.svelte';
  import { t } from '../lib/pismo.svelte';
  import { api } from '../lib/api';
  import { datum } from '../lib/format';
  import { sesija } from '../lib/sesija.svelte';

  let { sednica, potvrda, onpromena }: {
    sednica: any;
    potvrda: { moze: boolean; razlog: string | null; broj_clanova: number };
    onpromena: () => void;
  } = $props();

  let provereno = $state(false);
  let vracam = $state(false);
  let razlog = $state('');
  let radim = $state(false);
  let greska = $state('');

  const RAZLOZI: Record<string, string> = {
    sam_sebi: 'Ово сте ви окачили. Потврђује други члан тела.',
    nije_clan: 'Објаву потврђује члан истог тела.',
    premalo_clanova: 'Тело има само једног члана са налогом, па објава није могућа док не добије још једног.',
  };

  async function posalji(putanja: string, telo: unknown) {
    radim = true; greska = '';
    try { await api.post(putanja, telo); onpromena(); }
    catch (g: any) { greska = g.message; }
    finally { radim = false; }
  }
</script>

<section class="kartica potvrda">
  {#if sednica.status === 'vracena'}
    <p class="traka crvena"><Ikona ime="nazad" velicina={14} /> <strong>{t('Враћено на дораду.')}</strong> {sednica.razlog_vracanja}</p>
    {#if sesija.ja?.korisnik.id === sednica.okacio.id}
      <p class="sitno">{t('У правом систему овде мењате документ и шаљете га поново.')}</p>
      <button class="glavno" disabled={radim} onclick={() => posalji(`/sednice/${sednica.id}/posalji-ponovo`, {})}><Ikona ime="posalji" velicina={14} /> {t('Пошаљи поново на потврду')}</button>
    {/if}
  {:else}
    <h2 class="red"><Ikona ime="sat" velicina={20} /> {t('Чека потврду другог члана')}</h2>
    <p class="sitno">{t('Окачио/ла')} {sednica.okacio.ime}, {datum(sednica.okaceno)}. {t('Бројеви одлука додељују се тек при објави.')}</p>
    {#if potvrda.moze}
      <label class="red cek">
        <input type="checkbox" bind:checked={provereno} />
        {t('Проверио/ла сам да се унети подаци (датум, гласања, бројеви) слажу са документом.')}
      </label>
      <div class="red">
        <button class="glavno" disabled={!provereno || radim} onclick={() => posalji(`/sednice/${sednica.id}/potvrdi`, { provereno })}><Ikona ime="kvacica" velicina={14} /> {t('Потврди и објави')}</button>
        <button disabled={radim} onclick={() => (vracam = !vracam)}><Ikona ime="nazad" velicina={14} /> {t('Врати на дораду')}</button>
      </div>
      {#if vracam}
        <div class="vrati">
          <label for="razlog">{t('Разлог враћања (види га особа која је окачила)')}</label>
          <textarea id="razlog" rows="3" bind:value={razlog}></textarea>
          <button class="opasno" disabled={radim || razlog.trim().length < 5} onclick={() => posalji(`/sednice/${sednica.id}/vrati`, { razlog })}><Ikona ime="nazad" velicina={14} /> {t('Врати')}</button>
        </div>
      {/if}
    {:else if potvrda.razlog && RAZLOZI[potvrda.razlog]}
      <p class="traka plava">{t(RAZLOZI[potvrda.razlog])}</p>
    {/if}
  {/if}
  {#if greska}<p class="traka crvena">{greska}</p>{/if}
</section>

<style>
  .potvrda { margin-top: 1rem; border-color: #ecd9a6; background: #fffcf3; display: flex; flex-direction: column; gap: 0.7rem; }
  .potvrda h2 { margin: 0; }
  .potvrda p { margin: 0; }
  .cek { align-items: flex-start; flex-wrap: nowrap; }
  .cek input { margin-top: 0.25rem; }
  .vrati { display: flex; flex-direction: column; gap: 0.4rem; align-items: flex-start; }
  .vrati textarea { width: 100%; }
</style>
