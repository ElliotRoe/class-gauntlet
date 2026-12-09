<script lang="ts">
  // The brand's plate-armour gauntlet, raised in challenge, in pixel art
  // (art/brand/gauntlet). `size` is the width it may take: below 48 px it shows
  // the 16×16 glove drawn for small sizes (the brand mark), otherwise the big
  // 48×64 glove, each at the largest whole-number scale that fits. `glint` runs
  // a shine up the glove every few seconds (never under reduced motion).
  import Sprite from '../art/Sprite.svelte';

  let { size = 320, glint = false }: { size?: number; /** Ignored: pixel art isn't rotated (STYLE.md §4). */ tilt?: number; glint?: boolean } = $props();

  const small = $derived(size < 48);
  const name = $derived(small ? 'gauntlet-16' : 'gauntlet');
  const scale = $derived(Math.max(1, Math.floor(size / (small ? 16 : 48))));

  // Each tick replays the glint once (the tag ends on the resting frame).
  let shine = $state(0);
  $effect(() => {
    if (!glint || small || matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    const timer = setInterval(() => shine++, 4200);
    return () => clearInterval(timer);
  });
</script>

<span class="gauntlet" role="img" aria-label="A knight's gauntlet, raised in challenge">
  {#key shine}
    <Sprite {name} {scale} tag={shine ? 'glint' : undefined} />
  {/key}
</span>

<style>
  .gauntlet {
    display: inline-block;
    line-height: 0;
  }
</style>
