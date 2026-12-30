<script lang="ts">
  // The whole class in the dark; a spotlight wanders over the crowd and lands
  // on the new champion. Used when a round begins. The dark (over the crowd) and the
  // light (a beam under it) are pixels in palette steps (PixelLight), not a smooth gradient.
  import { tick, untrack } from 'svelte';
  import Avatar from './Avatar.svelte';
  import PixelLight from './art/PixelLight.svelte';
  import type { CrowdMember } from './Crowd.svelte';

  let {
    people,
    targetId,
    onlanded,
    size = 64,
  }: { people: CrowdMember[]; targetId: string; onlanded?: () => void; size?: number } = $props();

  let box: HTMLDivElement;
  let x = $state(-400);
  let y = $state(-400);
  let landed = $state(false);

  function centre(id: string) {
    const el = box?.querySelector<HTMLElement>(`[data-id="${CSS.escape(id)}"] .face`);
    const outer = box?.getBoundingClientRect();
    if (!el || !outer) return null;
    const r = el.getBoundingClientRect();
    return { x: r.left - outer.left + r.width / 2, y: r.top - outer.top + r.height / 2 };
  }

  // Restart only when the champion changes, not every time someone joins.
  $effect(() => {
    const target = targetId;
    return untrack(() => sweep(target));
  });

  function sweep(target: string) {
    landed = false;
    let done = false;
    const land = () => {
      if (done) return;
      done = true;
      landed = true;
      // Settled, the rest of the class (all in the dark by now) steps out and the champion stands alone,
      // centred over the heading; the pool sits on them there, dropped a little to take in the name.
      void tick().then(() => {
        const final = centre(target);
        if (final) ({ x, y } = { x: final.x, y: final.y + size * 0.19 - 6 });
      });
      onlanded?.();
    };
    const reduce = matchMedia('(prefers-reduced-motion: reduce)').matches;
    const others = people.filter((p) => p.id !== target).sort(() => Math.random() - 0.5).slice(0, 4);
    const stops = [...others.map((p) => p.id), target].map(centre).filter((p) => p !== null);
    if (stops.length === 0 || reduce) {
      land();
      return;
    }
    const legs = [{ x: box.clientWidth / 2, y: -80 }, ...stops];
    const legMs = 650;
    const totalMs = legMs * (legs.length - 1);
    const t0 = performance.now();
    let frame = 0;
    const ease = (t: number) => (t < 0.5 ? 2 * t * t : 1 - (-2 * t + 2) ** 2 / 2);
    const step = (now: number) => {
      // A frame's timestamp can be a touch earlier than t0.
      const elapsed = Math.max(0, now - t0);
      if (elapsed >= totalMs) return land();
      const leg = Math.min(legs.length - 2, Math.floor(elapsed / legMs));
      const t = ease(Math.min(1, (elapsed - leg * legMs) / legMs));
      x = legs[leg].x + (legs[leg + 1].x - legs[leg].x) * t;
      y = legs[leg].y + (legs[leg + 1].y - legs[leg].y) * t;
      frame = requestAnimationFrame(step);
    };
    frame = requestAnimationFrame(step);
    // A hidden or throttled tab may never draw a frame; land anyway.
    const fallback = setTimeout(land, totalMs + 300);
    return () => {
      cancelAnimationFrame(frame);
      clearTimeout(fallback);
    };
  }
</script>

<div class="sweep" class:landed bind:this={box} style="--s: {size}px">
  <!-- The light itself, under the crowd: a cone from the top onto the face, and a pool on the floor below it. -->
  <PixelLight mode="beam" {x} y={y - size * 0.15} radius={size * 0.65} />
  <ul>
    {#each landed ? people.filter((p) => p.id === targetId) : people as p (p.id)}
      <li data-id={p.id} class:chosen={landed && p.id === targetId}>
        <span class="face"><Avatar name={p.nickname} {size} /></span>
        <span class="name">{p.nickname}</span>
      </li>
    {/each}
  </ul>
  <!-- Settled, the pool is tightened so its last dithered pixels (to 1.14 × the radius) fall in the
       gap beside the chosen card (half a card, size/2 + 1rem, plus most of the 0.8rem gap): no slices of neighbours. -->
  <PixelLight mode="dark" {x} {y} radius={landed ? (size / 2 + 28) / 1.14 : size * 1.1} cone={size * 0.65} />
</div>

<style>
  .sweep {
    position: relative;
    /* room above the crowd for the beam to come down from */
    padding: 6rem 1rem 2.5rem;
    border-radius: 18px;
    overflow: hidden;
  }
  ul {
    position: relative;
    list-style: none;
    display: flex;
    flex-wrap: wrap;
    justify-content: center;
    gap: 1rem 0.8rem;
  }
  li {
    display: grid;
    justify-items: center;
    gap: 0.3rem;
    width: calc(var(--s) + 2rem);
    color: var(--paper);
    transition: transform 0.4s;
  }
  .name {
    font-weight: 700;
    font-size: 0.85rem;
    max-width: 100%;
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
  }
  /* Lifted, not scaled: the avatar is pixel art and stays at a whole scale. */
  li.chosen {
    transform: translateY(-6px);
    z-index: 2;
  }
</style>
