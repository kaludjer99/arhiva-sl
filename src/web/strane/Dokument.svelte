<script lang="ts">
  import Ikona from '../komponente/Ikona.svelte';
  import { t } from '../lib/pismo.svelte';
  import { api } from '../lib/api';
  import { sesija } from '../lib/sesija.svelte';
  import { datum, datumVreme, danasIso, TIP, STATUS_ODLUKE, mnozina } from '../lib/format';
  import Slicica from '../komponente/Slicica.svelte';
  import Verodostojan from '../komponente/Verodostojan.svelte';
  import Neslaganja from '../komponente/Neslaganja.svelte';
  import UnetoRucno from '../komponente/UnetoRucno.svelte';
  import { otvoriDokument, pregledStanje } from '../lib/pregled.svelte';

  let { id }: { id: string } = $props();
  let p = $state<any>(null);
  let greska = $state('');
  let noviRok = $state<Record<number, string>>({});
  let porukaRoka = $state('');

  function ucitaj() {
    api.get<any>(`/dokumenti/${id}`).then((r) => (p = r)).catch((g) => (greska = g.message));
  }
  ucitaj();

  // Posle zatvaranja pregleda osveži broj i spisak onih koji su videli.
  let zatvaranja = pregledStanje.zatvaranja;
  $effect(() => {
    if (pregledStanje.zatvaranja !== zatvaranja) { zatvaranja = pregledStanje.zatvaranja; ucitaj(); if (videlo) ucitajVidelo(); }
  });

  let videlo = $state<any>(null);
  let prikaziVidelo = $state(false);
  function ucitajVidelo() { api.get<any>(`/dokumenti/${id}/videlo`).then((r) => (videlo = r)); }
  function prebaciVidelo() { prikaziVidelo = !prikaziVidelo; if (prikaziVidelo && !videlo) ucitajVidelo(); }

  const d = $derived(p?.dokument);
  const ja = $derived(sesija.ja?.korisnik.id);

  let povlacim = $state(false);
  let razlogPovlacenja = $state('');
  let greskaPovlacenja = $state('');
  let saljemPovlacenje = $state(false);
  async function povuci(e: SubmitEvent) {
    e.preventDefault();
    if (!confirm(t('Повући документ? Повлачење не може да се поништи.'))) return;
    greskaPovlacenja = ''; saljemPovlacenje = true;
    try {
      p.dokument = (await api.post<any>(`/dokumenti/${id}/povuci`, { razlog: razlogPovlacenja })).dokument;
      povlacim = false; razlogPovlacenja = '';
    } catch (g: any) { greskaPovlacenja = g.message; } finally { saljemPovlacenje = false; }
  }

  async function promeniRok(deoId: number) {
    porukaRoka = '';
    try {
      const r = await api.put<any>(`/dokumenti/${id}/rok`, { deo_id: deoId, novi_rok: noviRok[deoId] });
      p.dokument = r.dokument;
      porukaRoka = t('Рок је промењен. Промена је уписана у лог, а особе које су отварале документ су обавештене.');
      ucitaj();
    } catch (g: any) { porukaRoka = g.message; }
  }
</script>

<div class="strana">
  {#if greska}<p class="traka crvena">{greska}</p>{/if}
  {#if p}
    <p class="sitno">
      <a href="/telo/{d.telo.id}">{d.telo.naziv}</a>
      {#if p.sednica} · <a href="/sednica/{p.sednica.id}">{p.sednica.redni_broj}. {t('седница')} {p.sednica.godina}.</a>{/if}
    </p>
    <div class="glava">
      <Slicica id={d.id} sirina={120} />
      <div class="opis">
        <div class="red">
          <span class="oznaka">{t(TIP[d.tip])}</span>
          <span class="broj">{d.broj ?? t('број се додељује при објави')}</span>
          {#if d.status_odluke}<span class="oznaka" class:zelena={d.status_odluke === 'vazeca'} class:zuta={d.status_odluke === 'izmenjena'} class:crvena={d.status_odluke === 'van_snage'}>{t(STATUS_ODLUKE[d.status_odluke])}</span>{/if}
          {#if d.verzija.ukupno > 1}<span class="oznaka zuta"><Ikona ime="verzije" velicina={12} /> {t('верзија')} {d.verzija.broj} {t('од')} {d.verzija.ukupno}</span>{/if}
          {#if d.zahteva_potvrdu_citanja}<span class="oznaka plava"><Ikona ime="citanje" velicina={12} /> {t('Захтева потврду читања')}</span>{/if}
        </div>
        <h1>{d.naslov}</h1>
        {#if d.opis}<p>{d.opis}</p>{/if}
        {#if d.status === 'objavljena'}<Verodostojan okaceno={d.okaceno} potvrdio={d.potvrdio?.ime} />{/if}
        <div class="red akcije">
          <button class="glavno" onclick={() => otvoriDokument(d.id)}><Ikona ime="oko" velicina={14} /> {t('Отвори преглед')}</button>
          {#if d.ima_izvorni && d.ja_sam_kacilac}<a class="dugme" href="/api/dokumenti/{d.id}/izvorni" download><Ikona ime="preuzmi" velicina={14} /> {t('Изворни фајл')}</a>{/if}
          {#if d.povucen}<span class="sitno red"><Ikona ime="oko" velicina={14} /> {t('Повучено: само преглед, без преузимања.')}</span>{:else if d.dozvoli_preuzimanje}<span class="sitno red"><Ikona ime="preuzmi" velicina={14} /> {t('Преузимање је дозвољено (са жигом).')}</span>{:else}<span class="sitno red"><Ikona ime="oko" velicina={14} /> {t('Само преглед, без преузимања.')}</span>{/if}
          <span class="razmak"></span>
          <a class="dugme tiho-dugme" href="/log?dokument={d.id}"><Ikona ime="log" velicina={14} /> {t('Историја')}</a>
          {#if d.ja_sam_kacilac && d.status === 'objavljena' && !d.povucen}<button class="tiho" onclick={() => (povlacim = !povlacim)} aria-expanded={povlacim}><Ikona ime="povuceno" velicina={14} /> {t('Повуци документ')}</button>{/if}
          <button class="tiho" onclick={prebaciVidelo} aria-expanded={prikaziVidelo}><Ikona ime="ljudi" velicina={14} /> {t('Видело')} {t(mnozina(p.videlo, 'особа', 'особе', 'особа'))}</button>
        </div>
      </div>
    </div>

    {#if povlacim && !d.povucen}
      <form class="kartica povlacenje" onsubmit={povuci}>
        <h2>{t('Повлачење документа')}</h2>
        <p>{t('Документ остаје у архиви са ознаком да је повучен, а преузимање се гаси. Чланови тела, пратиоци и сви који су га отварали добијају обавештење.')}</p>
        {#if d.tip === 'odluka'}<p class="traka zuta">{t('Повлачење не ставља одлуку ван снаге: њен статус се не мења. За то је потребна нова одлука.')}</p>{/if}
        <label for="razlog-p">{t('Разлог (виде га сви корисници уз документ)')}</label>
        <textarea id="razlog-p" rows="3" minlength="10" maxlength="500" required bind:value={razlogPovlacenja} {@attach (el) => el.focus()}></textarea>
        {#if d.cenzura && d.cenzura.otkriveno !== 'potpuno'}<p class="sitno">{t('Документ има цензурисане делове: немојте их помињати у разлогу.')}</p>{/if}
        {#if greskaPovlacenja}<p class="traka crvena" role="alert">{greskaPovlacenja}</p>{/if}
        <div class="red">
          <button class="glavno" disabled={saljemPovlacenje || razlogPovlacenja.trim().length < 10}><Ikona ime="povuceno" velicina={14} /> {t('Повуци документ')}</button>
          <button type="button" class="tiho" onclick={() => (povlacim = false)}>{t('Одустани')}</button>
        </div>
      </form>
    {/if}

    {#if pregledStanje.greska}<p class="traka crvena">{pregledStanje.greska}</p>{/if}

    {#if prikaziVidelo}
      <section class="kartica videlo">
        <h2 class="red"><Ikona ime="ljudi" velicina={20} /> {t('Ко је видео документ')}</h2>
        {#if !videlo}<p class="sitno">{t('Учитавање…')}</p>{:else}
          {#if videlo.zahteva_potvrdu}<p class="sitno">{t('Документ захтева потврду читања.')} ✓ {t('прочитао/ла')} · ◐ {t('погледао/ла')}</p>{/if}
          <table>
            <thead><tr><th>{t('Име')}</th><th>{t('Тело')}</th><th>{t('Прво отварање')}</th><th>{t('Последње')}</th>{#if videlo.zahteva_potvrdu}<th>{t('Читање')} (v{videlo.verzija})</th>{/if}</tr></thead>
            <tbody>
              {#each videlo.lista as o}
                <tr>
                  <td>{o.ime}</td>
                  <td class="sitno">{o.telo ?? '·'}</td>
                  <td>{datumVreme(o.prvo)}</td>
                  <td>{datumVreme(o.poslednje)}{#if o.otvaranja > 1} <span class="sitno">({o.otvaranja}×)</span>{/if}</td>
                  {#if videlo.zahteva_potvrdu}
                    <td>
                      {#if o.status === 'procitao'}<span class="oznaka zelena">✓ {t('прочитао/ла')}</span>
                      {:else if o.status === 'pogledao'}<span class="oznaka zuta">◐ {t('погледао/ла')}</span>
                      {:else if o.prethodna}<span class="oznaka">{t('потврдио/ла претходну верзију')} (v{o.prethodna})</span>
                      {:else}<span class="sitno">{t('није се изјаснио/ла')}</span>{/if}
                    </td>
                  {/if}
                </tr>
              {/each}
            </tbody>
          </table>
        {/if}
      </section>
    {/if}

    {#if d.povucen}
      <p class="traka crvena"><Ikona ime="povuceno" velicina={14} /> <strong>{t('Повучено')} {datum(d.povucen_vreme)}</strong> {d.povucen_razlog}</p>
    {/if}

    {#if d.cenzura}
      {@const cz = d.cenzura}
      <section class="kartica cenzura">
        {#if cz.otkriveno === 'potpuno'}
          <p><strong><Ikona ime="kvacica" velicina={14} /> {t('Цензура је истекла')} {datum(cz.isteklo)}</strong> {t('Документ је сада видљив у целости.')}</p>
        {:else if cz.vidim === 'original_kacilac'}
          <p><strong><Ikona ime="katanac" velicina={14} /> {t('Видите оригинал јер сте ви окачили документ.')}</strong> {t('Остали чланови виде цензурисану верзију до')} {datum(cz.cenzurisanoDo)}</p>
        {:else}
          <p><strong><Ikona ime="katanac" velicina={14} /> {t('Делови документа су цензурисани до')} {datum(cz.cenzurisanoDo)}</strong>
            {#if cz.otkriveno === 'delimicno'}{t('Део је већ откривен.')}{/if}
            {#if cz.sledeciRok && cz.sledeciRok !== cz.cenzurisanoDo}{t('Следеће откривање')}: {datum(cz.sledeciRok)}{/if}
            {t('Цензурисане делове види само особа која је окачила документ.')}</p>
        {/if}
        {#if cz.brojPromenaRoka > 0}
          <p class="sitno">{t('Рок је мењан')} {cz.brojPromenaRoka} {t(cz.brojPromenaRoka === 1 ? 'пут' : 'пута')}{#if cz.produzen}{' '}({t('продужен')} {cz.produzen}×{#if cz.skracen}, {t('скраћен')} {cz.skracen}×{/if}){:else if cz.skracen}{' '}({t('скраћен')} {cz.skracen}×){/if}, {t('последњи пут')} {datum(cz.poslednjaPromenaRoka)}</p>
        {/if}
        {#if cz.delovi}
          <table>
            <thead><tr><th>{t('Цензурисани део')}</th><th>{t('Рок')}</th><th>{t('Промене')}</th><th>{t('Нови рок')}</th></tr></thead>
            <tbody>
              {#each cz.delovi as deo (deo.id)}
                <tr>
                  <td>{deo.oznaka}</td>
                  <td>{datum(deo.rok)}</td>
                  <td>{deo.broj_promena}</td>
                  <td>
                    {#if deo.rok > new Date().toISOString()}
                      <div class="red">
                        <input type="date" min={danasIso()} bind:value={noviRok[deo.id]} />
                        <button disabled={!noviRok[deo.id]} onclick={() => promeniRok(deo.id)}><Ikona ime="kalendar" velicina={14} /> {t('Промени')}</button>
                      </div>
                    {:else}<span class="sitno">{t('откривено')}</span>{/if}
                  </td>
                </tr>
              {/each}
            </tbody>
          </table>
          <p class="sitno">{t('Рок можете да скратите или продужите. Свака промена се уписује у лог и види се на документу. Откривени део се не може поново сакрити.')}</p>
          {#if porukaRoka}<p class="traka plava">{porukaRoka}</p>{/if}
        {/if}
      </section>
    {/if}

    <dl class="podaci kartica">
      <div><dt><Ikona ime="dokument" velicina={13} /> {t('Окачио/ла')}</dt><dd>{d.okacio?.ime}, {datumVreme(d.okaceno)}</dd></div>
      {#if d.potvrdio}<div><dt><Ikona ime="stit_provera" velicina={13} /> {t('Потврдио/ла')}</dt><dd>{d.potvrdio.ime}, {datumVreme(d.potvrdjeno)}</dd></div>{/if}
      <div><dt><Ikona ime="sifra" velicina={13} /> {t('Број страна')}</dt><dd>{d.verzija.broj_strana}</dd></div>
      <div class="ceo"><UnetoRucno /></div>
    </dl>

    {#if p.veze.menja.length || p.veze.van_snage.length || p.veze.izmenjena_odlukom.length || p.veze.van_snage_odlukom.length}
      <h2 class="red"><Ikona ime="integritet" velicina={20} /> {t('Везе са другим одлукама')}</h2>
      <ul class="veze">
        {#each p.veze.menja as v}<li>{t('Мења')} <a href="/dokument/{v.id}">{v.broj}</a> {v.naslov}</li>{/each}
        {#each p.veze.van_snage as v}<li>{t('Ставља ван снаге')} <a href="/dokument/{v.id}">{v.broj}</a> {v.naslov}</li>{/each}
        {#each p.veze.izmenjena_odlukom as v}<li class="upozorenje">{t('Измењена одлуком')} <a href="/dokument/{v.id}">{v.broj}</a> {v.naslov}</li>{/each}
        {#each p.veze.van_snage_odlukom as v}<li class="upozorenje">{t('Стављена ван снаге одлуком')} <a href="/dokument/{v.id}">{v.broj}</a> {v.naslov}</li>{/each}
      </ul>
    {/if}

    {#if p.verzije.length > 1}
      <h2 class="red"><Ikona ime="verzije" velicina={20} /> {t('Верзије')}</h2>
      <table>
        <thead><tr><th>{t('Верзија')}</th><th>{t('Окачено')}</th><th>{t('Окачио/ла')}</th><th>{t('Разлог измене')}</th></tr></thead>
        <tbody>
          {#each [...p.verzije].reverse() as v (v.broj)}
            <tr class:stara={v.zamenjena_verzijom}>
              <td>v{v.broj} {#if !v.zamenjena_verzijom}<span class="oznaka zelena">{t('тренутна')}</span>{:else}<span class="sitno">{t('замењена верзијом')} v{v.zamenjena_verzijom}</span>{/if}</td>
              <td>{datumVreme(v.okaceno)}</td>
              <td>{v.okacio}</td>
              <td>{v.razlog ?? '·'}</td>
            </tr>
          {/each}
        </tbody>
      </table>
    {/if}

    {#if d.status === 'objavljena'}
      <Neslaganja objekat="dokument" objekatId={d.id} lista={p.neslaganja} mogu_resiti={ja === d.okacio?.id || ja === d.potvrdio?.id} onpromena={ucitaj} />
    {/if}

    <details class="tehnicki">
      <summary><Ikona ime="info" velicina={14} /> {t('Технички детаљи')}</summary>
      <dl>
        <dt>SHA-256 {t('оригинала')}</dt><dd class="hash">{p.tehnicki.sha256_original}</dd>
        {#if p.tehnicki.sha256_prethodna}<dt>SHA-256 {t('претходне верзије')}</dt><dd class="hash">{p.tehnicki.sha256_prethodna}</dd>{/if}
        <dt>{t('Отисак објављен')}</dt><dd>{datumVreme(p.tehnicki.objavljen_otisak)}</dd>
        {#if d.cenzura}<dt>{t('Откривена верзија одговара отиску оригинала')}</dt><dd>{p.tehnicki.otkriveni_odgovara ? t('да') : t('биће проверљиво када цензура истекне')}</dd>{/if}
      </dl>
      <p class="sitno">{t('Отисак оригинала је објављен при качењу, па се касније може доказати да откривени документ није мењан.')}</p>
    </details>
  {/if}
</div>

<style>
  .tiho-dugme { border-color: transparent; background: transparent; }
  .tiho-dugme:hover { background: var(--povrsina-2); }
  h2 { margin-top: 2rem; }
  .glava { display: flex; gap: 1.4rem; align-items: flex-start; margin: 0.6rem 0 1.2rem; }
  .opis { flex: 1; min-width: 0; }
  .opis h1 { margin: 0.4rem 0; }
  .opis p { margin: 0.3rem 0; }
  .broj { font-family: var(--serif); color: var(--osnova-2); }
  .akcije { margin-top: 0.9rem; }
  .povlacenje { margin-bottom: 1rem; }
  .povlacenje h2 { margin-top: 0; }
  .povlacenje textarea { width: 100%; }
  .povlacenje .red { margin-top: 0.8rem; }
  .videlo { margin-bottom: 1rem; }
  .videlo h2 { margin-top: 0; }
  .cenzura { border-color: #e2d2ad; background: var(--akcent-svetao); margin-bottom: 1rem; }
  .cenzura p { margin: 0 0 0.5rem; }
  .cenzura table { margin: 0.6rem 0; background: var(--povrsina); }
  .podaci { display: grid; grid-template-columns: repeat(auto-fill, minmax(min(220px, 100%), 1fr)); gap: 0.9rem 1.5rem; margin: 0; }
  .podaci dt { font-size: 0.8rem; color: var(--tekst-2); }
  .podaci dd { margin: 0; }
  .podaci .ceo { grid-column: 1 / -1; }
  .veze { padding-left: 1.1rem; }
  .veze li { margin-bottom: 0.3rem; }
  .veze .upozorenje { color: var(--crvena); }
  tr.stara td { color: var(--tekst-3); }
  .tehnicki { margin-top: 2rem; font-size: 0.9rem; }
  .tehnicki summary { cursor: pointer; font-weight: 500; }
  .tehnicki dt { color: var(--tekst-2); margin-top: 0.5rem; }
  .tehnicki dd { margin: 0; }
  .hash { font-family: ui-monospace, monospace; font-size: 0.8rem; word-break: break-all; }
  @media (max-width: 640px) { .glava { flex-direction: column; } }
</style>
