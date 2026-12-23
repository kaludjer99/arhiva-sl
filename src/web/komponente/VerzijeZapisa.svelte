<script lang="ts">
  import { t } from '../lib/pismo.svelte';
  import { datumVreme, VRSTA_TACKE, GLAS } from '../lib/format';
  import type { Izmena } from '../../core/ispravka';
  import Ikona from './Ikona.svelte';

  let { verzije }: { verzije: { broj: number; razlog: string | null; vreme: string; korisnik: string; izmene: Izmena[] }[] } = $props();

  const POLJE: Record<string, string> = {
    datum: 'Датум и време', mesto: 'Место', prisutno_pocetak: 'Присутно на почетку', predsedavajuci: 'Председавајући/а', zapisnicar: 'Записничар/ка',
    naziv: 'Назив', opis: 'Опис', vrsta: 'Врста', predmet: 'Предмет', prisutno: 'Присутно', za: 'За', protiv: 'Против', uzdrzani: 'Уздржано', ishod: 'Исход', glas: 'Глас',
  };
  const ISHOD: Record<string, string> = { usvojeno: 'усвојено', odbijeno: 'одбијено' };
  function vrednost(polje: string, v: string | number): string {
    if (v === '') return t('(празно)');
    if (polje === 'datum') return datumVreme(String(v));
    const m = polje === 'glas' ? GLAS : polje === 'ishod' ? ISHOD : polje === 'vrsta' ? VRSTA_TACKE : null;
    return m ? t(m[v] ?? String(v)) : String(v);
  }
  const gde = (i: Izmena) => [i.tacka ? `${t('тачка')} ${i.tacka}` : '', i.glasanje ? `${t('гласање')} ${i.glasanje}` : '', i.osoba ?? ''].filter(Boolean).join(', ');
</script>

<h2 class="red"><Ikona ime="verzije" velicina={20} /> {t('Верзије записа')}</h2>
{#each verzije as v (v.broj)}
  <section class="kartica">
    <div class="red">
      <strong>v{v.broj}</strong>
      {#if v.broj === verzije[0].broj}<span class="oznaka zelena">{t('тренутна')}</span>{/if}
      <span class="sitno">{v.korisnik}, {datumVreme(v.vreme)}</span>
    </div>
    {#if v.razlog}<p>{t('Разлог')}: {v.razlog}</p>{:else}<p class="sitno">{t('Првобитни унос, потврђен при објави.')}</p>{/if}
    {#if v.izmene.length}
      <ul>
        {#each v.izmene as i}
          <li><strong>{t(POLJE[i.polje] ?? i.polje)}</strong>{#if gde(i)}{' '}<span class="sitno">({gde(i)})</span>{/if}: <del>{vrednost(i.polje, i.staro)}</del> → <ins>{vrednost(i.polje, i.novo)}</ins></li>
        {/each}
      </ul>
    {/if}
  </section>
{/each}

<style>
  h2 { margin-top: 2rem; }
  section { margin-bottom: 0.7rem; }
  p { margin: 0.4rem 0; }
  ul { margin: 0.4rem 0 0; padding-left: 1.1rem; }
  li { margin-bottom: 0.25rem; overflow-wrap: anywhere; }
  del { color: var(--crvena); }
  ins { color: var(--zelena); text-decoration: none; font-weight: 500; }
</style>
