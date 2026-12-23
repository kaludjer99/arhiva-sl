<script lang="ts">
  // Prikazuje fajlove iz docs/ i šemu baze, pa dokumentacija na sajtu i u repou ne mogu da se raziđu.
  import oProjektu from '../../../docs/O-PROJEKTU.md?raw';
  import api from '../../../docs/API.md?raw';
  import bezbednost from '../../../docs/BEZBEDNOST.md?raw';
  import simulirano from '../../../docs/SIMULIRANO.md?raw';
  import produkcija from '../../../docs/PRODUKCIJA.md?raw';
  import sema from '../../../db/schema.sql?raw';
  import Ikona from '../komponente/Ikona.svelte';
  import PrekidacPisma from '../komponente/PrekidacPisma.svelte';
  import { t } from '../lib/pismo.svelte';
  import { ruta } from '../lib/ruter.svelte';
  import { sesija } from '../lib/sesija.svelte';
  import { uBlokove, type Deo } from '../../core/tekst';

  // Grafike su SVG fajlovi iz repoa. Ubacuju se u stranu (a ne kao <img>) da bi natpisi pratili izabrano pismo.
  const GRAFIKE = import.meta.glob<string>('../../../docs/grafike/*.svg', { query: '?raw', import: 'default', eager: true });

  const DELOVI = [
    { kljuc: '', naziv: 'Идеја и функције', izvor: oProjektu },
    { kljuc: 'api', naziv: 'АПИ', izvor: api },
    { kljuc: 'baza', naziv: 'Шема базе', izvor: `# Šema baze\n\nTačan sadržaj fajla \`db/schema.sql\`, sa objašnjenjima uz tabele.\n\n\`\`\`\n${sema}\n\`\`\`` },
    { kljuc: 'bezbednost', naziv: 'Безбедност', izvor: bezbednost },
    { kljuc: 'simulirano', naziv: 'Шта је симулирано', izvor: simulirano },
    { kljuc: 'produkcija', naziv: 'Прави систем', izvor: produkcija },
  ];
  // Linkovi između fajlova u docs/ postaju linkovi između delova ove strane.
  const DOC: Record<string, string> = { 'O-PROJEKTU.md': '', 'API.md': '?deo=api', 'BEZBEDNOST.md': '?deo=bezbednost', 'SIMULIRANO.md': '?deo=simulirano', 'PRODUKCIJA.md': '?deo=produkcija' };
  const cilj = (a: string) => (a.startsWith('/') ? a : DOC[a] !== undefined ? '/o-projektu' + DOC[a] : null);

  const deo = $derived(DELOVI.find((d) => d.kljuc === (ruta.upit.get('deo') ?? '')) ?? DELOVI[0]);
  const blokovi = $derived(uBlokove(deo.izvor));
  const sadrzaj = $derived(blokovi.flatMap((b, i) => (b.v === 'naslov' && (b.nivo === 2 || b.nivo === 3) ? [{ i, nivo: b.nivo, tekst: b.tekst }] : [])));

  function skoci(i: number) {
    const e = document.getElementById(`odeljak-${i}`);
    e?.scrollIntoView();
    e?.focus({ preventScroll: true });
  }
</script>

{#snippet tekst(delovi: Deo[])}
  {#each delovi as d}{#if d.v === 'kod'}<code>{d.s}</code>{:else if d.v === 'jako'}<strong>{t(d.s)}</strong>{:else if d.v === 'link' && cilj(d.adresa) && (sesija.ja || cilj(d.adresa)?.startsWith('/o-projektu'))}<a href={cilj(d.adresa)}>{t(d.s)}</a>{:else}{t(d.s)}{/if}{/each}
{/snippet}

{#snippet spisak()}
  <ul>
    {#each sadrzaj as s (s.i)}
      <li class:pod={s.nivo === 3}><button class="tiho" onclick={() => skoci(s.i)}>{t(s.tekst)}</button></li>
    {/each}
  </ul>
{/snippet}

<div class="strana">
  {#if !sesija.ja}
    <div class="red vrh">
      <a class="dugme" href="/nalozi"><Ikona ime="nazad" velicina={14} /> {t('Избор демо налога')}</a>
      <span class="razmak"></span>
      <PrekidacPisma />
    </div>
  {/if}

  <nav class="delovi" aria-label={t('Делови документације')}>
    {#each DELOVI as d (d.kljuc)}
      <a href={d.kljuc ? `/o-projektu?deo=${d.kljuc}` : '/o-projektu'} class:izabran={d === deo} aria-current={d === deo ? 'page' : undefined}>{t(d.naziv)}</a>
    {/each}
  </nav>

  <div class="raspored" class:bez-spiska={!sadrzaj.length}>
    {#if sadrzaj.length}
      <aside aria-label={t('Садржај')}>{@render spisak()}</aside>
      <details class="kartica">
        <summary>{t('Садржај')}</summary>
        {@render spisak()}
      </details>
    {/if}
    {#key deo}
      <article>
        {#each blokovi as b, i}
          {#if b.v === 'naslov'}
            <svelte:element this={`h${Math.min(b.nivo, 4)}`} id="odeljak-{i}" tabindex="-1">{t(b.tekst)}</svelte:element>
          {:else if b.v === 'pasus'}<p>{@render tekst(b.delovi)}</p>
          {:else if b.v === 'kod'}<pre>{b.tekst}</pre>
          {:else if b.v === 'slika'}
            <figure>
              <div>{@html t(GRAFIKE[`../../../docs/${b.adresa}`] ?? '')}</div>
              <figcaption class="sitno">{t(b.opis)}</figcaption>
            </figure>
          {:else if b.v === 'lista'}
            <svelte:element this={b.redna ? 'ol' : 'ul'}>{#each b.stavke as s}<li>{@render tekst(s)}</li>{/each}</svelte:element>
          {:else}
            <div class="tabela"><table>
              <thead><tr>{#each b.glava as c}<th>{@render tekst(c)}</th>{/each}</tr></thead>
              <tbody>{#each b.redovi as r}<tr>{#each r as c}<td>{@render tekst(c)}</td>{/each}</tr>{/each}</tbody>
            </table></div>
          {/if}
        {/each}
      </article>
    {/key}
  </div>
</div>

<style>
  .vrh { margin-bottom: 1.2rem; }
  .delovi { display: flex; flex-wrap: wrap; gap: 0.2rem 1.4rem; border-bottom: 1px solid var(--linija-jaka); margin-bottom: 1.8rem; }
  .delovi a { padding: 0.5rem 0; color: var(--tekst-2); text-decoration: none; border-bottom: 2px solid transparent; margin-bottom: -1px; }
  .delovi a:hover { color: var(--osnova); }
  .delovi a.izabran { color: var(--osnova); font-weight: 500; border-color: var(--akcent); }
  .raspored { display: grid; grid-template-columns: 250px minmax(0, 1fr); gap: 2.5rem; align-items: start; }
  .raspored.bez-spiska { grid-template-columns: minmax(0, 1fr); }
  aside { position: sticky; top: 1rem; max-height: calc(100vh - 2rem); overflow-y: auto; border-right: 1px solid var(--linija); }
  aside ul, details ul { list-style: none; margin: 0; padding: 0; }
  aside button, details button { width: 100%; text-align: left; font-size: 0.88rem; padding: 0.25rem 0.5rem; }
  .pod button { font-weight: 400; color: var(--tekst-2); padding-left: 1.3rem; font-size: 0.84rem; }
  details { display: none; }
  summary { cursor: pointer; font-weight: 500; }
  article :global(:is(h2, h3, h4)) { scroll-margin-top: 1rem; }
  article :global(h2) { margin-top: 2.6rem; padding-top: 1.2rem; border-top: 1px solid var(--linija); font-size: 1.4rem; }
  article :global(h3) { margin-top: 1.8rem; }
  article :global(:is(h1, h2, h3, h4):focus) { outline: none; }
  article p, article :global(:is(ul, ol)) { max-width: 74ch; }
  article :global(:is(ul, ol)) { padding-left: 1.3rem; margin: 0 0 1em; }
  li { margin-bottom: 0.3em; }
  strong { font-weight: 600; }
  code { font-family: ui-monospace, 'Cascadia Mono', Consolas, monospace; font-size: 0.85em; background: var(--povrsina-2); padding: 0.1em 0.35em; border-radius: 3px; overflow-wrap: anywhere; }
  pre { font-family: ui-monospace, 'Cascadia Mono', Consolas, monospace; font-size: 0.8rem; line-height: 1.55; background: var(--povrsina); border: 1px solid var(--linija); border-radius: var(--r); padding: 1rem; overflow-x: auto; }
  figure { margin: 0.5rem 0 1.6rem; padding: 1.2rem 1.2rem 0.8rem; background: var(--povrsina); border: 1px solid var(--linija); border-radius: var(--r); }
  figure div { overflow-x: auto; }
  figure :global(svg) { display: block; width: 100%; min-width: 600px; height: auto; }
  figcaption { margin-top: 0.7rem; }
  .tabela { overflow-x: auto; margin-bottom: 1.3rem; }
  @media (max-width: 900px) {
    .raspored { grid-template-columns: minmax(0, 1fr); gap: 1.2rem; }
    aside { display: none; }
    details { display: block; }
    .tabela table { min-width: 520px; }
  }
</style>
