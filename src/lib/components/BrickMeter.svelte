<script lang="ts">
  // Bricks left as a row of pixel bricks, knocked-out ones as empty slots.
  import Sprite from '../art/Sprite.svelte';

  let { left, max, height = 18 }: { left: number; max: number; height?: number } = $props();
  /** The brick is 15×9 art px: the biggest whole scale no taller than `height`. */
  const s = $derived(Math.max(1, Math.floor(height / 9)));
</script>

<span class="meter" role="meter" aria-valuemin={0} aria-valuemax={max} aria-valuenow={left} aria-label="{left} of {max} bricks left">
  {#each Array.from({ length: max }, (_, i) => i < left) as standing, i (i)}
    <Sprite name={standing ? 'brick' : 'brick-gone'} scale={s} />
  {/each}
</span>

<style>
  .meter {
    display: inline-flex;
    flex-wrap: wrap;
    gap: 2px;
    justify-content: center;
  }
</style>
