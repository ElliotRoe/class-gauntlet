<script lang="ts">
  // The mark for each answer, so answers don't rely on colour alone:
  // A chalice, B shield, C crown, D castle. 16×16 pixel sprites at a whole-pixel
  // scale, centred in a `size` px box.
  import Sprite from '../art/Sprite.svelte';
  import { deviceRatio, snapScale } from '../art/shared/pixel.svelte';

  let { index, size = 32 }: { index: number; size?: number } = $props();
  const names = ['answer-chalice', 'answer-shield', 'answer-crown', 'answer-tower'];
  const dpr = deviceRatio();
  const scale = $derived(snapScale(size / 16, dpr.value));
</script>

<span class="mark" style="width: {size}px; height: {size}px" aria-hidden="true">
  <Sprite name={names[index] ?? names[0]} {scale} />
</span>

<style>
  .mark {
    flex: none;
    display: inline-grid;
    place-items: center;
  }
</style>
