<script lang="ts">
  // The landing page's picture, in pixel art: the gauntlet raised before a
  // heraldic shield, sparkles round it, and little parchment scrolls from a game
  // in progress floating beside it. The scene is 128×128 art pixels, shown at 3×
  // (2× where it has less room); everything in it shares that one scale. The
  // glove bobs in whole art-pixel steps and a glint runs up it every few seconds;
  // nothing moves under reduced motion. Sprites: art/brand/hero and
  // art/brand/gauntlet (draw-hero.mjs, draw-gauntlet.mjs).
  import Avatar from './Avatar.svelte';
  import Gauntlet from './Gauntlet.svelte';
  import Sprite from '../art/Sprite.svelte';
  import { sheetUrl } from '../art/sheets';

  let width = $state(384);
  const s = $derived(width >= 384 ? 3 : 2);
  const reduced = typeof matchMedia === 'function' && matchMedia('(prefers-reduced-motion: reduce)').matches;

  const sparkles = [
    { x: 108, y: 4, delay: 0 },
    { x: 0, y: 38, delay: -700 },
    { x: 116, y: 100, delay: -1300 },
  ];
</script>

<div class="art" bind:clientWidth={width}>
  <div class="scene" aria-hidden="true" style="--s: {s}; --scroll: url({sheetUrl('scroll')})">
    <span class="at shield" style="left: {16 * s}px; top: {10 * s}px"><Sprite name="hero-shield" scale={s} /></span>
    <span class="at glove" style="left: {40 * s}px; top: {30 * s}px"><Gauntlet size={48 * s} glint /></span>

    {#each sparkles as p, i (i)}
      <span class="at" style="left: {p.x * s}px; top: {p.y * s}px">
        <Sprite name="sparkle" scale={s} frame={2} tag={reduced ? undefined : 'twinkle'} loop delay={p.delay} />
      </span>
    {/each}

    <div class="note n1"><Avatar name="Maya" size={24} /> <span><b>Maya</b> takes up the gauntlet!</span></div>
    <div class="note n2"><Sprite name="coin" scale={2} tag={reduced ? undefined : 'spin'} loop /> <span>Prize Pot <b>+60</b></span></div>
    <div class="note n3"><Avatar name="Jordan" size={24} /> <span><b>Jordan</b> falls to the Comeback Crew</span></div>
  </div>
</div>

<style>
  .art {
    width: min(100%, 30rem);
    display: grid;
    justify-items: center;
  }
  .scene {
    position: relative;
    width: calc(128px * var(--s));
    height: calc(128px * var(--s));
  }
  .at {
    position: absolute;
    line-height: 0;
  }
  /* The glove bobs two art pixels up and back, a step at a time. */
  .glove {
    animation: bob 3.2s infinite;
  }
  @keyframes bob {
    0%,
    100% {
      transform: translateY(0);
      animation-timing-function: step-end;
    }
    20%,
    80% {
      transform: translateY(calc(-1px * var(--s)));
      animation-timing-function: step-end;
    }
    35%,
    65% {
      transform: translateY(calc(-2px * var(--s)));
      animation-timing-function: step-end;
    }
  }

  /* A note: real text on a pixel parchment scroll (a border-image that stretches to fit). */
  .note {
    position: absolute;
    display: flex;
    align-items: center;
    gap: 0.45rem;
    max-width: 15rem;
    border-style: solid;
    border-width: calc(3px * var(--s)) calc(7px * var(--s));
    border-image: var(--scroll) 3 7 fill / calc(3px * var(--s)) calc(7px * var(--s)) stretch;
    image-rendering: pixelated;
    padding: 0.15rem 0.1rem;
    font-size: 0.92rem;
    line-height: 1.25;
    color: var(--ink);
  }
  .note :global(.sprite) {
    flex: none;
  }
  .n1 {
    top: 6%;
    left: -10%;
  }
  .n2 {
    top: 47%;
    right: -12%;
  }
  .n3 {
    bottom: 1%;
    left: -4%;
  }
  @media (max-width: 40rem) {
    .note {
      font-size: 0.8rem;
      max-width: 12rem;
    }
    .n1 {
      left: 0;
    }
    .n2 {
      right: 0;
    }
  }
  @media (prefers-reduced-motion: reduce) {
    .glove {
      animation: none;
    }
  }
</style>
