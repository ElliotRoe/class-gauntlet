<script lang="ts">
  // Champion's title tile in pixel art: a crowned shield on crossed swords, planted on a hill at sunset. On hover the swords glint.
  // Drawn in art/brand/tools/draw-tiles.mjs.
  import PixelTile from './PixelTile.svelte';

  let { size = 480 }: { size?: number } = $props();
</script>

<PixelTile name="champion-logo" label="Champion" {size} />
