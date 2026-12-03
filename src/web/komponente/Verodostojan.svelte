<script lang="ts">
  import Ikona from './Ikona.svelte';
  import { t } from '../lib/pismo.svelte';
  import { datum } from '../lib/format';
  let { okaceno, potvrdio }: { okaceno: string; potvrdio?: string | null } = $props();
</script>

<p class="vero" title={t('Објаву је проверио и потврдио други члан тела (четири ока). Сваки корак је уписан у лог.')}>
  <Ikona ime="stit_provera" velicina={16} />
  {t('Веродостојно')}
  <span class="sitno">· {t('окачено')} {datum(okaceno)}{#if potvrdio}, {t('потврдио/ла')} {potvrdio}{/if}</span>
</p>

<style>
  .vero { display: inline-flex; align-items: center; gap: 0.4em; color: var(--zelena); font-weight: 500; margin: 0.4rem 0 0; }
  .vero .sitno { font-weight: 400; }
</style>
