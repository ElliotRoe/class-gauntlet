<script lang="ts">
  // The pixel Shield over a Castle (88×84 art px, drawn 8 px left of and
  // 5 px above the castle's 72×72 canvas). It rises once, then shimmers; each
  // blocked attack flashes it with the hit frames.
  import { frameCss, playFrames, sheet, tagRange } from '../art/sheets';

  let { scale, hit = false }: { scale: number; hit?: boolean } = $props();
  let el = $state<HTMLSpanElement>();

  // Rise, then idle on loop.
  $effect(() => {
    if (!el) return;
    const node = el;
    const rise = playFrames(node, 'shield', scale, tagRange('shield', 'rise'));
    let idle: Animation | undefined;
    void rise.finished.then(() => (idle = playFrames(node, 'shield', scale, tagRange('shield', 'idle'), { loop: true }))).catch(() => {});
    return () => {
      rise.cancel();
      idle?.cancel();
    };
  });
  // A blocked hit: flash, then back to the idle loop (which keeps running underneath).
  $effect(() => {
    if (!el || !hit || !sheet('shield').tags.hit) return;
    const flash = playFrames(el, 'shield', scale, tagRange('shield', 'hit'), { ms: 360 });
    void flash.finished.then(() => flash.cancel()).catch(() => {});
    return () => flash.cancel();
  });
</script>

<span bind:this={el} class="shield" style={frameCss('shield', 0, scale)} aria-hidden="true"></span>

<style>
  .shield {
    display: block;
    pointer-events: none;
  }
</style>
