<script lang="ts">
  // Classic's title tile in pixel art: the four answer shields hung on a castle wall. On hover a glint passes over each in turn.
  // Drawn in art/brand/tools/draw-tiles.mjs.
  import PixelTile from './PixelTile.svelte';

  let { size = 480 }: { size?: number } = $props();
</script>

<PixelTile name="classic-logo" label="Classic" {size} />
