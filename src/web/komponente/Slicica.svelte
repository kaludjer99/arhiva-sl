<script lang="ts">
  let { id, sirina = 96 }: { id: number | null; sirina?: number } = $props();
  let greska = $state(false);
</script>

<div class="slicica" style:width="{sirina}px" style:height="{Math.round(sirina * 1.414)}px">
  {#if id && !greska}
    <img src="/api/dokumenti/{id}/slicica" alt="" loading="lazy" onerror={() => (greska = true)} draggable="false" />
  {/if}
</div>

<style>
  .slicica { flex: none; background: var(--povrsina-2); border: 1px solid var(--linija); border-radius: 2px; overflow: hidden; }
  img { width: 100%; height: 100%; object-fit: cover; object-position: top; display: block; user-select: none; }
</style>
