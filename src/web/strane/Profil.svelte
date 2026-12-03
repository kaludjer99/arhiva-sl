<script lang="ts">
  import { t, postaviPismo, podesavanja } from '../lib/pismo.svelte';
  import { api } from '../lib/api';
  import { sesija, jeAdmin } from '../lib/sesija.svelte';
  import Ikona from '../komponente/Ikona.svelte';
  import { idi } from '../lib/ruter.svelte';
  import { datumVreme } from '../lib/format';

  type Uredjaj = { id: number; kreirana: string; poslednja_aktivnost: string; ip: string; zemlja: string; uredjaj: string; ovaj: boolean; aktivna: boolean; ponistena: number };
  let uredjaji = $state<Uredjaj[] | null>(null);
  let sviUredjaji = $state(false);
  const ucitajUredjaje = () => api.get<{ uredjaji: Uredjaj[] }>('/ja/uredjaji').then((r) => (uredjaji = r.uredjaji));
  ucitajUredjaje();
  const prikazani = $derived((uredjaji ?? []).filter((u) => sviUredjaji || u.aktivna || u.ovaj));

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

  type Telo = { id: number; naziv: string; oznaka: string; ja_clan: boolean; pratim: boolean };
  let tela = $state<Telo[] | null>(null);
  let sacuvano = $state('');
  if (!jeAdmin()) api.get<{ tela: Telo[] }>('/tela').then((r) => (tela = r.tela));

  function javi(p: string) { sacuvano = p; setTimeout(() => { if (sacuvano === p) sacuvano = ''; }, 2500); }

  async function pismo(p: 'cir' | 'lat') {
    postaviPismo(p);
    await api.put('/ja/pismo', { pismo: p });
    if (sesija.ja) sesija.ja.korisnik.pismo = p;
    javi(t('Писмо је сачувано.'));
  }
  async function sazetak(v: 'da' | 'ne') {
    await api.put('/ja/sazetak', { sazetak: v });
    if (sesija.ja) sesija.ja.korisnik.dnevni_sazetak = v;
    javi(v === 'da' ? t('Дневни сажетак је укључен.') : t('Дневни сажетак је искључен.'));
  }
  async function prati(tl: Telo) {
    const r = await api.put<{ pratim: boolean }>(`/tela/${tl.id}/pracenje`, { prati: !tl.pratim });
    tl.pratim = r.pratim;
  }
</script>

<div class="strana uska">
  {#if sesija.ja}
    {@const k = sesija.ja.korisnik}
    <div class="red glava">
      <span class="avatar">{k.ime[0]}{k.prezime[0]}</span>
      <div>
        <h1>{k.ime} {k.prezime}</h1>
        <p class="sitno red">
          {#if jeAdmin()}<Ikona ime="stit" velicina={13} /> {t('Админ')}{:else}<Ikona ime="tela" velicina={13} /> {sesija.ja.tela.map((x) => x.naziv).join(', ') || t('није члан тела')}{/if}
          · {k.email}
        </p>
      </div>
    </div>

    {#if sacuvano}<p class="traka zelena" role="status"><Ikona ime="kvacica" /> {sacuvano}</p>{/if}

    <section class="kartica">
      <h2 class="red"><Ikona ime="sifra" velicina={20} /> {t('Писмо')}</h2>
      <p class="sitno">{t('Подразумевано је ћирилица. Избор се памти за ваш налог.')}</p>
      <div class="red">
        <label class="izbor"><input type="radio" name="pismo" checked={podesavanja.pismo === 'cir'} onchange={() => pismo('cir')} /> Ћирилица</label>
        <label class="izbor"><input type="radio" name="pismo" checked={podesavanja.pismo === 'lat'} onchange={() => pismo('lat')} /> Latinica</label>
      </div>
    </section>

    {#if !jeAdmin()}
      <section class="kartica">
        <h2 class="red"><Ikona ime="posta" velicina={20} /> {t('Дневни сажетак мејлом')}</h2>
        <p class="sitno">{t('Сваког јутра списак нових објава у телима која пратите. Без наслова и садржаја докумената.')}</p>
        <div class="red">
          <label class="izbor"><input type="radio" name="sazetak" checked={k.dnevni_sazetak === 'da'} onchange={() => sazetak('da')} /> {t('Укључен')}</label>
          <label class="izbor"><input type="radio" name="sazetak" checked={k.dnevni_sazetak !== 'da'} onchange={() => sazetak('ne')} /> {t('Искључен')}</label>
          <span class="razmak"></span>
          <a href="/posta" class="red"><Ikona ime="posta" velicina={14} /> {t('Моја пошта (демо)')}</a>
        </div>
      </section>

      <section class="kartica">
        <h2 class="red"><Ikona ime="zvono" velicina={20} /> {t('Праћење тела')}</h2>
        <p class="sitno">{t('Тело чији сте члан пратите увек. Остала тела можете да пратите: њихове објаве се виде у фиду „Праћена тела“ и у дневном сажетку.')}</p>
        {#if tela}
          <ul class="tela">
            {#each tela as tl (tl.id)}
              <li class="red">
                <a href="/telo/{tl.id}">{tl.naziv}</a>
                <span class="oznaka">{tl.oznaka}</span>
                <span class="razmak"></span>
                {#if tl.ja_clan}
                  <span class="oznaka zelena"><Ikona ime="kvacica" velicina={12} /> {t('Члан сте')}</span>
                {:else}
                  <label class="prekidac-polje">
                    <input type="checkbox" checked={tl.pratim} onchange={() => prati(tl)} />
                    {tl.pratim ? t('Пратите') : t('Не пратите')}
                  </label>
                {/if}
              </li>
            {/each}
          </ul>
        {/if}
      </section>
    {/if}

    <section class="kartica">
      <h2 class="red"><Ikona ime="stit" velicina={20} /> {t('Безбедност')}</h2>
      <h3 class="red"><Ikona ime="uredjaj" velicina={17} /> {t('Моји уређаји')}</h3>
      <p class="sitno">{t('Где сте пријављени. Ако неки уређај не препознајете, одјавите га и закључајте налог.')}</p>
      {#if uredjaji}
        <ul class="uredjaji">
          {#each prikazani as u (u.id)}
            <li class="red">
              <div>
                <strong>{u.uredjaj}</strong>
                {#if u.ovaj}<span class="oznaka zelena">{t('овај уређај')}</span>{:else if u.aktivna}<span class="oznaka plava">{t('активна сесија')}</span>{:else}<span class="oznaka">{t('завршена')}</span>{/if}
                <div class="sitno">{u.zemlja} · {u.ip} · {t('пријава')} {datumVreme(u.kreirana)} · {t('последња активност')} {datumVreme(u.poslednja_aktivnost)}</div>
              </div>
              <span class="razmak"></span>
              {#if u.aktivna || u.ovaj}<button class="tiho" onclick={() => odjaviUredjaj(u)}><Ikona ime="odjava" /> {t('Одјави')}</button>{/if}
            </li>
          {/each}
        </ul>
        {#if uredjaji.length > prikazani.length || sviUredjaji}
          <button class="tiho" onclick={() => (sviUredjaji = !sviUredjaji)}>{sviUredjaji ? t('Само активни') : t('Прикажи и раније пријаве')} ({uredjaji.length})</button>
        {/if}
      {/if}
      <h3 class="red"><Ikona ime="katanac" velicina={17} /> {t('Закључај мој налог')}</h3>
      <p class="sitno">{t('Ако мислите да је неко дошао до вашег налога: све сесије се одмах прекидају и нико, ни ви, не може да се пријави док администратор не откључа налог.')}</p>
      {#if !potvrdaZakljucavanja}
        <button class="opasno" onclick={() => (potvrdaZakljucavanja = true)}><Ikona ime="katanac" /> {t('Закључај мој налог')}</button>
      {:else}
        <div class="traka crvena">
          <p>{t('Сигурно? Бићете одјављени са свих уређаја.')}</p>
          <div class="red">
            <button class="opasno" onclick={zakljucajNalog}><Ikona ime="katanac" /> {t('Да, закључај')}</button>
            <button class="tiho" onclick={() => (potvrdaZakljucavanja = false)}>{t('Одустани')}</button>
          </div>
        </div>
      {/if}
    </section>
  {/if}
</div>

<style>
  .glava { gap: 1rem; margin-bottom: 1rem; }
  .glava h1 { margin: 0; }
  .glava p { margin: 0.2rem 0 0; gap: 0.35rem; }
  .avatar { width: 56px; height: 56px; border-radius: 50%; background: var(--osnova); color: #fff; display: grid; place-items: center; font-size: 1.2rem; font-weight: 600; }
  section { margin-bottom: 1rem; }
  section h2 { margin-top: 0; }
  .izbor { display: inline-flex; align-items: center; gap: 0.4rem; margin-right: 1.2rem; cursor: pointer; }
  .tela { list-style: none; padding: 0; margin: 0.6rem 0 0; }
  .tela li { padding: 0.5rem 0; border-bottom: 1px solid var(--linija); }
  .tela li:last-child { border-bottom: none; }
  h3 { margin: 1.2rem 0 0.3rem; font-size: 1rem; }
  .uredjaji { list-style: none; padding: 0; margin: 0.5rem 0; }
  .uredjaji li { padding: 0.55rem 0; border-bottom: 1px solid var(--linija); flex-wrap: nowrap; }
  .uredjaji li:last-child { border-bottom: none; }
  .traka p { margin: 0 0 0.5rem; }
  .prekidac-polje { display: inline-flex; align-items: center; gap: 0.4rem; font-size: 0.9rem; cursor: pointer; }
</style>
