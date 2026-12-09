<script lang="ts">
  // Peril!'s title tile in pixel art: a dragon peering over a board of tiles beside an open treasure chest. On hover its wing flaps.
  // Drawn in art/brand/tools/draw-tiles.mjs.
  import PixelTile from './PixelTile.svelte';

  let { size = 480 }: { size?: number } = $props();
</script>

<PixelTile name="peril-logo" label="Peril!" {size} />
