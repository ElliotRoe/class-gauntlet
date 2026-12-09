<script lang="ts">
  // One pixel sprite from its sheet, at a whole-number scale. Shows
  // `frame`, or plays `tag` (once, or looping) frame by frame.
  import type { CastleColor } from '../game/castles/types';
  import { frameCss, playFrames, tagRange } from './sheets';

  let {
    name,
    scale = 1,
    color,
    frame = 0,
    tag,
    loop = false,
    delay = 0,
    flip = false,
    style = '',
    class: className = '',
  }: {
    name: string;
    scale?: number;
    color?: CastleColor;
    frame?: number;
    /** A tag (or every frame, with `tag="*"`) to play instead of showing `frame`. */
    tag?: string;
    loop?: boolean;
    /** Starts the loop this far in (ms; negative to start part-way through). */
    delay?: number;
    flip?: boolean;
    style?: string;
    class?: string;
  } = $props();

  let el = $state<HTMLSpanElement>();
  const range = $derived(tag ? tagRange(name, tag === '*' ? undefined : tag) : null);
  $effect(() => {
    if (!el || !range) return;
    // Reduced motion: hold the tag's first frame (STYLE.md §6).
    if (matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    const animation = playFrames(el, name, scale, range, { loop, delay });
    return () => animation.cancel();
  });
</script>

<span bind:this={el} class="sprite {className}" style="{frameCss(name, range ? range[0] : frame, scale, color)}; {flip ? 'transform: scaleX(-1);' : ''} {style}" aria-hidden="true"></span>

<style>
  .sprite {
    display: block;
    pointer-events: none;
  }
</style>
