<script lang="ts">
  import { t } from '../lib/pismo.svelte';
  import { api } from '../lib/api';
  import { ruta } from '../lib/ruter.svelte';
  import { jeAdmin } from '../lib/sesija.svelte';
  import { datumVreme, akcija, preuzmiCsv } from '../lib/format';
  import Ikona from '../komponente/Ikona.svelte';

  const admin = jeAdmin();
  const u = ruta.upit;
  let f = $state({
    osoba: u.get('osoba') ?? '', telo: u.get('telo') ?? '', dokument: u.get('dokument') ?? '', zemlja: u.get('zemlja') ?? '',
    vrsta: (u.get('vrsta') ?? '').split(',').filter(Boolean), od: u.get('od') ?? '', do: u.get('do') ?? '', q: u.get('q') ?? '',
    sort: u.get('sort') === 'asc' ? 'asc' : 'desc', strana: Number(u.get('strana') ?? 1),
  });
  let izbori = $state<any>(null);
  let rez = $state<any>(null);
  let greska = $state('');
  let ucitavam = $state(false);
  let otvoren = $state<number | null>(null);
  let vrsteOtvorene = $state(false);
  let unosQ = $state(f.q);

  if (admin) api.get('/log/izbori').then((r) => (izbori = r));

  function upit(dodatno: Record<string, string> = {}) {
    const p = new URLSearchParams();
    for (const k of ['osoba', 'telo', 'dokument', 'zemlja', 'od', 'do', 'q'] as const) if (f[k]) p.set(k, f[k]);
    if (f.vrsta.length) p.set('vrsta', f.vrsta.join(','));
    if (f.sort === 'asc') p.set('sort', 'asc');
    if (f.strana > 1) p.set('strana', String(f.strana));
    for (const [k, v] of Object.entries(dodatno)) p.set(k, v);
    return p;
  }

  async function ucitaj() {
    ucitavam = true; greska = '';
    const p = upit();
    history.replaceState(null, '', '/log' + (p.size ? '?' + p : ''));
    try {
      const r = await api.get<any>(`/log?${p}`);
      // Ukupno server računa samo za prvu stranu (štednja D1 čitanja); za ostale se zadržava.
      if (r.ukupno === null) { r.ukupno = rez?.ukupno ?? 0; r.vise_od = rez?.vise_od ?? null; }
      rez = r;
    } catch (g: any) { greska = g.message; } finally { ucitavam = false; }
  }
  $effect(() => { JSON.stringify(f); ucitaj(); });

  function postavi(k: 'osoba' | 'telo' | 'dokument' | 'zemlja', v: unknown) {
    if (!admin && k !== 'telo') return;
    f[k] = v == null ? '' : String(v); f.strana = 1;
  }
  function period(dana: number | null) {
    if (dana === null) { f.od = ''; f.do = ''; }
    else { f.od = new Date(Date.now() - dana * 86400_000).toISOString().slice(0, 10); f.do = ''; }
    f.strana = 1;
  }
  function vrsta(a: string) {
    f.vrsta = f.vrsta.includes(a) ? f.vrsta.filter((x) => x !== a) : [...f.vrsta, a];
    f.strana = 1;
  }
  function ocisti() {
    Object.assign(f, { osoba: '', telo: '', dokument: '', zemlja: '', vrsta: [], od: '', do: '', q: '', strana: 1 });
    unosQ = '';
  }
  const imeOsobe = (id: string) => izbori?.osobe.find((o: any) => String(o.id) === id)?.ime ?? `#${id}`;
  const oznakaTela = (id: string) => izbori?.tela.find((o: any) => String(o.id) === id)?.oznaka ?? `#${id}`;
  const strane = $derived(rez ? Math.max(1, Math.ceil(rez.ukupno / rez.limit)) : 1);
  const imaSledecu = $derived(rez ? (rez.vise_od ? rez.redovi.length === rez.limit : f.strana < strane) : false);
  const opisPodataka = (p: Record<string, unknown>) => Object.entries(p).filter(([, v]) => v !== null && v !== '').map(([k, v]) => `${k}: ${typeof v === 'object' ? JSON.stringify(v) : v}`).join(' · ');

  let izvozim = $state(false);
  async function csv() {
    izvozim = true;
    try {
      const r = await api.get<any>(`/log?${upit({ csv: '1', limit: '5000', strana: '1' })}`);
      preuzmiCsv(`arhiva-sl-log-${new Date().toISOString().slice(0, 10)}.csv`,
        ['id', 'vreme', 'osoba', 'akcija', 'telo', 'dokument', 'verzija', 'ip', 'zemlja', 'uredjaj', 'podaci'],
        r.redovi.map((l: any) => [l.id, l.vreme, l.korisnik, l.akcija, l.telo, l.dokument_broj, l.verzija, l.ip, l.zemlja, l.uredjaj, JSON.stringify(l.podaci)]));
      if (r.vise_od || r.ukupno > r.redovi.length) alert(t(`Извезено је првих ${r.redovi.length} од ${r.ukupno} записа. Сузите филтере за потпун извоз.`));
    } finally { izvozim = false; }
  }
</script>

<div class="strana siroka">
  <div class="red">
    <h1 class="red"><Ikona ime="log" velicina={28} /> {admin ? t('Лог') : f.dokument ? t('Историја документа') : t('Моје активности')}</h1>
    <span class="razmak"></span>
    {#if admin}
      <a class="dugme" href="/integritet"><Ikona ime="integritet" /> {t('Интегритет')}</a>
      <button onclick={csv} disabled={izvozim || !rez?.ukupno}><Ikona ime="preuzmi" /> {izvozim ? t('Извозим…') : t('CSV')}</button>
    {/if}
  </div>
  {#if !admin}
    <p class="sitno">{f.dokument ? t('Ко је шта урадио са документом (качење, верзије, рокови, неслагања). Ко га је отварао видите на самом документу.') : t('Ваше радње у архиви, онако како су уписане у лог.')}</p>
  {/if}

  <form class="filteri kartica" onsubmit={(e) => { e.preventDefault(); f.q = unosQ; f.strana = 1; }}>
    <div class="red">
      <input type="search" bind:value={unosQ} placeholder={t('Слободан текст: име, број документа, ID, земља…')} />
      <button class="glavno"><Ikona ime="pretraga" /> {t('Тражи')}</button>
    </div>
    <div class="red">
      {#if admin && izbori}
        <select bind:value={f.osoba} onchange={() => (f.strana = 1)}>
          <option value="">{t('Све особе')}</option>
          {#each izbori.osobe as o (o.id)}<option value={String(o.id)}>{o.ime}{o.uloga === 'admin' ? ' (admin)' : ''}</option>{/each}
        </select>
        <select bind:value={f.telo} onchange={() => (f.strana = 1)}>
          <option value="">{t('Сва тела')}</option>
          {#each izbori.tela as o (o.id)}<option value={String(o.id)}>{o.oznaka}</option>{/each}
        </select>
        <select bind:value={f.zemlja} onchange={() => (f.strana = 1)}>
          <option value="">{t('Све земље')}</option>
          {#each izbori.zemlje as z (z)}<option value={z}>{z}</option>{/each}
        </select>
        <div class="vrste">
          <button type="button" onclick={() => (vrsteOtvorene = !vrsteOtvorene)} aria-expanded={vrsteOtvorene}>
            <Ikona ime="filter" /> {f.vrsta.length ? `${t('Врсте')}: ${f.vrsta.length}` : t('Све врсте')}
          </button>
          {#if vrsteOtvorene}
            <div class="padajuci kartica">
              {#each izbori.akcije as a (a.akcija)}
                <label class="red"><input type="checkbox" checked={f.vrsta.includes(a.akcija)} onchange={() => vrsta(a.akcija)} /> {t(akcija(a.akcija))} <span class="sitno">{a.n}</span></label>
              {/each}
            </div>
          {/if}
        </div>
      {/if}
      <span class="period red">
        <button type="button" class="tiho" class:aktivno={!f.od && !f.do} onclick={() => period(null)}>{t('Све')}</button>
        <button type="button" class="tiho" onclick={() => period(1)}>{t('24 сата')}</button>
        <button type="button" class="tiho" onclick={() => period(7)}>{t('7 дана')}</button>
        <button type="button" class="tiho" onclick={() => period(30)}>{t('30 дана')}</button>
        <input type="date" bind:value={f.od} aria-label={t('Од')} onchange={() => (f.strana = 1)} />
        <span>·</span>
        <input type="date" bind:value={f.do} aria-label={t('До')} onchange={() => (f.strana = 1)} />
      </span>
    </div>
    {#if f.osoba || f.telo || f.dokument || f.zemlja || f.vrsta.length || f.q || f.od || f.do}
      <div class="red aktivni">
        {#if f.osoba}<button type="button" class="cip" onclick={() => (f.osoba = '')}>{imeOsobe(f.osoba)} ✕</button>{/if}
        {#if f.telo}<button type="button" class="cip" onclick={() => (f.telo = '')}>{oznakaTela(f.telo)} ✕</button>{/if}
        {#if f.dokument && admin}<button type="button" class="cip" onclick={() => (f.dokument = '')}>{t('документ')} #{f.dokument} ✕</button>{/if}
        {#if f.zemlja}<button type="button" class="cip" onclick={() => (f.zemlja = '')}>{f.zemlja} ✕</button>{/if}
        {#each f.vrsta as v (v)}<button type="button" class="cip" onclick={() => vrsta(v)}>{t(akcija(v))} ✕</button>{/each}
        {#if f.q}<button type="button" class="cip" onclick={() => { f.q = ''; unosQ = ''; }}>„{f.q}“ ✕</button>{/if}
        <button type="button" class="tiho" onclick={ocisti}>{t('Очисти све')}</button>
      </div>
    {/if}
  </form>

  {#if greska}<p class="traka crvena">{greska}</p>{/if}
  {#if rez}
    <div class="red info">
      <span class="sitno">{rez.vise_od ? `${t('више од')} ${rez.vise_od.toLocaleString('sr-RS')}` : rez.ukupno.toLocaleString('sr-RS')} {t('записа')}{#if ucitavam} · {t('учитавам…')}{/if}</span>
      <span class="razmak"></span>
      <button class="tiho" onclick={() => { f.sort = f.sort === 'desc' ? 'asc' : 'desc'; f.strana = 1; }}>{f.sort === 'desc' ? t('Најновије прво') : t('Најстарије прво')} ⇅</button>
    </div>
    <div class="kartica tabela">
      <table>
        <thead><tr><th>#</th><th>{t('Време')}</th><th>{t('Особа')}</th><th>{t('Радња')}</th><th>{t('Тело')}</th><th>{t('Документ')}</th><th>{t('Земља / уређај')}</th></tr></thead>
        <tbody>
          {#each rez.redovi as l (l.id)}
            <tr class:otvoren={otvoren === l.id} onclick={() => (otvoren = otvoren === l.id ? null : l.id)}>
              <td class="sitno">{l.id}</td>
              <td class="vreme">{datumVreme(l.vreme)}</td>
              <td>{#if l.korisnik}<button class="veza" disabled={!admin} onclick={(e) => { e.stopPropagation(); postavi('osoba', l.korisnik_id); }}>{l.korisnik}</button>{:else}<span class="sitno">{t('систем')}</span>{/if}</td>
              <td><button class="veza" disabled={!admin} onclick={(e) => { e.stopPropagation(); if (admin) { f.vrsta = [l.akcija]; f.strana = 1; } }}>{t(akcija(l.akcija))}</button></td>
              <td>{#if l.telo}<button class="veza" onclick={(e) => { e.stopPropagation(); postavi('telo', l.telo_id); }}>{l.telo}</button>{/if}</td>
              <td>{#if l.dokument_broj}<button class="veza" disabled={!admin} onclick={(e) => { e.stopPropagation(); postavi('dokument', l.dokument_id); }}>{l.dokument_broj}{l.verzija ? ` v${l.verzija}` : ''}</button>{/if}</td>
              <td class="sitno">{#if l.zemlja}<button class="veza" disabled={!admin} onclick={(e) => { e.stopPropagation(); postavi('zemlja', l.zemlja); }}>{l.zemlja}</button>{/if} {l.uredjaj ?? ''}</td>
            </tr>
            {#if otvoren === l.id}
              <tr class="detalji"><td></td><td colspan="6">
                <div class="sitno">{opisPodataka(l.podaci) || t('Нема додатних података.')}</div>
                {#if l.ip}<div class="sitno">IP: {l.ip}</div>{/if}
                {#if admin && l.korisnik_id}<button class="tiho" onclick={() => postavi('osoba', l.korisnik_id)}><Ikona ime="korisnik" /> {t('Прикажи историју особе')}</button>{/if}
                {#if admin && l.dokument_id}<button class="tiho" onclick={() => postavi('dokument', l.dokument_id)}><Ikona ime="dokument" /> {t('Прикажи историју документа')}</button>{/if}
                {#if !admin && l.dokument_id}<a href="/dokument/{l.dokument_id}">{t('Отвори документ')}</a>{/if}
              </td></tr>
            {/if}
          {:else}
            <tr><td colspan="7" class="prazno">{t('Нема записа за ове филтере.')}</td></tr>
          {/each}
        </tbody>
      </table>
    </div>
    {#if f.strana > 1 || imaSledecu}
      <nav class="red stranice" aria-label={t('Странице')}>
        <button disabled={f.strana <= 1} onclick={() => (f.strana -= 1)}><Ikona ime="nazad" /> {t('Претходна')}</button>
        <span class="sitno">{f.strana}{rez.vise_od ? '' : ` / ${strane}`}</span>
        <button disabled={!imaSledecu} onclick={() => (f.strana += 1)}>{t('Следећа')} <Ikona ime="strelica" /></button>
      </nav>
    {/if}
  {/if}
</div>

<style>
  .siroka { max-width: 1320px; }
  .filteri { display: flex; flex-direction: column; gap: 0.6rem; margin: 1rem 0; }
  .filteri input[type='search'] { flex: 1; min-width: 200px; }
  .filteri select { width: auto; max-width: 220px; }
  .filteri input[type='date'] { width: auto; }
  .period { gap: 0.2rem; }
  .period .aktivno { background: var(--povrsina-2); }
  .vrste { position: relative; }
  .padajuci { position: absolute; z-index: 20; top: calc(100% + 4px); left: 0; width: 300px; max-height: 360px; overflow-y: auto; padding: 0.6rem; box-shadow: 0 8px 24px rgba(0, 0, 0, 0.12); }
  .padajuci label { padding: 0.25rem 0.2rem; cursor: pointer; flex-wrap: nowrap; font-size: 0.9rem; }
  .padajuci .sitno { margin-left: auto; }
  .aktivni { gap: 0.35rem; }
  .cip { border-radius: 999px; padding: 0.2rem 0.7rem; font-size: 0.85rem; background: var(--akcent-svetao); border-color: transparent; }
  .info { margin-bottom: 0.4rem; }
  .tabela { padding: 0; overflow-x: auto; }
  table { width: 100%; border-collapse: collapse; font-size: 0.9rem; }
  th { text-align: left; font-size: 0.78rem; font-weight: 500; color: var(--tekst-2); padding: 0.6rem 0.7rem; border-bottom: 1px solid var(--linija-jaka); white-space: nowrap; }
  td { padding: 0.45rem 0.7rem; border-bottom: 1px solid var(--linija); vertical-align: top; }
  tbody tr { cursor: pointer; }
  tbody tr:hover { background: var(--povrsina-2); }
  tr.otvoren { background: var(--povrsina-2); }
  tr.detalji { cursor: default; background: var(--povrsina-2); }
  .vreme { white-space: nowrap; }
  .veza { border: none; background: none; padding: 0; color: var(--osnova-2); font: inherit; text-align: left; }
  .veza:not(:disabled):hover { text-decoration: underline; }
  .veza:disabled { opacity: 1; cursor: inherit; color: inherit; }
  .prazno { text-align: center; padding: 2rem; color: var(--tekst-2); }
  .stranice { justify-content: center; margin-top: 1rem; }
</style>
