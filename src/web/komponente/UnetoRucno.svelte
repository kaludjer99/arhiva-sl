<script lang="ts">
  import { t } from '../lib/pismo.svelte';
</script>

<span class="rucno" title={t('Ове податке је при качењу унео човек. Ако се не слажу са текстом документа, важи текст документа.')}>
  <svg viewBox="0 0 16 16" width="13" height="13" aria-hidden="true"><path d="M11.5 1.5l3 3-8.5 8.5H3v-3z" fill="none" stroke="currentColor" stroke-width="1.4" stroke-linejoin="round"/></svg>
  {t('Унето ручно. Меродаван је текст документа.')}
</span>

<style>
  .rucno { display: inline-flex; align-items: center; gap: 0.35em; font-size: 0.8rem; color: var(--zuta); background: var(--zuta-svetla); padding: 0.15em 0.55em; border-radius: 3px; }
</style>
