<script lang="ts">
  // Castles' title tile in pixel art (art/castles/ui/castles-logo): a castle
  // under a dusk sky in a gold frame, its flag waving. Drawn at the largest
  // whole-number scale that fits `size` or the width it's given, so the pixels stay crisp.
  import Sprite from '../../art/Sprite.svelte';

  let { size = 480 }: { size?: number } = $props();
  let width = $state(0);
  const scale = $derived(Math.max(1, Math.floor(Math.min(size, width || size) / 72)));
</script>

<span class="logo" bind:clientWidth={width} style="max-width: {size}px; height: {scale * 45}px" role="img" aria-label="Castles">
  <Sprite name="castles-logo" {scale} tag="wave" loop />
</span>

<style>
  .logo {
    display: grid;
    place-items: center;
    width: 100%;
    /* as a grid or flex item, measure the space it's given, not the sprite inside */
    min-width: 0;
  }
</style>
