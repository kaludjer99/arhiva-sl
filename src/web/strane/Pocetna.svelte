<script lang="ts">
  import Ikona from '../komponente/Ikona.svelte';
  import { t } from '../lib/pismo.svelte';
  import { api } from '../lib/api';
  import { jeAdmin } from '../lib/sesija.svelte';
  import { ruta, idi } from '../lib/ruter.svelte';
  import { datum, datumVreme, TIP, STATUS_OBJAVE, mnozina } from '../lib/format';
  import Slicica from '../komponente/Slicica.svelte';
  import Oznake from '../komponente/Oznake.svelte';
  import TrakaSazetka from '../komponente/TrakaSazetka.svelte';
  import AdminPocetna from './admin/AdminPocetna.svelte';

  type Kratak = { id: number; broj: string | null; tip: string; naslov: string; status_odluke: string | null; povucen: boolean; cenzurisano_do: string | null };
  type Kartica =
    | { vrsta: 'sednica'; kljuc: string; id: number; telo: { id: number; naziv: string; oznaka: string }; grupa: string | null; redni_broj: number; godina: number; datum: string; mesto: string; status: string; okacio: { ime: string }; vreme: string; broj_glasanja: number; broj_odluka: number; slicica_id: number | null; dokumenti: Kratak[]; oznake: any; neprocitano: boolean }
    | { vrsta: 'dokument'; kljuc: string; id: number; telo: { id: number; naziv: string; oznaka: string }; grupa: string | null; status: string; vreme: string; slicica_id: number; dokument: Kratak; oznake: any; neprocitano: boolean };

  let izbor = $state(ruta.upit.get('tela') === 'sva' ? 'sva' : 'pracena');
  let tip = $state(ruta.upit.get('tip') ?? 'sve');
  let period = $state(ruta.upit.get('period') ?? '0');
  let kartice = $state<Kartica[] | null>(null);
  let greska = $state('');

  async function ucitaj() {
    greska = '';
    try {
      const r = await api.get<{ kartice: Kartica[] }>(`/fid?tela=${izbor}&tip=${tip}&period=${period}`);
      kartice = r.kartice;
    } catch (g: any) {
      greska = g.message;
    }
  }

  $effect(() => {
    if (jeAdmin()) return;
    const q = new URLSearchParams();
    if (izbor === 'sva') q.set('tela', 'sva');
    if (tip !== 'sve') q.set('tip', tip);
    if (period !== '0') q.set('period', period);
    const s = q.toString();
    history.replaceState(null, '', '/' + (s ? '?' + s : ''));
    ucitaj();
  });

  function sazetak(k: Extract<Kartica, { vrsta: 'sednica' }>) {
    const delovi: string[] = [];
    if (k.broj_glasanja) delovi.push(t(mnozina(k.broj_glasanja, 'гласање', 'гласања', 'гласања')));
    if (k.broj_odluka) delovi.push(t(mnozina(k.broj_odluka, 'одлука', 'одлуке', 'одлука')));
    if (k.dokumenti.some((d) => d.tip === 'zapisnik')) delovi.push(t('записник'));
    const pr = k.dokumenti.filter((d) => d.tip === 'prilog').length;
    if (pr) delovi.push(t(mnozina(pr, 'прилог', 'прилога', 'прилога')));
    return delovi.join(', ');
  }
</script>

{#if jeAdmin()}
  <AdminPocetna />
{:else}
<div class="strana">
  <div class="red vrh">
    <h1>{t('Фид')}</h1>
    <div class="razmak"></div>
    <div class="segment" role="group">
      <button class:aktivno={izbor === 'pracena'} onclick={() => (izbor = 'pracena')}><Ikona ime="zvono" velicina={14} /> {t('Праћена тела')}</button>
      <button class:aktivno={izbor === 'sva'} onclick={() => (izbor = 'sva')}><Ikona ime="tela" velicina={14} /> {t('Сва тела')}</button>
    </div>
    <select bind:value={tip} aria-label={t('Врста')}>
      <option value="sve">{t('Све врсте')}</option>
      <option value="sednica">{t('Седнице')}</option>
      <option value="odluka">{t('Одлуке')}</option>
      <option value="zapisnik">{t('Записници')}</option>
      <option value="prilog">{t('Прилози')}</option>
      <option value="saopstenje">{t('Саопштења')}</option>
    </select>
    <select bind:value={period} aria-label={t('Период')}>
      <option value="0">{t('Цео период')}</option>
      <option value="7">{t('Последњих 7 дана')}</option>
      <option value="30">{t('Последњих 30 дана')}</option>
      <option value="90">{t('Последња 3 месеца')}</option>
    </select>
  </div>

  <TrakaSazetka />

  {#if greska}<p class="traka crvena">{greska}</p>{/if}
  {#if kartice === null}
    <p class="sitno">{t('Учитавање…')}</p>
  {:else if kartice.length === 0}
    <p class="prazno">{t('Нема објава за изабране филтере.')}</p>
  {:else}
    <ol class="fid">
      {#each kartice as k (k.kljuc)}
        <li class="kartica" class:neprocitano={k.neprocitano}>
          <a class="pokrivac" href={k.vrsta === 'sednica' ? `/sednica/${k.id}` : `/dokument/${k.id}`} aria-label={k.vrsta === 'sednica' ? `${k.telo.naziv} ${k.redni_broj}/${k.godina}` : k.dokument.naslov}></a>
          <Slicica id={k.slicica_id} sirina={92} />
          <div class="telo-kartice">
            <div class="red meta">
              {#if k.neprocitano}<span class="tacka" title={t('Ново')}></span>{/if}
              <a class="telo" href="/telo/{k.telo.id}">{k.telo.naziv}</a>
              {#if k.grupa}<span class="oznaka">{t(k.grupa)}</span>{/if}
              <span>·</span>
              {#if k.vrsta === 'sednica'}
                <span class="red tiho"><Ikona ime="kalendar" velicina={13} /> {t('седница')} {k.redni_broj}/{k.godina}, {datum(k.datum)}</span>
              {:else}
                <span class="red tiho"><Ikona ime="dokument" velicina={13} /> {t(TIP[k.dokument.tip])}</span>
              {/if}
              <span class="razmak"></span>
              <span class="kada red tiho" title={t('Објављено')}><Ikona ime="sat" velicina={13} /> {datumVreme(k.vreme)}</span>
            </div>
            {#if k.vrsta === 'sednica'}
              <h2>{k.telo.naziv}, {t('седница')} {datum(k.datum)}</h2>
              <p class="sazetak">{sazetak(k)}</p>
              <div class="dokumenti">
                {#each k.dokumenti as d (d.id)}
                  <a class="dok" href="/dokument/{d.id}">
                    <span class="broj">{d.broj ?? t('без броја')}</span>
                    <span class="naslov-dok">{d.naslov}</span>
                    {#if d.status_odluke === 'van_snage'}<span class="oznaka crvena">{t('ван снаге')}</span>{/if}
                    {#if d.status_odluke === 'izmenjena'}<span class="oznaka">{t('измењена')}</span>{/if}
                  </a>
                {/each}
              </div>
            {:else}
              <h2>{k.dokument.naslov}</h2>
              <p class="sazetak"><span class="broj">{k.dokument.broj}</span></p>
            {/if}
            <div class="red oznake">
              {#if k.status !== 'objavljena'}<span class="oznaka zuta">{t(STATUS_OBJAVE[k.status])}</span>{/if}
              <Oznake oznake={k.oznake} />
            </div>
          </div>
        </li>
      {/each}
    </ol>
  {/if}
</div>
{/if}

<style>
  .vrh { margin-bottom: 1.2rem; gap: 0.5rem; }
  .vrh h1 { margin: 0; }
  .segment { display: inline-flex; border: 1px solid var(--linija-jaka); border-radius: var(--r); overflow: hidden; }
  .segment button { border: none; border-radius: 0; font-weight: 400; }
  .segment button.aktivno { background: var(--osnova); color: #fff; }
  .prazno { color: var(--tekst-2); padding: 3rem 0; text-align: center; }
  .fid { list-style: none; padding: 0; margin: 0; display: flex; flex-direction: column; gap: 0.8rem; }
  .kartica { position: relative; display: flex; gap: 1.1rem; padding: 1.05rem 1.2rem; }
  .kartica:hover { border-color: var(--linija-jaka); }
  .kartica.neprocitano { border-left: 3px solid var(--akcent); }
  .pokrivac { position: absolute; inset: 0; z-index: 0; }
  .telo-kartice { flex: 1; min-width: 0; display: flex; flex-direction: column; gap: 0.35rem; }
  .telo-kartice a:not(.pokrivac) { position: relative; z-index: 1; }
  .meta { font-size: 0.85rem; color: var(--tekst-2); gap: 0.4rem; }
  .meta .telo { font-weight: 600; color: var(--osnova); text-decoration: none; }
  .kada { font-size: 0.8rem; color: var(--tekst-3); }
  .tacka { width: 8px; height: 8px; border-radius: 50%; background: var(--akcent); }
  h2 { font-size: 1.12rem; margin: 0; }
  .sazetak { margin: 0; color: var(--tekst-2); font-size: 0.92rem; }
  .dokumenti { display: flex; flex-direction: column; gap: 0.15rem; margin-top: 0.2rem; }
  .dok { display: flex; gap: 0.7rem; align-items: baseline; text-decoration: none; color: var(--tekst); font-size: 0.9rem; padding: 0.1rem 0; }
  .dok:hover .naslov-dok { text-decoration: underline; }
  .dok .broj { font-size: 0.82rem; color: var(--osnova-2); min-width: 9.5em; }
  .naslov-dok { overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
  .oznake { gap: 0.4rem; margin-top: 0.2rem; }
  .oznake:empty { display: none; }
  @media (max-width: 700px) {
    .kartica :global(.slicica) { display: none; }
    .dok { flex-direction: column; gap: 0; }
    .naslov-dok { white-space: normal; }
  }
  .red.tiho { gap: 0.3rem; display: inline-flex; }
</style>
