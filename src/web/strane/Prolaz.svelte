<script lang="ts">
  import { api, ApiGreska } from '../lib/api';
  import { t } from '../lib/pismo.svelte';
  import { sesija } from '../lib/sesija.svelte';
  import { idi } from '../lib/ruter.svelte';
  import PrekidacPisma from '../komponente/PrekidacPisma.svelte';

  let lozinka = $state('');
  let greska = $state('');
  let radi = $state(false);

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
    <input id="lozinka" type="password" bind:value={lozinka} autocomplete="current-password" required />
    {#if greska}<p class="greska">{greska}</p>{/if}
    <button class="glavno" type="submit" disabled={radi || !lozinka}>{t('Уђи')}</button>
  </form>
</div>

<style>
  .omot { min-height: 100vh; display: flex; flex-direction: column; align-items: center; justify-content: center; padding: 1rem; }
  .gore { position: absolute; top: 1rem; right: 1rem; }
  form { width: 100%; max-width: 380px; display: flex; flex-direction: column; gap: 0.6rem; padding: 2rem; }
  h1 { margin: 0.3rem 0 0; }
  input { width: 100%; }
  button { justify-content: center; margin-top: 0.4rem; }
</style>
