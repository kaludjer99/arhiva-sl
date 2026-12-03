<script lang="ts">
  import { api, ApiGreska } from '../lib/api';
  import { t } from '../lib/pismo.svelte';
  import { sesija } from '../lib/sesija.svelte';
  import { idi } from '../lib/ruter.svelte';
  import PrekidacPisma from '../komponente/PrekidacPisma.svelte';

  let lozinka = $state('');
  let greska = $state('');
  let radi = $state(false);
  let vidljiva = $state(false);

  async function udji(e: SubmitEvent) {
    e.preventDefault();
    greska = '';
    radi = true;
    try {
      await api.post('/demo/prolaz', { lozinka });
      sesija.prolaz = true;
      idi('/nalozi', true);
    } catch (g) {
      greska = g instanceof ApiGreska ? g.message : t('Грешка у вези.');
    } finally {
      radi = false;
    }
  }
</script>

<div class="omot">
  <div class="gore"><PrekidacPisma /></div>
  <form class="kartica" onsubmit={udji}>
    <div class="znak" aria-hidden="true">
      <svg viewBox="0 0 32 32" width="44" height="44"><rect width="32" height="32" rx="4" fill="#1f2a3a"/><path d="M8 24V11l8-4 8 4v13" fill="none" stroke="#c9a85a" stroke-width="2"/><path d="M11 24v-8M16 24v-8M21 24v-8M7 24h18" stroke="#faf8f4" stroke-width="2"/></svg>
    </div>
    <h1>{t('Архива-СЛ')}</h1>
    <p class="sitno">{t('Затворена архива записника, одлука и прилога. Ово је демонстрациона верзија система.')}</p>
    <label for="lozinka">{t('Демо лозинка')}</label>
    <div class="polje">
      <input id="lozinka" type={vidljiva ? 'text' : 'password'} bind:value={lozinka} autocomplete="current-password" required />
      <button type="button" class="oko" onclick={() => (vidljiva = !vidljiva)}
        aria-label={vidljiva ? t('Сакриј лозинку') : t('Прикажи лозинку')} title={vidljiva ? t('Сакриј лозинку') : t('Прикажи лозинку')} aria-pressed={vidljiva}>
        {#if vidljiva}
          <svg viewBox="0 0 24 24" width="18" height="18" aria-hidden="true"><path d="M3 3l18 18M10.6 10.6a2 2 0 0 0 2.8 2.8M9.9 5.1A9.8 9.8 0 0 1 12 5c5 0 9 4.5 10 7a12.6 12.6 0 0 1-3.2 4.3M6.3 6.3C4.2 7.7 2.7 9.8 2 12c1 2.5 5 7 10 7a9.6 9.6 0 0 0 4.5-1.1" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"/></svg>
        {:else}
          <svg viewBox="0 0 24 24" width="18" height="18" aria-hidden="true"><path d="M2 12c1-2.5 5-7 10-7s9 4.5 10 7c-1 2.5-5 7-10 7S3 14.5 2 12z" fill="none" stroke="currentColor" stroke-width="1.8"/><circle cx="12" cy="12" r="3" fill="none" stroke="currentColor" stroke-width="1.8"/></svg>
        {/if}
      </button>
    </div>
    {#if greska}<p class="greska">{greska}</p>{/if}
    <button class="glavno" type="submit" disabled={radi || !lozinka}>{t('Уђи')}</button>
  </form>
</div>

<style>
  .omot { min-height: 100vh; display: flex; flex-direction: column; align-items: center; justify-content: center; padding: 1rem; }
  .gore { position: absolute; top: 1rem; right: 1rem; }
  form { width: 100%; max-width: 380px; display: flex; flex-direction: column; gap: 0.6rem; padding: 2rem; }
  h1 { margin: 0.3rem 0 0; }
  .polje { position: relative; }
  input { width: 100%; padding-right: 2.6rem; }
  .oko { position: absolute; right: 0.25rem; top: 50%; transform: translateY(-50%); border: none; background: transparent; padding: 0.3rem 0.45rem; color: var(--tekst-2); margin: 0; }
  .oko:hover { color: var(--osnova); }
  button { justify-content: center; margin-top: 0.4rem; }
</style>
