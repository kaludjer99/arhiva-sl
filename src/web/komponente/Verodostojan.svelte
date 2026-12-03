<script lang="ts">
  import { t } from '../lib/pismo.svelte';
  import { datum } from '../lib/format';
  let { okaceno, potvrdio }: { okaceno: string; potvrdio?: string | null } = $props();
</script>

<p class="vero" title={t('Објаву је проверио и потврдио други члан тела (четири ока). Сваки корак је уписан у лог.')}>
  <svg viewBox="0 0 16 16" width="15" height="15" aria-hidden="true"><path d="M8 1l6 2.5v4c0 3.6-2.6 6.4-6 7.5-3.4-1.1-6-3.9-6-7.5v-4z" fill="none" stroke="currentColor" stroke-width="1.4"/><path d="M5 8.2l2 2 4-4.2" fill="none" stroke="currentColor" stroke-width="1.6"/></svg>
  {t('Веродостојно')}
  <span class="sitno">· {t('окачено')} {datum(okaceno)}{#if potvrdio}, {t('потврдио/ла')} {potvrdio}{/if}</span>
</p>

<style>
  .vero { display: inline-flex; align-items: center; gap: 0.4em; color: var(--zelena); font-weight: 500; margin: 0.4rem 0 0; }
  .vero .sitno { font-weight: 400; }
</style>
