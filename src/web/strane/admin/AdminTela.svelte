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
  const dodaj = (teloId: number) => radnja(async () => {
    await api.post('/admin/clanstvo', { korisnik_id: Number(izbor[teloId]), telo_id: teloId });
    izbor[teloId] = '';
  });
  function ukloni(c: any, naziv: string) {
    if (confirm(t(`Уклонити ${c.ime} ${c.prezime} из тела ${naziv}? Чланство се завршава данашњим датумом и остаје у историји.`))) radnja(() => api.post(`/admin/clanstvo/${c.id}/ukloni`));
  }
</script>

<div class="strana">
  <h1 class="red"><Ikona ime="tela" velicina={28} /> {t('Тела и чланство')}</h1>
  <p class="sitno">{t('Свако може бити члан само једног тела. Да би прешао/ла у друго тело, особа се прво уклања из садашњег.')}</p>
  {#if greska}<p class="traka crvena" role="alert">{greska}</p>{/if}

  {#if p}
    {#if p.slobodni.length}
      <p class="traka plava"><Ikona ime="info" /> {t('Без тела')}: {p.slobodni.map((k) => `${k.ime} ${k.prezime}`).join(', ')}</p>
    {/if}
    <div class="tela">
      {#each p.tela as tl (tl.id)}
        <section class="kartica">
          <div class="red"><h2>{tl.naziv}</h2><span class="oznaka">{tl.oznaka}</span><span class="razmak"></span><span class="sitno">{tl.clanovi.length} {t('чланова')}</span></div>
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
          <form class="red dodaj" onsubmit={(e) => { e.preventDefault(); dodaj(tl.id); }}>
            <select bind:value={izbor[tl.id]}>
              <option value="">{t('Додај члана…')}</option>
              {#each p.slobodni as k (k.id)}<option value={String(k.id)}>{k.ime} {k.prezime}</option>{/each}
            </select>
            <button disabled={!izbor[tl.id]}><Ikona ime="ljudi" /> {t('Додај')}</button>
          </form>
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
  details { margin-top: 0.7rem; }
  summary { cursor: pointer; }
</style>
