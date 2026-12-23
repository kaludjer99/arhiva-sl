<script lang="ts">
  import Ikona from '../komponente/Ikona.svelte';
  import { t } from '../lib/pismo.svelte';
  import { api } from '../lib/api';
  import { datum, mnozina } from '../lib/format';

  type Telo = { id: number; naziv: string; oznaka: string; opis: string; osnovano: string; status: string; clanova: number; sednica: number; ja_clan: boolean; pratim: boolean; grupe: { pratim: boolean }[] };
  let tela = $state<Telo[] | null>(null);
  api.get<{ tela: Telo[] }>('/tela').then((r) => (tela = r.tela));

  async function prati(tl: Telo) {
    const r = await api.put<{ pratim: boolean }>(`/tela/${tl.id}/pracenje`, { prati: !tl.pratim });
    tl.pratim = r.pratim;
  }
</script>

<div class="strana">
  <h1>{t('Тела')}</h1>
  <p class="sitno">{t('Архива свих тела је видљива свим корисницима. Тело чији сте члан пратите увек; остала можете да пратите по избору.')}</p>
  {#if tela}
    <div class="mreza">
      {#each tela as tl (tl.id)}
        <div class="kartica">
          <div class="red">
            <a class="naziv" href="/telo/{tl.id}">{tl.naziv}</a>
            <span class="oznaka">{tl.oznaka}</span>
            {#if tl.status === 'ugaseno'}<span class="oznaka">{t('Угашено')}</span>{/if}
            <span class="razmak"></span>
            {#if tl.ja_clan}
              <span class="oznaka zelena"><Ikona ime="kvacica" velicina={12} /> {t('Члан сте')}</span>
            {:else if tl.grupe.length}
              {@const n = tl.grupe.filter((g) => g.pratim).length}
              <a class="dugme prati" class:pratim={n > 0} href="/telo/{tl.id}"><Ikona ime="zvono" velicina={13} /> {n ? `${t('Пратите')} ${n} / ${tl.grupe.length}` : t('Изабери групе')}</a>
            {:else}
              <button class="prati" class:pratim={tl.pratim} onclick={() => prati(tl)} aria-pressed={tl.pratim}><Ikona ime="zvono" velicina={13} /> {tl.pratim ? t('Пратите') : t('Прати')}</button>
            {/if}
          </div>
          <p>{tl.opis}</p>
          <p class="sitno">{t(mnozina(tl.sednica, 'објављена седница', 'објављене седнице', 'објављених седница'))} · {t(mnozina(tl.clanova, 'члан', 'члана', 'чланова'))} · {t('основано')} {datum(tl.osnovano)}</p>
        </div>
      {/each}
    </div>
  {/if}
</div>

<style>
  .mreza { display: grid; grid-template-columns: repeat(auto-fill, minmax(min(320px, 100%), 1fr)); gap: 0.9rem; margin-top: 1rem; }
  .naziv { font-family: var(--serif); font-size: 1.1rem; font-weight: 500; color: var(--osnova); text-decoration: none; }
  .naziv:hover { text-decoration: underline; }
  .kartica p { margin: 0.5rem 0 0; font-size: 0.92rem; }
  .prati { padding: 0.25em 0.8em; font-size: 0.85rem; }
  .prati.pratim { background: var(--akcent-svetao); border-color: #e2d2ad; color: var(--akcent); }
</style>
