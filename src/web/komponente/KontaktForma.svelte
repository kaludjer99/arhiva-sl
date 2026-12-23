<script lang="ts" module>
  import type { Odeljak } from '../../core/adresar';
  export type Osoba = { id: number | null; korisnik_id: number | null; funkcija: string; jedinica: string | null; ime: string; prezime: string; email: string; telefon: string | null };
  /** Gde se novi kontakt upisuje. */
  export type Mesto = { odeljak: Odeljak; telo_id?: number; okrug?: string };
</script>

<script lang="ts">
  import { untrack } from 'svelte';
  import { t } from '../lib/pismo.svelte';
  import { api } from '../lib/api';
  import Ikona from './Ikona.svelte';

  let { osoba = null, mesto, kolona = null, onsacuvano, onuklonjen, onodustani }: {
    osoba?: Osoba | null; mesto: Mesto; kolona?: string | null;
    onsacuvano: () => void; onuklonjen?: (id: number, ime: string) => void; onodustani: () => void;
  } = $props();

  const POCETNA: Partial<Record<Odeljak, string>> = { opstina: 'Општински координатор', okrug: 'Окружни координатор', programska_grupa: 'Секретар програмске групе', tim: 'Секретар тима', telo: 'Члан' };
  const saNalogom = $derived(!!osoba?.korisnik_id);
  // Okrug ima dve vrste kontakata: koordinatora okruga i koordinatore opština.
  let odeljak = $state(untrack(() => mesto.odeljak));
  let p = $state(untrack(() => ({
    ime: osoba?.ime ?? '', prezime: osoba?.prezime ?? '', email: osoba?.email ?? '', telefon: osoba?.telefon ?? '',
    funkcija: osoba?.funkcija ?? POCETNA[mesto.odeljak] ?? '', jedinica: osoba?.jedinica ?? '',
  })));
  let greska = $state('');
  let saljem = $state(false);
  let potvrda = $state(false);
  const imaJedinicu = $derived(!!kolona && odeljak !== 'okrug');

  async function radi(f: () => Promise<unknown>, posle: () => void) {
    greska = ''; saljem = true;
    try { await f(); posle(); } catch (g: any) { greska = g.message; } finally { saljem = false; }
  }
  function sacuvaj(e: SubmitEvent) {
    e.preventDefault();
    const putanja = osoba ? (osoba.korisnik_id ? `/admin/adresar/clan/${osoba.korisnik_id}` : `/admin/adresar/${osoba.id}`) : '/admin/adresar';
    radi(() => api.post(putanja, { ...p, ...mesto, odeljak }), onsacuvano);
  }
  const ukloni = () => radi(() => api.post(`/admin/adresar/${osoba!.id}/ukloni`), () => onuklonjen?.(osoba!.id!, `${osoba!.ime} ${osoba!.prezime}`));
</script>

<form onsubmit={sacuvaj}>
  <h4>{osoba ? `${osoba.ime} ${osoba.prezime}` : t('Нов контакт')}</h4>
  <div class="polja">
    {#if !osoba && (mesto.odeljak === 'opstina' || mesto.odeljak === 'okrug')}
      <label>{t('Врста')}
        <select bind:value={odeljak} onchange={() => (p.funkcija = POCETNA[odeljak]!)}>
          <option value="opstina">{t('Општина или град')}</option><option value="okrug">{t('Цео округ')}</option>
        </select>
      </label>
    {/if}
    {#if imaJedinicu}<label>{t(kolona!)}<input bind:value={p.jedinica} maxlength="120" required={odeljak !== 'telo'} autocomplete="off" /></label>{/if}
    {#if !saNalogom}
      <label>{t('Име')}<input bind:value={p.ime} required maxlength="60" autocomplete="off" /></label>
      <label>{t('Презиме')}<input bind:value={p.prezime} required maxlength="60" autocomplete="off" /></label>
    {/if}
    <label>{t('Функција')}<input bind:value={p.funkcija} required maxlength="120" autocomplete="off" /></label>
    <label>{t('Телефон')}<input type="tel" bind:value={p.telefon} required maxlength="30" autocomplete="off" /></label>
    {#if !saNalogom}<label>{t('Мејл')}<input type="email" bind:value={p.email} required maxlength="120" autocomplete="off" /></label>{/if}
  </div>
  <p class="sitno">
    {#if saNalogom}{t('Ова особа има налог, па су име и мејл из налога. У тело се додаје и из њега уклања на страни')} <a href="/admin/tela">{t('Тела')}</a>.
    {:else}{t('Не уносите праве податке: ово је демо, а измене нестају при ноћном ресету.')}{/if}
  </p>
  {#if greska}<p class="traka crvena" role="alert">{greska}</p>{/if}
  <div class="red">
    <button class="glavno" disabled={saljem}><Ikona ime="kvacica" /> {t('Сачувај')}</button>
    <button type="button" class="tiho" onclick={onodustani}>{t('Одустани')}</button>
    {#if osoba && !saNalogom}
      <span class="razmak"></span>
      {#if potvrda}<button type="button" class="opasno" disabled={saljem} onclick={ukloni}>{t('Да, уклони')}</button>
      {:else}<button type="button" class="opasno" onclick={() => (potvrda = true)}>{t('Уклони из адресара')}</button>{/if}
    {/if}
  </div>
</form>

<style>
  form { background: var(--povrsina-2); border-radius: var(--r); padding: 1rem; margin: 0.4rem 0; }
  h4 { margin: 0 0 0.7rem; font-size: 1rem; font-weight: 600; }
  .polja { display: grid; grid-template-columns: repeat(auto-fill, minmax(min(210px, 100%), 1fr)); gap: 0.8rem; margin-bottom: 0.8rem; }
  .polja input, .polja select { display: block; width: 100%; margin-top: 0.3em; font-weight: 400; }
  label { margin: 0; }
</style>
