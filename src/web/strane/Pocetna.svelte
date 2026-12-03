<script lang="ts">
  import { t } from '../lib/pismo.svelte';
  import { sesija } from '../lib/sesija.svelte';
</script>

<div class="strana">
  <h1>{t('Добродошли')}, {sesija.ja?.korisnik.ime}</h1>
  <p class="sitno">{t('Фид се појављује у следећој фази.')}</p>
</div>
