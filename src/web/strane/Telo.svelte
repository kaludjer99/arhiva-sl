<script lang="ts">
  import Ikona from '../komponente/Ikona.svelte';
  import IzborGrupa from '../komponente/IzborGrupa.svelte';
  import { t } from '../lib/pismo.svelte';
  import { api } from '../lib/api';
  import { jeAdmin } from '../lib/sesija.svelte';
  import { datum, STATUS_OBJAVE, TIP, mnozina } from '../lib/format';

  let { id }: { id: string } = $props();
  let p = $state<any>(null);
  let greska = $state('');
  api.get<any>(`/tela/${id}`).then((r) => (p = r)).catch((g) => (greska = g.message));

  async function prati() {
    const r = await api.put<{ pratim: boolean }>(`/tela/${id}/pracenje`, { prati: !p.pratim });
    p.pratim = r.pratim;
  }
</script>

<div class="strana">
  {#if greska}<p class="traka crvena">{greska}</p>{/if}
  {#if p}
    <p class="sitno"><a href="/tela">{t('Тела')}</a></p>
    <div class="red">
      <h1>{p.telo.naziv}</h1>
      <span class="oznaka">{p.telo.oznaka}</span>
      {#if p.telo.status === 'ugaseno'}<span class="oznaka">{t('Угашено')}</span>{/if}
      <span class="razmak"></span>
      {#if !jeAdmin()}
        {#if p.ja_clan}
          <span class="oznaka zelena"><Ikona ime="kvacica" velicina={12} /> {t('Члан сте: тело пратите увек')}</span>
          <a class="dugme glavno" href="/kaci"><Ikona ime="dodaj" velicina={14} /> {t('Окачи')}</a>
        {:else if !p.grupe.length}
          <button onclick={prati} aria-pressed={p.pratim}><Ikona ime="zvono" velicina={14} /> {p.pratim ? t('Пратите ово тело') : t('Прати')}</button>
        {/if}
      {/if}
    </div>
    <p>{p.telo.opis}</p>
    <p class="sitno">{t('Основано')} {datum(p.telo.osnovano)} · {t(mnozina(p.broj_clanova, 'члан', 'члана', 'чланова'))}</p>

    {#if !jeAdmin() && p.grupe.length && !p.ja_clan}
      <section class="kartica pracenje">
        <h2>{t('Које групе пратите')}</h2>
        <p class="sitno">{t('Објаве изабраних група стижу вам у фид, обавештења и дневни сажетак. Заједничке објаве добијате ако пратите бар једну групу.')}</p>
        <IzborGrupa teloId={p.telo.id} grupe={p.grupe} onpromena={(r) => { p.pratim = r.pratim; p.grupe = r.grupe; }} />
      </section>
    {/if}

    <div class="kolone">
      <section>
        {#if !jeAdmin()}
          <h2 class="red"><Ikona ime="kalendar" velicina={20} /> {t('Седнице')}</h2>
          {#if p.sednice.length === 0}<p class="sitno">{t('Нема седница.')}</p>{/if}
          <table>
            <thead><tr><th>{t('Седница')}</th><th>{t('Датум')}</th><th>{t('Гласања')}</th><th>{t('Одлуке')}</th><th></th></tr></thead>
            <tbody>
              {#each p.sednice as s (s.id)}
                <tr>
                  <td><a href="/sednica/{s.id}">{s.redni_broj}/{s.godina}</a>{#if s.grupa}<div class="sitno">{t(s.grupa)}</div>{/if}</td>
                  <td>{datum(s.datum)}</td>
                  <td>{s.glasanja}</td>
                  <td>{s.odluka}</td>
                  <td>{#if s.status !== 'objavljena'}<span class="oznaka zuta">{t(STATUS_OBJAVE[s.status])}</span>{/if}</td>
                </tr>
              {/each}
            </tbody>
          </table>
          {#if p.samostalni.length}
            <h2 class="razmak-gore red"><Ikona ime="dokument" velicina={20} /> {t('Документи ван седница')}</h2>
            <ul class="lista">
              {#each p.samostalni as d (d.id)}
                <li><a href="/dokument/{d.id}"><span class="broj">{d.broj}</span> {d.naslov}</a> <span class="oznaka">{t(TIP[d.tip])}</span> {#if d.povucen}<span class="oznaka crvena">{t('Повучено')}</span>{/if}</li>
              {/each}
            </ul>
          {/if}
        {/if}
      </section>

      <section>
        <h2 class="red"><Ikona ime="ljudi" velicina={20} /> {t('Чланови')}</h2>
        {#if p.clanstva}
          <p class="sitno">{t('Списак чланова и историју чланства виде чланови тела. Тако свако тело зна ко има налог у његово име.')}</p>
          <table>
            <thead><tr><th>{t('Име')}</th><th>{t('Од')}</th><th>{t('До')}</th></tr></thead>
            <tbody>
              {#each p.clanstva as c (c.korisnik_id + c.od)}
                <tr class:bivsi={!!c.do}>
                  <td>{c.ime} {c.prezime} {#if !c.aktivan}<span class="oznaka">{t('деактивиран')}</span>{/if}</td>
                  <td>{datum(c.od)}</td>
                  <td>{c.do ? datum(c.do) : '·'}</td>
                </tr>
              {/each}
            </tbody>
          </table>
        {:else}
          <p class="sitno">{t('Списак чланова виде само чланови овог тела.')}</p>
        {/if}
      </section>
    </div>
  {/if}
</div>

<style>
  .kolone { display: grid; grid-template-columns: 1.4fr 1fr; gap: 2rem; margin-top: 1.5rem; }
  .pracenje { margin-top: 1rem; }
  .pracenje h2 { font-size: 1.1rem; margin-bottom: 0.3rem; }
  .razmak-gore { margin-top: 1.8rem; }
  .lista { padding-left: 1.1rem; }
  .lista li { margin-bottom: 0.3rem; }
  .broj { color: var(--osnova-2); font-size: 0.85rem; }
  tr.bivsi td { color: var(--tekst-3); }
  @media (max-width: 800px) { .kolone { grid-template-columns: 1fr; } }
</style>
