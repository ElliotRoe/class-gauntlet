<script lang="ts">
  // With no student devices, how the teacher enters a spoken Short Answer or
  // Number Answer: Right or Wrong for a Short Answer, or the number they said,
  // which the game checks.
  import { parseNumber } from '../game/answers';

  let {
    kind,
    who = 'They',
    onjudge,
    onnumber,
    skip,
  }: {
    kind: 'short' | 'number';
    /** Who said it, for the label. */
    who?: string;
    onjudge: (right: boolean) => void;
    onnumber: (text: string) => void;
    skip?: { label: string; onclick: () => void };
  } = $props();

  let text = $state('');
  let problem = $state('');
  function submit(event: SubmitEvent) {
    event.preventDefault();
    if (parseNumber(text) === null) {
      problem = 'Type a number.';
      return;
    }
    problem = '';
    onnumber(text.trim());
    text = '';
  }
</script>

{#if kind === 'short'}
  <div class="entry" role="group" aria-label="{who}’s answer">
    <span class="who">{who} said…</span>
    <button class="judge right" onclick={() => onjudge(true)}>✓ Right</button>
    <button class="judge wrong" onclick={() => onjudge(false)}>✗ Wrong</button>
    {#if skip}<button class="quiet" onclick={skip.onclick}>{skip.label}</button>{/if}
  </div>
{:else}
  <form class="entry" onsubmit={submit}>
    <label class="who" for="teacher-number">{who} said</label>
    <input id="teacher-number" type="text" inputmode="decimal" autocomplete="off" bind:value={text} placeholder="the number" />
    <button class="judge right" type="submit">Check ▸</button>
    {#if skip}<button class="quiet" type="button" onclick={skip.onclick}>{skip.label}</button>{/if}
    {#if problem}<span class="problem" role="alert">{problem}</span>{/if}
  </form>
{/if}

<style>
  .entry {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    gap: 0.6rem;
  }
  .who {
    font-size: 1.1rem;
  }
  input {
    width: 9rem;
    font: inherit;
    font-size: 1.3rem;
    font-weight: 700;
    padding: 0.55rem 0.8rem;
    border-radius: 10px;
    border: 2px solid var(--paper);
    background: var(--paper);
    color: var(--ink);
  }
  .judge {
    font: inherit;
    font-weight: 800;
    font-size: 1.15rem;
    padding: 0.7rem 1.4rem;
    border-radius: 12px;
    border: none;
    color: #fff;
    cursor: pointer;
    box-shadow: inset 0 -4px 0 rgb(0 0 0 / 0.2);
  }
  .judge.right {
    background: var(--vert);
  }
  .judge.wrong {
    background: var(--gules);
  }
  .quiet {
    font: inherit;
    padding: 0.55rem 1rem;
    border-radius: 10px;
    border: 1px solid rgb(255 250 243 / 0.3);
    background: transparent;
    color: var(--paper);
    cursor: pointer;
  }
  .problem {
    color: var(--amber-strong, #ffcc66);
    font-weight: 700;
  }
</style>
