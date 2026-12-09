<script lang="ts">
  // Peril!'s Treasure Trove reveal: a pixel chest that rattles, bursts open in a flash and sprays
  // coins, then rests open with a glint. It plays once when it mounts (a Treasure Trove tile was
  // just picked). Under reduced motion it shows the open chest, still.
  import { onMount } from 'svelte';
  import Sprite from '../../art/Sprite.svelte';
  import { sheet, tagRange } from '../../art/sheets';

  let { scale = 4 }: { scale?: number } = $props();

  const reduced = typeof matchMedia !== 'undefined' && matchMedia('(prefers-reduced-motion: reduce)').matches;
  let resting = $state(reduced);
  onMount(() => {
    if (reduced) return;
    const meta = sheet('trove-chest');
    const [from, to] = tagRange('trove-chest', 'burst');
    const ms = meta.frames.slice(from, to + 1).reduce((a, b) => a + b, 0);
    const timer = setTimeout(() => (resting = true), ms);
    return () => clearTimeout(timer);
  });
</script>

<span class="chest" role="img" aria-label="A treasure chest bursts open">
  {#if reduced}
    <Sprite name="trove-chest" {scale} frame={tagRange('trove-chest', 'rest')[0]} />
  {:else if resting}
    <Sprite name="trove-chest" {scale} tag="rest" loop />
  {:else}
    <Sprite name="trove-chest" {scale} tag="burst" />
  {/if}
</span>

<style>
  .chest {
    display: inline-block;
    vertical-align: middle;
  }
</style>
