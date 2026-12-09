<script lang="ts">
  // Dev only (/dev/pieces): the shared pixel pieces every Game Mode uses, at the
  // sizes the game shows them. See src/lib/art/STYLE.md.
  import Sprite from '../art/Sprite.svelte';
  import { teamTones } from '../art/tones';
  import AnswerBlock from '../components/AnswerBlock.svelte';
  import Avatar from '../components/Avatar.svelte';
  import LifelineIcon from '../components/LifelineIcon.svelte';
  import PixelConfetti from '../components/PixelConfetti.svelte';
  import PixelPodium from '../components/PixelPodium.svelte';
  import Shape from '../components/Shape.svelte';
  import type { CastleColor } from '../game/castles/types';
  import { Dices } from '@lucide/svelte';

  const blocks = ['var(--gules)', 'var(--azure)', 'var(--or)', 'var(--vert)'];
  const NAMES = ['Maya', 'Jordan', 'Ava', 'Liam', 'Noah', 'Emma', 'Olivia', 'Elijah', 'Sophia', 'Mateo', 'Isla', 'Kai', 'Zara', 'Leo', 'Priya', 'Amir', 'Chen', 'Fatima', 'Diego', 'Yuki', 'Sam', 'Alex', 'Ruby', 'Omar', 'Grace', 'Ethan', 'Mia', 'Lucas', 'Aria', 'Hugo', 'Nina', 'Theo', 'Layla', 'Felix', 'Ivy', 'Jack', 'Lena', 'Max', 'Rosa', 'Tariq'];
  const standings = NAMES.slice(0, 5).map((name, i) => ({ id: name, name, points: 1200 - i * 170 }));

  let confetti = $state<PixelConfetti>();
  let podiumKey = $state(0);
  let coinKey = $state(0);

  // A sample aim arc, dotted on the art grid like CastlesArena's.
  const arc = Array.from({ length: 121 }, (_, k) => [10 + k, Math.round(40 - Math.sin((k / 120) * Math.PI) * 30)] as [number, number]);
  let march = $state(0);
  $effect(() => {
    const t = setInterval(() => (march = (march + 1) % 7), 110);
    return () => clearInterval(t);
  });
  const colours = Object.keys(teamTones) as CastleColor[];
</script>

<main class="pieces">
  <h1>Shared pixel pieces</h1>
  <p>Every piece at the sizes the game uses. Sprites: <code>src/lib/art/shared/</code>; drawn by <code>shared/tools/draw-shared.mjs</code>.</p>

  <section>
    <h2>Answer symbols</h2>
    {#each [32, 48, 72] as size (size)}
      <div class="row">
        <span class="label">{size} px</span>
        {#each blocks as bg, b (b)}
          <span class="block" style="background: {bg}">
            {#each [0, 1, 2, 3] as i (i)}<Shape index={i} {size} />{/each}
          </span>
        {/each}
      </div>
    {/each}
    <div class="answers">
      {#each [0, 1, 2, 3] as i (i)}<AnswerBlock index={i} text={['Paris', 'Rome', 'Madrid', 'Berlin'][i]} />{/each}
    </div>
    <div class="answers">
      {#each [0, 1, 2, 3] as i (i)}<AnswerBlock index={i} big text={['Paris', 'Rome', 'Madrid', 'Berlin'][i]} />{/each}
    </div>
  </section>

  <section>
    <h2>Avatars</h2>
    <div class="avatars">
      {#each NAMES as name (name)}
        <figure><Avatar {name} size={48} /><figcaption>{name}</figcaption></figure>
      {/each}
    </div>
    <div class="row">
      {#each [28, 30, 34, 36, 40, 44, 72, 84, 96, 110, 120] as size (size)}
        <figure><Avatar name="Maya" {size} /><figcaption>{size}</figcaption></figure>
      {/each}
      <figure><Avatar name="Jordan" size={48} faded /><figcaption>Comeback Crew</figcaption></figure>
    </div>
  </section>

  <section>
    <h2>Lifelines</h2>
    <div class="row">
      {#each [20, 24] as size (size)}
        {#each ['poll', 'ask', 'trust'] as const as h (h)}
          <figure><span class="chip"><LifelineIcon help={h} {size} /></span><figcaption>{h} · {size}</figcaption></figure>
        {/each}
      {/each}
    </div>
  </section>

  <section>
    <h2>Coin</h2>
    <div class="row">
      {#each [1, 2, 3, 4] as scale (scale)}<figure><Sprite name="coin" {scale} /><figcaption>{scale}×</figcaption></figure>{/each}
      <figure>{#key coinKey}<Sprite name="coin" scale={4} tag="spin" />{/key}<figcaption><button onclick={() => coinKey++}>Spin</button></figcaption></figure>
      <figure><Sprite name="coin" scale={4} tag="spin" loop /><figcaption>spin, looping</figcaption></figure>
      <figure><Sprite name="coin-small" scale={4} tag="spin" loop /><figcaption>confetti coin</figcaption></figure>
    </div>
  </section>

  <section>
    <h2>Emoji replacements</h2>
    <div class="row">
      <figure><Sprite name="life-ring" scale={6} /><figcaption>🛟 Rescue</figcaption></figure>
      <figure><Sprite name="eyes" scale={6} tag="look" loop /><figcaption>👀 peek</figcaption></figure>
      <figure><Sprite name="burst" scale={3} tag="pulse" loop /><figcaption>💥 reward</figcaption></figure>
      <figure><span class="power"><Sprite name="bolt" scale={2} /></span><figcaption>⚡ lifelines</figcaption></figure>
      <figure><Sprite name="brick" scale={2} /><figcaption>🧱 bricks</figcaption></figure>
      <figure><Sprite name="swords" scale={2} /><figcaption>⚔ divider, goes first</figcaption></figure>
      <figure><span class="dice"><Dices size={28} /></span><figcaption>🎲 (UI icon)</figcaption></figure>
    </div>
    <p class="note">💰 Treasure Trove is pixel-modes' chest sprite.</p>
  </section>

  <section class="dark">
    <h2>Podium</h2>
    <button onclick={() => podiumKey++}>Rise again</button>
    {#key podiumKey}
      <PixelPodium places={standings.slice(0, 3)} />
      <PixelPodium places={standings} />
    {/key}
  </section>

  <section>
    <h2>Confetti</h2>
    <div class="row">
      <button onclick={() => confetti?.burst()}>Burst from the sides</button>
      <button onclick={() => confetti?.burst({ from: 'top' })}>Rain from the top</button>
    </div>
  </section>

  <section class="field">
    <h2>Castles</h2>
    <div class="row">
      <svg viewBox="0 0 140 50" width={140 * 4} height={50 * 4} shape-rendering="crispEdges">
        {#each arc.filter((_, k) => k % 7 === 0 && k > 3) as [x, y], k (k)}
          <rect x={x - 1} y={y - 1} width="2" height="2" fill="#2f74d8" /><rect x={x - 1} y={y - 1} width="1" height="1" fill="#a6e6ff" />
        {/each}
        {#each arc.filter((_, k) => (k + 7 - march) % 7 === 0 && k > 3) as [x, y], k (k)}
          <rect x={x - 1} y={y + 5} width="3" height="3" fill="#2f74d8" /><rect x={x - 1} y={y + 5} width="2" height="2" fill="#ecfcff" />
        {/each}
      </svg>
      <span class="note">aim lines: idle, and aimed at (marching)</span>
    </div>
    <div class="row">
      {#each [1, 2, 3] as scale (scale)}<figure><span class="chip shield"><Sprite name="shield-icon" {scale} /> Raise Shield</span><figcaption>{scale}×</figcaption></figure>{/each}
    </div>
    <div class="pools">
      {#each colours as color (color)}
        <figure><Sprite name="glow-pool" scale={2} {color} tag="pulse" loop /><figcaption>{teamTones[color].name}</figcaption></figure>
      {/each}
    </div>
  </section>
</main>

<PixelConfetti bind:this={confetti} />

<style>
  .pieces {
    max-width: 1200px;
    margin: 0 auto;
    padding: 2rem 16px 6rem;
    display: grid;
    gap: 2rem;
  }
  h1,
  h2 {
    font-family: var(--display);
    font-weight: 400;
  }
  section {
    display: grid;
    gap: 1rem;
    padding: 1.25rem;
    border-radius: 12px;
    background: var(--paper-low, #f3ece0);
  }
  .dark {
    background: #241b2a;
    color: #fffaf3;
  }
  .field {
    background: #9cc95c;
  }
  .row {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    gap: 1rem;
  }
  .label {
    width: 4rem;
    font-weight: 800;
  }
  .block {
    display: inline-flex;
    gap: 0.5rem;
    padding: 0.5rem;
    border-radius: 10px;
    color: #fff;
  }
  .answers {
    display: grid;
    grid-template-columns: repeat(2, 1fr);
    gap: 0.5rem;
  }
  .avatars {
    display: grid;
    grid-template-columns: repeat(auto-fill, minmax(5rem, 1fr));
    gap: 0.75rem;
  }
  figure {
    display: grid;
    justify-items: center;
    gap: 0.3rem;
    margin: 0;
  }
  figcaption {
    font-size: 0.8rem;
  }
  .chip {
    display: inline-flex;
    align-items: center;
    gap: 0.4rem;
    padding: 0.4rem 0.8rem;
    border-radius: 999px;
    background: #2a1f2b;
    color: #fffaf3;
    font-weight: 800;
  }
  .chip.shield {
    background: #5aa9ff;
    color: #2a1f2b;
  }
  .power {
    display: grid;
    place-items: center;
    width: 2.6rem;
    height: 2.6rem;
    border-radius: 50%;
    background: var(--amber-strong, #f0d27c);
  }
  .dice {
    display: grid;
    place-items: center;
    width: 3.6rem;
    height: 3rem;
    border-radius: 10px;
    background: #2a1f2b;
    color: #fffaf3;
  }
  .pools {
    display: grid;
    grid-template-columns: repeat(auto-fill, minmax(250px, 1fr));
    gap: 1rem;
  }
  .note {
    font-size: 0.9rem;
    opacity: 0.8;
  }
</style>
