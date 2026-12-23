<script lang="ts">
  import Ikona from '../komponente/Ikona.svelte';
  import { t } from '../lib/pismo.svelte';
  import { api } from '../lib/api';
  import { datum, datumVreme, TIP, STATUS_ODLUKE, VRSTA_TACKE, GLAS } from '../lib/format';
  import UnetoRucno from '../komponente/UnetoRucno.svelte';
  import Slicica from '../komponente/Slicica.svelte';
  import Verodostojan from '../komponente/Verodostojan.svelte';
  import Neslaganja from '../komponente/Neslaganja.svelte';
  import IspravkaZapisa from '../komponente/IspravkaZapisa.svelte';
  import VerzijeZapisa from '../komponente/VerzijeZapisa.svelte';
  import { sesija } from '../lib/sesija.svelte';
  import PotvrdaObjave from '../komponente/PotvrdaObjave.svelte';

  let { id }: { id: string } = $props();
  let p = $state<any>(null);
  let greska = $state('');
  let ispravljam = $state(false);

  function ucitaj() {
    api.get<any>(`/sednice/${id}`).then((r) => (p = r)).catch((g) => (greska = g.message));
  }
  ucitaj();

  const s = $derived(p?.sednica);
  const ja = $derived(sesija.ja?.korisnik.id);
  const procenat = (n: number, uk: number) => (uk ? Math.round((n / uk) * 100) : 0);
</script>

<div class="strana">
  {#if greska}<p class="traka crvena">{greska}</p>{/if}
  {#if p}
    <p class="sitno"><a href="/telo/{s.telo.id}">{s.telo.naziv}</a></p>
    <h1>{s.telo.naziv}, {s.redni_broj}. {t('седница у')} {s.godina}.</h1>

    {#if s.status === 'nacrt'}
      <p class="traka zuta"><Ikona ime="olovka" velicina={14} /> {t('Нацрт. Види га само особа која га је окачила.')}</p>
    {:else if s.status === 'ceka_potvrdu' || s.status === 'vracena'}
      <PotvrdaObjave sednica={s} potvrda={p.potvrda} onpromena={ucitaj} />
    {:else}
      <Verodostojan okaceno={s.okaceno} potvrdio={s.potvrdio?.ime} />
    {/if}

    {#if p.verzije.length > 1}
      {@const v = p.verzije[0]}
      <p class="traka zuta"><Ikona ime="olovka" velicina={14} /> <strong>{t('Запис је исправљен')} {datum(v.vreme)} (v{v.broj}).</strong> {t('Исправио/ла')}: {v.korisnik}. {t('Други члан је потврдио првобитни унос, не и исправку.')} <button class="veza" onclick={() => document.getElementById('verzije')?.scrollIntoView({ behavior: 'smooth' })}>{t('Шта је промењено')}</button></p>
    {/if}
    {#if ispravljam && p.ispravka.moze}
      <IspravkaZapisa sednicaId={s.id} zapis={p.ispravka.zapis} verzija={p.ispravka.verzija} prijave={p.neslaganja.filter((n: any) => n.status === 'otvorena')}
        onsacuvano={() => { ispravljam = false; ucitaj(); window.scrollTo(0, 0); }} onodustani={() => (ispravljam = false)} />
    {/if}

    <dl class="podaci kartica">
      <div><dt><Ikona ime="kalendar" velicina={13} /> {t('Датум и време')}</dt><dd>{datumVreme(s.datum)}</dd></div>
      <div><dt><Ikona ime="mesto" velicina={13} /> {t('Место')}</dt><dd>{s.mesto}</dd></div>
      <div><dt><Ikona ime="ljudi" velicina={13} /> {t('Присутно на почетку')}</dt><dd>{s.prisutno_pocetak}</dd></div>
      <div><dt><Ikona ime="korisnik" velicina={13} /> {t('Председавајући/а')}</dt><dd>{s.predsedavajuci}</dd></div>
      <div><dt><Ikona ime="olovka" velicina={13} /> {t('Записничар/ка')}</dt><dd>{s.zapisnicar}</dd></div>
      <div><dt><Ikona ime="dokument" velicina={13} /> {t('Окачио/ла')}</dt><dd>{s.okacio.ime}, {datum(s.okaceno)}</dd></div>
      {#if s.potvrdio}<div><dt><Ikona ime="stit_provera" velicina={13} /> {t('Потврдио/ла')}</dt><dd>{s.potvrdio.ime}, {datum(s.potvrdjeno)}</dd></div>{/if}
      <div class="ceo red"><UnetoRucno />{#if p.ispravka.moze && !ispravljam}<span class="razmak"></span><button class="tiho" onclick={() => { ispravljam = true; window.scrollTo(0, 0); }}><Ikona ime="olovka" velicina={14} /> {t('Исправи запис')}</button>{/if}</div>
    </dl>

    <h2 class="red"><Ikona ime="dokument" velicina={20} /> {t('Документи')}</h2>
    <div class="dokumenti">
      {#each p.dokumenti as d (d.id)}
        <a class="dok kartica" href="/dokument/{d.id}">
          <Slicica id={d.id} sirina={64} />
          <div>
            <div class="red"><span class="oznaka">{t(TIP[d.tip])}</span><span class="broj">{d.broj ?? t('број се додељује при објави')}</span></div>
            <div class="naslov-dok">{d.naslov}</div>
            <div class="red">
              {#if d.status_odluke && d.status_odluke !== 'vazeca'}<span class="oznaka" class:crvena={d.status_odluke === 'van_snage'}>{t(STATUS_ODLUKE[d.status_odluke])}</span>{/if}
              {#if d.cenzura && d.cenzura.otkriveno !== 'potpuno'}<span class="oznaka akcent"><Ikona ime="katanac" velicina={12} /> {t('Цензурисано до')} {datum(d.cenzura.cenzurisanoDo)}</span>{/if}
              {#if d.zahteva_potvrdu_citanja}<span class="oznaka plava"><Ikona ime="citanje" velicina={12} /> {t('Захтева потврду читања')}</span>{/if}
              {#if d.verzija.ukupno > 1}<span class="oznaka zuta">{t('верзија')} {d.verzija.broj}</span>{/if}
            </div>
          </div>
        </a>
      {/each}
    </div>

    <h2 class="red"><Ikona ime="log" velicina={20} /> {t('Дневни ред')}</h2>
    <ol class="tacke">
      {#each p.tacke as tk (tk.id)}
        <li class="tacka">
          <div class="red">
            <h3>{tk.redni_broj}. {tk.naziv}</h3>
            <span class="oznaka">{t(VRSTA_TACKE[tk.vrsta])}</span>
          </div>
          {#if tk.opis}<p>{tk.opis}</p>{/if}
          {#each tk.glasanja as g (g.id)}
            <div class="glasanje" class:odbijeno={g.ishod === 'odbijeno'}>
              <div class="red">
                <strong class="red"><Ikona ime="glasanje" velicina={16} /> {t('Гласање')}: {g.predmet}</strong>
                <span class="razmak"></span>
                {#if g.ishod === 'usvojeno'}<span class="oznaka zelena"><Ikona ime="kvacica" velicina={12} /> {t('Усвојено')}</span>{:else}<span class="oznaka crvena"><Ikona ime="povuceno" velicina={12} /> {t('Одбијено')}</span>{/if}
              </div>
              <div class="rezultat">
                <div class="traka-glasova" role="img" aria-label="{t('за')} {g.za}, {t('против')} {g.protiv}, {t('уздржано')} {g.uzdrzani}">
                  <span class="za" style:width="{procenat(g.za, g.prisutno)}%"></span>
                  <span class="protiv" style:width="{procenat(g.protiv, g.prisutno)}%"></span>
                  <span class="uzdrzani" style:width="{procenat(g.uzdrzani, g.prisutno)}%"></span>
                </div>
                <div class="brojevi">
                  <span><b>{g.za}</b> {t('за')}</span>
                  <span><b>{g.protiv}</b> {t('против')}</span>
                  <span><b>{g.uzdrzani}</b> {t('уздржано')}</span>
                  <span class="sitno">{t('присутно')} {g.prisutno}</span>
                </div>
              </div>
              {#if g.poimenicno}
                <details class="poimenicno" open>
                  <summary>{t('Поименично гласање')} <span class="sitno">({t('збир се рачуна из списка')})</span></summary>
                  <table>
                    <tbody>
                      {#each g.glasovi as gl}
                        <tr><td>{gl.ime} {#if gl.gost}<span class="oznaka">{t('није корисник система')}</span>{/if}</td><td class="glas glas-{gl.glas}">{t(GLAS[gl.glas])}</td></tr>
                      {/each}
                    </tbody>
                  </table>
                </details>
              {/if}
              <div class="red dno">
                <UnetoRucno />
                <span class="razmak"></span>
                {#if g.odluka}<a href="/dokument/{g.odluka.id}">{t('Одлука')} {g.odluka.broj ?? ''} <Ikona ime="strelica" velicina={13} /></a>{/if}
              </div>
            </div>
          {/each}
        </li>
      {/each}
    </ol>

    {#if p.verzije.length > 1}<div id="verzije"><VerzijeZapisa verzije={p.verzije} /></div>{/if}

    {#if s.status === 'objavljena'}
      <Neslaganja objekat="sednica" objekatId={s.id} lista={p.neslaganja} mogu_resiti={ja === s.okacio.id || ja === s.potvrdio?.id} onpromena={ucitaj} />
    {/if}
  {/if}
</div>

<style>
  h2 { margin-top: 2rem; }
  .veza { border: none; background: none; padding: 0; color: inherit; text-decoration: underline; }
  .podaci { display: grid; grid-template-columns: repeat(auto-fill, minmax(min(220px, 100%), 1fr)); gap: 0.9rem 1.5rem; margin: 1.2rem 0 0; }
  .podaci dt { font-size: 0.8rem; color: var(--tekst-2); }
  .podaci dd { margin: 0; }
  .podaci .ceo { grid-column: 1 / -1; }
  .dokumenti { display: grid; grid-template-columns: repeat(auto-fill, minmax(min(340px, 100%), 1fr)); gap: 0.7rem; }
  .dok { display: flex; gap: 0.9rem; text-decoration: none; color: var(--tekst); padding: 0.8rem; }
  .dok:hover { border-color: var(--akcent); }
  .dok .broj { font-family: var(--serif); color: var(--osnova-2); font-size: 0.88rem; }
  .naslov-dok { margin: 0.25rem 0; font-weight: 500; }
  .tacke { list-style: none; padding: 0; margin: 0; display: flex; flex-direction: column; gap: 0.7rem; }
  .tacka { border-left: 2px solid var(--linija-jaka); padding: 0.2rem 0 0.4rem 1.1rem; }
  .tacka h3 { margin: 0; }
  .tacka > p { margin: 0.4rem 0; color: var(--tekst); }
  .glasanje { background: var(--povrsina); border: 1px solid var(--linija); border-radius: var(--r); padding: 0.8rem 1rem; margin-top: 0.6rem; }
  .glasanje.odbijeno { border-color: #e7c9c5; }
  .rezultat { margin: 0.6rem 0; }
  .traka-glasova { display: flex; height: 8px; border-radius: 4px; overflow: hidden; background: var(--povrsina-2); }
  .traka-glasova .za { background: var(--zelena); }
  .traka-glasova .protiv { background: var(--crvena); }
  .traka-glasova .uzdrzani { background: #b9b3a6; }
  .brojevi { display: flex; gap: 1.2rem; margin-top: 0.4rem; font-size: 0.9rem; flex-wrap: wrap; }
  .poimenicno { margin: 0.5rem 0; }
  .poimenicno summary { cursor: pointer; font-size: 0.9rem; font-weight: 500; }
  .poimenicno table { max-width: 520px; margin-top: 0.4rem; }
  .glas-za { color: var(--zelena); }
  .glas-protiv { color: var(--crvena); }
  .glas-nije_glasao { color: var(--tekst-3); }
  .dno { margin-top: 0.3rem; font-size: 0.9rem; }
</style>
