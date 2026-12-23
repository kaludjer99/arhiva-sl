<script lang="ts">
  import { t } from '../lib/pismo.svelte';
  import { api } from '../lib/api';
  import { VRSTA_TACKE, GLAS } from '../lib/format';
  import { lokalnoVreme, lokalnoUIso, zbirGlasova } from '../../core/pomocno';
  import type { ZapisGlasanja, ZapisSednice } from '../../core/ispravka';
  import Ikona from './Ikona.svelte';

  let { sednicaId, zapis, verzija, prijave, onsacuvano, onodustani }: {
    sednicaId: number; zapis: ZapisSednice; verzija: number; prijave: any[]; onsacuvano: () => void; onodustani: () => void;
  } = $props();

  // Kopija: dok se ne sačuva, strana prikazuje važeći zapis.
  // svelte-ignore state_referenced_locally
  let z = $state<ZapisSednice>(structuredClone($state.snapshot(zapis)) as ZapisSednice);
  // svelte-ignore state_referenced_locally
  let vreme = $state(lokalnoVreme(zapis.datum));
  let razlog = $state('');
  // svelte-ignore state_referenced_locally
  let resene = $state<number[]>(prijave.map((n) => n.id));
  let greska = $state('');
  let saljem = $state(false);

  function prebroj(g: ZapisGlasanja) {
    const s = zbirGlasova(g.glasovi.map((x) => x.glas));
    g.za = s.za; g.protiv = s.protiv; g.uzdrzani = s.uzdrzani; g.prisutno = s.prisutno;
  }
  async function posalji(e: SubmitEvent) {
    e.preventDefault();
    greska = ''; saljem = true;
    try {
      await api.post(`/sednice/${sednicaId}/ispravi`, { verzija, razlog, zapis: { ...$state.snapshot(z), datum: lokalnoUIso(vreme) }, neslaganja: $state.snapshot(resene) });
      onsacuvano();
    } catch (g: any) { greska = g.message; } finally { saljem = false; }
  }
</script>

<form class="kartica" onsubmit={posalji}>
  <h2>{t('Исправка записа')}</h2>
  <p>{t('Исправљате само ручно унете податке. Исправка важи одмах, без потврде другог члана, а претходна верзија остаје видљива. Фајлови докумената се не мењају.')}</p>
  <div class="mreza">
    <label>{t('Датум и време')}<input type="datetime-local" bind:value={vreme} required /></label>
    <label>{t('Место')}<input bind:value={z.mesto} required maxlength="200" /></label>
    <label>{t('Присутно на почетку')}<input type="number" min="0" bind:value={z.prisutno_pocetak} required /></label>
    <label>{t('Председавајући/а')}<input bind:value={z.predsedavajuci} required maxlength="120" /></label>
    <label>{t('Записничар/ка')}<input bind:value={z.zapisnicar} required maxlength="120" /></label>
  </div>
  {#each z.tacke as tk (tk.id)}
    <details open={tk.glasanja.length > 0}>
      <summary>{tk.redni_broj}. {tk.naziv}</summary>
      <div class="mreza">
        <label class="siroko">{t('Назив тачке')}<input bind:value={tk.naziv} required maxlength="300" /></label>
        <label>{t('Врста')}<select bind:value={tk.vrsta}>{#each Object.entries(VRSTA_TACKE) as [k, v] (k)}<option value={k}>{t(v)}</option>{/each}</select></label>
        <label class="ceo">{t('Опис (није обавезно)')}<textarea rows="2" bind:value={tk.opis} maxlength="5000"></textarea></label>
      </div>
      {#each tk.glasanja as g (g.id)}
        <fieldset>
          <legend><Ikona ime="glasanje" /> {t('Гласање')} {g.redni_broj}</legend>
          <label>{t('Предмет гласања')}<input bind:value={g.predmet} required maxlength="500" /></label>
          <div class="brojevi">
            <label>{t('присутно')}<input type="number" min="0" bind:value={g.prisutno} disabled={g.poimenicno} required /></label>
            <label>{t('за')}<input type="number" min="0" bind:value={g.za} disabled={g.poimenicno} required /></label>
            <label>{t('против')}<input type="number" min="0" bind:value={g.protiv} disabled={g.poimenicno} required /></label>
            <label>{t('уздржано')}<input type="number" min="0" bind:value={g.uzdrzani} disabled={g.poimenicno} required /></label>
            <label>{t('исход')}<select bind:value={g.ishod} disabled={g.ima_odluku}><option value="usvojeno">{t('усвојено')}</option><option value="odbijeno">{t('одбијено')}</option></select></label>
          </div>
          {#if g.ima_odluku}<p class="sitno">{t('Исход се не мења јер је на основу гласања донета одлука.')}</p>{/if}
          {#if g.poimenicno}
            <p class="sitno">{t('Поименично гласање: збир се рачуна из списка.')}</p>
            <div class="glasovi">
              {#each g.glasovi as x (x.id)}
                <label>{x.ime}<select bind:value={x.glas} onchange={() => prebroj(g)}>{#each Object.entries(GLAS) as [k, v] (k)}<option value={k}>{t(v)}</option>{/each}</select></label>
              {/each}
            </div>
          {/if}
        </fieldset>
      {/each}
    </details>
  {/each}
  {#if prijave.length}
    <fieldset>
      <legend>{t('Овом исправком решавам пријаве')}</legend>
      {#each prijave as n (n.id)}
        <label class="prijava"><input type="checkbox" value={n.id} bind:group={resene} /> <span>{n.opis} <span class="sitno">({n.korisnik})</span></span></label>
      {/each}
    </fieldset>
  {/if}
  <label class="razlog">{t('Разлог исправке (виде га сви корисници уз седницу)')}<textarea rows="2" bind:value={razlog} required minlength="10" maxlength="500"></textarea></label>
  {#if greska}<p class="traka crvena" role="alert">{greska}</p>{/if}
  <div class="red">
    <button class="glavno" disabled={saljem || razlog.trim().length < 10}><Ikona ime="olovka" velicina={14} /> {t('Сачувај исправку')}</button>
    <button type="button" class="tiho" onclick={onodustani}>{t('Одустани')}</button>
  </div>
</form>

<style>
  form { margin: 1.2rem 0; }
  h2 { margin: 0; }
  label { margin: 0; }
  label :is(input:not([type='checkbox']), select, textarea) { display: block; width: 100%; margin-top: 0.25rem; }
  .mreza { display: grid; grid-template-columns: repeat(auto-fit, minmax(min(210px, 100%), 1fr)); gap: 0.8rem; margin: 0.8rem 0; }
  .siroko { grid-column: span 2; }
  .ceo { grid-column: 1 / -1; }
  details { border-top: 1px solid var(--linija); padding: 0.7rem 0; }
  summary { cursor: pointer; font-weight: 500; }
  fieldset { border: 1px solid var(--linija); border-radius: var(--r); padding: 0.7rem 1rem 1rem; margin: 0.7rem 0; min-width: 0; }
  legend { font-weight: 500; font-size: 0.9rem; padding: 0 0.3rem; }
  .brojevi { display: grid; grid-template-columns: repeat(auto-fit, minmax(105px, 1fr)); gap: 0.7rem; margin-top: 0.7rem; }
  .glasovi { display: grid; grid-template-columns: repeat(auto-fill, minmax(min(200px, 100%), 1fr)); gap: 0.7rem; }
  .prijava { display: flex; gap: 0.5rem; align-items: flex-start; margin: 0.4rem 0; color: var(--tekst); }
  .razlog { margin: 0.8rem 0; }
  @media (max-width: 600px) { .siroko { grid-column: auto; } }
</style>
