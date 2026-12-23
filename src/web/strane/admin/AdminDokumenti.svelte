<script lang="ts">
  import { t } from '../../lib/pismo.svelte';
  import { api } from '../../lib/api';
  import { datum, datumVreme, TIP, STATUS_OBJAVE, STATUS_ODLUKE } from '../../lib/format';
  import { normalizuj } from '../../../core/pismo';
  import Ikona from '../../komponente/Ikona.svelte';

  let dokumenti = $state<any[] | null>(null);
  let greska = $state('');
  let filter = $state('');
  let tip = $state('');
  api.get<{ dokumenti: any[] }>('/admin/dokumenti').then((r) => (dokumenti = r.dokumenti)).catch((g) => (greska = g.message));

  const vidljivi = $derived((dokumenti ?? []).filter((d) => {
    if (tip && d.tip !== tip) return false;
    const f = normalizuj(filter);
    return !f || normalizuj(`${d.id} ${d.broj ?? ''} ${d.telo?.naziv ?? ''} ${d.okacio?.ime ?? ''}`).includes(f);
  }));
</script>

<div class="strana">
  <h1 class="red"><Ikona ime="dokument" velicina={28} /> {t('Документи')}</h1>
  <p class="sitno">{t('Само метаподаци: админ не види наслов, опис, текст, сличицу ни фајл.')}</p>
  <div class="red alati">
    <input type="search" bind:value={filter} placeholder={t('Број, ID, тело или особа')} />
    <select bind:value={tip}>
      <option value="">{t('Сви типови')}</option>
      {#each Object.entries(TIP) as [k, naziv] (k)}<option value={k}>{t(naziv)}</option>{/each}
    </select>
    <span class="razmak"></span>
    {#if dokumenti}<span class="sitno">{vidljivi.length} / {dokumenti.length}</span>{/if}
  </div>
  {#if greska}<p class="traka crvena">{greska}</p>{/if}
  {#if dokumenti}
    <div class="tabela kartica">
      <table>
        <thead><tr><th>ID</th><th>{t('Број')}</th><th>{t('Тип')}</th><th>{t('Тело')}</th><th>{t('Окачио/ла')}</th><th>{t('Стање')}</th><th></th></tr></thead>
        <tbody>
          {#each vidljivi as d (d.id)}
            <tr>
              <td class="sitno">{d.id}</td>
              <td>{d.broj ?? t('додељује се при објави')}{#if d.verzija > 1} <span class="sitno">v{d.verzija}</span>{/if}</td>
              <td>{t(TIP[d.tip])}</td>
              <td><span class="oznaka" title={d.telo?.naziv}>{d.telo?.oznaka}</span></td>
              <td>{d.okacio?.ime}<div class="sitno">{datumVreme(d.okaceno)}</div></td>
              <td>
                <span class="oznaka" class:zelena={d.status === 'objavljena'} class:zuta={d.status !== 'objavljena'}>{t(STATUS_OBJAVE[d.status])}</span>
                {#if d.status_odluke && d.status_odluke !== 'vazeca'}<span class="oznaka zuta">{t(STATUS_ODLUKE[d.status_odluke])}</span>{/if}
                {#if d.povucen}<span class="oznaka crvena">{t('Повучено')}</span>{/if}
                {#if d.cenzurisano_do}<span class="oznaka akcent">{t('цензурисано до')} {datum(d.cenzurisano_do)}</span>{/if}
              </td>
              <td><a href="/log?dokument={d.id}" title={t('Лог документа')} aria-label={t('Лог документа')}><Ikona ime="log" /></a></td>
            </tr>
          {:else}
            <tr><td colspan="7" class="sitno">{t('Нема докумената за ове филтере.')}</td></tr>
          {/each}
        </tbody>
      </table>
    </div>
  {/if}
</div>

<style>
  .alati { margin: 1rem 0; }
  .alati input { width: 320px; max-width: 100%; }
  .alati select { width: auto; }
  .tabela { padding: 0; overflow-x: auto; }
  table { width: 100%; border-collapse: collapse; }
  th { text-align: left; font-size: 0.8rem; font-weight: 500; color: var(--tekst-2); padding: 0.7rem 0.9rem; border-bottom: 1px solid var(--linija-jaka); }
  td { padding: 0.6rem 0.9rem; border-bottom: 1px solid var(--linija); vertical-align: middle; }
  tr:last-child td { border-bottom: none; }
</style>
