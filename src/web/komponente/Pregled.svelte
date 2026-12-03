<script lang="ts">
  import { onDestroy, onMount } from 'svelte';
  import { t } from '../lib/pismo.svelte';
  import { api } from '../lib/api';
  import { blokiraj } from '../lib/ruter.svelte';
  import { datumVreme, TIP } from '../lib/format';
  import { pregledStanje, zatvoriPregled, type PodaciPregleda } from '../lib/pregled.svelte';
  import { nacrtajZig } from '../lib/zig';
  import Ikona from './Ikona.svelte';

  let { podaci }: { podaci: PodaciPregleda } = $props();

  let strane: HTMLElement;
  let platna = $state<HTMLCanvasElement[]>([]);
  let velicine: { w: number; h: number }[] = [];
  let ucitava = $state(true);
  let greska = $state('');
  let trenutna = $state(1);
  let dosegnuta = $state(1);
  let izjasnjen = $state(!!podaci.izjasnjenje);
  let upozorenje = $state(false);
  let saljem = $state(false);
  let preuzimam = $state(false);

  const ukupno = $derived(podaci.verzija.broj_strana);
  const obavezno = $derived(podaci.zahteva_potvrdu && !izjasnjen);
  const broj = $derived(podaci.dokument.broj ?? t('без броја'));
  const PORUKA = 'Пре затварања изјасните се да ли сте прочитали документ.';

  // Blokade dok traje obavezno izjašnjenje: navigacija u aplikaciji i napuštanje strane.
  const ukloniBlokadu = blokiraj(() => (obavezno ? t(PORUKA) : null));
  function preNapustanja(e: BeforeUnloadEvent) { if (obavezno) { e.preventDefault(); e.returnValue = ''; } }

  function tastatura(e: KeyboardEvent) {
    if (e.key === 'Escape' && !obavezno) { zatvori(); return; }
    const k = e.key.toLowerCase();
    if ((e.ctrlKey || e.metaKey) && (k === 'p' || k === 's' || (k === 'c' && !podaci.dozvoli_preuzimanje))) e.preventDefault();
  }

  function zatvori() {
    if (obavezno) return;
    zatvoriPregled();
  }

  onMount(() => {
    window.addEventListener('beforeunload', preNapustanja);
    window.addEventListener('keydown', tastatura, true);
    document.body.classList.add('pregled-otvoren');
    if (!podaci.dozvoli_preuzimanje) document.body.classList.add('bez-stampe');
    ucitajPdf();
  });
  onDestroy(() => {
    ukloniBlokadu();
    window.removeEventListener('beforeunload', preNapustanja);
    window.removeEventListener('keydown', tastatura, true);
    document.body.classList.remove('pregled-otvoren', 'bez-stampe');
  });

  async function ucitajPdf() {
    try {
      const [pdfjs, radnik, bajtovi] = await Promise.all([
        import('pdfjs-dist'),
        import('pdfjs-dist/build/pdf.worker.min.mjs?url'),
        api.bajtovi(`/pregledi/${podaci.kod}/fajl`),
        document.fonts.load('600 20px "IBM Plex Sans"'),
      ]);
      pdfjs.GlobalWorkerOptions.workerSrc = radnik.default;
      const pdf = await pdfjs.getDocument({ data: new Uint8Array(bajtovi) }).promise;
      const sirinaCss = Math.min(880, strane.clientWidth - 32);
      const dpr = Math.min(2, window.devicePixelRatio || 1);
      const vreme = datumVreme(podaci.vreme);
      const nova: HTMLCanvasElement[] = [];
      for (let i = 1; i <= pdf.numPages; i++) {
        const strana = await pdf.getPage(i);
        const osnovni = strana.getViewport({ scale: 1 });
        velicine[i - 1] = { w: osnovni.width, h: osnovni.height };
        const vp = strana.getViewport({ scale: (sirinaCss / osnovni.width) * dpr * 1.25 });
        const cv = document.createElement('canvas');
        cv.width = Math.floor(vp.width);
        cv.height = Math.floor(vp.height);
        await strana.render({ canvas: cv, canvasContext: cv.getContext('2d')!, viewport: vp } as any).promise;
        nacrtajZig(cv, {
          ime: t(podaci.ime), vreme, kod: podaci.kod, broj: podaci.dokument.broj ?? '·', strana: i, ukupno: pdf.numPages,
          adresaProvere: `${location.origin}/provera?kod=${podaci.kod}`, natpisStrana: t('страна'),
        });
        nova.push(cv);
        platna = [...nova];
        if (i === 1) ucitava = false;
      }
      pratiStrane();
    } catch (g: any) {
      greska = g?.message ?? String(g);
      ucitava = false;
    }
  }

  function prikaci(cv: HTMLCanvasElement) {
    return (el: HTMLElement) => { el.appendChild(cv); return () => cv.remove(); };
  }

  function pratiStrane() {
    const posmatrac = new IntersectionObserver((stavke) => {
      for (const s of stavke) if (s.isIntersecting) {
        const i = Number((s.target as HTMLElement).dataset.strana);
        trenutna = i;
        dosegnuta = Math.max(dosegnuta, i);
      }
    }, { root: strane, threshold: 0.55 });
    strane.querySelectorAll('[data-strana]').forEach((el) => posmatrac.observe(el));
  }

  async function izjasni(izbor: 'procitao' | 'pogledao', potvrdjeno = false) {
    if (izbor === 'procitao' && dosegnuta < ukupno && !potvrdjeno) { upozorenje = true; return; }
    saljem = true;
    try {
      await api.post(`/pregledi/${podaci.kod}/izjasnjenje`, { izjasnjenje: izbor, strana: dosegnuta });
      izjasnjen = true;
      upozorenje = false;
      zatvoriPregled();
    } catch (g: any) { greska = g.message; }
    finally { saljem = false; }
  }

  async function preuzmi() {
    preuzimam = true;
    try {
      const { PDFDocument } = await import('pdf-lib');
      const doc = await PDFDocument.create();
      doc.setTitle(`${podaci.dokument.broj ?? ''} (${podaci.kod})`);
      doc.setSubject(`Arhiva-SL · ID pregleda ${podaci.kod}`);
      doc.setKeywords(['Arhiva-SL', `ID:${podaci.kod}`]);
      doc.setCreator('Arhiva-SL');
      doc.setProducer('Arhiva-SL (prototip)');
      for (let i = 0; i < platna.length; i++) {
        const blob: Blob = await new Promise((res) => platna[i].toBlob((b) => res(b!), 'image/jpeg', 0.86));
        const slika = await doc.embedJpg(await blob.arrayBuffer());
        const { w, h } = velicine[i];
        doc.addPage([w, h]).drawImage(slika, { x: 0, y: 0, width: w, height: h });
      }
      const bajtovi = new Uint8Array(await doc.save());
      const otisak = [...new Uint8Array(await crypto.subtle.digest('SHA-256', bajtovi))].map((b) => b.toString(16).padStart(2, '0')).join('');
      await api.post(`/pregledi/${podaci.kod}/preuzimanje`, { sha256: otisak });
      const url = URL.createObjectURL(new Blob([bajtovi], { type: 'application/pdf' }));
      const a = document.createElement('a');
      a.href = url;
      a.download = `${podaci.dokument.broj ?? 'dokument'}-${podaci.kod}.pdf`;
      a.click();
      setTimeout(() => URL.revokeObjectURL(url), 10_000);
    } catch (g: any) { greska = g.message; }
    finally { preuzimam = false; }
  }
</script>

<div class="pregled" role="dialog" aria-modal="true" aria-label={podaci.dokument.naslov}>
  <div class="vrh">
    <div class="naslov">
      <div class="red sitno">
        <span>{t(TIP[podaci.dokument.tip])}</span><span class="broj">{broj}</span>
        {#if podaci.verzija.ukupno > 1}<span>· {t('верзија')} {podaci.verzija.broj}</span>{/if}
        {#if podaci.stanje === 'cenzurisano'}<span class="oznaka akcent"><Ikona ime="katanac" velicina={12} /> {t('Цензурисана верзија')}</span>{/if}
        {#if podaci.stanje === 'original_kacilac'}<span class="oznaka zuta"><Ikona ime="oko" velicina={12} /> {t('Оригинал: видите га јер сте ви окачили')}</span>{/if}
      </div>
      <strong>{podaci.dokument.naslov}</strong>
    </div>
    <div class="red alati">
      <span class="id" title={t('ID прегледа. Налази се у жигу на свакој страни.')}><Ikona ime="izvor" velicina={14} /> {podaci.kod}</span>
      {#if podaci.dozvoli_preuzimanje}
        <button onclick={preuzmi} disabled={preuzimam || ucitava || platna.length < ukupno}><Ikona ime="preuzmi" /> {preuzimam ? t('Припремам…') : t('Преузми PDF са жигом')}</button>
      {/if}
      {#if !obavezno}
        <button class="ikonica" onclick={zatvori} aria-label={t('Затвори')} title={t('Затвори')}><Ikona ime="povuceno" velicina={20} /></button>
      {/if}
    </div>
  </div>

  <div class="strane" bind:this={strane} oncontextmenu={(e) => { if (!podaci.dozvoli_preuzimanje) e.preventDefault(); }} role="document">
    {#if ucitava}<p class="stanje">{t('Учитавање документа…')}</p>{/if}
    {#if greska}<p class="traka crvena">{greska}</p>{/if}
    {#each platna as cv, i (cv)}
      <div class="strana-dok" data-strana={i + 1} {@attach prikaci(cv)}></div>
    {/each}
    {#if !podaci.dozvoli_preuzimanje && !ucitava}
      <p class="napomena"><Ikona ime="katanac" velicina={13} /> {t('Само преглед: преузимање, штампа и копирање нису дозвољени за овај документ.')}</p>
    {/if}
  </div>

  <div class="dno" class:obavezno>
    <span class="sitno">{t('Страна')} {trenutna}/{ukupno}{#if podaci.zahteva_potvrdu} · {t('прегледано до')} {dosegnuta}{/if}</span>
    {#if obavezno}
      <span class="poruka"><Ikona ime="citanje" /> {t('Овај документ захтева потврду читања. Пре затварања се изјасните.')}</span>
      <span class="razmak"></span>
      <button disabled={saljem} onclick={() => izjasni('pogledao')}><Ikona ime="oko" /> {t('Само сам погледао/ла, нисам прочитао/ла све')}</button>
      <button class="glavno" disabled={saljem} onclick={() => izjasni('procitao')}><Ikona ime="kvacica" /> {t('Прочитао/ла сам цео документ')}</button>
    {:else}
      <span class="razmak"></span>
      {#if podaci.zahteva_potvrdu}<span class="oznaka zelena"><Ikona ime="kvacica" velicina={12} /> {t('Изјаснили сте се')}</span>{/if}
      <button onclick={zatvori}>{t('Затвори')}</button>
    {/if}
  </div>

  {#if upozorenje}
    <div class="upozorenje" role="alertdialog" aria-label={t('Упозорење')}>
      <div class="kartica">
        <h3 class="red"><Ikona ime="upozorenje" velicina={20} /> {t('Нисте прошли кроз све стране документа. Да ли сте сигурни?')}</h3>
        <p class="sitno">{t('Прегледали сте')} {dosegnuta} {t('од')} {ukupno} {t('страна. У лог се уписује и до које сте стране стигли.')}</p>
        <div class="red">
          <button onclick={() => (upozorenje = false)}>{t('Врати се на читање')}</button>
          <button class="glavno" onclick={() => izjasni('procitao', true)}>{t('Да, прочитао/ла сам')}</button>
        </div>
      </div>
    </div>
  {/if}
</div>

<style>
  .pregled { position: fixed; inset: 0; z-index: 100; background: #3b4250; display: flex; flex-direction: column; user-select: none; -webkit-user-select: none; }
  .vrh { background: var(--osnova); color: #e8eaee; display: flex; align-items: center; gap: 1rem; padding: 0.6rem 1.2rem; }
  .naslov { flex: 1; min-width: 0; }
  .naslov strong { display: block; font-family: var(--serif); font-weight: 500; font-size: 1.05rem; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
  .naslov .sitno { color: #aab3c2; gap: 0.5rem; }
  .broj { font-family: var(--serif); color: #d8c79e; }
  .id { font-family: ui-monospace, monospace; font-size: 0.85rem; color: #d8c79e; display: inline-flex; gap: 0.3rem; align-items: center; }
  .alati button:not(.ikonica) { background: transparent; color: #e8eaee; border-color: #48566c; }
  .ikonica { display: inline-grid; place-items: center; width: 36px; height: 36px; padding: 0; border: none; background: transparent; color: #c7ccd5; }
  .ikonica:hover { background: var(--osnova-2); color: #fff; }
  .strane { flex: 1; overflow: auto; padding: 1.2rem 1rem 2rem; display: flex; flex-direction: column; align-items: center; gap: 1rem; }
  .strana-dok { width: min(880px, 100%); box-shadow: 0 2px 14px rgba(0, 0, 0, 0.35); background: #fff; }
  .strana-dok :global(canvas) { display: block; width: 100%; height: auto; pointer-events: none; }
  .stanje { color: #e8eaee; }
  .napomena { color: #c7ccd5; font-size: 0.82rem; display: flex; gap: 0.35rem; align-items: center; }
  .dno { background: var(--povrsina); border-top: 1px solid var(--linija); padding: 0.65rem 1.2rem; display: flex; align-items: center; gap: 0.8rem; flex-wrap: wrap; }
  .dno.obavezno { background: var(--plava-svetla); border-top: 2px solid var(--osnova-2); }
  .poruka { display: inline-flex; align-items: center; gap: 0.4rem; font-weight: 500; color: var(--osnova); }
  .upozorenje { position: absolute; inset: 0; background: rgba(20, 26, 36, 0.55); display: grid; place-items: center; padding: 1rem; }
  .upozorenje .kartica { max-width: 480px; display: flex; flex-direction: column; gap: 0.6rem; }
  .upozorenje h3 { margin: 0; color: var(--zuta); flex-wrap: nowrap; align-items: flex-start; }
  @media (max-width: 640px) {
    .vrh { flex-wrap: wrap; padding: 0.5rem 0.8rem; }
    .dno { padding: 0.6rem 0.8rem; }
    .dno button { flex: 1 1 100%; justify-content: center; }
  }
</style>
