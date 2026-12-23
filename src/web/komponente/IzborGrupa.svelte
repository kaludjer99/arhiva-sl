<script lang="ts" module>
  export type Grupa = { id: number; naziv: string; pratim: boolean };
</script>

<script lang="ts">
  import { t } from '../lib/pismo.svelte';
  import { api } from '../lib/api';
  import Ikona from './Ikona.svelte';

  // Izbor programskih grupa koje korisnik prati. Svaki klik se odmah čuva.
  let { teloId, grupe, onpromena }: { teloId: number; grupe: Grupa[]; onpromena: (r: { pratim: boolean; grupe: Grupa[] }) => void } = $props();
  let greska = $state('');
  let saljem = $state(false);
  const praceno = $derived(grupe.filter((g) => g.pratim).map((g) => g.id));
  const sve = $derived(praceno.length === grupe.length);

  async function sacuvaj(izbor: number[]) {
    greska = ''; saljem = true;
    try { onpromena(await api.put(`/tela/${teloId}/grupe`, { grupe: izbor })); } catch (g: any) { greska = g.message; } finally { saljem = false; }
  }
</script>

<div class="grupe" role="group" aria-label={t('Програмске групе које пратите')} aria-busy={saljem}>
  <button aria-pressed={sve} onclick={() => !saljem && sacuvaj(sve ? [] : grupe.map((g) => g.id))}>{#if sve}<Ikona ime="kvacica" velicina={13} />{/if} {t('Све групе')}</button>
  {#each grupe as g (g.id)}
    <button aria-pressed={g.pratim} onclick={() => !saljem && sacuvaj(g.pratim ? praceno.filter((x) => x !== g.id) : [...praceno, g.id])}>{#if g.pratim}<Ikona ime="kvacica" velicina={13} />{/if} {t(g.naziv)}</button>
  {/each}
</div>
{#if greska}<p class="greska" role="alert">{greska}</p>{/if}

<style>
  .grupe { display: flex; flex-wrap: wrap; gap: 0.4rem; }
  button { padding: 0.3em 0.8em; font-size: 0.86rem; font-weight: 400; border-radius: 999px; }
  button[aria-pressed='true'] { background: var(--akcent-svetao); border-color: #d9c492; color: #6b5320; font-weight: 500; }
</style>
