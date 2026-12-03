<script lang="ts">
  import { t } from '../lib/pismo.svelte';
  import { procitajFajl, izdvojiKod, type ProcitanFajl } from '../lib/fajl';
  import Ikona from './Ikona.svelte';

  let { pocetniKod = '', radim = false, dugme, onproveri }: {
    pocetniKod?: string; radim?: boolean; dugme: string;
    onproveri: (ulaz: { kod: string | null; sha256: string | null; fajl: ProcitanFajl | null }) => void;
  } = $props();

  let rezim = $state<'fajl' | 'kod'>(pocetniKod ? 'kod' : 'fajl');
  let kod = $state(pocetniKod);
  let fajl = $state<ProcitanFajl | null>(null);
  let citam = $state(false);
  let prevlacenje = $state(false);

  async function izaberi(f: File | undefined) {
    if (!f) return;
    citam = true;
    try { fajl = await procitajFajl(f); } finally { citam = false; }
  }
  function posalji(e: SubmitEvent) {
    e.preventDefault();
    if (rezim === 'kod') { const k = izdvojiKod(kod); if (k) onproveri({ kod: k, sha256: null, fajl: null }); }
    else if (fajl) onproveri({ kod: fajl.kod, sha256: fajl.sha256, fajl });
  }
</script>

<form class="kartica ulaz" onsubmit={posalji}>
  <div class="segment" role="tablist">
    <button type="button" role="tab" aria-selected={rezim === 'fajl'} class:aktivno={rezim === 'fajl'} onclick={() => (rezim = 'fajl')}><Ikona ime="dokument" /> {t('Фајл или фотографија')}</button>
    <button type="button" role="tab" aria-selected={rezim === 'kod'} class:aktivno={rezim === 'kod'} onclick={() => (rezim = 'kod')}><Ikona ime="izvor" /> {t('ID са жига')}</button>
  </div>

  {#if rezim === 'fajl'}
    <label class="zona" class:prevlacenje
      ondragover={(e) => { e.preventDefault(); prevlacenje = true; }} ondragleave={() => (prevlacenje = false)}
      ondrop={(e) => { e.preventDefault(); prevlacenje = false; izaberi(e.dataTransfer?.files[0]); }}>
      <input type="file" accept=".pdf,.docx,image/*" onchange={(e) => izaberi((e.currentTarget as HTMLInputElement).files?.[0])} />
      <Ikona ime="preuzmi" velicina={28} />
      <strong>{citam ? t('Читам фајл…') : t('Превуците фајл овде или кликните да изаберете')}</strong>
      <span class="sitno">{t('PDF, Word или фотографија са QR кодом. Фајл не напушта ваш рачунар: шаље се само његов отисак (SHA-256).')}</span>
    </label>
    {#if fajl}
      <dl class="sitno fajl">
        <dt>{t('Фајл')}</dt><dd>{fajl.ime} ({Math.round(fajl.velicina / 1024)} KB)</dd>
        <dt>SHA-256</dt><dd class="hash">{fajl.sha256}</dd>
        <dt>{t('ID прегледа')}</dt><dd>{fajl.kod ? `${fajl.kod} (${fajl.izvorKoda === 'qr' ? t('из QR кода') : t('из метаподатака PDF-а')})` : t('није пронађен у фајлу')}</dd>
      </dl>
    {/if}
  {:else}
    <label for="kod-unos">{t('ID прегледа (у дну сваке стране, нпр. 7KQ-4MX-92P)')}</label>
    <input id="kod-unos" bind:value={kod} placeholder="7KQ-4MX-92P" autocomplete="off" spellcheck="false" class="kod" />
  {/if}

  <div class="red">
    <button class="glavno" disabled={radim || citam || (rezim === 'fajl' ? !fajl : !izdvojiKod(kod))}><Ikona ime="stit_provera" /> {t(dugme)}</button>
  </div>
</form>

<style>
  .ulaz { display: flex; flex-direction: column; gap: 0.9rem; }
  .segment { display: inline-flex; border: 1px solid var(--linija-jaka); border-radius: var(--r); overflow: hidden; align-self: flex-start; }
  .segment button { border: none; border-radius: 0; font-weight: 400; }
  .segment button.aktivno { background: var(--osnova); color: #fff; }
  .zona { border: 2px dashed var(--linija-jaka); border-radius: var(--r); padding: 1.6rem 1rem; display: flex; flex-direction: column; align-items: center; gap: 0.4rem; text-align: center; cursor: pointer; color: var(--tekst-2); }
  .zona:hover, .zona.prevlacenje { border-color: var(--akcent); background: var(--akcent-svetao); }
  .zona input { position: absolute; width: 1px; height: 1px; opacity: 0; }
  .zona strong { color: var(--tekst); }
  .fajl { display: grid; grid-template-columns: auto 1fr; gap: 0.25rem 1rem; margin: 0; }
  .fajl dd { margin: 0; }
  .hash { font-family: ui-monospace, monospace; word-break: break-all; }
  .kod { font-family: ui-monospace, monospace; font-size: 1.1rem; letter-spacing: 0.05em; max-width: 260px; }
</style>
