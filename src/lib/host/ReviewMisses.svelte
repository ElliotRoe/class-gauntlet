<script lang="ts">
  // After the answers lock, the typed Short Answers that didn't match an
  // Accepted Answer, grouped with counts ("abe lincon ×3"). The teacher taps
  // the ones that should count, then continues. Phones meanwhile show
  // "Checking answers…".
  import type { TypedGroup } from '../game/answers';

  let {
    misses,
    accepted: answer = '',
    oncontinue,
  }: {
    misses: TypedGroup[];
    /** The Accepted Answers, as a reminder. */
    accepted?: string;
    oncontinue: (accept: string[]) => void;
  } = $props();

  let chosen = $state<string[]>([]);
  const toggle = (key: string) => (chosen = chosen.includes(key) ? chosen.filter((k) => k !== key) : [...chosen, key]);
</script>

<section class="review" aria-labelledby="review-title" data-testid="review">
  <h2 id="review-title">Check the typed answers</h2>
  <p>
    {misses.length === 1 ? 'This answer' : 'These answers'} didn’t match{#if answer}&nbsp;<b>{answer}</b>{/if}. Tap any that should count.
  </p>
  <div class="misses">
    {#each misses as miss (miss.key)}
      <button class="miss" class:on={chosen.includes(miss.key)} aria-pressed={chosen.includes(miss.key)} onclick={() => toggle(miss.key)}>
        <span class="mark" aria-hidden="true">{chosen.includes(miss.key) ? '✓' : '✗'}</span>
        <span class="said">{miss.text}</span>
        {#if miss.count > 1}<span class="times">×{miss.count}</span>{/if}
      </button>
    {/each}
  </div>
  <button class="go" onclick={() => oncontinue(chosen)}>{chosen.length ? `Accept ${chosen.length} and continue ▸` : 'None count, continue ▸'}</button>
</section>

<style>
  .review {
    display: grid;
    gap: 0.75rem;
    justify-items: center;
    text-align: center;
    max-width: 56rem;
    width: 100%;
    margin: 0 auto;
    padding: 1.25rem;
    border-radius: 16px;
    background: var(--paper);
    color: var(--ink);
    box-shadow: var(--shadow-dialog);
  }
  h2 {
    font-family: var(--serif);
    font-size: 1.6rem;
    margin: 0;
  }
  p {
    margin: 0;
  }
  .misses {
    display: flex;
    flex-wrap: wrap;
    justify-content: center;
    gap: 0.5rem;
    max-height: 40vh;
    overflow-y: auto;
  }
  .miss {
    display: inline-flex;
    align-items: center;
    gap: 0.5rem;
    font: inherit;
    font-size: 1.15rem;
    padding: 0.5rem 0.9rem;
    border-radius: 999px;
    border: 2px solid var(--line, #d9c9b6);
    background: var(--paper-low);
    color: var(--ink);
    cursor: pointer;
  }
  .miss.on {
    border-color: var(--vert);
    background: #dff0dc;
  }
  .mark {
    font-weight: 800;
  }
  .said {
    font-weight: 700;
    overflow-wrap: anywhere;
  }
  .times {
    color: var(--ink-soft);
  }
  .go {
    font: inherit;
    font-weight: 800;
    font-size: 1.1rem;
    padding: 0.7rem 1.6rem;
    border-radius: 12px;
    border: none;
    background: var(--ink);
    color: var(--paper);
    cursor: pointer;
  }
</style>
