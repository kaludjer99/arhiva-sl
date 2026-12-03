<script lang="ts">
  import Ikona from './Ikona.svelte';
  import { t } from '../lib/pismo.svelte';
</script>

<span class="rucno" title={t('Ове податке је при качењу унео човек. Ако се не слажу са текстом документа, важи текст документа.')}>
  <Ikona ime="olovka" velicina={12} />
  {t('Унето ручно. Меродаван је текст документа.')}
</span>

<style>
  .rucno { display: inline-flex; align-items: center; gap: 0.35em; font-size: 0.8rem; color: var(--zuta); background: var(--zuta-svetla); padding: 0.15em 0.55em; border-radius: 3px; }
</style>
