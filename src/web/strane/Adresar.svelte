<script lang="ts">
  import Ikona from '../komponente/Ikona.svelte';
  import { t } from '../lib/pismo.svelte';
  import { api } from '../lib/api';
  import { mnozina } from '../lib/format';
  import { SvelteSet } from 'svelte/reactivity';
  import KontaktForma, { type Mesto, type Osoba } from '../komponente/KontaktForma.svelte';
  import { jeAdmin } from '../lib/sesija.svelte';
  import { normalizuj } from '../../core/pismo';
  import { NAZIVI_OKRUGA } from '../../core/adresar';

  type Kontakt = Osoba & { odeljak: 'okrug' | 'opstina' | 'programska_grupa' | 'tim' | 'centar'; okrug: string | null };
  type Podaci = { tela: { id: number; naziv: string; oznaka: string; clanovi: Osoba[] }[]; kontakti: Kontakt[] };
  type Red = Osoba & { gde: string | null };
  type Grupa = { kljuc: string; vrsta: string; naslov: string; oznaka?: string; opis?: string; kolona?: string; pod?: boolean; mesto: Mesto; redovi: Red[] };

  let podaci = $state<Podaci | null>(null);
  let greska = $state('');
  let upit = $state('');
  let vrsta = $state('sve');
  const ucitaj = () => api.get<Podaci>('/adresar').then((r) => (podaci = r)).catch((g) => (greska = g.message));
  ucitaj();

  // Grupe su skupljene dok ih korisnik ne otvori; izbor se pamti u ovom pregledaču.
  const PAMTI = 'adresar-otvoreno';
  const otvorene = new SvelteSet<string>(zapamceno());
  function zapamceno(): string[] { try { const v = JSON.parse(localStorage.getItem(PAMTI) ?? '[]'); return Array.isArray(v) ? v : []; } catch { return []; } }
  // Tokom pretrage je otvoreno sve što je nađeno, osim onoga što korisnik tada skupi.
  const skupljene = new SvelteSet<string>();
  const trazi = $derived(!!upit.trim());
  const otvorena = (k: string) => (trazi ? !skupljene.has(k) : otvorene.has(k));
  function postavi(kljucevi: string[], otvori: boolean) {
    for (const k of kljucevi) {
      if (trazi) { if (otvori) skupljene.delete(k); else skupljene.add(k); }
      else if (otvori) otvorene.add(k); else otvorene.delete(k);
    }
    if (!trazi) try { localStorage.setItem(PAMTI, JSON.stringify([...otvorene])); } catch { /* privatni režim */ }
  }

  // Admin: jedna otvorena forma, za izmenu osobe ili za nov kontakt u grupi.
  let forma = $state('');
  let uklonjen = $state<{ id: number; ime: string } | null>(null);
  const kljucOsobe = (r: Osoba) => (r.korisnik_id ? `n${r.korisnik_id}` : `k${r.id}`);
  function sacuvano() { forma = ''; uklonjen = null; ucitaj(); }
  async function vrati() {
    try { await api.post(`/admin/adresar/${uklonjen!.id}/vrati`); sacuvano(); } catch (g: any) { greska = g.message; }
  }

  const VRSTE = [['sve', 'Све'], ['tela', 'Тела'], ['koordinatori', 'Скупштина општина и окрузи'], ['programske', 'Програмске групе'], ['centar', 'Центар за образовање']];

  // Sastav tela prema Poslovniku.
  const OPIS: Record<string, string> = {
    IOS: 'Петнаест чланова. Седнице сазива и води координатор. Нема свако од њих налог у овом демоу.',
    IOP: 'Овде је функционални део: стручни тимови. Структурални део чине сви окружни координатори, који су наведени по окрузима. У проширени састав улази и руководилац Центра за образовање и развој.',
    NO: 'По један члан и заменик из сваког пленума. Списак пленума је пример.',
    SEK: 'Једанаест чланова, распоређених по универзитетима. Сваки прати по једну програмску групу или везу са Извршним одбором.',
  };
  const KOLONA: Record<string, string> = { NO: 'Пленум', SEK: 'Универзитет' };

  const grupe = $derived.by<Grupa[]>(() => {
    if (!podaci) return [];
    const { tela, kontakti } = podaci;
    const poImenu = (a: Kontakt, b: Kontakt) => (a.odeljak === 'okrug' ? 0 : 1) - (b.odeljak === 'okrug' ? 0 : 1) || (a.jedinica ?? '').localeCompare(b.jedinica ?? '', 'sr');
    return [
      ...tela.map((x) => ({ kljuc: `telo-${x.id}`, vrsta: 'tela', naslov: x.naziv, oznaka: x.oznaka, opis: OPIS[x.oznaka], kolona: KOLONA[x.oznaka], mesto: { odeljak: 'telo' as const, telo_id: x.id }, redovi: x.clanovi.map((c) => ({ ...c, gde: c.jedinica })) })),
      { kljuc: 'programske', vrsta: 'programske', naslov: 'Секретари програмских група', kolona: 'Програмска група', mesto: { odeljak: 'programska_grupa' },
        redovi: kontakti.filter((k) => k.odeljak === 'programska_grupa').map((k) => ({ ...k, gde: k.jedinica })) },
      { kljuc: 'timovi', vrsta: 'programske', naslov: 'Тимови при Секретаријату', kolona: 'Тим', mesto: { odeljak: 'tim' },
        redovi: kontakti.filter((k) => k.odeljak === 'tim').map((k) => ({ ...k, gde: k.jedinica })) },
      { kljuc: 'centar', vrsta: 'centar', naslov: 'Центар за образовање и развој', mesto: { odeljak: 'centar' }, redovi: kontakti.filter((k) => k.odeljak === 'centar').map((k) => ({ ...k, gde: null })) },
      ...NAZIVI_OKRUGA.map((o) => ({
        kljuc: `okrug-${o}`, vrsta: 'koordinatori', pod: true, naslov: o === 'Београд' ? o : `${o} округ`, kolona: 'Општина или град', mesto: { odeljak: 'opstina' as const, okrug: o },
        redovi: kontakti.filter((k) => k.okrug === o).sort(poImenu).map((k) => ({ ...k, gde: k.jedinica ?? (o === 'Београд' ? 'Цео град' : 'Цео округ') })),
      })),
    ];
  });

  // Svaka reč upita mora da postoji negde u redu; telefon se poredi i bez razmaka.
  const nadjene = $derived.by(() => {
    const reci = normalizuj(upit).split(' ').filter(Boolean);
    const cifre = upit.replace(/\D/g, '');
    return grupe
      .filter((g) => vrsta === 'sve' || g.vrsta === vrsta)
      .map((g) => ({
        ...g,
        redovi: g.redovi.filter((r) => {
          const tekst = normalizuj([g.naslov, g.oznaka, r.gde, r.funkcija, r.ime, r.prezime, r.email].join(' '));
          return reci.every((x) => tekst.includes(x)) || (cifre.length > 3 && !/\p{L}/u.test(upit) && !!r.telefon?.replace(/\D/g, '').includes(cifre.replace(/^0/, '')));
        }),
      }))
      .filter((g) => g.redovi.length || (jeAdmin() && !trazi));
  });
  const sveOtvoreno = $derived(nadjene.length > 0 && nadjene.every((g) => otvorena(g.kljuc)));
  const glavne = $derived(nadjene.filter((g) => !g.pod));
  const okruzi = $derived(nadjene.filter((g) => g.pod));
  const ukupno = $derived(nadjene.reduce((z, g) => z + g.redovi.length, 0));
</script>

<div class="strana">
  <h1>{t('Адресар')}</h1>
  <p class="sitno">{t('Ко обавља коју функцију и како да га контактирате. Сви подаци су измишљени: бројеви не постоје, а мејлови се не достављају.')}</p>

  <div class="alati">
    <input type="search" bind:value={upit} oninput={() => skupljene.clear()} placeholder={t('Име, општина, функција, телефон…')} aria-label={t('Претрага адресара')} />
    <div class="red vrste" role="group" aria-label={t('Приказ')}>
      {#each VRSTE as [kljuc, naziv] (kljuc)}
        <button class:izabrana={vrsta === kljuc} aria-pressed={vrsta === kljuc} onclick={() => (vrsta = kljuc)}>{t(naziv)}</button>
      {/each}
    </div>
  </div>

  {#if greska}<p class="traka crvena" role="alert">{greska}</p>{/if}
  {#if uklonjen}<p class="traka zelena red" role="status">{t('Уклоњено из адресара:')} {uklonjen.ime} <button class="tiho" onclick={vrati}>{t('Врати')}</button></p>{/if}
  {#if podaci}
    <div class="red zbir">
      <span class="sitno" aria-live="polite">{t(mnozina(ukupno, 'контакт', 'контакта', 'контаката'))}</span>
      <button class="tiho" onclick={() => postavi(nadjene.map((g) => g.kljuc), !sveOtvoreno)}>{sveOtvoreno ? t('Сакриј све') : t('Прикажи све')}</button>
    </div>
    <div class="grupe">{#each glavne as g (g.kljuc)}{@render grupa(g)}{/each}</div>
    {#if okruzi.length}
      <h2 class="uvod">{t('Скупштина општина и окружни координатори')}</h2>
      <p class="sitno opis">{t('Скупштину општина чине општински и градски координатори, по један из сваке општине и града. Седнице сазива и води координатор Извршног одбора. Окружни координатор је по функцији члан проширеног састава Извршног одбора.')}</p>
      <div class="grupe okruzi">{#each okruzi as g (g.kljuc)}{@render grupa(g)}{/each}</div>
    {/if}
    {#if !nadjene.length}<p>{t('Нема контаката за ову претрагу.')}</p>{/if}
  {:else if !greska}
    <p class="sitno">{t('Учитавање…')}</p>
  {/if}
</div>

{#snippet grupa(g: Grupa)}
  {@const otv = otvorena(g.kljuc)}
  <section class:otvorena={otv}>
    <svelte:element this={g.pod ? 'h3' : 'h2'}>
      <button class="naslov" aria-expanded={otv} onclick={() => postavi([g.kljuc], !otv)}>
        <span class="strelica"><Ikona ime="dole" velicina={16} /></span>
        <span>{t(g.naslov)}</span>
        {#if g.oznaka}<span class="oznaka">{g.oznaka}</span>{/if}
        <span class="broj-ljudi">{g.redovi.length}</span>
      </button>
    </svelte:element>
    {#if otv}
      <div class="sadrzaj">
        {#if g.opis}<p class="sitno opis">{t(g.opis)}</p>{/if}
        <table>
          <thead><tr>
            {#if g.kolona}<th class="gde">{t(g.kolona)}</th>{/if}
            <th>{t('Име и презиме')}</th><th>{t('Функција')}</th><th class="tel">{t('Телефон')}</th><th class="mejl">{t('Мејл')}</th>
            {#if jeAdmin()}<th class="uredi"><span class="samo-citac">{t('Уреди')}</span></th>{/if}
          </tr></thead>
          <tbody>
            {#each g.redovi as r (kljucOsobe(r))}
              {@const k = kljucOsobe(r)}
              <tr>
                {#if g.kolona}<td class="gde">{t(r.gde ?? '')}</td>{/if}
                <td><strong>{r.ime} {r.prezime}</strong></td>
                <td>{t(r.funkcija)}</td>
                <td class="tel">{#if r.telefon}<a href="tel:{r.telefon.replace(/[^+\d]/g, '')}"><Ikona ime="telefon" velicina={13} /> {r.telefon}</a>{:else}<span class="sitno">{t('Телефон није унет')}</span>{/if}</td>
                <td class="mejl"><a href="mailto:{r.email}">{r.email}</a></td>
                {#if jeAdmin()}<td class="uredi"><button class="tiho" aria-label="{t('Уреди')}: {r.ime} {r.prezime}" title={t('Уреди')} aria-expanded={forma === k} onclick={() => (forma = forma === k ? '' : k)}><Ikona ime="olovka" velicina={15} /></button></td>{/if}
              </tr>
              {#if jeAdmin() && forma === k}
                <tr class="forma"><td colspan={g.kolona ? 6 : 5}>
                  <KontaktForma osoba={r} mesto={'odeljak' in r ? { ...g.mesto, odeljak: (r as unknown as Kontakt).odeljak } : g.mesto} kolona={g.kolona} onsacuvano={sacuvano} onodustani={() => (forma = '')}
                    onuklonjen={(id, ime) => { sacuvano(); uklonjen = { id, ime }; }} />
                </td></tr>
              {/if}
            {/each}
          </tbody>
        </table>
        {#if jeAdmin()}
          {#if forma === 'nov-' + g.kljuc}
            <KontaktForma mesto={g.mesto} kolona={g.kolona} onsacuvano={sacuvano} onodustani={() => (forma = '')} />
          {:else}
            <button class="tiho nov" onclick={() => (forma = 'nov-' + g.kljuc)}><Ikona ime="dodaj" velicina={15} /> {t('Додај контакт')}</button>
          {/if}
        {/if}
      </div>
    {/if}
  </section>
{/snippet}

<style>
  .alati { display: grid; gap: 0.7rem; margin: 1rem 0; }
  .alati input { width: 100%; max-width: 460px; }
  .vrste { gap: 0.4rem; }
  .vrste button { padding: 0.3em 0.8em; font-size: 0.87rem; }
  .vrste .izabrana { background: var(--osnova); border-color: var(--osnova); color: #fff; }
  .zbir { justify-content: space-between; margin-bottom: 0.5rem; }
  .grupe { display: grid; gap: 0.6rem; }
  .okruzi { grid-template-columns: repeat(auto-fill, minmax(min(300px, 100%), 1fr)); }
  /* Otvoren okrug zauzima ceo red, da tabela ima mesta. */
  .okruzi .otvorena { grid-column: 1 / -1; }
  section { background: var(--povrsina); border: 1px solid var(--linija); border-radius: var(--r); min-width: 0; }
  section :global(:is(h2, h3)) { margin: 0; font-size: 1.08rem; }
  .okruzi section :global(h3) { font-size: 1rem; }
  .naslov { width: 100%; border: none; background: transparent; font: inherit; text-align: left; padding: 0.75rem 1rem; gap: 0.6rem; }
  .naslov:hover { background: var(--povrsina-2); }
  .strelica { display: inline-flex; color: var(--tekst-3); transform: rotate(-90deg); transition: transform 0.15s; }
  .otvorena .strelica { transform: none; color: var(--akcent); }
  .naslov .oznaka { font-family: var(--sans); }
  .broj-ljudi { margin-left: auto; font-family: var(--sans); font-size: 0.85rem; color: var(--tekst-2); }
  .sadrzaj { padding: 0.2rem 1rem 0.9rem; border-top: 1px solid var(--linija); }
  .sadrzaj .opis { margin: 0.6rem 0 0.3rem; }
  .uvod { font-size: 1.2rem; margin: 2rem 0 0.3rem; }
  .opis { max-width: 80ch; margin-bottom: 0.7rem; }
  .uredi { width: 52px; text-align: right; }
  .uredi button { padding: 0.25em 0.45em; }
  .nov { margin-top: 0.5rem; }
  .forma td { border-bottom: 1px solid var(--linija); padding: 0; }
  tbody tr:last-child td { border-bottom: none; }
  .samo-citac { position: absolute; width: 1px; height: 1px; overflow: hidden; clip-path: inset(50%); }
  table { table-layout: fixed; }
  strong { font-weight: 500; }
  .gde { width: 19%; }
  .tel { width: 175px; white-space: nowrap; }
  .mejl { width: 26%; overflow-wrap: anywhere; }
  td a { text-decoration-color: transparent; }
  td a:hover { text-decoration-color: currentColor; }
  @media (prefers-reduced-motion: reduce) { .strelica { transition: none; } }
  @media (max-width: 760px) {
    thead { display: none; }
    table, tbody { display: block; }
    tr { display: grid; position: relative; padding: 0.7rem 0; border-bottom: 1px solid var(--linija); gap: 0.15rem; }
    td, .gde, .tel, .mejl { width: auto; border: none; padding: 0; }
    td.gde { font-size: 0.85rem; color: var(--tekst-2); }
    tr:last-child { border-bottom: none; }
    td.uredi { position: absolute; top: 0.5rem; right: 0; }
    .uredi button { padding: 0.55em 0.7em; }
    .tel a, .mejl a { display: inline-block; padding: 0.25rem 0; }
  }
</style>
