<script lang="ts">
  // A Game Mode thumbnail in pixel art (art/brand/tiles/*-logo, 72×45 in the
  // gold frame Castles' tile uses), at the largest whole-number scale that fits
  // `size` or the width it's given, whichever is less. It rests on frame 0 and
  // plays its `hover` loop while the button or link it sits in is hovered or
  // focused; never under reduced motion.
  import Sprite from '../../art/Sprite.svelte';

  let { name, label, size = 480 }: { name: string; label: string; size?: number } = $props();
  let width = $state(0);
  const scale = $derived(Math.max(1, Math.floor(Math.min(size, width || size) / 72)));

  let el = $state<HTMLSpanElement>();
  let hovered = $state(false);
  let focused = $state(false);
  let reduced = $state(false);
  const playing = $derived((hovered || focused) && !reduced);

  $effect(() => {
    if (!el) return;
    const host = (el.closest('button, a') as HTMLElement | null) ?? el;
    const motion = matchMedia('(prefers-reduced-motion: reduce)');
    reduced = motion.matches;
    const listeners: [EventTarget, string, () => void][] = [
      [host, 'pointerenter', () => (hovered = true)],
      [host, 'pointerleave', () => (hovered = false)],
      [host, 'focusin', () => (focused = host.matches(':focus-within'))],
      [host, 'focusout', () => (focused = false)],
      [motion, 'change', () => (reduced = motion.matches)],
    ];
    for (const [target, type, fn] of listeners) target.addEventListener(type, fn);
    return () => {
      for (const [target, type, fn] of listeners) target.removeEventListener(type, fn);
    };
  });
</script>

<span bind:this={el} bind:clientWidth={width} class="logo" style="max-width: {size}px; height: {scale * 45}px" role="img" aria-label={label}>
  <Sprite {name} {scale} tag={playing ? 'hover' : undefined} loop />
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
