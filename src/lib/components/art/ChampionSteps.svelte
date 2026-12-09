<script lang="ts">
  // How a Champion round with no student devices goes, as four little pixel scenes: the champion
  // looks away, the class votes by hand, the champion answers, and the Prize Pot grows (twice as
  // much when the champion beats the class). Each scene loops its frames; under reduced motion
  // each shows its last, telling frame instead.
  import Sprite from '../../art/Sprite.svelte';
  import { sheet } from '../../art/sheets';

  let { one }: { one: string } = $props();

  const reduced = typeof matchMedia !== 'undefined' && matchMedia('(prefers-reduced-motion: reduce)').matches;
  const steps = $derived([
    { sprite: 'step-look', text: `1. ${one} looks away` },
    { sprite: 'step-vote', text: '2. The class votes with their hands' },
    { sprite: 'step-tap', text: `3. ${one} answers` },
    { sprite: 'step-pot', text: '4. Right: the pot grows. Beat the class: it grows twice as much' },
  ]);
  // 3× on wide screens (120 px scenes), 2× on phones.
  let wide = $state(true);
  $effect(() => {
    const query = matchMedia('(min-width: 40rem)');
    wide = query.matches;
    const change = () => (wide = query.matches);
    query.addEventListener('change', change);
    return () => query.removeEventListener('change', change);
  });
  const scale = $derived(wide ? 3 : 2);
</script>

<ol class="steps">
  {#each steps as step, i (step.sprite)}
    <li>
      {#if reduced}
        <Sprite name={step.sprite} {scale} frame={sheet(step.sprite).frames.length - 1} />
      {:else}
        <!-- staggered, so the four don't tick in step -->
        <Sprite name={step.sprite} {scale} tag="play" loop delay={-i * 350} />
      {/if}
      <span>{step.text}</span>
    </li>
  {/each}
</ol>

<style>
  .steps {
    list-style: none;
    display: grid;
    grid-template-columns: repeat(4, minmax(0, 1fr));
    gap: clamp(0.75rem, 2vw, 1.5rem);
    max-width: 56rem;
    margin: 1.25rem auto 0;
  }
  li {
    display: grid;
    justify-items: center;
    align-content: start;
    gap: 0.6rem;
    text-align: center;
  }
  span {
    font-size: 1.1rem;
    color: rgb(255 250 243 / 0.85);
  }
  @media (max-width: 40rem) {
    .steps {
      grid-template-columns: repeat(2, minmax(0, 1fr));
    }
  }
</style>
