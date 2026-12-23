<script lang="ts">
  import { t } from '../../lib/pismo.svelte';
  import { api } from '../../lib/api';
  import { datum, datumVreme, akcija } from '../../lib/format';
  import Ikona, { type ImeIkone } from '../../komponente/Ikona.svelte';

  let p = $state<any>(null);
  let greska = $state('');
  const ucitaj = () => api.get<any>('/admin/pregled').then((r) => (p = r)).catch((g) => (greska = g.message));
  ucitaj();

  let resetujem = $state(false);
  async function demoReset() {
    if (!confirm(t('Вратити демо на почетно стање? Све измене посетилаца (потврде, закључавања, прегледи, лог од почетка демоа) нестају. Ваша пријава остаје.'))) return;
    resetujem = true;
    try { await api.post('/admin/demo-reset'); location.reload(); } catch (g: any) { greska = g.message; resetujem = false; }
  }

  async function resi(id: number) {
    await api.post(`/admin/upozorenja/${id}/resi`);
    ucitaj();
  }

  const plocice: [string, string, ImeIkone, string][] = [
    ['korisnici', 'Активних корисника', 'ljudi', '/admin/nalozi'],
    ['zakljucani', 'Закључаних налога', 'katanac', '/admin/nalozi'],
    ['tela', 'Активних тела', 'tela', '/admin/tela'],
    ['dokumenti', 'Објављених докумената', 'dokument', '/admin/dokumenti'],
    ['ceka_potvrdu', 'Седница чека потврду', 'sat', '/admin/dokumenti'],
    ['otvaranja_dan', 'Отварања у последња 24 сата', 'oko', '/log?vrsta=otvaranje'],
    ['neuspesne_dan', 'Неуспешних пријава (24 сата)', 'upozorenje', '/log?vrsta=prijava_neuspesna'],
    ['zapisa', 'Записа у логу', 'log', '/integritet'],
  ];
</script>

<div class="strana">
  <h1 class="red"><Ikona ime="pregled" velicina={28} /> {t('Преглед за админе')}</h1>
  <p class="sitno">{t('Админ не види наслове ни садржај докумената. Види метаподатке, налоге, чланство и лог.')}</p>
  {#if greska}<p class="traka crvena">{greska}</p>{/if}

  {#if p}
    <div class="plocice">
      {#each plocice as [kljuc, naziv, ikona, href] (kljuc)}
        <a class="kartica plocica" {href} class:upozori={(kljuc === 'zakljucani' || kljuc === 'neuspesne_dan') && p.brojevi[kljuc] > 0}>
          <Ikona ime={ikona} velicina={20} />
          <strong>{p.brojevi[kljuc].toLocaleString('sr-RS')}</strong>
          <span>{t(naziv)}</span>
        </a>
      {/each}
    </div>

    <div class="dve">
      <section>
        <h2 class="red"><Ikona ime="upozorenje" velicina={20} /> {t('Упозорења')} {#if p.upozorenja.length}<span class="oznaka crvena">{p.upozorenja.length}</span>{/if}</h2>
        {#if !p.upozorenja.length}
          <p class="traka zelena"><Ikona ime="kvacica" /> {t('Нема нерешених упозорења.')}</p>
        {:else}
          <ul class="lista">
            {#each p.upozorenja as u (u.id)}
              <li class="kartica upozorenje">
                <div>
                  <div class="red"><strong>{u.korisnik ?? t('систем')}</strong><span class="sitno">{datumVreme(u.vreme)}</span></div>
                  <p>{u.opis}</p>
                  {#if u.korisnik_id}<a class="sitno" href="/log?osoba={u.korisnik_id}">{t('Прикажи лог особе')}</a>{/if}
                </div>
                <button onclick={() => resi(u.id)}><Ikona ime="kvacica" /> {t('Решено')}</button>
              </li>
            {/each}
          </ul>
        {/if}
        <p><a href="/admin/upozorenja">{t('Сва упозорења')} <Ikona ime="strelica" velicina={13} /></a></p>

        <h2 class="red"><Ikona ime="integritet" velicina={20} /> {t('Интегритет лога')}</h2>
        <p class="sitno">
          {#if p.sidrenje}{t('Последње сидрење')}: {datum(p.sidrenje.datum)}, {t('до записа')} #{p.sidrenje.log_id}{#if p.sidrenje.simulirano} ({t('симулирано')}){/if}.{/if}
        </p>
        <a class="dugme" href="/integritet"><Ikona ime="integritet" /> {t('Провери цео ланац')}</a>

        {#if p.demo}
          <h2 class="red"><Ikona ime="osvezi" velicina={20} /> {t('Демо подаци')}</h2>
          <p class="sitno">{t('Демо се враћа на почетно стање сваке ноћи у 2 сата.')} {#if p.poslednji_reset}{t('Последњи ресет')}: {datumVreme(p.poslednji_reset)}.{/if}</p>
          <button class="opasno" onclick={demoReset} disabled={resetujem}><Ikona ime="osvezi" /> {resetujem ? t('Враћам…') : t('Врати демо на почетно стање')}</button>
        {/if}
      </section>

      <section>
        <h2 class="red"><Ikona ime="log" velicina={20} /> {t('Последње у логу')}</h2>
        <table class="kartica">
          <tbody>
            {#each p.poslednji as l (l.id)}
              <tr>
                <td class="sitno">{datumVreme(l.vreme)}</td>
                <td>{l.korisnik ?? '·'}</td>
                <td>{t(akcija(l.akcija))}{#if l.dokument_broj}<div class="sitno">{l.dokument_broj}</div>{/if}</td>
              </tr>
            {/each}
          </tbody>
        </table>
        <p><a href="/log">{t('Цео лог')} <Ikona ime="strelica" velicina={13} /></a></p>
      </section>
    </div>
  {/if}
</div>

<style>
  .plocice { display: grid; grid-template-columns: repeat(auto-fill, minmax(min(190px, 100%), 1fr)); gap: 0.7rem; margin: 1.2rem 0 1.5rem; }
  .plocica { display: flex; flex-direction: column; gap: 0.2rem; text-decoration: none; color: var(--tekst); padding: 0.9rem 1rem; }
  .plocica:hover { border-color: var(--akcent); }
  .plocica :global(.ikona) { color: var(--akcent); }
  .plocica strong { font-family: var(--serif); font-size: 1.7rem; font-weight: 500; }
  .plocica span { font-size: 0.85rem; color: var(--tekst-2); }
  .plocica.upozori { border-color: #e7beb9; }
  .plocica.upozori :global(.ikona), .plocica.upozori strong { color: var(--crvena); }
  .dve { display: grid; grid-template-columns: 1fr 1fr; gap: 2rem; }
  .lista { list-style: none; padding: 0; margin: 0; display: flex; flex-direction: column; gap: 0.5rem; }
  .upozorenje { display: flex; gap: 1rem; align-items: flex-start; justify-content: space-between; padding: 0.8rem 1rem; border-color: #e7beb9; }
  .upozorenje p { margin: 0.3rem 0; }
  table { width: 100%; padding: 0.3rem 0.6rem; }
  td { padding: 0.35rem 0.4rem; border-bottom: 1px solid var(--linija); vertical-align: top; }
  tr:last-child td { border-bottom: none; }
  @media (max-width: 900px) { .dve { grid-template-columns: 1fr; } }
</style>
