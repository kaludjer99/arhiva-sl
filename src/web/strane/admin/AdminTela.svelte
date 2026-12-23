<script lang="ts">
  import { t } from '../../lib/pismo.svelte';
  import { api } from '../../lib/api';
  import { datum } from '../../lib/format';
  import Ikona from '../../komponente/Ikona.svelte';

  let p = $state<{ tela: any[]; slobodni: any[] } | null>(null);
  let greska = $state('');
  let izbor = $state<Record<number, string>>({});

  const ucitaj = () => api.get<any>('/admin/tela').then((r) => (p = r)).catch((g) => (greska = g.message));
  ucitaj();

  async function radnja(f: () => Promise<unknown>) {
    greska = '';
    try { await f(); await ucitaj(); } catch (g: any) { greska = g.message; }
  }
  let pravim = $state(false);
  let novo = $state({ naziv: '', oznaka: '', opis: '' });
  async function napravi(e: SubmitEvent) {
    e.preventDefault();
    await radnja(async () => { await api.post('/admin/tela', novo); pravim = false; novo = { naziv: '', oznaka: '', opis: '' }; });
  }
  function ugasi(tl: any) {
    if (confirm(t(`Угасити тело ${tl.naziv}? Чланства се завршавају (${tl.clanovi.length}), а архива остаје видљива. Гашење не може да се поништи.`))) radnja(() => api.post(`/admin/tela/${tl.id}/ugasi`));
  }
  const dodaj = (teloId: number) => radnja(async () => {
    await api.post('/admin/clanstvo', { korisnik_id: Number(izbor[teloId]), telo_id: teloId });
    izbor[teloId] = '';
  });
  function ukloni(c: any, naziv: string) {
    if (confirm(t(`Уклонити ${c.ime} ${c.prezime} из тела ${naziv}? Чланство се завршава данашњим датумом и остаје у историји.`))) radnja(() => api.post(`/admin/clanstvo/${c.id}/ukloni`));
  }
</script>

<div class="strana">
  <div class="red">
    <h1 class="red"><Ikona ime="tela" velicina={28} /> {t('Тела и чланство')}</h1>
    <span class="razmak"></span>
    {#if !pravim}<button class="glavno" onclick={() => (pravim = true)}><Ikona ime="dodaj" /> {t('Ново тело')}</button>{/if}
  </div>
  <p class="sitno">{t('Свако може бити члан само једног тела. Да би прешао/ла у друго тело, особа се прво уклања из садашњег.')}</p>
  {#if greska}<p class="traka crvena" role="alert">{greska}</p>{/if}

  {#if pravim}
    <form class="kartica novo" onsubmit={napravi}>
      <h2>{t('Ново тело')}</h2>
      <div class="polja">
        <div><label for="nt-naziv">{t('Пун назив')}</label><input id="nt-naziv" bind:value={novo.naziv} required minlength="3" maxlength="120" {@attach (el) => el.focus()} /></div>
        <div><label for="nt-oznaka">{t('Ознака (латиница, 2 до 8 знакова)')}</label><input id="nt-oznaka" class="oznaka-polje" bind:value={novo.oznaka} required minlength="2" maxlength="8" autocomplete="off" /></div>
      </div>
      <label for="nt-opis">{t('Опис')}</label>
      <textarea id="nt-opis" bind:value={novo.opis} rows="2" maxlength="500"></textarea>
      <p class="sitno">{t('Ознака улази у бројеве одлука, нпр.')} {(novo.oznaka || 'IOS').toUpperCase()}-{new Date().getFullYear()}-001. {t('Касније се не мења.')}</p>
      <div class="red">
        <button class="glavno"><Ikona ime="dodaj" /> {t('Направи тело')}</button>
        <button type="button" class="tiho" onclick={() => (pravim = false)}>{t('Одустани')}</button>
      </div>
    </form>
  {/if}

  {#if p}
    {#if p.slobodni.length}
      <p class="traka plava"><Ikona ime="info" /> {t('Без тела')}: {p.slobodni.map((k) => `${k.ime} ${k.prezime}`).join(', ')}</p>
    {/if}
    <div class="tela">
      {#each p.tela as tl (tl.id)}
        <section class="kartica">
          <div class="red"><h2>{tl.naziv}</h2><span class="oznaka">{tl.oznaka}</span>{#if tl.status === 'ugaseno'}<span class="oznaka crvena">{t('Угашено')}</span>{/if}<span class="razmak"></span><span class="sitno">{tl.clanovi.length} {t('чланова')}</span></div>
          <ul class="clanovi">
            {#each tl.clanovi as c (c.id)}
              <li class="red">
                <span>{c.ime} {c.prezime}</span>
                {#if c.zakljucan}<span class="oznaka crvena" title={t('Закључан')}><Ikona ime="katanac" velicina={11} /></span>{/if}
                <span class="sitno">{t('од')} {datum(c.od)}</span>
                <span class="razmak"></span>
                <button class="tiho" title={t('Уклони из тела')} onclick={() => ukloni(c, tl.naziv)}><Ikona ime="povuceno" /></button>
              </li>
            {/each}
          </ul>
          {#if tl.status === 'aktivno'}
          <form class="red dodaj" onsubmit={(e) => { e.preventDefault(); dodaj(tl.id); }}>
            <select bind:value={izbor[tl.id]}>
              <option value="">{t('Додај члана…')}</option>
              {#each p.slobodni as k (k.id)}<option value={String(k.id)}>{k.ime} {k.prezime}</option>{/each}
            </select>
            <button disabled={!izbor[tl.id]}><Ikona ime="ljudi" /> {t('Додај')}</button>
          </form>
          <button class="tiho ugasi" onclick={() => ugasi(tl)}><Ikona ime="povuceno" /> {t('Угаси тело')}</button>
          {/if}
          {#if tl.bivsi.length}
            <details>
              <summary class="sitno">{t('Бивши чланови')} ({tl.bivsi.length})</summary>
              <ul class="clanovi bivsi">
                {#each tl.bivsi as c (c.id)}
                  <li class="red"><span>{c.ime} {c.prezime}</span><span class="sitno">{datum(c.od)} · {datum(c.do)}</span></li>
                {/each}
              </ul>
            </details>
          {/if}
        </section>
      {/each}
    </div>
  {/if}
</div>

<style>
  .tela { display: grid; grid-template-columns: repeat(auto-fill, minmax(min(380px, 100%), 1fr)); gap: 1rem; margin-top: 1rem; }
  h2 { margin: 0; font-size: 1.1rem; }
  .clanovi { list-style: none; padding: 0; margin: 0.7rem 0; }
  .clanovi li { padding: 0.3rem 0; border-bottom: 1px solid var(--linija); gap: 0.5rem; flex-wrap: nowrap; }
  .clanovi li:last-child { border-bottom: none; }
  .bivsi li { color: var(--tekst-2); }
  .dodaj { flex-wrap: nowrap; }
  .dodaj select { flex: 1; }
  .ugasi { margin-top: 0.5rem; }
  .novo { margin: 1rem 0; }
  .novo h2 { margin-bottom: 0.8rem; }
  .polja { display: grid; grid-template-columns: repeat(auto-fit, minmax(min(260px, 100%), 1fr)); gap: 0.8rem; margin-bottom: 0.8rem; }
  .polja input, .polja select { width: 100%; }
  .oznaka-polje { text-transform: uppercase; }
  details { margin-top: 0.7rem; }
  summary { cursor: pointer; }
</style>
