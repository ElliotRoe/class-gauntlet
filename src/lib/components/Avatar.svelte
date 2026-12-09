<script lang="ts">
  // A student's pixel avatar (12×12, made from the nickname; see
  // art/shared/avatar.ts), at a whole-pixel scale centred in a `size` px box.
  // `faded` draws it in greys (the Comeback Crew).
  import { avatarPaths } from '../art/shared/avatar';
  import { deviceRatio, snapScale } from '../art/shared/pixel.svelte';

  let { name, size = 32, faded = false }: { name: string; size?: number; faded?: boolean } = $props();
  const dpr = deviceRatio();
  const scale = $derived(snapScale(size / 12, dpr.value));
  const paths = $derived(avatarPaths(name, faded));
</script>

<span class="avatar" style="width: {size}px; height: {size}px" aria-hidden="true">
  <svg viewBox="0 0 12 12" width={12 * scale} height={12 * scale} shape-rendering="crispEdges">
    {#each paths as [fill, d] (fill)}<path {fill} {d} />{/each}
  </svg>
</span>

<style>
  .avatar {
    flex: none;
    display: inline-grid;
    place-items: center;
  }
  svg {
    display: block;
  }
</style>
