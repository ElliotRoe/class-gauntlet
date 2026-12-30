<script lang="ts" module>
  import type { Snippet } from 'svelte';
  import type { CastleParts, TopStyle } from '../game/castles/types';
  import { teamTones as castleTones } from '../art/tones';
  import Sprite from '../art/Sprite.svelte';

  export { castleTones };

  /** Where each top's flagpole stands: its highest point, on the 240×240 canvas (10/3 units per art pixel; left tower and keep). */
  export const flagAnchors: Record<'tower' | 'keep', Record<TopStyle, [number, number]>> = {
    tower: { cone: [44, 52], battlements: [44, 64], dome: [44, 52], spire: [44, 52] },
    keep: { cone: [120, 36], battlements: [120, 50], dome: [120, 36], spire: [120, 36] },
  };

  export const partNames = {
    shape: { round: 'Round', square: 'Square', slim: 'Slim', bastion: 'Bastion', keep: 'Keep', gatehouse: 'Gatehouse', hall: 'Great hall', chapel: 'Chapel' },
    top: { cone: 'Cone roof', battlements: 'Battlements', dome: 'Dome', spire: 'Spire' },
    flag: { swallowtail: 'Swallowtail', pennant: 'Pennant', banner: 'Banner', gonfalon: 'Gonfalon' },
  } as const;

  /** How battered a Castle looks: whole, cracked (a third of its Bricks gone), crumbling (two thirds), or ruins. */
  export const damageOf = (bricksLeft: number, maxBricks: number): 0 | 1 | 2 => {
    const lost = maxBricks > 0 ? 1 - bricksLeft / maxBricks : 0;
    return lost >= 2 / 3 ? 2 : lost >= 1 / 3 ? 1 : 0;
  };
</script>

<script lang="ts">
  // One Team's Castle in pixel art: its parts stacked on one 72×72 canvas (see
  // art/castles) in their Team colours, standing on its earth mound, drawn at the
  // largest whole-number scale that fits `size`. As Bricks go it cracks, then
  // crumbles; destroyed, it's the Rogues' ruins.
  let {
    parts,
    bricksLeft = 1,
    maxBricks = 1,
    rogue = false,
    shield = false,
    life = false,
    behind,
    size = 160,
    label = '',
  }: {
    parts: CastleParts;
    bricksLeft?: number;
    maxBricks?: number;
    rogue?: boolean;
    /** Shows the Shield over the castle (the battlefield draws its own, which flashes when hit). */
    shield?: boolean;
    /** Folk going about their day: a guard pacing behind the battlements, heads popping up, villagers on the grass. */
    life?: boolean;
    /** Anything that rises from behind the keep (the battlefield's cannon), on the 72×72 canvas. */
    behind?: Snippet;
    size?: number;
    label?: string;
  } = $props();

  /** CSS px per art px. */
  const s = $derived(Math.max(1, Math.floor(size / 72)));
  const damage = $derived(rogue ? 0 : damageOf(bricksLeft, maxBricks));
  /** The keep's crenels (the gaps between its battlements: columns 24–26, 31–33, 38–40, 45–47), by their middle column. */
  const crenels = [25, 32, 39, 46];
  /** A flag's pole foot (its pivot, pixel (1, 14)) on its anchor. */
  const flagAt = (kind: 'tower' | 'keep', top: TopStyle, mirror = false) => {
    const [x, y] = flagAnchors[kind][top];
    const ax = mirror ? 240 - x : x;
    return `left: ${(Math.round((ax * 3) / 10) - 1) * s}px; top: ${(Math.round((y * 3) / 10) - 14) * s}px`;
  };
</script>

<span class="castle" data-damage={damage} style="width: {size}px; height: {size}px; --s: {s}px" role="img" aria-label={label || `${castleTones[parts.middle.color].name} ${rogue ? 'ruins' : 'castle'}`}>
  <span class="canvas" style="width: {72 * s}px; height: {72 * s}px">
    <Sprite name="mound" scale={s} style="position: absolute; left: {-3 * s}px; top: {64 * s}px" />
    {#if rogue}
      <Sprite name="ruins" scale={s} color={parts.middle.color} class="layer" />
    {:else}
      {#if behind}<span class="layer slot">{@render behind()}</span>{/if}
      <Sprite name="keep-{parts.middle.shape}" scale={s} color={parts.middle.color} frame={damage} class="layer" />
      {#if life && parts.middle.top === 'battlements'}
        <span class="layer wall" aria-hidden="true">
          <span class="sentry"><Sprite name="guard" scale={s} color={parts.middle.color} tag="walk" loop /></span>
          {#each crenels as x, i (x)}
            <span class="peek" style="left: {(x - 3) * s}px; animation-delay: {-i * 2.7 - (size % 5)}s"><Sprite name="peek" scale={s} color={parts.middle.color} /></span>
          {/each}
        </span>
      {/if}
      <Sprite name="top-keep-{parts.middle.top}" scale={s} color={parts.middle.color} class="layer" />
      <Sprite name="tower-{parts.left.shape}" scale={s} color={parts.left.color} frame={damage} class="layer" />
      <Sprite name="top-tower-{parts.left.top}" scale={s} color={parts.left.color} class="layer" />
      <Sprite name="tower-{parts.right.shape}" scale={s} color={parts.right.color} frame={damage} flip class="layer" />
      <Sprite name="top-tower-{parts.right.top}" scale={s} color={parts.right.color} flip class="layer" />
      {#each [['keep', parts.middle, false], ['tower', parts.left, false], ['tower', parts.right, true]] as const as [kind, part, mirror], i (i)}
        <!-- The keep's flag is struck while the Cannon is up behind it, so the pole never runs through the gun. -->
        {#if !(behind && kind === 'keep')}
        <span class="flag" style={flagAt(kind, part.top, mirror)}>
          {#if damage === 2}
            <Sprite name="flag-{part.flag}" scale={s} color={part.color} tag="tattered" />
          {:else}
            <Sprite name="flag-{part.flag}" scale={s} color={part.color} tag="wave" loop delay={-i * 230} />
          {/if}
        </span>
        {/if}
      {/each}
      {#if life}
        <span class="layer grounds" aria-hidden="true">
          {#each ['villager-a', 'villager-b', 'villager-c'] as who, i (who)}
            <span class="villager v{i}"><Sprite name={who} scale={s} color={parts.middle.color} tag="walk" loop delay={-i * 170} /></span>
          {/each}
        </span>
      {/if}
      {#if shield}
        <Sprite name="shield" scale={s} tag="idle" loop style="position: absolute; left: {-8 * s}px; top: {-5 * s}px" />
      {/if}
    {/if}
  </span>
</span>

<style>
  .castle {
    position: relative;
    display: inline-block;
    flex: none;
    /* The mound hangs 10 art px below the 72×72 canvas: keep what follows clear of it. */
    margin-bottom: calc(var(--s) * 10);
  }
  .canvas {
    position: absolute;
    left: 50%;
    bottom: 0;
    transform: translateX(-50%);
  }
  .castle :global(.layer),
  .layer {
    position: absolute;
    left: 0;
    top: 0;
    pointer-events: none;
  }
  .slot {
    width: 100%;
    height: 100%;
    /* Whatever hides behind the keep stays above ground (row 68 of 72). */
    clip-path: inset(-60% -60% 5% -60%);
  }
  .wall,
  .grounds {
    width: 100%;
    height: 100%;
  }
  .flag {
    position: absolute;
  }
  /* The guard paces the wall walk: feet at row 28, so only head and shoulders show between the merlons. */
  .sentry {
    position: absolute;
    top: calc(var(--s) * 14);
    animation: patrol 11s steps(99) infinite;
  }
  .peek {
    position: absolute;
    top: calc(var(--s) * 15);
    width: calc(var(--s) * 8);
    height: calc(var(--s) * 6);
    overflow: hidden;
  }
  .peek :global(.sprite) {
    animation: peek 11s steps(40) infinite;
    animation-delay: inherit;
    transform: translateY(110%);
  }
  .villager {
    position: absolute;
    top: calc(var(--s) * 57);
  }
  .v0 {
    animation: stroll-left 13s steps(156) infinite;
  }
  .v1 {
    animation: stroll-right 17s steps(204) infinite -6s;
  }
  .v2 {
    animation: stroll-left 21s steps(252) infinite -11s;
  }
  @keyframes patrol {
    0%,
    4% {
      left: calc(var(--s) * 20);
      transform: scaleX(1);
    }
    46% {
      left: calc(var(--s) * 39);
      transform: scaleX(1);
    }
    50%,
    54% {
      left: calc(var(--s) * 39);
      transform: scaleX(-1);
    }
    96% {
      left: calc(var(--s) * 20);
      transform: scaleX(-1);
    }
    100% {
      left: calc(var(--s) * 20);
      transform: scaleX(1);
    }
  }
  @keyframes peek {
    0%,
    70% {
      transform: translateY(110%);
    }
    74%,
    88% {
      transform: translateY(0);
    }
    80% {
      transform: translateY(25%);
    }
    92%,
    100% {
      transform: translateY(110%);
    }
  }
  @keyframes stroll-left {
    0%,
    8% {
      left: calc(var(--s) * 8);
      transform: scaleX(1);
    }
    42%,
    55% {
      left: calc(var(--s) * 24);
      transform: scaleX(1);
    }
    56%,
    92% {
      transform: scaleX(-1);
    }
    92%,
    100% {
      left: calc(var(--s) * 8);
      transform: scaleX(-1);
    }
  }
  @keyframes stroll-right {
    0%,
    10% {
      left: calc(var(--s) * 57);
      transform: scaleX(-1);
    }
    45%,
    58% {
      left: calc(var(--s) * 44);
      transform: scaleX(-1);
    }
    59%,
    100% {
      transform: scaleX(1);
    }
    95%,
    100% {
      left: calc(var(--s) * 57);
    }
  }
  @media (prefers-reduced-motion: reduce) {
    .sentry,
    .peek :global(.sprite),
    .villager {
      animation: none;
    }
  }
</style>
