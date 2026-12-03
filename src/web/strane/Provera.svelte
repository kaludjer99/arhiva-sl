<script lang="ts">
  import { t } from '../lib/pismo.svelte';
  import { api } from '../lib/api';
  import { ruta } from '../lib/ruter.svelte';
  import { datumVreme, TIP } from '../lib/format';
  import { izdvojiKod } from '../lib/fajl';
  import UlazProvere from '../komponente/UlazProvere.svelte';
  import Ikona from '../komponente/Ikona.svelte';

  const kodIzAdrese = izdvojiKod(ruta.upit.get('kod') ?? '') ?? '';
  let rezultat = $state<any>(null);
  let greska = $state('');
  let radim = $state(false);

  async function proveri(u: { kod: string | null; sha256: string | null }) {
    radim = true; greska = ''; rezultat = null;
    try { rezultat = await api.post('/provera', { kod: u.kod, sha256: u.sha256 }); }
    catch (g: any) { greska = g.message; }
    finally { radim = false; }
  }
  if (kodIzAdrese) proveri({ kod: kodIzAdrese, sha256: null });
</script>

<div class="strana uska">
  <h1 class="red"><Ikona ime="proveri_dokument" velicina={28} /> {t('Провери документ')}</h1>
  <p>{t('Проверите да ли је документ који сте добили (мејлом, одштампан или као фотографија) верна копија документа из Архиве-СЛ.')}</p>

  <UlazProvere pocetniKod={kodIzAdrese} {radim} dugme="Провери" onproveri={proveri} />

  {#if greska}<p class="traka crvena">{greska}</p>{/if}
  {#if rezultat}
    {@const d = rezultat.dokument}
    <section class="rezultat kartica {rezultat.ishod}">
      {#if rezultat.ishod === 'verna'}
        <h2 class="red"><Ikona ime="stit_provera" velicina={24} /> {t('Ово је верна копија документа')} {d.broj}, {t('верзија')} {d.verzija}, {t('окаченог')} {datumVreme(d.okaceno)} {t('од тела')} {d.telo}.</h2>
        {#if rezultat.nacin === 'primerak'}<p>{t('Фајл је примерак са жигом преузет из Архиве-СЛ, непромењен.')}</p>{/if}
        {#if rezultat.nacin === 'cenzurisana'}<p>{t('Фајл одговара цензурисаној верзији документа.')}</p>{/if}
      {:else if rezultat.ishod === 'izmenjena'}
        <h2 class="red"><Ikona ime="upozorenje" velicina={24} /> {t('Документ постоји у архиви, али овај фајл није његова верна копија (измењен је).')}</h2>
        <p>{t('Фајл носи ознаку примерка документа')} {d.broj}, {t('али се садржај не поклапа са оним што је издато.')}</p>
      {:else if rezultat.ishod === 'kod'}
        <h2 class="red"><Ikona ime="stit_provera" velicina={24} /> {t('ID постоји: то је примерак документа')} {d.broj}, {t('верзија')} {d.verzija}, {t('тела')} {d.telo}.</h2>
        <p>{t('ID потврђује да је примерак издат из Архиве-СЛ. Да проверите да ли је садржај измењен, проверите сам фајл.')}</p>
      {:else}
        <h2 class="red"><Ikona ime="povuceno" velicina={24} /> {t('Овај документ не постоји у архиви.')}</h2>
      {/if}
      {#if d && d.poslednja_verzija > d.verzija}<p class="traka zuta">{t('Постоји новија верзија овог документа')} (v{d.poslednja_verzija}).</p>{/if}
      {#if d?.povucen}<p class="traka crvena">{t('Документ је повучен.')}</p>{/if}
      {#if d}<p><a href="/dokument/{d.id}">{t('Отвори документ у Архиви')} <Ikona ime="strelica" velicina={13} /></a></p>{/if}
      <details>
        <summary><Ikona ime="info" /> {t('Технички детаљи')}</summary>
        <dl class="sitno">
          {#if rezultat.tehnicki.sha256}<dt>SHA-256</dt><dd class="hash">{rezultat.tehnicki.sha256}</dd>{/if}
          {#if rezultat.tehnicki.kod}<dt>{t('ID прегледа')}</dt><dd>{rezultat.tehnicki.kod}</dd>{/if}
          <dt>{t('Начин поређења')}</dt><dd>{rezultat.nacin || '·'}</dd>
        </dl>
        <p class="sitno">{t('Корисник не сазнаје коме је примерак издат. То може да утврди само администратор, и то се уписује у лог.')}</p>
      </details>
    </section>
  {/if}
</div>

<style>
  .rezultat { margin-top: 1rem; border-width: 2px; }
  .rezultat h2 { margin: 0 0 0.5rem; align-items: flex-start; flex-wrap: nowrap; font-size: 1.15rem; }
  .rezultat.verna, .rezultat.kod { border-color: #bcd8c7; background: var(--zelena-svetla); }
  .rezultat.verna h2, .rezultat.kod h2 { color: var(--zelena); }
  .rezultat.izmenjena { border-color: #ecd9a6; background: var(--zuta-svetla); }
  .rezultat.izmenjena h2 { color: var(--zuta); }
  .rezultat.ne_postoji { border-color: #e7beb9; background: var(--crvena-svetla); }
  .rezultat.ne_postoji h2 { color: var(--crvena); }
  .hash { font-family: ui-monospace, monospace; word-break: break-all; }
  details { margin-top: 0.6rem; }
  summary { cursor: pointer; }
</style>
