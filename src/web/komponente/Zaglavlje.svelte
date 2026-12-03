<script lang="ts">
  import { t } from '../lib/pismo.svelte';
  import { sesija, jeAdmin } from '../lib/sesija.svelte';
  import { api } from '../lib/api';
  import { idi, ruta } from '../lib/ruter.svelte';
  import PrekidacPisma from './PrekidacPisma.svelte';

  let meni = $state(false);

  async function odjava() {
    await api.post('/demo/odjava').catch(() => {});
    sesija.ja = null;
    idi('/nalozi', true);
  }

  const stavke = $derived(
    jeAdmin()
      ? [
          ['/', 'Преглед'],
          ['/admin/nalozi', 'Налози'],
          ['/admin/tela', 'Тела'],
          ['/log', 'Лог'],
          ['/admin/izvor', 'Утврђивање извора'],
          ['/integritet', 'Интегритет'],
          ['/provera', 'Провери документ'],
        ]
      : [
          ['/', 'Фид'],
          ['/tela', 'Тела'],
          ['/pretraga', 'Претрага'],
          ['/provera', 'Провери документ'],
        ],
  );
</script>

<header>
  <div class="unutra">
    <a class="logo" href="/">
      <svg viewBox="0 0 32 32" width="26" height="26" aria-hidden="true"><rect width="32" height="32" rx="4" fill="#faf8f4" fill-opacity=".08"/><path d="M8 24V11l8-4 8 4v13" fill="none" stroke="#c9a85a" stroke-width="2"/><path d="M11 24v-8M16 24v-8M21 24v-8M7 24h18" stroke="#faf8f4" stroke-width="2"/></svg>
      <span>{t('Архива-СЛ')}</span>
    </a>
    <nav class:otvoren={meni}>
      {#each stavke as [href, naziv]}
        <a {href} class:aktivna={ruta.putanja === href} onclick={() => (meni = false)}>{t(naziv)}</a>
      {/each}
    </nav>
    <div class="razmak"></div>
    <div class="desno">
      <PrekidacPisma />
      {#if sesija.ja}
        <a class="ja" href="/profil" title={t('Профил и подешавања')}>
          {sesija.ja.korisnik.ime} {sesija.ja.korisnik.prezime}
          {#if jeAdmin()}<span class="oznaka akcent">{t('Админ')}</span>{/if}
        </a>
      {/if}
      <button class="tiho" onclick={odjava}>{t('Одјава')}</button>
      <button class="tiho hamburger" onclick={() => (meni = !meni)} aria-label={t('Мени')}>☰</button>
    </div>
  </div>
  <div class="demo">{t('Демо верзија: сви подаци су измишљени и враћају се на почетно стање сваке ноћи.')}</div>
</header>

<style>
  header { background: var(--osnova); color: #e8eaee; }
  .unutra { max-width: var(--sirina); margin: 0 auto; padding: 0 1.5rem; display: flex; align-items: center; gap: 1.5rem; min-height: 58px; }
  .logo { display: flex; align-items: center; gap: 0.55rem; color: #fff; text-decoration: none; font-family: var(--serif); font-size: 1.12rem; font-weight: 500; }
  nav { display: flex; gap: 0.2rem; }
  nav a { color: #c7ccd5; text-decoration: none; padding: 0.4rem 0.7rem; border-radius: var(--r); font-size: 0.93rem; }
  nav a:hover { color: #fff; background: var(--osnova-2); }
  nav a.aktivna { color: #fff; box-shadow: inset 0 -2px 0 #c9a85a; border-radius: 0; }
  .desno { display: flex; align-items: center; gap: 0.6rem; }
  .desno :global(.prekidac) { border-color: #48566c; }
  .desno :global(.prekidac button) { color: #c7ccd5; }
  .desno :global(.prekidac button.aktivno) { background: #3a4860; color: #fff; }
  .ja { color: #e8eaee; text-decoration: none; font-size: 0.92rem; display: flex; gap: 0.4rem; align-items: center; }
  .desno button { color: #c7ccd5; }
  .desno button:hover { background: var(--osnova-2); color: #fff; }
  .hamburger { display: none; font-size: 1.2rem; }
  .demo { background: #263347; color: #aab3c2; font-size: 0.78rem; text-align: center; padding: 0.25rem 1rem; }
  @media (max-width: 900px) {
    .unutra { flex-wrap: wrap; gap: 0.5rem; padding: 0.4rem 0.9rem; }
    nav { display: none; order: 10; width: 100%; flex-direction: column; padding-bottom: 0.5rem; }
    nav.otvoren { display: flex; }
    nav a.aktivna { box-shadow: inset 3px 0 0 #c9a85a; }
    .hamburger { display: inline-flex; }
    .ja { display: none; }
  }
</style>
