<script lang="ts">
  // Poll the Class (a tally), Ask Two (two speech bubbles), Go with the Class (a banner):
  // 12×12 pixel sprites at a whole-pixel scale (2× at the usual 20–24 px), centred in a `size` px box.
  import Sprite from '../art/Sprite.svelte';
  import { deviceRatio, snapScale } from '../art/shared/pixel.svelte';

  let { help, size = 24 }: { help: 'poll' | 'ask' | 'trust'; size?: number } = $props();
  const dpr = deviceRatio();
  // Never under 2×: a 12 px icon is too small to read.
  const scale = $derived(snapScale(Math.max(2, size / 12), dpr.value, 2));
</script>

<span class="icon" style="width: {Math.max(size, 12 * scale)}px; height: {Math.max(size, 12 * scale)}px" aria-hidden="true">
  <Sprite name="lifeline-{help}" {scale} />
</span>

<style>
  .icon {
    flex: none;
    display: inline-grid;
    place-items: center;
  }
</style>
