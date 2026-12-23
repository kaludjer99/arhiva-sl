<script lang="ts">
  import { api, ApiGreska } from '../lib/api';
  import { t } from '../lib/pismo.svelte';
  import { ucitajSesiju } from '../lib/sesija.svelte';
  import { idi } from '../lib/ruter.svelte';
  import Ikona from '../komponente/Ikona.svelte';
  import PrekidacPisma from '../komponente/PrekidacPisma.svelte';

  interface Nalog {
    id: number; uloga: 'korisnik' | 'admin'; ime: string; prezime: string;
    demo_opis?: string; aktivan: number; zakljucan: number; tela: string | null;
  }

  let podaci = $state<{ istaknuti: Nalog[]; ostali: Nalog[] } | null>(null);
  let greska = $state('');
  let prikaziSve = $state(false);

  api.get<{ istaknuti: Nalog[]; ostali: Nalog[] }>('/demo/nalozi').then((p) => (podaci = p)).catch((g) => (greska = g.message));

  async function prijavi(n: Nalog) {
    greska = '';
    try {
      await api.post('/demo/prijava', { korisnik_id: n.id });
      await ucitajSesiju();
      idi('/', true);
    } catch (g) {
      greska = g instanceof ApiGreska ? g.message : t('Грешка у вези.');
    }
  }
</script>

<div class="strana">
  <div class="red zaglavlje">
    <div>
      <h1>{t('Изаберите демо налог')}</h1>
      <p class="sitno">{t('Сваки налог показује други део система. Пријава је једним кликом; у правом систему пријава иде уз лозинку и обавезну двофакторску потврду.')}</p>
    </div>
    <div class="razmak"></div>
    <a class="dugme" href="/o-projektu"><Ikona ime="citanje" velicina={16} /> {t('О пројекту и документација')}</a>
    <PrekidacPisma />
  </div>

  {#if greska}<p class="traka crvena">{greska}</p>{/if}

  {#if podaci}
    <div class="mreza">
      {#each podaci.istaknuti as n (n.id)}
        <button class="nalog kartica" onclick={() => prijavi(n)} disabled={!n.aktivan || !!n.zakljucan}>
          <span class="red">
            <strong>{n.ime} {n.prezime}</strong>
            <span class="razmak"></span>
            {#if n.uloga === 'admin'}<span class="oznaka akcent">{t('Админ')}</span>{:else}<span class="oznaka plava">{t('Корисник')}</span>{/if}
          </span>
          {#if n.tela}<span class="sitno">{n.tela}</span>{/if}
          {#if n.demo_opis}<span class="opis">{t(n.demo_opis)}</span>{/if}
          {#if n.zakljucan}<span class="oznaka crvena">{t('Закључан')}</span>{/if}
        </button>
      {/each}
    </div>

    <p><button class="tiho" onclick={() => (prikaziSve = !prikaziSve)}>{prikaziSve ? t('Сакриј остале налоге') : t('Прикажи све налоге') + ` (${podaci.ostali.length})`}</button></p>
    {#if prikaziSve}
      <table>
        <thead><tr><th>{t('Име')}</th><th>{t('Тела')}</th><th>{t('Стање')}</th><th></th></tr></thead>
        <tbody>
          {#each podaci.ostali as n (n.id)}
            <tr>
              <td>{n.ime} {n.prezime} {#if n.uloga === 'admin'}<span class="oznaka akcent">{t('Админ')}</span>{/if}</td>
              <td class="sitno">{n.tela ?? ''}</td>
              <td>
                {#if !n.aktivan}<span class="oznaka">{t('Деактивиран')}</span>
                {:else if n.zakljucan}<span class="oznaka crvena">{t('Закључан')}</span>
                {:else}<span class="oznaka zelena">{t('Активан')}</span>{/if}
              </td>
              <td><button onclick={() => prijavi(n)} disabled={!n.aktivan || !!n.zakljucan}>{t('Пријави се')}</button></td>
            </tr>
          {/each}
        </tbody>
      </table>
    {/if}
  {:else if !greska}
    <p class="sitno">{t('Учитавање…')}</p>
  {/if}
</div>

<style>
  .zaglavlje { align-items: flex-start; margin-bottom: 1.5rem; }
  .mreza { display: grid; grid-template-columns: repeat(auto-fill, minmax(min(300px, 100%), 1fr)); gap: 0.9rem; margin-bottom: 1.5rem; }
  .nalog { display: flex; flex-direction: column; align-items: stretch; gap: 0.35rem; text-align: left; font-weight: 400; padding: 1rem 1.1rem; }
  .nalog:hover:not(:disabled) { border-color: var(--akcent); }
  .opis { font-size: 0.9rem; color: var(--tekst); }
</style>
