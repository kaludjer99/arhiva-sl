<script lang="ts">
  import Ikona from '../komponente/Ikona.svelte';
  import { t } from '../lib/pismo.svelte';
  import { api } from '../lib/api';
  import { ruta, idi } from '../lib/ruter.svelte';
  import { datum, TIP } from '../lib/format';
  import Slicica from '../komponente/Slicica.svelte';

  let upit = $state(ruta.upit.get('q') ?? '');
  let rezultati = $state<any[] | null>(null);
  let radim = $state(false);

  async function trazi() {
    const q = upit.trim();
    if (q.length < 2) { rezultati = null; return; }
    radim = true;
    try { rezultati = (await api.get<{ rezultati: any[] }>(`/pretraga?q=${encodeURIComponent(q)}`)).rezultati; }
    finally { radim = false; }
  }
  if (upit) trazi();

  function posalji(e: SubmitEvent) {
    e.preventDefault();
    history.replaceState(null, '', `/pretraga?q=${encodeURIComponent(upit.trim())}`);
    trazi();
  }
</script>

<div class="strana">
  <h1>{t('Претрага')}</h1>
  <form class="red" onsubmit={posalji}>
    <input type="search" bind:value={upit} placeholder={t('Реч из текста, број или наслов документа')} aria-label={t('Претрага')} />
    <button class="glavno" disabled={radim}><Ikona ime="pretraga" velicina={14} /> {t('Тражи')}</button>
  </form>
  <p class="sitno">{t('Свеједно је да ли куцате ћирилицом или латиницом, са квачицама или без. Текст скривен цензуром се не претражује.')}</p>

  {#if rezultati}
    <p class="sitno">{t('Пронађено')}: {rezultati.length}</p>
    <div class="lista">
      {#each rezultati as d (d.id)}
        <a class="kartica stavka" href="/dokument/{d.id}">
          <Slicica id={d.id} sirina={56} />
          <div>
            <div class="red"><span class="oznaka">{t(TIP[d.tip])}</span><span class="broj">{d.broj}</span><span class="sitno">{d.telo.naziv} · {datum(d.potvrdjeno ?? d.okaceno)}</span></div>
            <div class="naslov-dok">{d.naslov}</div>
            {#if d.cenzura && d.cenzura.otkriveno !== 'potpuno'}<span class="oznaka akcent"><Ikona ime="katanac" velicina={12} /> {t('Цензурисано до')} {datum(d.cenzura.cenzurisanoDo)}</span>{/if}
          </div>
        </a>
      {/each}
    </div>
  {/if}
</div>

<style>
  form input { flex: 1; min-width: 220px; }
  .lista { display: flex; flex-direction: column; gap: 0.6rem; margin-top: 0.6rem; }
  .stavka { display: flex; gap: 0.9rem; text-decoration: none; color: var(--tekst); padding: 0.75rem 0.9rem; }
  .stavka:hover { border-color: var(--akcent); }
  .broj { font-family: var(--serif); color: var(--osnova-2); font-size: 0.88rem; }
  .naslov-dok { margin: 0.25rem 0; font-weight: 500; }
</style>
