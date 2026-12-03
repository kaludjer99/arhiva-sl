<script lang="ts">
  import { t, postaviPismo, podesavanja } from '../lib/pismo.svelte';
  import { api } from '../lib/api';
  import { sesija, jeAdmin } from '../lib/sesija.svelte';
  import Ikona from '../komponente/Ikona.svelte';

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
      <p class="sitno">{t('„Моји уређаји“ и „Закључај мој налог“ стижу у следећој фази прототипа.')}</p>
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
  .prekidac-polje { display: inline-flex; align-items: center; gap: 0.4rem; font-size: 0.9rem; cursor: pointer; }
</style>
