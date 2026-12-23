<script lang="ts">
  import { t, postaviPismo, podesavanja } from '../lib/pismo.svelte';
  import { api } from '../lib/api';
  import { sesija, jeAdmin } from '../lib/sesija.svelte';
  import Ikona from '../komponente/Ikona.svelte';
  import IzborGrupa, { type Grupa } from '../komponente/IzborGrupa.svelte';
  import { idi } from '../lib/ruter.svelte';
  import { datumVreme } from '../lib/format';

  type Uredjaj = { id: number; kreirana: string; poslednja_aktivnost: string; ip: string; zemlja: string; uredjaj: string; ovaj: boolean; aktivna: boolean; ponistena: number };
  let uredjaji = $state<Uredjaj[] | null>(null);
  let sviUredjaji = $state(false);
  const ucitajUredjaje = () => api.get<{ uredjaji: Uredjaj[] }>('/ja/uredjaji').then((r) => (uredjaji = r.uredjaji));
  ucitajUredjaje();
  const prikazani = $derived((uredjaji ?? []).filter((u) => sviUredjaji || u.aktivna || u.ovaj));

  // Greška se kaže korisniku, a prekidač se vraća na ono što je sačuvano.
  let greska = $state('');
  async function radi(f: () => Promise<unknown>) {
    greska = '';
    try { await f(); } catch (g: any) { greska = g.message; }
  }

  async function odjaviUredjaj(u: Uredjaj) {
    const r = await api.post<{ ovaj: boolean }>(`/ja/uredjaji/${u.id}/odjavi`);
    if (r.ovaj) { sesija.ja = null; idi('/nalozi', true); return; }
    javi(t('Уређај је одјављен.'));
    ucitajUredjaje();
  }
  let potvrdaZakljucavanja = $state(false);
  async function zakljucajNalog() {
    await api.post('/ja/zakljucaj');
    sesija.ja = null;
    idi('/nalozi', true);
  }

  type Telo = { id: number; naziv: string; oznaka: string; ja_clan: boolean; pratim: boolean; grupe: Grupa[] };
  let tela = $state<Telo[] | null>(null);
  let sacuvano = $state('');
  if (!jeAdmin()) api.get<{ tela: Telo[] }>('/tela').then((r) => (tela = r.tela));

  function javi(p: string) { sacuvano = p; setTimeout(() => { if (sacuvano === p) sacuvano = ''; }, 2500); }

  async function pismo(p: 'cir' | 'lat') {
    await api.put('/ja/pismo', { pismo: p });
    postaviPismo(p);
    if (sesija.ja) sesija.ja.korisnik.pismo = p;
    javi(t('Писмо је сачувано.'));
  }
  async function sazetak(v: 'da' | 'ne') {
    await api.put('/ja/sazetak', { sazetak: v });
    if (sesija.ja) sesija.ja.korisnik.dnevni_sazetak = v;
    javi(v === 'da' ? t('Дневни сажетак је укључен.') : t('Дневни сажетак је искључен.'));
  }
  async function odjava() {
    await api.post('/demo/odjava');
    sesija.ja = null;
    idi('/nalozi', true);
  }
  async function prati(tl: Telo) {
    const r = await api.put<{ pratim: boolean }>(`/tela/${tl.id}/pracenje`, { prati: !tl.pratim });
    tl.pratim = r.pratim;
  }
</script>

{#snippet prekidac(ukljucen: boolean, naziv: string, promeni: () => Promise<unknown>)}
  <button type="button" class="prekidac" role="switch" aria-checked={ukljucen} aria-label={naziv} onclick={() => radi(promeni)}><span></span></button>
{/snippet}

<div class="strana">
  {#if sesija.ja}
    {@const k = sesija.ja.korisnik}
    <header class="kartica glava">
      <span class="avatar" class:admin={jeAdmin()} aria-hidden="true">{k.ime[0]}{k.prezime[0]}</span>
      <div class="ko">
        <h1>{k.ime} {k.prezime}</h1>
        <div class="red podaci">
          {#if jeAdmin()}<span class="oznaka akcent"><Ikona ime="stit" velicina={12} /> {t('Админ')}</span>
          {:else}
            {#each sesija.ja.tela as x (x.id)}<a class="oznaka plava" href="/telo/{x.id}"><Ikona ime="tela" velicina={12} /> {x.naziv}</a>
            {:else}<span class="oznaka">{t('Нисте члан тела')}</span>{/each}
          {/if}
          <span class="sitno">{k.email}</span>
        </div>
      </div>
      <button onclick={() => radi(odjava)}><Ikona ime="odjava" /> {t('Одјава')}</button>
    </header>

    {#if greska}<p class="traka crvena" role="alert">{greska}</p>{/if}

    <div class="raspored">
      <div class="kolona">
        <section class="kartica">
          <h2>{t('Подешавања')}</h2>
          <div class="stavka">
            <div><strong>{t('Писмо')}</strong><p class="sitno">{t('Памти се за ваш налог.')}</p></div>
            <div class="dvoje" role="group" aria-label={t('Писмо')}>
              <button aria-pressed={podesavanja.pismo === 'cir'} onclick={() => radi(() => pismo('cir'))}>Ћирилица</button>
              <button aria-pressed={podesavanja.pismo === 'lat'} onclick={() => radi(() => pismo('lat'))}>Latinica</button>
            </div>
          </div>
          {#if !jeAdmin()}
            <div class="stavka">
              <div><strong>{t('Дневни сажетак мејлом')}</strong><p class="sitno">{t('Сваког јутра списак нових објава у телима која пратите. Без наслова и садржаја докумената.')}</p></div>
              {@render prekidac(k.dnevni_sazetak === 'da', t('Дневни сажетак мејлом'), () => sazetak(k.dnevni_sazetak === 'da' ? 'ne' : 'da'))}
            </div>
          {/if}
          <div class="stavka">
            <div><strong>{t('Моја пошта')}</strong><p class="sitno">{t('Мејлови које би вам систем послао. У демоу се не шаљу.')}</p></div>
            <a class="dugme" href="/posta">{t('Отвори')}</a>
          </div>
        </section>

        {#if !jeAdmin()}
          <section class="kartica">
            <h2>{t('Праћење тела')}</h2>
            <p class="sitno">{t('Објаве тела која пратите виде се у фиду и у дневном сажетку. Своје тело пратите увек.')}</p>
            {#each tela ?? [] as tl (tl.id)}
              <div class="stavka" class:sa-grupama={tl.grupe.length && !tl.ja_clan}>
                <div class="red"><a href="/telo/{tl.id}">{tl.naziv}</a> <span class="oznaka">{tl.oznaka}</span></div>
                {#if tl.ja_clan}<span class="oznaka zelena"><Ikona ime="kvacica" velicina={12} /> {t('Члан сте')}</span>
                {:else if tl.grupe.length}<span class="sitno">{t('Пратите')} {tl.grupe.filter((g) => g.pratim).length} / {tl.grupe.length}</span>
                  <div class="izbor-grupa"><IzborGrupa teloId={tl.id} grupe={tl.grupe} onpromena={(r) => { tl.pratim = r.pratim; tl.grupe = r.grupe; }} /></div>
                {:else}{@render prekidac(tl.pratim, `${t('Прати')}: ${tl.naziv}`, () => prati(tl))}{/if}
              </div>
            {/each}
          </section>
        {/if}
      </div>

      <div class="kolona">
        <section class="kartica">
          <h2>{t('Моји уређаји')}</h2>
          <p class="sitno">{t('Где сте пријављени. Ако неки уређај не препознајете, одјавите га и закључајте налог.')}</p>
          {#each prikazani as u (u.id)}
            <div class="stavka">
              <div>
                <div class="red"><strong>{u.uredjaj}</strong>
                  {#if u.ovaj}<span class="oznaka zelena">{t('овај уређај')}</span>{:else if u.aktivna}<span class="oznaka plava">{t('активан')}</span>{:else}<span class="oznaka">{t('завршено')}</span>{/if}
                </div>
                <p class="sitno">{t('Последња активност')} {datumVreme(u.poslednja_aktivnost)}<br />{t('Пријава')} {datumVreme(u.kreirana)} · {u.zemlja} · {u.ip}</p>
              </div>
              {#if u.aktivna && !u.ovaj}<button onclick={() => radi(() => odjaviUredjaj(u))}>{t('Одјави')}</button>{/if}
            </div>
          {/each}
          {#if uredjaji && (uredjaji.length > prikazani.length || sviUredjaji)}
            <button class="tiho ranije" onclick={() => (sviUredjaji = !sviUredjaji)}>{sviUredjaji ? t('Само активни') : `${t('Прикажи и раније пријаве')} (${uredjaji.length - prikazani.length})`}</button>
          {/if}
        </section>

        <section class="kartica">
          <h2>{t('Закључавање налога')}</h2>
          <p class="sitno">{t('Ако мислите да је неко дошао до вашег налога: све сесије се одмах прекидају и нико, ни ви, не може да се пријави док администратор не откључа налог.')}</p>
          {#if !potvrdaZakljucavanja}
            <button class="opasno" onclick={() => (potvrdaZakljucavanja = true)}><Ikona ime="katanac" /> {t('Закључај мој налог')}</button>
          {:else}
            <div class="traka crvena">
              <p>{t('Сигурно? Бићете одјављени са свих уређаја.')}</p>
              <div class="red">
                <button class="opasno" onclick={() => radi(zakljucajNalog)}><Ikona ime="katanac" /> {t('Да, закључај')}</button>
                <button class="tiho" onclick={() => (potvrdaZakljucavanja = false)}>{t('Одустани')}</button>
              </div>
            </div>
          {/if}
        </section>
      </div>
    </div>
  {/if}
</div>

<!-- Poruka je preko strane, da se sadržaj ne pomera. -->
<div class="poruka" role="status">{#if sacuvano}<p><Ikona ime="kvacica" /> {sacuvano}</p>{/if}</div>

<style>
  .glava { display: flex; align-items: center; gap: 1.1rem; margin-bottom: 1rem; }
  .ko { flex: 1; min-width: 0; }
  .glava h1 { margin: 0 0 0.35rem; font-size: 1.5rem; }
  .podaci { gap: 0.4rem 0.7rem; }
  .podaci .sitno { overflow-wrap: anywhere; }
  .podaci .oznaka { white-space: normal; text-decoration: none; }
  a.oznaka:hover { text-decoration: underline; }
  .avatar { width: 60px; height: 60px; flex-shrink: 0; border-radius: 50%; background: var(--osnova); color: #fff; display: grid; place-items: center; font-size: 1.25rem; font-weight: 600; }
  .avatar.admin { background: #c9a85a; color: var(--osnova); }
  .raspored { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 1rem; align-items: start; }
  .kolona { display: grid; gap: 1rem; }
  h2 { font-size: 1.15rem; margin: 0 0 0.4rem; }
  .stavka { display: flex; align-items: center; justify-content: space-between; gap: 1rem; padding: 0.75rem 0; border-top: 1px solid var(--linija); }
  h2 + .stavka { border-top: none; }
  .stavka:last-child { padding-bottom: 0; }
  .stavka > :first-child { min-width: 0; }
  .stavka > :last-child { flex-shrink: 0; }
  .sa-grupama { flex-wrap: wrap; row-gap: 0.6rem; }
  .stavka > .izbor-grupa { flex: 1 0 100%; }
  .stavka p { margin: 0.1rem 0 0; }
  strong { font-weight: 500; }
  .dvoje { display: inline-flex; }
  .dvoje button { padding: 0.35em 0.8em; font-size: 0.88rem; border-radius: 0; }
  .dvoje button:first-child { border-radius: var(--r) 0 0 var(--r); }
  .dvoje button:last-child { border-radius: 0 var(--r) var(--r) 0; border-left: none; }
  .dvoje button[aria-pressed='true'] { background: var(--osnova); border-color: var(--osnova); color: #fff; }
  .prekidac { width: 44px; height: 24px; padding: 2px; border-radius: 999px; background: var(--linija-jaka); border: 1px solid var(--tekst-3); }
  .prekidac span { width: 18px; height: 18px; border-radius: 50%; background: #fff; transition: transform 0.15s; }
  .prekidac[aria-checked='true'] { background: var(--zelena); border-color: var(--zelena); }
  .prekidac[aria-checked='true'] span { transform: translateX(20px); }
  .ranije { margin: 0.4rem 0 0 -0.6em; }
  .traka p { margin: 0 0 0.5rem; }
  .poruka { position: fixed; bottom: 1.5rem; left: 0; right: 0; display: flex; justify-content: center; pointer-events: none; z-index: 40; }
  .poruka p { margin: 0; padding: 0.6rem 1rem; border-radius: var(--r); background: var(--osnova); color: #fff; font-size: 0.93rem; box-shadow: 0 4px 14px rgba(0, 0, 0, 0.25); }
  @media (max-width: 860px) { .raspored { grid-template-columns: minmax(0, 1fr); } }
  @media (max-width: 560px) {
    .glava { flex-wrap: wrap; }
    .glava > button { width: 100%; justify-content: center; }
    .avatar { width: 48px; height: 48px; font-size: 1.05rem; }
    .ko { flex-basis: 60%; }
  }
</style>
