<script lang="ts">
  import Ikona from '../komponente/Ikona.svelte';
  import { t } from '../lib/pismo.svelte';
  import { api } from '../lib/api';
  import { mnozina } from '../lib/format';
  import { normalizuj } from '../../core/pismo';

  type Osoba = { funkcija: string; jedinica: string | null; ime: string; prezime: string; email: string; telefon: string | null };
  type Kontakt = Osoba & { odeljak: 'okrug' | 'opstina' | 'programska_grupa' | 'tim' | 'centar'; okrug: string | null };
  type Podaci = { tela: { id: number; naziv: string; oznaka: string; clanovi: Osoba[] }[]; kontakti: Kontakt[] };
  type Red = Osoba & { gde: string | null };
  type Grupa = { kljuc: string; vrsta: string; naslov: string; oznaka?: string; opis?: string; kolona?: string; pod?: boolean; redovi: Red[] };

  let podaci = $state<Podaci | null>(null);
  let greska = $state('');
  let upit = $state('');
  let vrsta = $state('sve');
  api.get<Podaci>('/adresar').then((r) => (podaci = r)).catch((g) => (greska = g.message));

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
    const okruzi = [...new Set(kontakti.flatMap((k) => (k.okrug ? [k.okrug] : [])))];
    return [
      ...tela.map((x) => ({ kljuc: `telo-${x.id}`, vrsta: 'tela', naslov: x.naziv, oznaka: x.oznaka, opis: OPIS[x.oznaka], kolona: KOLONA[x.oznaka], redovi: x.clanovi.map((c) => ({ ...c, gde: c.jedinica })) })),
      { kljuc: 'programske', vrsta: 'programske', naslov: 'Секретари програмских група', kolona: 'Програмска група',
        redovi: kontakti.filter((k) => k.odeljak === 'programska_grupa').map((k) => ({ ...k, gde: k.jedinica })) },
      { kljuc: 'timovi', vrsta: 'programske', naslov: 'Тимови при Секретаријату', kolona: 'Тим',
        redovi: kontakti.filter((k) => k.odeljak === 'tim').map((k) => ({ ...k, gde: k.jedinica })) },
      { kljuc: 'centar', vrsta: 'centar', naslov: 'Центар за образовање и развој', redovi: kontakti.filter((k) => k.odeljak === 'centar').map((k) => ({ ...k, gde: null })) },
      ...okruzi.map((o) => ({
        kljuc: `okrug-${o}`, vrsta: 'koordinatori', pod: true, naslov: o === 'Београд' ? o : `${o} округ`, kolona: 'Општина или град',
        redovi: kontakti.filter((k) => k.okrug === o).map((k) => ({ ...k, gde: k.jedinica ?? (o === 'Београд' ? 'Цео град' : 'Цео округ') })),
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
      .filter((g) => g.redovi.length);
  });
  const ukupno = $derived(nadjene.reduce((z, g) => z + g.redovi.length, 0));
</script>

<div class="strana">
  <h1>{t('Адресар')}</h1>
  <p class="sitno">{t('Ко обавља коју функцију и како да га контактирате. Сви подаци су измишљени: бројеви не постоје, а мејлови се не достављају.')}</p>

  <div class="alati">
    <input type="search" bind:value={upit} placeholder={t('Име, општина, функција, телефон…')} aria-label={t('Претрага адресара')} />
    <div class="red vrste" role="group" aria-label={t('Приказ')}>
      {#each VRSTE as [kljuc, naziv] (kljuc)}
        <button class:izabrana={vrsta === kljuc} aria-pressed={vrsta === kljuc} onclick={() => (vrsta = kljuc)}>{t(naziv)}</button>
      {/each}
    </div>
  </div>

  {#if greska}<p class="traka crvena">{greska}</p>{/if}
  {#if podaci}
    <p class="sitno" aria-live="polite">{t(mnozina(ukupno, 'контакт', 'контакта', 'контаката'))}</p>
    {#each nadjene as g, i (g.kljuc)}
      {#if g.pod && !nadjene[i - 1]?.pod}
        <h2 class="uvod">{t('Скупштина општина и окружни координатори')}</h2>
        <p class="sitno opis">{t('Скупштину општина чине општински и градски координатори, по један из сваке општине и града. Седнице сазива и води координатор Извршног одбора. Окружни координатор је по функцији члан проширеног састава Извршног одбора.')}</p>
      {/if}
      <section class:pod={g.pod}>
        <svelte:element this={g.pod ? 'h3' : 'h2'} class="red">{t(g.naslov)} {#if g.oznaka}<span class="oznaka">{g.oznaka}</span>{/if}</svelte:element>
        {#if g.opis}<p class="sitno opis">{t(g.opis)}</p>{/if}
        <table>
          <thead><tr>
            {#if g.kolona}<th class="gde">{t(g.kolona)}</th>{/if}
            <th>{t('Име и презиме')}</th><th>{t('Функција')}</th><th class="tel">{t('Телефон')}</th><th class="mejl">{t('Мејл')}</th>
          </tr></thead>
          <tbody>
            {#each g.redovi as r (r.email)}
              <tr>
                {#if g.kolona}<td class="gde">{t(r.gde ?? '')}</td>{/if}
                <td><strong>{r.ime} {r.prezime}</strong></td>
                <td>{t(r.funkcija)}</td>
                <td class="tel">{#if r.telefon}<a href="tel:{r.telefon.replace(/\s/g, '')}"><Ikona ime="telefon" velicina={13} /> {r.telefon}</a>{:else}<span class="sitno">{t('Телефон није унет')}</span>{/if}</td>
                <td class="mejl"><a href="mailto:{r.email}">{r.email}</a></td>
              </tr>
            {/each}
          </tbody>
        </table>
      </section>
    {:else}
      <p>{t('Нема контаката за ову претрагу.')}</p>
    {/each}
  {:else if !greska}
    <p class="sitno">{t('Учитавање…')}</p>
  {/if}
</div>

<style>
  .alati { display: grid; gap: 0.7rem; margin: 1rem 0; }
  .alati input { width: 100%; max-width: 460px; }
  .vrste { gap: 0.4rem; }
  .vrste button { padding: 0.3em 0.8em; font-size: 0.87rem; }
  .vrste .izabrana { background: var(--osnova); border-color: var(--osnova); color: #fff; }
  section { margin-top: 1.8rem; }
  h2 { font-size: 1.2rem; margin-bottom: 0.3rem; }
  .uvod { margin-top: 2.4rem; }
  .opis { max-width: 80ch; margin-bottom: 0.4rem; }
  section.pod { margin-top: 1.2rem; }
  section.pod :global(h3) { margin-bottom: 0.2rem; }
  table { table-layout: fixed; }
  strong { font-weight: 500; }
  .gde { width: 21%; }
  .tel { width: 175px; white-space: nowrap; }
  .mejl { width: 29%; overflow-wrap: anywhere; }
  td a { text-decoration-color: transparent; }
  td a:hover { text-decoration-color: currentColor; }
  @media (max-width: 760px) {
    thead { display: none; }
    table, tbody { display: block; }
    tr { display: grid; padding: 0.7rem 0; border-bottom: 1px solid var(--linija); gap: 0.15rem; }
    td, .gde, .tel, .mejl { width: auto; border: none; padding: 0; }
    td.gde { font-size: 0.85rem; color: var(--tekst-2); }
    .tel a, .mejl a { display: inline-block; padding: 0.25rem 0; }
  }
</style>
