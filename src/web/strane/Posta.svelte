<script lang="ts">
  import { t } from '../lib/pismo.svelte';
  import { api } from '../lib/api';
  import { sesija, jeAdmin } from '../lib/sesija.svelte';
  import { datumVreme } from '../lib/format';
  import { idi } from '../lib/ruter.svelte';
  import Ikona from '../komponente/Ikona.svelte';

  let adresa = $state('');
  let poruke = $state<any[] | null>(null);
  let izabrana = $state<any>(null);
  let saljem = $state(false);

  async function ucitaj() {
    const r = await api.get<{ adresa: string; poruke: any[] }>('/posta');
    adresa = r.adresa; poruke = r.poruke;
    if (!izabrana || !poruke.some((p) => p.id === izabrana.id)) izabrana = poruke[0] ?? null;
  }
  ucitaj();

  async function sazetak() {
    saljem = true;
    try { await api.post('/posta/sazetak'); izabrana = null; await ucitaj(); } finally { saljem = false; }
  }

  /** "Ovo nisam ja" iz mejla: isto što i "Zaključaj moj nalog" na profilu. */
  let greska = $state('');
  async function nisamJa() {
    if (!confirm(t('Закључати налог и одјавити све уређаје? Откључати га може само админ.'))) return;
    try { await api.post('/ja/zakljucaj'); sesija.ja = null; idi('/nalozi', true); } catch (g: any) { greska = g.message; }
  }

  const IKONA: Record<string, string> = { sazetak: 'log', ceka_potvrdu: 'sat', vraceno: 'nazad', neslaganje: 'zastava', novi_uredjaj: 'upozorenje', zakljucan: 'katanac', nov_nalog: 'korisnik', nov_admin: 'stit', upozorenje: 'upozorenje' };
</script>

<div class="strana">
  <div class="red">
    <h1 class="red"><Ikona ime="posta" velicina={26} /> {t('Моја пошта (демо)')}</h1>
    <span class="razmak"></span>
    {#if !jeAdmin()}<button onclick={sazetak} disabled={saljem}><Ikona ime="posalji" /> {t('Пошаљи ми дневни сажетак сада')}</button>{/if}
  </div>
  <p class="traka plava"><Ikona ime="info" /> {t('Прототип не шаље праве мејлове. Овде се види шта би стигло на')} <strong>{adresa}</strong>. {t('У правом систему дневни сажетак стиже сваког јутра, ако је укључен у профилу.')}</p>

  {#if poruke && poruke.length === 0}
    <p class="prazno">{t('Пошта је празна.')}</p>
  {:else if poruke}
    <div class="sanduce kartica">
      <ul class="lista">
        {#each poruke as p (p.id)}
          <li>
            <button class="stavka" class:izabrana={izabrana?.id === p.id} onclick={() => (izabrana = p)}>
              <Ikona ime={(IKONA[p.vrsta] ?? 'posta') as any} velicina={15} />
              <span class="tekst"><span class="naslov">{t(p.naslov)}</span><span class="sitno">{datumVreme(p.vreme)}</span></span>
            </button>
          </li>
        {/each}
      </ul>
      <article class="poruka">
        {#if izabrana}
          <h2>{t(izabrana.naslov)}</h2>
          <dl class="zaglavlje sitno">
            <div><dt>{t('Од')}</dt><dd>Arhiva-SL &lt;arhiva@primer.invalid&gt;</dd></div>
            <div><dt>{t('За')}</dt><dd>{izabrana.adresa}</dd></div>
            <div><dt>{t('Време')}</dt><dd>{datumVreme(izabrana.vreme)}</dd></div>
          </dl>
          <div class="telo-poruke">
            {#each t(izabrana.telo).split('\n') as red}
              {#if red === '[Otvori Arhivu-SL]' || red === '[Отвори Архиву-СЛ]'}<p><a class="dugme glavno" href="/">{t('Отвори Архиву-СЛ')}</a></p>{:else if red === '[Ovo nisam ja]'}<p><button class="opasno" onclick={nisamJa}><Ikona ime="katanac" /> {t('Ово нисам ја')}</button></p>{#if greska}<p class="traka crvena">{greska}</p>{/if}{:else}<p>{red || ' '}</p>{/if}
            {/each}
          </div>
        {/if}
      </article>
    </div>
  {/if}
</div>

<style>
  h1 { gap: 0.5rem; }
  .sanduce { display: grid; grid-template-columns: 320px 1fr; padding: 0; overflow: hidden; margin-top: 1rem; min-height: 420px; }
  .lista { list-style: none; margin: 0; padding: 0; border-right: 1px solid var(--linija); max-height: 70vh; overflow: auto; }
  .stavka { width: 100%; display: flex; gap: 0.6rem; align-items: flex-start; text-align: left; border: none; border-bottom: 1px solid var(--linija); border-radius: 0; padding: 0.7rem 0.9rem; background: transparent; font-weight: 400; color: var(--tekst); }
  .stavka:hover { background: var(--povrsina-2); }
  .stavka.izabrana { background: var(--plava-svetla); box-shadow: inset 3px 0 0 var(--osnova-2); }
  .tekst { display: flex; flex-direction: column; gap: 0.15rem; min-width: 0; }
  .naslov { font-size: 0.9rem; font-weight: 500; }
  .poruka { padding: 1.2rem 1.5rem; min-width: 0; }
  .poruka h2 { margin-top: 0; }
  .zaglavlje { display: grid; gap: 0.15rem; border-bottom: 1px solid var(--linija); padding-bottom: 0.7rem; }
  .zaglavlje div { display: flex; gap: 0.5rem; }
  .zaglavlje dt { width: 3.5rem; }
  .zaglavlje dd { margin: 0; }
  .telo-poruke p { margin: 0 0 0.25rem; }
  .traka { display: block; margin-top: 0.8rem; }
  @media (max-width: 760px) { .sanduce { grid-template-columns: 1fr; } .lista { border-right: none; max-height: 40vh; } }
</style>
