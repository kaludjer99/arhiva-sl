<script lang="ts">
  // Čarobnjak za kačenje. PROTOTIP: ništa se ne šalje na server i ništa se ne čuva;
  // fajlovi ostaju u pregledaču (računa se samo SHA-256 da bi se videlo kako izgleda).
  import { t } from '../lib/pismo.svelte';
  import { api } from '../lib/api';
  import { sesija } from '../lib/sesija.svelte';
  import { datum, danasIso, TIP, VRSTA_TACKE, GLAS } from '../lib/format';
  import { sha256Hex } from '../../core/lanac';
  import Ikona from '../komponente/Ikona.svelte';

  type Glas = 'za' | 'protiv' | 'uzdrzan' | 'nije_glasao';
  type Glasanje = { predmet: string; prisutno: number; za: number; protiv: number; uzdrzani: number; ishod: 'usvojeno' | 'odbijeno'; poimenicno: boolean; glasovi: { ime: string; gost: boolean; glas: Glas }[]; gost: string };
  type Tacka = { naziv: string; opis: string; vrsta: 'informativna' | 'diskusija' | 'odlucivanje'; glasanja: Glasanje[] };
  type DeoCenzure = { opis: string; do: string };
  type Fajl = {
    ime: string; velicina: number; sha256: string; primer: boolean;
    tip: 'zapisnik' | 'odluka' | 'prilog' | 'saopstenje'; naslov: string; opis: string;
    cenzura: boolean; delovi: DeoCenzure[];
    preuzimanje: boolean; potvrdaCitanja: boolean; menja: string; vanSnage: string;
  };

  const KORACI = ['Тело и врста', 'Седница', 'Фајлови', 'Цензура', 'Опције', 'Преглед'];
  const DOZVOLJENO = /\.(pdf|docx?|xlsx?|pptx?|jpe?g|png)$/i;
  const MAKS = 50 * 1024 * 1024;

  const ja = sesija.ja!;
  const mojeTelo = ja.tela[0] ?? null;
  let telo = $state<any>(null);
  let korak = $state(0);
  let greska = $state('');
  let poslato = $state(false);

  let vrsta = $state<'sednica' | 'samostalni'>('sednica');
  const sad = new Date();
  let s = $state({ datum: danasIso(), vreme: '18:00', mesto: '', prisutno: 0, predsedavajuci: '', zapisnicar: '' });
  let tacke = $state<Tacka[]>([{ naziv: '', opis: '', vrsta: 'informativna', glasanja: [] }]);
  let fajlovi = $state<Fajl[]>([]);
  let citam = $state(false);

  if (mojeTelo) api.get<any>(`/tela/${mojeTelo.id}`).then((r) => {
    telo = r;
    s.prisutno = clanovi().length;
  }).catch((g) => (greska = g.message));

  const clanovi = () => (telo?.clanstva ?? []).filter((c: any) => !c.do);
  const godina = sad.getFullYear();
  const sledeciBroj = $derived(1 + Math.max(0, ...(telo?.sednice ?? []).filter((x: any) => x.godina === godina).map((x: any) => x.redni_broj)));
  const primerNaPotvrdi = $derived((telo?.sednice ?? []).find((x: any) => x.status === 'ceka_potvrdu'));

  function noviFajl(ime: string, velicina: number, sha256: string, primer: boolean): Fajl {
    const tip = vrsta === 'sednica' ? (fajlovi.some((f) => f.tip === 'zapisnik') ? 'prilog' : 'zapisnik') : 'saopstenje';
    return { ime, velicina, sha256, primer, tip, naslov: ime.replace(/\.[^.]+$/, '').replace(/[_-]+/g, ' '), opis: '', cenzura: false, delovi: [], preuzimanje: false, potvrdaCitanja: false, menja: '', vanSnage: '' };
  }
  async function dodajFajlove(lista: FileList | null | undefined) {
    if (!lista) return;
    greska = '';
    citam = true;
    try {
      for (const f of Array.from(lista)) {
        if (/^(audio|video)\//.test(f.type) || !DOZVOLJENO.test(f.name)) { greska = t(`Фајл „${f.name}“ није дозвољен. Дозвољени су PDF, Word, Excel, PowerPoint, JPG и PNG; звук и видео нису.`); continue; }
        if (f.size > MAKS) { greska = t(`Фајл „${f.name}“ је већи од 50 MB.`); continue; }
        fajlovi.push(noviFajl(f.name, f.size, await sha256Hex(new Uint8Array(await f.arrayBuffer())), false));
      }
    } finally { citam = false; }
  }
  function primerFajla() {
    const n = fajlovi.length;
    const ime = vrsta === 'sednica' ? (n === 0 ? `Записник_${mojeTelo?.oznaka}_${sledeciBroj}-${godina}.pdf` : `Прилог_${n}.pdf`) : 'Саопштење.pdf';
    fajlovi.push(noviFajl(ime, 240_000 + n * 31_000, '9f2c' + '0'.repeat(56) + String(n).padStart(4, '0'), true));
  }

  function dodajGlasanje(tk: Tacka) {
    tk.glasanja.push({ predmet: '', prisutno: s.prisutno, za: 0, protiv: 0, uzdrzani: 0, ishod: 'usvojeno', poimenicno: false, glasovi: [], gost: '' });
    tk.vrsta = 'odlucivanje';
  }
  function poimenicno(g: Glasanje) {
    if (g.poimenicno && !g.glasovi.length) g.glasovi = clanovi().map((c: any) => ({ ime: `${c.ime} ${c.prezime}`, gost: false, glas: 'za' as Glas }));
    prebroj(g);
  }
  function prebroj(g: Glasanje) {
    if (!g.poimenicno) return;
    g.za = g.glasovi.filter((x) => x.glas === 'za').length;
    g.protiv = g.glasovi.filter((x) => x.glas === 'protiv').length;
    g.uzdrzani = g.glasovi.filter((x) => x.glas === 'uzdrzan').length;
    g.prisutno = g.glasovi.length;
    g.ishod = g.za > g.prisutno / 2 ? 'usvojeno' : 'odbijeno';
  }
  function dodajGosta(g: Glasanje) {
    if (!g.gost.trim()) return;
    g.glasovi.push({ ime: g.gost.trim(), gost: true, glas: 'za' });
    g.gost = '';
    prebroj(g);
  }

  /** Šta nedostaje u trenutnom koraku (prazno = može dalje). */
  function provera(k: number): string {
    if (k === 0 && !mojeTelo) return 'Нисте члан ниједног тела, па не можете да качите.';
    if (k === 1 && vrsta === 'sednica') {
      if (!s.datum || !s.mesto.trim() || !s.predsedavajuci.trim() || !s.zapisnicar.trim()) return 'Попуните датум, место, председавајућег и записничара.';
      if (!tacke.length || tacke.some((x) => !x.naziv.trim())) return 'Свака тачка дневног реда мора да има назив.';
      if (tacke.some((x) => x.glasanja.some((g) => !g.predmet.trim()))) return 'Свако гласање мора да има предмет.';
      if (tacke.some((x) => x.glasanja.some((g) => g.za + g.protiv + g.uzdrzani > g.prisutno))) return 'Збир гласова не може бити већи од броја присутних.';
    }
    if (k === 2) {
      if (!fajlovi.length) return 'Додајте бар један фајл (или „Користи пример фајла“).';
      if (fajlovi.some((f) => !f.naslov.trim())) return 'Сваки документ мора да има наслов.';
      if (vrsta === 'sednica' && !fajlovi.some((f) => f.tip === 'zapisnik')) return 'Седница мора да има записник.';
    }
    if (k === 3 && fajlovi.some((f) => f.cenzura && (!f.delovi.length || f.delovi.some((d) => !d.do || d.do <= danasIso())))) return 'Сваки цензурисани део мора да има рок у будућности.';
    return '';
  }
  const poruka = $derived(provera(korak));
  function dalje() { if (!poruka) { korak++; window.scrollTo(0, 0); } }
  const kb = (n: number) => (n > 1024 * 1024 ? `${(n / 1024 / 1024).toFixed(1)} MB` : `${Math.round(n / 1024)} KB`);
</script>

<div class="strana uska">
  <h1 class="red"><Ikona ime="dodaj" velicina={28} /> {t('Окачи')}</h1>
  <p class="traka plava"><Ikona ime="info" /> {t('Ово је демо: можете проћи све кораке, али ништа се не шаље ни не чува.')}</p>

  <ol class="koraci" aria-label={t('Кораци')}>
    {#each KORACI as k, i (k)}
      <li class:aktivan={i === korak} class:gotov={i < korak}>
        <button class="tiho" disabled={i > korak || poslato} onclick={() => (korak = i)}><span class="broj">{i < korak ? '✓' : i + 1}</span> <span class="naziv">{t(k)}</span></button>
      </li>
    {/each}
  </ol>

  {#if poslato}
    <section class="kartica gotovo">
      <h2 class="red"><Ikona ime="info" velicina={24} /> {t('Ово је демо.')}</h2>
      <p>{t('У правом систему')} {vrsta === 'sednica' ? t('седница би сада чекала') : t('документ би сада чекао')} {t('потврду другог члана тела')} {mojeTelo?.naziv}. {t('Ништа није сачувано.')}</p>
      <p>{t('Остали чланови тела би добили обавештење (звонце и мејл), а први ко потврди да се унети подаци слажу са документом објављује га. Ви сами не можете да потврдите своје качење.')}</p>
      <div class="red">
        {#if primerNaPotvrdi}<a class="dugme glavno" href="/sednica/{primerNaPotvrdi.id}"><Ikona ime="sat" /> {t('Погледајте пример који чека потврду')}</a>
        {:else}<a class="dugme glavno" href="/telo/{mojeTelo?.id}">{t('Назад на тело')}</a>{/if}
        <button onclick={() => location.reload()}>{t('Почни испочетка')}</button>
      </div>
    </section>
  {:else if !mojeTelo}
    <p class="traka zuta">{t('Нисте члан ниједног тела, па не можете да качите.')}</p>
  {:else if telo}
    <section class="kartica korak">
      {#if korak === 0}
        <h2>{t('Тело и врста')}</h2>
        <p>{t('Качите за тело')} <strong>{mojeTelo.naziv}</strong> <span class="oznaka">{mojeTelo.oznaka}</span>. {t('Можете да качите само за тело чији сте члан.')}</p>
        <fieldset>
          <legend>{t('Шта качите?')}</legend>
          <label class="izbor"><input type="radio" bind:group={vrsta} value="sednica" /> <span><strong>{t('Седницу')}</strong><br /><span class="sitno">{t('записник, тачке дневног реда, гласања, одлуке и прилози')}</span></span></label>
          <label class="izbor"><input type="radio" bind:group={vrsta} value="samostalni" /> <span><strong>{t('Самосталан документ')}</strong><br /><span class="sitno">{t('саопштење, прилог или одлука ван седнице')}</span></span></label>
        </fieldset>
        {#if clanovi().length < 2}<p class="traka zuta"><Ikona ime="upozorenje" /> {t('Тело има само једног члана: објаву нема ко да потврди. Обратите се администратору.')}</p>{/if}

      {:else if korak === 1}
        {#if vrsta === 'samostalni'}
          <h2>{t('Седница')}</h2>
          <p>{t('Самосталан документ не припада седници. Наслов, врсту и опис уносите у следећем кораку, уз фајл.')}</p>
        {:else}
          <h2>{mojeTelo.naziv}, {sledeciBroj}. {t('седница у')} {godina}.</h2>
          <p class="sitno">{t('Редни број се додељује аутоматски, по телу и години.')}</p>
          <div class="mreza">
            <label>{t('Датум')}<input type="date" bind:value={s.datum} max={danasIso()} /></label>
            <label>{t('Време')}<input type="time" bind:value={s.vreme} /></label>
            <label class="siroko">{t('Место (или „онлајн“)')}<input bind:value={s.mesto} /></label>
            <label>{t('Присутно на почетку')}<input type="number" min="0" bind:value={s.prisutno} /></label>
            <label>{t('Председавајући/а')}<input bind:value={s.predsedavajuci} list="clanovi" /></label>
            <label>{t('Записничар/ка')}<input bind:value={s.zapisnicar} list="clanovi" /></label>
          </div>
          <datalist id="clanovi">{#each clanovi() as c (c.korisnik_id)}<option value="{c.ime} {c.prezime}"></option>{/each}</datalist>

          <h3>{t('Дневни ред')}</h3>
          {#each tacke as tk, i (i)}
            <div class="tacka">
              <div class="red">
                <strong>{i + 1}.</strong>
                <input class="naziv-tacke" bind:value={tk.naziv} placeholder={t('Назив тачке')} />
                <select bind:value={tk.vrsta}>{#each Object.entries(VRSTA_TACKE) as [k, v] (k)}<option value={k}>{t(v)}</option>{/each}</select>
                <button class="tiho" title={t('Уклони тачку')} disabled={tacke.length === 1} onclick={() => tacke.splice(i, 1)}><Ikona ime="povuceno" /></button>
              </div>
              <textarea bind:value={tk.opis} rows="2" placeholder={t('Опис (није обавезно)')}></textarea>
              {#each tk.glasanja as g, j (j)}
                <div class="glasanje">
                  <div class="red">
                    <Ikona ime="glasanje" />
                    <input class="naziv-tacke" bind:value={g.predmet} placeholder={t('Предмет гласања')} />
                    <button class="tiho" title={t('Уклони гласање')} onclick={() => tk.glasanja.splice(j, 1)}><Ikona ime="povuceno" /></button>
                  </div>
                  <div class="red brojevi">
                    <label>{t('присутно')}<input type="number" min="0" bind:value={g.prisutno} disabled={g.poimenicno} /></label>
                    <label>{t('за')}<input type="number" min="0" bind:value={g.za} disabled={g.poimenicno} /></label>
                    <label>{t('против')}<input type="number" min="0" bind:value={g.protiv} disabled={g.poimenicno} /></label>
                    <label>{t('уздржано')}<input type="number" min="0" bind:value={g.uzdrzani} disabled={g.poimenicno} /></label>
                    <label>{t('исход')}<select bind:value={g.ishod}><option value="usvojeno">{t('усвојено')}</option><option value="odbijeno">{t('одбијено')}</option></select></label>
                  </div>
                  <label class="red"><input type="checkbox" bind:checked={g.poimenicno} onchange={() => poimenicno(g)} /> {t('Поименично гласање (збир се рачуна из списка)')}</label>
                  {#if g.poimenicno}
                    <table class="poimenicno">
                      <tbody>
                        {#each g.glasovi as gl, x (x)}
                          <tr>
                            <td>{gl.ime} {#if gl.gost}<span class="oznaka">{t('није корисник система')}</span>{/if}</td>
                            <td><select bind:value={gl.glas} onchange={() => prebroj(g)}>{#each Object.entries(GLAS) as [k, v] (k)}<option value={k}>{t(v)}</option>{/each}</select></td>
                          </tr>
                        {/each}
                      </tbody>
                    </table>
                    <form class="red" onsubmit={(e) => { e.preventDefault(); dodajGosta(g); }}>
                      <input bind:value={g.gost} placeholder={t('Име госта (није корисник система)')} />
                      <button>{t('Додај госта')}</button>
                    </form>
                  {/if}
                </div>
              {/each}
              <button class="tiho" onclick={() => dodajGlasanje(tk)}><Ikona ime="dodaj" /> {t('Додај гласање')}</button>
            </div>
          {/each}
          <button onclick={() => tacke.push({ naziv: '', opis: '', vrsta: 'informativna', glasanja: [] })}><Ikona ime="dodaj" /> {t('Додај тачку')}</button>
          <p class="sitno"><Ikona ime="info" /> {t('Уз ове податке на седници ће писати „Унето ручно. Меродаван је текст документа.“')}</p>
        {/if}

      {:else if korak === 2}
        <h2>{t('Фајлови')}</h2>
        <label class="zona">
          <input type="file" multiple accept=".pdf,.doc,.docx,.xls,.xlsx,.ppt,.pptx,.jpg,.jpeg,.png" onchange={(e) => dodajFajlove((e.currentTarget as HTMLInputElement).files)} />
          <Ikona ime="otpremi" velicina={28} />
          <strong>{citam ? t('Читам фајл…') : t('Изаберите фајлове')}</strong>
          <span class="sitno">{t('PDF, Word, Excel, PowerPoint, JPG или PNG, до 50 MB. Звук и видео нису дозвољени.')}</span>
        </label>
        <button onclick={primerFajla}><Ikona ime="dokument" /> {t('Користи пример фајла')}</button>
        {#each fajlovi as f, i (i)}
          <div class="fajl">
            <div class="red">
              <Ikona ime="dokument" />
              <strong>{f.ime}</strong>
              <span class="sitno">{kb(f.velicina)}{f.primer ? ` · ${t('пример')}` : ''}</span>
              <span class="razmak"></span>
              <button class="tiho" title={t('Уклони')} onclick={() => fajlovi.splice(i, 1)}><Ikona ime="povuceno" /></button>
            </div>
            <div class="mreza">
              <label>{t('Врста')}<select bind:value={f.tip}>{#each Object.entries(TIP) as [k, v] (k)}<option value={k}>{t(v)}</option>{/each}</select></label>
              <label class="siroko">{t('Наслов')}<input bind:value={f.naslov} /></label>
              <label class="ceo">{t('Опис (није обавезно)')}<textarea rows="2" bind:value={f.opis}></textarea></label>
            </div>
            {#if !f.primer}<p class="sitno hash">SHA-256: {f.sha256}</p>{/if}
          </div>
        {/each}
        <p class="sitno">{t('Број документа (нпр. одлуке')} {mojeTelo.oznaka}-{godina}-NNN) {t('додељује се тек при објави, редом и без рупа.')}</p>

      {:else if korak === 3}
        <h2>{t('Цензура')}</h2>
        <p>{t('Делове документа можете сакрити до одређеног датума. До тада оригинал видите само ви; остали чланови, потврђивач и администратор виде цензурисану верзију. Сваки део има свој рок.')}</p>
        {#each fajlovi as f, i (i)}
          <div class="fajl">
            <label class="red"><input type="checkbox" bind:checked={f.cenzura} onchange={() => { if (f.cenzura && !f.delovi.length) f.delovi.push({ opis: '', do: '' }); }} /> <strong>{f.naslov}</strong> {t('садржи делове које треба сакрити')}</label>
            {#if f.cenzura}
              {#each f.delovi as d, j (j)}
                <div class="red deo">
                  <span class="sitno">{t('Део')} {j + 1}</span>
                  <input bind:value={d.opis} placeholder={t('Опис за вас (нпр. „износи у тачки 3“)')} />
                  <label class="red">{t('скривен до')} <input type="date" bind:value={d.do} min={danasIso()} /></label>
                  <button class="tiho" title={t('Уклони део')} disabled={f.delovi.length === 1} onclick={() => f.delovi.splice(j, 1)}><Ikona ime="povuceno" /></button>
                </div>
              {/each}
              <button class="tiho" onclick={() => f.delovi.push({ opis: '', do: '' })}><Ikona ime="dodaj" /> {t('Још један део')}</button>
              <p class="traka zuta sitno"><Ikona ime="olovka" /> {t('У правом систему овде се отвара едитор у коме се на странама означавају делови за сакривање (црна поља). У прототипу се цензурисане верзије не праве.')}</p>
            {/if}
          </div>
        {/each}

      {:else if korak === 4}
        <h2>{t('Опције')}</h2>
        {#each fajlovi as f, i (i)}
          <div class="fajl">
            <strong>{t(TIP[f.tip])}: {f.naslov}</strong>
            <label class="red"><input type="checkbox" bind:checked={f.preuzimanje} /> {t('Дозволи преузимање')} <span class="sitno">({t('увек PDF са жигом и именом онога ко преузима')})</span></label>
            <label class="red"><input type="checkbox" bind:checked={f.potvrdaCitanja} /> {t('Захтева потврду читања')} <span class="sitno">({t('свако ко отвори мора да се изјасни да ли је прочитао')})</span></label>
            {#if f.tip === 'odluka'}
              <div class="mreza">
                <label>{t('Мења одлуку (број)')}<input bind:value={f.menja} placeholder="{mojeTelo.oznaka}-2026-001" /></label>
                <label>{t('Ставља ван снаге одлуку (број)')}<input bind:value={f.vanSnage} placeholder="{mojeTelo.oznaka}-2025-004" /></label>
              </div>
            {/if}
          </div>
        {/each}

      {:else}
        <h2>{t('Преглед')}</h2>
        <dl class="pregled">
          <dt>{t('Тело')}</dt><dd>{mojeTelo.naziv}</dd>
          {#if vrsta === 'sednica'}
            <dt>{t('Седница')}</dt><dd>{sledeciBroj}. {t('седница у')} {godina}. · {datum(s.datum + 'T12:00:00Z')} {s.vreme} · {s.mesto}</dd>
            <dt>{t('Присутно')}</dt><dd>{s.prisutno} · {t('председава')} {s.predsedavajuci} · {t('записник води')} {s.zapisnicar}</dd>
            <dt>{t('Дневни ред')}</dt>
            <dd><ol>{#each tacke as tk, i (i)}<li>{tk.naziv} <span class="sitno">({t(VRSTA_TACKE[tk.vrsta])}{tk.glasanja.length ? `, ${t('гласања')}: ${tk.glasanja.length}` : ''})</span>
              {#each tk.glasanja as g, j (j)}<div class="sitno">{g.predmet} · {g.za} {t('за')}, {g.protiv} {t('против')}, {g.uzdrzani} {t('уздржано')} · {g.ishod === 'usvojeno' ? t('усвојено') : t('одбијено')}{g.poimenicno ? ` · ${t('поименично')}` : ''}</div>{/each}
            </li>{/each}</ol></dd>
          {/if}
          <dt>{t('Документи')}</dt>
          <dd><ul>{#each fajlovi as f, i (i)}<li>
            <strong>{t(TIP[f.tip])}</strong>: {f.naslov} <span class="sitno">({f.ime})</span>
            <div class="red oznake">
              {#if f.cenzura}<span class="oznaka akcent"><Ikona ime="katanac" velicina={11} /> {t('Цензурисано до')} {f.delovi.map((d) => datum(d.do + 'T12:00:00Z')).join(', ')}</span>{/if}
              {#if f.potvrdaCitanja}<span class="oznaka plava"><Ikona ime="citanje" velicina={11} /> {t('Захтева потврду читања')}</span>{/if}
              <span class="oznaka">{f.preuzimanje ? t('преузимање дозвољено') : t('само преглед')}</span>
              {#if f.menja}<span class="oznaka">{t('мења')} {f.menja}</span>{/if}
              {#if f.vanSnage}<span class="oznaka crvena">{t('ставља ван снаге')} {f.vanSnage}</span>{/if}
            </div>
          </li>{/each}</ul></dd>
        </dl>
        <p class="sitno">{t('После слања објава чека потврду другог члана тела. Тек после потврде добија број, улази у лог и фид.')}</p>
      {/if}
    </section>

    {#if greska}<p class="traka crvena" role="alert">{greska}</p>{/if}
    {#if poruka && korak > 0}<p class="sitno upozorenje-korak"><Ikona ime="info" /> {t(poruka)}</p>{/if}
    <div class="red dugmad">
      {#if korak > 0}<button onclick={() => korak--}><Ikona ime="nazad" /> {t('Назад')}</button>{/if}
      <span class="razmak"></span>
      {#if korak < KORACI.length - 1}
        <button class="glavno" disabled={!!poruka} onclick={dalje}>{t('Даље')} <Ikona ime="strelica" /></button>
      {:else}
        <button class="glavno" onclick={() => { poslato = true; window.scrollTo(0, 0); }}><Ikona ime="posalji" /> {t('Пошаљи на потврду')}</button>
      {/if}
    </div>
  {/if}
</div>

<style>
  .koraci { list-style: none; padding: 0; margin: 1.2rem 0; display: flex; gap: 0.2rem; flex-wrap: wrap; counter-reset: k; }
  .koraci button { display: inline-flex; align-items: center; gap: 0.4rem; font-size: 0.88rem; padding: 0.3rem 0.5rem; }
  .koraci button:disabled { opacity: 1; color: var(--tekst-3); }
  .broj { width: 22px; height: 22px; border-radius: 50%; display: inline-grid; place-items: center; font-size: 0.78rem; border: 1px solid var(--linija-jaka); }
  .aktivan .broj { background: var(--osnova); color: #fff; border-color: var(--osnova); }
  .aktivan .naziv { font-weight: 600; }
  .gotov .broj { background: var(--zelena-svetla); color: var(--zelena); border-color: #bcd8c7; }
  .korak h2 { margin-top: 0; }
  fieldset { border: none; padding: 0; margin: 0; display: flex; flex-direction: column; gap: 0.6rem; }
  legend { font-weight: 500; margin-bottom: 0.4rem; }
  .izbor { display: flex; gap: 0.6rem; align-items: flex-start; border: 1px solid var(--linija); border-radius: var(--r); padding: 0.7rem 0.9rem; cursor: pointer; }
  .izbor:has(input:checked) { border-color: var(--akcent); background: var(--akcent-svetao); }
  .mreza { display: grid; grid-template-columns: repeat(3, 1fr); gap: 0.7rem 1rem; margin: 0.6rem 0; }
  .mreza label { display: flex; flex-direction: column; gap: 0.25rem; font-size: 0.85rem; color: var(--tekst-2); }
  .mreza .siroko { grid-column: span 2; }
  .mreza .ceo { grid-column: 1 / -1; }
  h3 { margin: 1.4rem 0 0.5rem; }
  .tacka { border-left: 2px solid var(--linija-jaka); padding: 0.4rem 0 0.6rem 0.9rem; margin-bottom: 0.8rem; display: flex; flex-direction: column; gap: 0.4rem; align-items: flex-start; }
  .tacka > .red, .tacka textarea { width: 100%; }
  .naziv-tacke { flex: 1; min-width: 180px; }
  .tacka select { width: auto; }
  .glasanje { background: var(--povrsina-2); border-radius: var(--r); padding: 0.6rem 0.8rem; width: 100%; display: flex; flex-direction: column; gap: 0.45rem; }
  .brojevi label { display: flex; flex-direction: column; font-size: 0.78rem; color: var(--tekst-2); gap: 0.15rem; }
  .brojevi input { width: 80px; }
  .brojevi select { width: auto; }
  .poimenicno { max-width: 480px; }
  .poimenicno td { padding: 0.2rem 0.4rem; }
  .zona { border: 2px dashed var(--linija-jaka); border-radius: var(--r); padding: 1.4rem 1rem; display: flex; flex-direction: column; align-items: center; gap: 0.35rem; text-align: center; cursor: pointer; margin-bottom: 0.6rem; color: var(--tekst-2); }
  .zona:hover { border-color: var(--akcent); background: var(--akcent-svetao); }
  .zona input { position: absolute; width: 1px; height: 1px; opacity: 0; }
  .zona strong { color: var(--tekst); }
  .fajl { border: 1px solid var(--linija); border-radius: var(--r); padding: 0.7rem 0.9rem; margin-top: 0.7rem; display: flex; flex-direction: column; gap: 0.4rem; }
  .hash { font-family: ui-monospace, monospace; word-break: break-all; margin: 0; }
  .deo input:not([type='date']) { flex: 1; min-width: 160px; }
  .deo input[type='date'] { width: auto; }
  .pregled { display: grid; grid-template-columns: auto 1fr; gap: 0.6rem 1.2rem; }
  .pregled dt { color: var(--tekst-2); font-size: 0.88rem; }
  .pregled dd { margin: 0; }
  .pregled ol, .pregled ul { margin: 0; padding-left: 1.2rem; }
  .pregled li { margin-bottom: 0.4rem; }
  .oznake { gap: 0.3rem; margin-top: 0.2rem; }
  .dugmad { margin-top: 1rem; }
  .upozorenje-korak { margin: 0.8rem 0 0; color: var(--tekst-2); }
  .gotovo { border-color: var(--akcent); }
  .gotovo h2 { margin-top: 0; }
  @media (max-width: 640px) {
    .mreza { grid-template-columns: 1fr 1fr; }
    .mreza .siroko { grid-column: 1 / -1; }
    .koraci .naziv { display: none; }
    .koraci .aktivan .naziv { display: inline; }
  }
</style>
