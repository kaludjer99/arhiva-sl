<script lang="ts">
  import { t } from '../../lib/pismo.svelte';
  import { api } from '../../lib/api';
  import { datumVreme, TIP } from '../../lib/format';
  import UlazProvere from '../../komponente/UlazProvere.svelte';
  import Ikona from '../../komponente/Ikona.svelte';

  let r = $state<any>(null);
  let greska = $state('');
  let radim = $state(false);
  let potvrdjeno = $state(false);

  async function utvrdi(u: { kod: string | null; sha256: string | null }) {
    radim = true; greska = ''; r = null;
    try { r = await api.post('/admin/izvor', { kod: u.kod, sha256: u.sha256 }); }
    catch (g: any) { greska = g.message; }
    finally { radim = false; }
  }
</script>

<div class="strana uska">
  <h1 class="red"><Ikona ime="izvor" velicina={28} /> {t('Утврђивање извора цурења')}</h1>
  <p>{t('Из ID-ја прегледа (са жига, из QR кода или метаподатака PDF-а) или из отиска преузетог примерка утврђује се коме је примерак издат и када.')}</p>
  <p class="traka zuta"><Ikona ime="upozorenje" /> {t('Свако утврђивање се уписује у лог и о њему се обавештавају остали администратори.')}</p>

  <label class="red potvrda"><input type="checkbox" bind:checked={potvrdjeno} /> {t('Разумем да ће ово утврђивање видети остали администратори.')}</label>

  {#if potvrdjeno}
    <UlazProvere {radim} dugme="Утврди извор" onproveri={utvrdi} />
  {/if}

  {#if greska}<p class="traka crvena">{greska}</p>{/if}
  {#if r}
    {#if !r.pronadjen}
      <p class="traka crvena"><Ikona ime="povuceno" /> {t('Ниједан примерак у архиви не одговара овом ID-ју или фајлу. Утврђивање је ипак уписано у лог.')}</p>
    {:else}
      <section class="kartica rezultat">
        <h2 class="red"><Ikona ime="korisnik" velicina={22} /> {r.korisnik.ime}</h2>
        <dl>
          <dt>{t('Документ')}</dt><dd>{t(TIP[r.dokument.tip] ?? r.dokument.tip)} {r.dokument.broj}, {t('верзија')} {r.dokument.verzija} · {r.dokument.telo}</dd>
          <dt>{t('ID прегледа')}</dt><dd class="kod">{r.primerak.kod}</dd>
          <dt>{t('Отворено')}</dt><dd>{datumVreme(r.primerak.vreme)}</dd>
          <dt>{t('Стање')}</dt><dd>{r.primerak.stanje === 'original' ? t('оригинал') : t('цензурисана верзија')}</dd>
          <dt>{t('Преузет')}</dt><dd>{r.primerak.preuzet ? t('да, примерак је преузет као PDF') : t('не, само прегледан у архиви')}</dd>
          <dt>{t('Уређај')}</dt><dd>{r.primerak.uredjaj ?? '·'} · {r.primerak.zemlja ?? '·'} · {r.primerak.ip ?? '·'}</dd>
          <dt>{t('Пронађено по')}</dt><dd>{r.nacin === 'kod' ? t('ID-ју прегледа') : t('отиску (SHA-256) преузетог примерка')}</dd>
        </dl>
        <p class="sitno">{t('Наслов и садржај документа администратор не види.')}</p>
        <p><a href="/log?osoba={r.korisnik.id}">{t('Лог ове особе')} <Ikona ime="strelica" velicina={13} /></a></p>
      </section>
    {/if}
  {/if}
</div>

<style>
  .potvrda { margin: 0.5rem 0 1rem; cursor: pointer; }
  .rezultat { margin-top: 1rem; border-color: var(--akcent); }
  .rezultat h2 { margin-top: 0; }
  dl { display: grid; grid-template-columns: auto 1fr; gap: 0.35rem 1.2rem; }
  dt { color: var(--tekst-2); font-size: 0.88rem; }
  dd { margin: 0; }
  .kod { font-family: ui-monospace, monospace; }
</style>
