<script lang="ts" module>
  export type PodiumPlace = { name: string; points?: number | string; id?: string };
</script>

<script lang="ts">
  // The end-of-game podium in pixel art (shared by every Game Mode's end screen):
  // up to five plinths, gold, silver, bronze then stone, each with its rank as
  // text and the player's avatar on top. They rise one by one, in whole art-pixel
  // steps, from last place to first. `places` is in rank order (first place first).
  import Avatar from './Avatar.svelte';
  import Sprite from '../art/Sprite.svelte';
  import { sheet } from '../art/sheets';
  import { deviceRatio, snapScale } from '../art/shared/pixel.svelte';

  let {
    places,
    scale: fixedScale,
    maxScale = 6,
  }: {
    places: PodiumPlace[];
    /** A fixed art scale; by default the biggest whole-pixel scale that fits the width, up to `maxScale`. */
    scale?: number;
    maxScale?: number;
  } = $props();

  const shown = $derived(places.slice(0, 5));
  // Left to right: …4th, 2nd, 1st, 3rd, 5th…
  const order = $derived(
    shown
      .map((place, i) => ({ place, rank: i + 1 }))
      .sort((a, b) => slot(a.rank, shown.length) - slot(b.rank, shown.length)),
  );
  function slot(rank: number, n: number) {
    const middle = Math.floor((n - 1) / 2);
    if (rank === 1) return middle;
    const side = rank % 2 === 0 ? -1 : 1;
    return middle + side * Math.floor(rank / 2);
  }

  const PLINTH_W = sheet('plinth-1').w;
  let width = $state(0);
  const dpr = deviceRatio();
  const scale = $derived(fixedScale ?? (width ? snapScale(Math.min(maxScale, width / (shown.length * (PLINTH_W + 4))), dpr.value) : 4));
  // Rises start with the lowest place and end with first.
  const delay = (rank: number) => (shown.length - rank) * 350;
</script>

<div class="podium" bind:clientWidth={width} style="--s: {scale}px; --gap: {scale * 4}px">
  {#each order as { place, rank } (place.id ?? `${rank}:${place.name}`)}
    {@const h = sheet(`plinth-${rank}`).h}
    <div class="place r{rank}" style="--d: {delay(rank)}ms; --steps: {Math.ceil((h + 30) / 2)}">
      <div class="who">
        <strong>{place.name}</strong>
        {#if place.points !== undefined}<span class="points">{place.points}</span>{/if}
        <Avatar name={place.name} size={12 * scale} />
      </div>
      <div class="plinth">
        <Sprite name="plinth-{rank}" {scale} />
        <span class="rank">{rank}</span>
      </div>
    </div>
  {/each}
</div>

<style>
  .podium {
    width: 100%;
    display: flex;
    justify-content: center;
    align-items: end;
    gap: var(--gap);
    overflow: hidden;
  }
  .place {
    display: grid;
    justify-items: center;
    width: calc(var(--s) * 30);
    animation: rise 1s steps(var(--steps), end) var(--d) both;
  }
  .who {
    display: grid;
    justify-items: center;
    gap: 0.15rem;
    margin-bottom: var(--s);
    text-align: center;
    max-width: 100%;
  }
  .who strong {
    max-width: 100%;
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
    font-family: var(--display);
    font-weight: 400;
    font-size: clamp(1rem, calc(var(--s) * 5), 1.8rem);
    line-height: 1.1;
  }
  .points {
    font-weight: 800;
    font-variant-numeric: tabular-nums;
  }
  .plinth {
    position: relative;
  }
  .rank {
    position: absolute;
    left: 0;
    right: calc(var(--s) * 4);
    top: calc(var(--s) * 4);
    text-align: center;
    font-family: var(--display);
    font-size: clamp(1.2rem, calc(var(--s) * 9), 3rem);
    line-height: 1;
    color: #2a1f2b;
  }
  .r3 .rank,
  .r4 .rank,
  .r5 .rank {
    color: #fffaf3;
  }
  .r4 .rank,
  .r5 .rank {
    font-size: clamp(1rem, calc(var(--s) * 6), 2rem);
    top: calc(var(--s) * 3);
  }
  /* Up from below the podium's floor, two art pixels a step. */
  @keyframes rise {
    from {
      transform: translateY(calc(var(--s) * 2 * var(--steps)));
    }
    to {
      transform: none;
    }
  }
  @media (prefers-reduced-motion: reduce) {
    .place {
      animation: none;
    }
  }
</style>
