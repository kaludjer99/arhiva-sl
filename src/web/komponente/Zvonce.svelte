<script lang="ts">
  import { onDestroy } from 'svelte';
  import { t } from '../lib/pismo.svelte';
  import { api } from '../lib/api';
  import { ruta, idi } from '../lib/ruter.svelte';
  import { datumVreme } from '../lib/format';
  import { zvonceStanje, osveziBroj, VRSTA } from '../lib/obavestenja.svelte';
  import Ikona from './Ikona.svelte';

  let otvoreno = $state(false);
  let stavke = $state<any[] | null>(null);
  let koren: HTMLElement;

  // Broj nepročitanih: pri promeni strane i svakog minuta.
  $effect(() => { ruta.putanja; osveziBroj(); });
  // D1 štednja: broj se osvežava jednom u minuti i samo dok je kartica vidljiva.
  const tajmer = setInterval(() => { if (!document.hidden) osveziBroj(); }, 60_000);
  onDestroy(() => clearInterval(tajmer));

  async function prebaci() {
    otvoreno = !otvoreno;
    if (otvoreno) stavke = (await api.get<{ stavke: any[]; neprocitano: number }>('/obavestenja?limit=8')).stavke;
  }

  async function otvori(o: any) {
    if (!o.procitano) { await api.post('/obavestenja/procitano', { id: o.id }); o.procitano = 1; zvonceStanje.neprocitano = Math.max(0, zvonceStanje.neprocitano - 1); }
    otvoreno = false;
    if (o.link) idi(o.link);
  }

  async function sve() {
    await api.post('/obavestenja/procitano', {});
    zvonceStanje.neprocitano = 0;
    stavke?.forEach((o) => (o.procitano = 1));
  }

  function klikVan(e: MouseEvent) { if (otvoreno && !koren.contains(e.target as Node)) otvoreno = false; }
</script>

<svelte:window onclick={klikVan} onkeydown={(e) => { if (e.key === 'Escape') otvoreno = false; }} />

<div class="zvonce" bind:this={koren}>
  <button class="ikonica" onclick={prebaci} aria-expanded={otvoreno} title={t('Обавештења')}
    aria-label="{t('Обавештења')}{zvonceStanje.neprocitano ? `, ${zvonceStanje.neprocitano} ${t('непрочитаних')}` : ''}">
    <Ikona ime="zvono" velicina={19} />
    {#if zvonceStanje.neprocitano}<span class="broj">{zvonceStanje.neprocitano > 99 ? '99+' : zvonceStanje.neprocitano}</span>{/if}
  </button>
  {#if otvoreno}
    <div class="panel" role="dialog" aria-label={t('Обавештења')}>
      <div class="red glava">
        <strong>{t('Обавештења')}</strong>
        <span class="razmak"></span>
        {#if zvonceStanje.neprocitano}<button class="tiho" onclick={sve}><Ikona ime="kvacica" velicina={14} /> {t('Све прочитано')}</button>{/if}
      </div>
      {#if stavke === null}
        <p class="sitno prazno">{t('Учитавање…')}</p>
      {:else if stavke.length === 0}
        <p class="sitno prazno">{t('Нема обавештења.')}</p>
      {:else}
        <ul>
          {#each stavke as o (o.id)}
            {@const v = VRSTA[o.vrsta] ?? { ikona: 'info', boja: '' }}
            <li>
              <button class="stavka" class:nova={!o.procitano} onclick={() => otvori(o)}>
                <span class="ikona-vrste {v.boja}"><Ikona ime={v.ikona as any} velicina={15} /></span>
                <span class="tekst">
                  <span>{t(o.tekst)}</span>
                  <span class="sitno">{datumVreme(o.vreme)}</span>
                </span>
                {#if !o.procitano}<span class="tacka" aria-label={t('ново')}></span>{/if}
              </button>
            </li>
          {/each}
        </ul>
      {/if}
      <a class="sva" href="/obavestenja" onclick={() => (otvoreno = false)}>{t('Сва обавештења')} <Ikona ime="strelica" velicina={13} /></a>
    </div>
  {/if}
</div>

<style>
  .zvonce { position: relative; }
  .ikonica { position: relative; display: inline-grid; place-items: center; width: 36px; height: 36px; padding: 0; border: none; background: transparent; color: #c7ccd5; border-radius: var(--r); }
  .ikonica:hover, .ikonica[aria-expanded='true'] { background: var(--osnova-2); color: #fff; }
  .broj { position: absolute; top: 2px; right: 0; min-width: 17px; height: 17px; padding: 0 4px; border-radius: 9px; background: #c9a85a; color: var(--osnova); font-size: 0.68rem; font-weight: 700; display: grid; place-items: center; line-height: 1; }
  .panel { position: absolute; right: -0.5rem; top: calc(100% + 8px); width: min(380px, calc(100vw - 1.5rem)); background: var(--povrsina); color: var(--tekst); border: 1px solid var(--linija); border-radius: var(--r); box-shadow: 0 10px 30px rgba(20, 26, 36, 0.25); z-index: 50; overflow: hidden; }
  .glava { padding: 0.6rem 0.8rem; border-bottom: 1px solid var(--linija); }
  .glava button { padding: 0.2rem 0.5rem; font-size: 0.82rem; }
  ul { list-style: none; margin: 0; padding: 0; max-height: 420px; overflow: auto; }
  .stavka { width: 100%; display: flex; gap: 0.6rem; align-items: flex-start; text-align: left; border: none; border-bottom: 1px solid var(--linija); border-radius: 0; padding: 0.65rem 0.8rem; background: transparent; font-weight: 400; color: var(--tekst); }
  .stavka:hover { background: var(--povrsina-2); }
  .stavka.nova { background: #f6f8fc; }
  .stavka.nova .tekst > span:first-child { font-weight: 500; }
  .tekst { flex: 1; display: flex; flex-direction: column; gap: 0.15rem; font-size: 0.88rem; }
  .ikona-vrste { width: 28px; height: 28px; border-radius: 50%; display: grid; place-items: center; background: var(--povrsina-2); color: var(--tekst-2); flex-shrink: 0; }
  .ikona-vrste.plava { background: var(--plava-svetla); color: var(--osnova-2); }
  .ikona-vrste.zuta { background: var(--zuta-svetla); color: var(--zuta); }
  .ikona-vrste.zelena { background: var(--zelena-svetla); color: var(--zelena); }
  .ikona-vrste.crvena { background: var(--crvena-svetla); color: var(--crvena); }
  .ikona-vrste.akcent { background: var(--akcent-svetao); color: var(--akcent); }
  .tacka { width: 8px; height: 8px; border-radius: 50%; background: #c9a85a; margin-top: 0.4rem; flex-shrink: 0; }
  .prazno { padding: 1rem; margin: 0; }
  .sva { display: flex; justify-content: center; align-items: center; gap: 0.3rem; padding: 0.6rem; font-size: 0.88rem; }
</style>
