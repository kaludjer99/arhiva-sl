<script lang="ts">
  import { t } from '../lib/pismo.svelte';
  import { api } from '../lib/api';
  import { normalizuj } from '../../core/pismo';
  import Ikona from './Ikona.svelte';

  let { onnapravljen, onodustani }: { onnapravljen: (ime: string) => void; onodustani: () => void } = $props();
  let ime = $state('');
  let prezime = $state('');
  let email = $state('');
  let emailRucno = $state(false);
  let uloga = $state<'korisnik' | 'admin'>('korisnik');
  let telo = $state('');
  let tela = $state<any[]>([]);
  let greska = $state('');
  let saljem = $state(false);
  api.get<{ tela: any[] }>('/admin/tela').then((r) => (tela = r.tela.filter((x) => x.status === 'aktivno'))).catch((g) => (greska = g.message));

  // Predlog mejla iz imena, dok ga admin ne upiše sam.
  const predlog = $derived([ime, prezime].map((x) => normalizuj(x).replace(/[^a-z0-9]/g, '')).filter(Boolean).join('.'));
  $effect(() => { if (!emailRucno) email = predlog ? `${predlog}@arhiva-sl.test` : ''; });

  async function posalji(e: SubmitEvent) {
    e.preventDefault();
    greska = ''; saljem = true;
    try {
      await api.post('/admin/nalozi', { ime, prezime, email, uloga, telo_id: uloga === 'korisnik' && telo ? Number(telo) : null });
      onnapravljen(`${ime} ${prezime}`);
    } catch (g: any) { greska = g.message; } finally { saljem = false; }
  }
</script>

<form class="kartica" onsubmit={posalji}>
  <h2>{t('Нов налог')}</h2>
  <div class="polja">
    <div><label for="nn-ime">{t('Име')}</label><input id="nn-ime" bind:value={ime} required maxlength="60" autocomplete="off" {@attach (el) => el.focus()} /></div>
    <div><label for="nn-prezime">{t('Презиме')}</label><input id="nn-prezime" bind:value={prezime} required maxlength="60" autocomplete="off" /></div>
    <div><label for="nn-email">{t('Мејл')}</label><input id="nn-email" type="email" bind:value={email} oninput={() => (emailRucno = true)} required maxlength="120" autocomplete="off" /></div>
    <div>
      <label for="nn-uloga">{t('Улога')}</label>
      <select id="nn-uloga" bind:value={uloga}><option value="korisnik">{t('Корисник')}</option><option value="admin">{t('Админ')}</option></select>
    </div>
    {#if uloga === 'korisnik'}
      <div>
        <label for="nn-telo">{t('Тело')}</label>
        <select id="nn-telo" bind:value={telo}>
          <option value="">{t('Без тела (додаје се касније)')}</option>
          {#each tela as x (x.id)}<option value={String(x.id)}>{x.naziv}</option>{/each}
        </select>
      </div>
    {/if}
  </div>
  {#if uloga === 'admin'}<p class="sitno">{t('Админ управља налозима и види лог, али не види садржај и није члан тела. Остали админи добијају обавештење.')}</p>{/if}
  <p class="sitno">{t('Прототип не шаље праве позивнице. Нов налог се одмах појављује на списку демо налога и нестаје при ноћном ресету.')}</p>
  {#if greska}<p class="traka crvena" role="alert">{greska}</p>{/if}
  <div class="red">
    <button class="glavno" disabled={saljem}><Ikona ime="dodaj" /> {t('Направи налог')}</button>
    <button type="button" class="tiho" onclick={onodustani}>{t('Одустани')}</button>
  </div>
</form>

<style>
  form { margin: 1rem 0; }
  form > p { margin: 0.8rem 0; }
  h2 { margin: 0 0 0.8rem; font-size: 1.1rem; }
  .polja { display: grid; grid-template-columns: repeat(auto-fill, minmax(min(220px, 100%), 1fr)); gap: 0.8rem; }
  .polja input, .polja select { width: 100%; }
</style>
