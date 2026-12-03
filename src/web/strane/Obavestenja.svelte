<script lang="ts">
  import { t } from '../lib/pismo.svelte';
  import { api } from '../lib/api';
  import { idi } from '../lib/ruter.svelte';
  import { datumVreme } from '../lib/format';
  import { zvonceStanje, VRSTA } from '../lib/obavestenja.svelte';
  import Ikona from '../komponente/Ikona.svelte';

  let stavke = $state<any[]>([]);
  let jos = $state(false);
  let ucitano = $state(false);

  async function ucitaj(pre?: number) {
    const r = await api.get<{ stavke: any[]; jos: boolean; neprocitano: number }>(`/obavestenja?limit=30${pre ? `&pre=${pre}` : ''}`);
    stavke = pre ? [...stavke, ...r.stavke] : r.stavke;
    jos = r.jos;
    zvonceStanje.neprocitano = r.neprocitano;
    ucitano = true;
  }
  ucitaj();

  async function otvori(o: any) {
    if (!o.procitano) { await api.post('/obavestenja/procitano', { id: o.id }); o.procitano = 1; zvonceStanje.neprocitano = Math.max(0, zvonceStanje.neprocitano - 1); }
    if (o.link) idi(o.link);
  }
  async function sve() {
    await api.post('/obavestenja/procitano', {});
    stavke.forEach((o) => (o.procitano = 1));
    zvonceStanje.neprocitano = 0;
  }
</script>

<div class="strana uska">
  <div class="red">
    <h1>{t('Обавештења')}</h1>
    <span class="razmak"></span>
    {#if zvonceStanje.neprocitano}<button onclick={sve}><Ikona ime="kvacica" /> {t('Означи све као прочитано')}</button>{/if}
    <a class="dugme" href="/posta"><Ikona ime="posta" /> {t('Моја пошта (демо)')}</a>
  </div>
  <p class="sitno">{t('Обавештења никад не садрже наслов ни садржај документа: само тело, врсту, број и везу.')}</p>
  {#if ucitano && stavke.length === 0}<p class="prazno">{t('Нема обавештења.')}</p>{/if}
  <ul class="lista">
    {#each stavke as o (o.id)}
      {@const v = VRSTA[o.vrsta] ?? { ikona: 'info', boja: '' }}
      <li>
        <button class="stavka kartica" class:nova={!o.procitano} onclick={() => otvori(o)}>
          <span class="ikona-vrste oznaka {v.boja}"><Ikona ime={v.ikona as any} velicina={16} /></span>
          <span class="tekst"><span>{t(o.tekst)}</span><span class="sitno">{datumVreme(o.vreme)}</span></span>
          {#if !o.procitano}<span class="oznaka akcent">{t('Ново')}</span>{/if}
          {#if o.link}<Ikona ime="strelica" velicina={14} />{/if}
        </button>
      </li>
    {/each}
  </ul>
  {#if jos}<button class="tiho" onclick={() => ucitaj(stavke[stavke.length - 1].id)}>{t('Учитај још')}</button>{/if}
</div>

<style>
  .lista { list-style: none; padding: 0; margin: 1rem 0; display: flex; flex-direction: column; gap: 0.45rem; }
  .stavka { width: 100%; display: flex; gap: 0.8rem; align-items: center; text-align: left; padding: 0.75rem 1rem; font-weight: 400; color: var(--tekst); }
  .stavka.nova { border-color: #e2d2ad; background: #fffdf7; }
  .stavka.nova .tekst > span:first-child { font-weight: 500; }
  .tekst { flex: 1; display: flex; flex-direction: column; gap: 0.15rem; }
  .ikona-vrste { width: 32px; height: 32px; padding: 0; border-radius: 50%; justify-content: center; flex-shrink: 0; }
</style>
