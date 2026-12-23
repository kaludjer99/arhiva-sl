<script lang="ts">
  import { t } from '../lib/pismo.svelte';
  import { sesija, jeAdmin } from '../lib/sesija.svelte';
  import { api } from '../lib/api';
  import { idi, ruta } from '../lib/ruter.svelte';
  import PrekidacPisma from './PrekidacPisma.svelte';
  import Ikona, { type ImeIkone } from './Ikona.svelte';
  import Zvonce from './Zvonce.svelte';

  let meni = $state(false);

  async function odjava() {
    await api.post('/demo/odjava').catch(() => {});
    sesija.ja = null;
    idi('/nalozi', true);
  }

  type Stavka = [string, string, ImeIkone];
  const stavke = $derived<Stavka[]>(
    jeAdmin()
      ? [
          ['/', 'Преглед', 'pregled'],
          ['/admin/nalozi', 'Налози', 'nalozi'],
          ['/admin/tela', 'Тела', 'tela'],
          ['/adresar', 'Адресар', 'adresar'],
          ['/admin/dokumenti', 'Документи', 'dokument'],
          ['/admin/upozorenja', 'Упозорења', 'upozorenje'],
          ['/log', 'Лог', 'log'],
          ['/admin/izvor', 'Извор цурења', 'izvor'],
          ['/integritet', 'Интегритет', 'integritet'],
          ['/provera', 'Провери документ', 'proveri_dokument'],
          ['/posta', 'Пошта', 'posta'],
        ]
      : [
          ['/tela', 'Тела', 'tela'],
          ['/adresar', 'Адресар', 'adresar'],
          ['/pretraga', 'Претрага', 'pretraga'],
          ...(sesija.ja?.tela.length ? [['/kaci', 'Окачи', 'dodaj'] as Stavka] : []),
          ['/provera', 'Провери документ', 'proveri_dokument'],
          ['/posta', 'Пошта', 'posta'],
        ],
  );

  const aktivna = (href: string) => (href === '/' ? ruta.putanja === '/' : ruta.putanja === href || ruta.putanja.startsWith(href + '/'));
  const inicijali = $derived(sesija.ja ? `${sesija.ja.korisnik.ime[0]}${sesija.ja.korisnik.prezime[0]}` : '');
</script>

<header class:admin={jeAdmin()}>
  <div class="unutra">
    <a class="logo" href="/" title={jeAdmin() ? t('Преглед') : t('Фид')}>
      <svg viewBox="0 0 32 32" width="26" height="26" aria-hidden="true"><rect width="32" height="32" rx="4" fill="#faf8f4" fill-opacity=".08"/><path d="M8 24V11l8-4 8 4v13" fill="none" stroke="#c9a85a" stroke-width="2"/><path d="M11 24v-8M16 24v-8M21 24v-8M7 24h18" stroke="#faf8f4" stroke-width="2"/></svg>
      <span>{t('Архива-СЛ')}</span>
    </a>
    <nav class:otvoren={meni} aria-label={t('Главни мени')}>
      {#each stavke as [href, naziv, ikona] (href)}
        <a {href} class:aktivna={aktivna(href)} onclick={() => (meni = false)}>
          <Ikona ime={ikona} velicina={17} />
          <span class="natpis">{t(naziv)}</span>
        </a>
      {/each}
      <a href="/profil" class="samo-mobilni" class:aktivna={aktivna('/profil')} onclick={() => (meni = false)}>
        <Ikona ime="korisnik" velicina={17} />
        <span class="natpis">{sesija.ja?.korisnik.ime} {sesija.ja?.korisnik.prezime}{#if jeAdmin()}{' · '}{t('Админ')}{/if}</span>
      </a>
      <button class="samo-mobilni odjava-meni" onclick={odjava}><Ikona ime="odjava" velicina={17} /> <span class="natpis">{t('Одјава')}</span></button>
    </nav>
    <div class="razmak"></div>
    <div class="desno">
      <a class="o-projektu" class:aktivna={aktivna('/o-projektu')} href="/o-projektu" title={t('О пројекту и документација')} aria-label={t('О пројекту и документација')}><Ikona ime="citanje" velicina={18} /></a>
      <PrekidacPisma />
      {#if sesija.ja}<Zvonce />{/if}
      {#if sesija.ja}
        <a class="ja" href="/profil" title={t('Профил и подешавања')}>
          <span class="avatar" aria-hidden="true">{inicijali}</span>
          <span class="ime">
            <span>{sesija.ja.korisnik.ime} {sesija.ja.korisnik.prezime}</span>
            <span class="uloga">
              {#if jeAdmin()}<Ikona ime="stit" velicina={11} /> {t('Админ')}{:else}{sesija.ja.tela.map((x) => x.naziv).join(', ') || t('Корисник')}{/if}
            </span>
          </span>
        </a>
      {/if}
      <button class="ikonica odjava" onclick={odjava} title={t('Одјава')} aria-label={t('Одјава')}><Ikona ime="odjava" velicina={18} /></button>
      <button class="ikonica hamburger" onclick={() => (meni = !meni)} aria-label={t('Мени')} aria-expanded={meni}><Ikona ime="meni" velicina={20} /></button>
    </div>
  </div>
  <div class="demo">
    {#if jeAdmin()}<span class="admin-napomena"><Ikona ime="stit" velicina={12} /> {t('Админ не види наслове ни садржај докумената.')} ·</span>{/if}
    {t('Демо верзија: сви подаци су измишљени и враћају се на почетно стање сваке ноћи.')}
  </div>
</header>

<style>
  header { background: var(--osnova); color: #e8eaee; }
  .unutra { max-width: 1320px; margin: 0 auto; padding: 0 1.5rem; display: flex; align-items: center; gap: 1.2rem; min-height: 60px; }
  .logo { display: flex; align-items: center; gap: 0.55rem; color: #fff; text-decoration: none; font-family: var(--serif); font-size: 1.12rem; font-weight: 500; white-space: nowrap; flex-shrink: 0; }
  nav { display: flex; gap: 0.15rem; min-width: 0; }
  nav a { display: inline-flex; align-items: center; gap: 0.45rem; color: #c7ccd5; text-decoration: none; padding: 0.45rem 0.65rem; border-radius: var(--r); font-size: 0.92rem; white-space: nowrap; }
  nav a:hover { color: #fff; background: var(--osnova-2); }
  nav a.aktivna { color: #fff; background: rgba(255, 255, 255, 0.07); box-shadow: inset 0 -2px 0 #c9a85a; border-radius: var(--r) var(--r) 0 0; }
  nav a.aktivna :global(.ikona) { color: #c9a85a; }
  .desno { display: flex; align-items: center; gap: 0.5rem; flex-shrink: 0; }
  .desno :global(.prekidac) { border-color: #48566c; }
  .desno :global(.prekidac button) { color: #c7ccd5; }
  .desno :global(.prekidac button.aktivno) { background: #3a4860; color: #fff; }
  .ja { display: flex; align-items: center; gap: 0.55rem; color: #e8eaee; text-decoration: none; padding: 0.25rem 0.5rem 0.25rem 0.25rem; border-radius: 999px; }
  .ja:hover { background: var(--osnova-2); }
  .avatar { width: 32px; height: 32px; border-radius: 50%; background: #3a4860; color: #fff; display: grid; place-items: center; font-size: 0.8rem; font-weight: 600; letter-spacing: 0.02em; }
  header.admin .avatar { background: #c9a85a; color: var(--osnova); }
  .ime { display: flex; flex-direction: column; line-height: 1.2; font-size: 0.88rem; max-width: 190px; }
  .ime > span { white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
  .uloga { font-size: 0.74rem; color: #aab3c2; display: inline-flex; align-items: center; gap: 0.25rem; }
  header.admin .uloga { color: #c9a85a; }
  .ikonica { display: inline-grid; place-items: center; width: 36px; height: 36px; padding: 0; border: none; background: transparent; color: #c7ccd5; border-radius: var(--r); }
  .ikonica:hover { background: var(--osnova-2); color: #fff; }
  .hamburger { display: none; }
  /* Izdvojeno od menija: nije deo arhive, nego opis samog projekta. */
  .o-projektu { display: inline-grid; place-items: center; width: 34px; height: 34px; border: 1px solid #c9a85a; border-radius: 50%; color: #c9a85a; margin-right: 0.3rem; }
  .o-projektu:hover, .o-projektu.aktivna { background: #c9a85a; color: var(--osnova); }
  .samo-mobilni { display: none !important; }
  .admin-napomena { display: inline-flex; align-items: center; gap: 0.35rem; }
  .demo { background: #263347; color: #aab3c2; font-size: 0.78rem; text-align: center; padding: 0.28rem 1rem; display: flex; justify-content: center; align-items: center; gap: 0.35rem; flex-wrap: wrap; }
  header.admin .demo { background: #2e2a1f; color: #d8c79e; }

  /* Meni su ikonice: naziv stoji uz izabranu, a kod ostalih se otvori pored ikonice i pomeri sledeće udesno.
     Otvoreni nazivi su slične širine (min-width): dok se jedan zatvara a drugi otvara, stavka ne pobegne ispod kursora. */
  @media (min-width: 761px) {
    /* Kratko čekanje pre širenja: usputan prelazak mišem preko menija ne pokreće ništa. Isto vreme važi i za zatvaranje, da se širine poklope. */
    nav { --sirenje: 0.4s ease-in-out 0.15s; overflow: hidden; }
    nav a { transition: background-color 0.3s ease 0.1s, color 0.3s ease 0.1s; }
    nav a { flex-shrink: 0; gap: 0; padding: 0.55rem 0.7rem; }
    nav a:focus-visible { outline-offset: -2px; }
    nav .natpis { overflow: hidden; min-width: 0; max-width: 0; opacity: 0; transition: min-width var(--sirenje), max-width var(--sirenje), margin var(--sirenje), opacity var(--sirenje); }
    nav a:is(.aktivna, :hover, :focus-visible) .natpis { min-width: 6rem; max-width: 9.5rem; margin-left: 0.5rem; opacity: 1; }
  }
  @media (max-width: 1380px) { header.admin .ime { display: none; } header.admin .ja { padding: 0.25rem; } }
  @media (min-width: 761px) and (max-width: 1020px) { .logo span { display: none; } }
  @media (min-width: 761px) and (max-width: 1180px) { header.admin .logo span { display: none; } }
  @media (prefers-reduced-motion: reduce) { nav a, nav .natpis { transition: none !important; } }
  @media (max-width: 1100px) { .ime { display: none; } .ja { padding: 0.25rem; } }
  @media (max-width: 760px) {
    .unutra { flex-wrap: wrap; gap: 0.5rem; padding: 0.4rem 0.9rem; }
    nav { display: none; order: 10; width: 100%; flex-direction: column; padding-bottom: 0.5rem; }
    nav.otvoren { display: flex; }
    nav a { padding: 0.6rem 0.7rem; }
    nav a.aktivna { box-shadow: inset 3px 0 0 #c9a85a; border-radius: 0; }
    .hamburger { display: inline-grid; }
    .ja, .admin-napomena, .odjava { display: none; }
    .razmak { display: none; }
    .desno { margin-left: auto; }
    .odjava-meni { justify-content: flex-start; gap: 0.45rem; border: none; background: transparent; color: #c7ccd5; padding: 0.6rem 0.7rem; font-weight: 400; }
    nav.otvoren .odjava-meni { display: inline-flex !important; border-top: none; margin-top: 0; padding-top: 0.6rem; }
    nav.otvoren .samo-mobilni { display: inline-flex !important; border-top: 1px solid #3a4860; margin-top: 0.3rem; padding-top: 0.7rem; }
    .ikonica { width: 34px; height: 34px; }
    .desno { gap: 0.15rem; }
    .o-projektu { width: 32px; height: 32px; margin-right: 0.15rem; }
    .logo { gap: 0.4rem; font-size: 1.05rem; }
  }
</style>
