<script lang="ts">
  import { t } from '../lib/pismo.svelte';
  import { api } from '../lib/api';
  import { datum, datumVreme, akcija } from '../lib/format';
  import { proveriLanac, POCETNI_HASH, type ZapisSaHashom } from '../../core/lanac';
  import Ikona from '../komponente/Ikona.svelte';

  type Sidrenje = { id: number; datum: string; log_id: number; log_hash: string; potvrda: string; simulirano: number };
  type Ishod = { ispravan: boolean; provereno: number; prekid?: ZapisSaHashom; razlog?: string; sidrenja: { s: Sidrenje; ok: boolean | null }[]; menjano: boolean };

  let zapisi: ZapisSaHashom[] = [];
  let sidrenja: Sidrenje[] = [];
  let ukupno = $state(0);
  let ucitano = $state(0);
  let provereno = $state(0);
  let faza = $state<'ceka' | 'ucitava' | 'proverava' | 'gotovo'>('ceka');
  let ishod = $state<Ishod | null>(null);
  let greska = $state('');
  let izmenjen = $state<{ id: number; staro: string } | null>(null);

  async function ucitajSve() {
    faza = 'ucitava'; zapisi = []; ucitano = 0;
    let od = 0;
    for (;;) {
      const r = await api.get<{ zapisi: ZapisSaHashom[]; sidrenja?: Sidrenje[]; ukupno: number }>(`/log/lanac?od_id=${od}`);
      if (r.sidrenja) sidrenja = r.sidrenja;
      ukupno = r.ukupno;
      zapisi.push(...r.zapisi);
      ucitano = zapisi.length;
      if (r.zapisi.length < 2500) break;
      od = r.zapisi[r.zapisi.length - 1].id;
    }
  }

  async function proveri(menjano = false) {
    faza = 'proverava'; provereno = 0;
    let prethodni = POCETNI_HASH;
    let rezultat: Ishod = { ispravan: true, provereno: 0, sidrenja: [], menjano };
    // Provera u delovima da bi se prikazao napredak.
    for (let i = 0; i < zapisi.length; i += 500) {
      const deo = zapisi.slice(i, i + 500);
      const r = await proveriLanac(deo, prethodni);
      if (!r.ispravan) {
        rezultat = { ...rezultat, ispravan: false, provereno: i + r.provereno, prekid: zapisi.find((z) => z.id === r.prekidKodId), razlog: r.razlog };
        break;
      }
      prethodni = r.poslednjiHash;
      provereno = i + deo.length;
      rezultat.provereno = provereno;
    }
    const poId = new Map(zapisi.map((z) => [z.id, z]));
    rezultat.sidrenja = sidrenja.map((s) => {
      const z = poId.get(s.log_id);
      return { s, ok: z ? z.hash === s.log_hash && (rezultat.ispravan || (rezultat.prekid?.id ?? Infinity) > s.log_id) : null };
    });
    ishod = rezultat;
    faza = 'gotovo';
  }

  async function pokreni() {
    greska = ''; ishod = null; izmenjen = null;
    try { await ucitajSve(); await proveri(); } catch (g: any) { greska = g.message; faza = 'ceka'; }
  }

  /** Demo: menja jedan zapis SAMO u kopiji u ovom pregledaču, da se vidi kako provera otkriva izmenu. */
  async function izmeniKopiju() {
    const i = Math.floor(zapisi.length * (0.3 + Math.random() * 0.4));
    const z = zapisi[i];
    izmenjen = { id: z.id, staro: z.podaci };
    zapisi[i] = { ...z, podaci: JSON.stringify({ ...JSON.parse(z.podaci || '{}'), izmenjeno: 'naknadno' }) };
    await proveri(true);
  }
  async function vratiKopiju() {
    if (!izmenjen) return;
    const i = zapisi.findIndex((z) => z.id === izmenjen!.id);
    zapisi[i] = { ...zapisi[i], podaci: izmenjen.staro };
    izmenjen = null;
    await proveri();
  }
  const procenat = $derived(faza === 'ucitava' ? (ukupno ? ucitano / ukupno : 0) : zapisi.length ? provereno / zapisi.length : 0);
</script>

<div class="strana uska">
  <h1 class="red"><Ikona ime="integritet" velicina={28} /> {t('Интегритет лога')}</h1>
  <p>{t('Сваки запис у логу носи отисак (SHA-256) који зависи од претходног записа. Ако би неко накнадно изменио или обрисао запис, ланац би се прекинуо на том месту. Провера се ради у вашем прегледачу, над сировим записима са сервера.')}</p>
  <p class="sitno">{t('Свакодневно се последњи отисак „сидри“ ван система (временски печат), па ни измена целог ланца не би прошла непримећено.')} <span class="oznaka zuta">PROTOTIP: {t('сидрење је симулирано')}</span></p>

  <div class="red">
    <button class="glavno" onclick={pokreni} disabled={faza === 'ucitava' || faza === 'proverava'}><Ikona ime="integritet" /> {faza === 'gotovo' ? t('Провери поново') : t('Провери цео ланац')}</button>
    {#if faza === 'gotovo' && !izmenjen}
      <button onclick={izmeniKopiju}><Ikona ime="olovka" /> {t('Демо: измени један запис у копији')}</button>
    {/if}
    {#if izmenjen}<button onclick={vratiKopiju}><Ikona ime="nazad" /> {t('Врати измену')}</button>{/if}
  </div>

  {#if greska}<p class="traka crvena">{greska}</p>{/if}

  {#if faza === 'ucitava' || faza === 'proverava'}
    <div class="napredak" role="progressbar" aria-valuenow={Math.round(procenat * 100)} aria-valuemin="0" aria-valuemax="100">
      <span style:width="{procenat * 100}%"></span>
    </div>
    <p class="sitno">{faza === 'ucitava' ? `${t('Учитавам записе')}: ${ucitano} / ${ukupno}` : `${t('Проверавам')}: ${provereno} / ${zapisi.length}`}</p>
  {/if}

  {#if ishod}
    {#if ishod.ispravan}
      <section class="kartica ishod dobar">
        <h2 class="red"><Ikona ime="stit_provera" velicina={26} /> {t('Ланац је неоштећен.')}</h2>
        <p>{t('Проверено')} {ishod.provereno.toLocaleString('sr-RS')} {t('записа, од првог до последњег. Ниједан запис није измењен ни обрисан.')}</p>
      </section>
    {:else}
      <section class="kartica ishod los">
        <h2 class="red"><Ikona ime="upozorenje" velicina={26} /> {t('Ланац је прекинут код записа')} #{ishod.prekid?.id}.</h2>
        <p>{t(ishod.razlog === 'Sadržaj zapisa je izmenjen posle upisa.' ? 'Садржај записа је измењен после уписа.' : 'Претходни отисак не одговара претходном запису (запис је обрисан или убачен).')}</p>
        {#if ishod.prekid}
          <dl class="sitno">
            <dt>{t('Време')}</dt><dd>{datumVreme(ishod.prekid.vreme)}</dd>
            <dt>{t('Радња')}</dt><dd>{t(akcija(ishod.prekid.akcija))}{ishod.prekid.dokument_broj ? ` · ${ishod.prekid.dokument_broj}` : ''}</dd>
            <dt>{t('Сачуван отисак')}</dt><dd class="hash">{ishod.prekid.hash}</dd>
          </dl>
        {/if}
        <p class="sitno">{t('Записи пре прекида')} ({ishod.provereno.toLocaleString('sr-RS')}) {t('су исправни.')}</p>
        {#if ishod.menjano}<p class="traka plava"><Ikona ime="info" /> {t('Ово је демо: измењена је само копија у вашем прегледачу. Лог на серверу је нетакнут.')}</p>{/if}
      </section>
    {/if}

    {#if ishod.sidrenja.length}
      <h2 class="red"><Ikona ime="sidro" velicina={20} /> {t('Сидрења')}</h2>
      <table class="kartica">
        <thead><tr><th>{t('Датум')}</th><th>{t('До записа')}</th><th>{t('Отисак')}</th><th></th></tr></thead>
        <tbody>
          {#each ishod.sidrenja.slice().reverse().slice(0, 14) as { s, ok } (s.id)}
            <tr>
              <td>{datum(s.datum)}</td>
              <td>#{s.log_id}</td>
              <td class="hash sitno">{s.log_hash.slice(0, 16)}…</td>
              <td>{#if ok === true}<span class="oznaka zelena"><Ikona ime="kvacica" velicina={11} /> {t('поклапа се')}</span>{:else if ok === false}<span class="oznaka crvena">{t('не поклапа се')}</span>{:else}<span class="oznaka">{t('запис није учитан')}</span>{/if}</td>
            </tr>
          {/each}
        </tbody>
      </table>
      {#if ishod.sidrenja.length > 14}<p class="sitno">{t('Приказано последњих 14 од')} {ishod.sidrenja.length}.</p>{/if}
    {/if}
  {/if}
</div>

<style>
  .napredak { height: 8px; background: var(--povrsina-2); border-radius: 4px; overflow: hidden; margin: 1rem 0 0.3rem; }
  .napredak span { display: block; height: 100%; background: var(--akcent); transition: width 0.2s; }
  .ishod { margin-top: 1rem; border-width: 2px; }
  .ishod h2 { margin-top: 0; }
  .dobar { border-color: #bcd8c7; background: var(--zelena-svetla); }
  .dobar h2 { color: var(--zelena); }
  .los { border-color: #e7beb9; background: var(--crvena-svetla); }
  .los h2 { color: var(--crvena); }
  dl { display: grid; grid-template-columns: auto 1fr; gap: 0.25rem 1rem; }
  dd { margin: 0; }
  .hash { font-family: ui-monospace, monospace; word-break: break-all; }
  table { width: 100%; border-collapse: collapse; padding: 0.4rem 0.8rem; }
  th { text-align: left; font-size: 0.78rem; font-weight: 500; color: var(--tekst-2); padding: 0.4rem; }
  td { padding: 0.4rem; border-top: 1px solid var(--linija); }
</style>
