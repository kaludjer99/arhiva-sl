<script lang="ts">
  import { t } from '../../lib/pismo.svelte';
  import { api } from '../../lib/api';
  import { sesija } from '../../lib/sesija.svelte';
  import { datum, datumVreme } from '../../lib/format';
  import { normalizuj } from '../../../core/pismo';
  import NovNalog from '../../komponente/NovNalog.svelte';
  import Ikona from '../../komponente/Ikona.svelte';

  let nalozi = $state<any[] | null>(null);
  let greska = $state('');
  let filter = $state('');
  let prikaz = $state<'svi' | 'zakljucani' | 'neaktivni'>('svi');
  let zakljucavam = $state<number | null>(null);
  let razlog = $state('');
  let pravim = $state(false);
  let napravljen = $state('');

  const ucitaj = () => api.get<{ nalozi: any[] }>('/admin/nalozi').then((r) => (nalozi = r.nalozi)).catch((g) => (greska = g.message));
  ucitaj();

  const vidljivi = $derived((nalozi ?? []).filter((n) => {
    if (prikaz === 'zakljucani' && !n.zakljucan) return false;
    if (prikaz === 'neaktivni' && n.aktivan) return false;
    const f = normalizuj(filter);
    return !f || normalizuj(`${n.ime} ${n.prezime} ${n.email} ${n.telo?.oznaka ?? ''}`).includes(f);
  }));

  async function radnja(p: Promise<unknown>) {
    greska = '';
    try { await p; zakljucavam = null; razlog = ''; await ucitaj(); } catch (g: any) { greska = g.message; }
  }
  const zakljucaj = (id: number) => radnja(api.post(`/admin/nalozi/${id}/zakljucaj`, { razlog }));
  const otkljucaj = (id: number) => radnja(api.post(`/admin/nalozi/${id}/otkljucaj`));
  function deaktiviraj(n: any) {
    if (confirm(t(`Деактивирати налог ${n.ime} ${n.prezime}? Налог се не брише: остаје у логу и историји, али више не може да се пријави, а чланство у телу се завршава.`))) radnja(api.post(`/admin/nalozi/${n.id}/deaktiviraj`));
  }
</script>

<div class="strana">
  <h1 class="red"><Ikona ime="nalozi" velicina={28} /> {t('Налози')}</h1>
  <p class="sitno">{t('Налози се никад не бришу. Деактивиран налог остаје у историји и логу.')}</p>

  <div class="red alati">
    <input type="search" bind:value={filter} placeholder={t('Име, мејл или ознака тела')} />
    <select bind:value={prikaz}>
      <option value="svi">{t('Сви налози')}</option>
      <option value="zakljucani">{t('Закључани')}</option>
      <option value="neaktivni">{t('Деактивирани')}</option>
    </select>
    <span class="razmak"></span>
    {#if nalozi}<span class="sitno">{vidljivi.length} / {nalozi.length}</span>{/if}
    {#if !pravim}<button class="glavno" onclick={() => { pravim = true; napravljen = ''; }}><Ikona ime="dodaj" /> {t('Нов налог')}</button>{/if}
  </div>
  {#if pravim}<NovNalog onnapravljen={(ime) => { pravim = false; napravljen = ime; ucitaj(); }} onodustani={() => (pravim = false)} />{/if}
  {#if napravljen}<p class="traka zelena" role="status"><Ikona ime="kvacica" /> {t('Налог је направљен')}: {napravljen}</p>{/if}
  {#if greska}<p class="traka crvena">{greska}</p>{/if}

  {#if nalozi}
    <div class="tabela kartica">
      <table>
        <thead><tr><th>{t('Име')}</th><th>{t('Тело')}</th><th>{t('Последња пријава')}</th><th>{t('Стање')}</th><th></th></tr></thead>
        <tbody>
          {#each vidljivi as n (n.id)}
            <tr class:neaktivan={!n.aktivan}>
              <td>
                <strong>{n.ime} {n.prezime}</strong>
                {#if n.uloga === 'admin'}<span class="oznaka akcent"><Ikona ime="stit" velicina={11} /> {t('Админ')}</span>{/if}
                <div class="sitno">{n.email}</div>
              </td>
              <td>{#if n.telo}<span class="oznaka" title={n.telo.naziv}>{n.telo.oznaka}</span>{:else}<span class="sitno">·</span>{/if}</td>
              <td class="sitno">{n.poslednja_prijava ? datumVreme(n.poslednja_prijava) : t('никад')}{#if n.sesija}<div><span class="oznaka zelena">{n.sesija} {t('акт. сесија')}</span></div>{/if}</td>
              <td>
                {#if !n.aktivan}<span class="oznaka">{t('Деактивиран')} {n.deaktiviran ? datum(n.deaktiviran) : ''}</span>
                {:else if n.zakljucan}<span class="oznaka crvena"><Ikona ime="katanac" velicina={11} /> {t('Закључан')} {n.zakljucan_vreme ? datum(n.zakljucan_vreme) : ''}</span>
                {:else}<span class="oznaka zelena">{t('Активан')}</span>{/if}
              </td>
              <td class="radnje">
                {#if n.aktivan && n.id !== sesija.ja?.korisnik.id}
                  {#if n.zakljucan}
                    <button onclick={() => otkljucaj(n.id)}><Ikona ime="kvacica" /> {t('Откључај')}</button>
                  {:else}
                    <button class="tiho" title={t('Закључај налог')} onclick={() => { zakljucavam = n.id; razlog = ''; }}><Ikona ime="katanac" /> {t('Закључај')}</button>
                    {#if n.uloga !== 'admin'}<button class="tiho" title={t('Деактивирај налог')} onclick={() => deaktiviraj(n)}><Ikona ime="povuceno" /></button>{/if}
                  {/if}
                {/if}
                <a class="tiho-link" href="/log?osoba={n.id}" title={t('Лог особе')}><Ikona ime="log" /></a>
              </td>
            </tr>
            {#if zakljucavam === n.id}
              <tr class="forma"><td colspan="5">
                <form class="red" onsubmit={(e) => { e.preventDefault(); zakljucaj(n.id); }}>
                  <Ikona ime="katanac" />
                  <span>{t('Закључавање налога')} {n.ime} {n.prezime}: {t('све сесије се прекидају, особа добија мејл.')}</span>
                  <input bind:value={razlog} placeholder={t('Разлог (уписује се у лог)')} maxlength="300" {@attach (el) => el.focus()} />
                  <button class="opasno"><Ikona ime="katanac" /> {t('Закључај')}</button>
                  <button type="button" class="tiho" onclick={() => (zakljucavam = null)}>{t('Одустани')}</button>
                </form>
              </td></tr>
            {/if}
          {/each}
        </tbody>
      </table>
    </div>
  {/if}
</div>

<style>
  .alati { margin: 1rem 0; }
  .alati input { max-width: 320px; }
  .alati select { width: auto; }
  .tabela { padding: 0; overflow-x: auto; }
  table { width: 100%; border-collapse: collapse; }
  th { text-align: left; font-size: 0.8rem; font-weight: 500; color: var(--tekst-2); padding: 0.7rem 0.9rem; border-bottom: 1px solid var(--linija-jaka); }
  td { padding: 0.6rem 0.9rem; border-bottom: 1px solid var(--linija); vertical-align: middle; }
  tr:last-child td { border-bottom: none; }
  tr.neaktivan td { color: var(--tekst-3); }
  .radnje { text-align: right; white-space: nowrap; }
  tr.forma td { background: var(--crvena-svetla); }
  tr.forma input { flex: 1; min-width: 220px; }
  .tiho-link { display: inline-grid; place-items: center; width: 32px; height: 32px; color: var(--tekst-2); border-radius: var(--r); vertical-align: middle; }
  .tiho-link:hover { background: var(--povrsina-2); }
</style>
