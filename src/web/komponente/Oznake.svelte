<script lang="ts">
  import { t } from '../lib/pismo.svelte';
  import { datum } from '../lib/format';

  let { oznake }: {
    oznake: { cenzurisano_do: string | null; potvrda_citanja: boolean; nova_verzija: boolean; van_snage: boolean; izmenjena?: boolean; povucen: boolean };
  } = $props();
</script>

{#if oznake.cenzurisano_do}<span class="oznaka akcent">◼ {t('Цензурисано до')} {datum(oznake.cenzurisano_do)}</span>{/if}
{#if oznake.potvrda_citanja}<span class="oznaka plava">{t('Захтева потврду читања')}</span>{/if}
{#if oznake.nova_verzija}<span class="oznaka zuta">{t('Нова верзија')}</span>{/if}
{#if oznake.van_snage}<span class="oznaka crvena">{t('Ван снаге')}</span>{/if}
{#if oznake.izmenjena}<span class="oznaka">{t('Измењена')}</span>{/if}
{#if oznake.povucen}<span class="oznaka crvena">{t('Повучено')}</span>{/if}
