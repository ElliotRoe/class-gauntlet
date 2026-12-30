<script lang="ts">
  // The answer to a Short Answer or Number Answer on the big screen, with what
  // the class typed grouped by frequency and marked right or wrong.
  import type { TypedGroup } from '../game/answers';

  let { answer, typed = null, limit = 8 }: { answer: string; typed?: TypedGroup[] | null; limit?: number } = $props();
  const shown = $derived((typed ?? []).slice(0, limit));
</script>

<div class="typed-reveal">
  <p class="answer"><span>The answer</span> <b>{answer}</b></p>
  {#if shown.length}
    <ul class="groups" aria-label="What the class typed">
      {#each shown as group (group.key)}
        <li class:right={group.right}>
          <span class="mark" aria-label={group.right ? 'right' : 'wrong'}>{group.right ? '✓' : '✗'}</span>
          <span class="said">{group.text}</span>
          <span class="times">×{group.count}</span>
        </li>
      {/each}
      {#if (typed?.length ?? 0) > shown.length}<li class="more">+{(typed?.length ?? 0) - shown.length} more</li>{/if}
    </ul>
  {/if}
</div>

<style>
  .typed-reveal {
    display: grid;
    gap: 0.75rem;
    justify-items: center;
  }
  .answer {
    display: grid;
    justify-items: center;
    gap: 0.2rem;
    margin: 0;
    padding: 0.8rem 1.6rem;
    border-radius: 14px;
    background: var(--vert);
    color: #fff;
    text-align: center;
  }
  .answer span {
    font-size: 0.95rem;
    opacity: 0.85;
  }
  .answer b {
    font-family: var(--serif);
    font-size: clamp(1.6rem, 3.5vw, 2.6rem);
    overflow-wrap: anywhere;
  }
  .groups {
    list-style: none;
    display: flex;
    flex-wrap: wrap;
    justify-content: center;
    gap: 0.45rem;
    padding: 0;
    margin: 0;
  }
  .groups li {
    display: inline-flex;
    align-items: center;
    gap: 0.4rem;
    padding: 0.35rem 0.8rem;
    border-radius: 999px;
    background: rgb(255 250 243 / 0.12);
    color: var(--paper);
    font-size: 1.05rem;
  }
  .groups li.right {
    background: rgb(80 160 90 / 0.4);
  }
  .said {
    font-weight: 700;
    overflow-wrap: anywhere;
  }
  .times,
  .more {
    opacity: 0.8;
  }
</style>
