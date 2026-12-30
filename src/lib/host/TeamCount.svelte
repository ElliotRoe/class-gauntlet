<script lang="ts">
  // The number of Teams in a lobby's bar, with a button for one fewer and one more.
  import { Minus, Plus } from '@lucide/svelte';
  import { MAX_TEAMS, MIN_TEAMS } from '../game/teams';

  let { count, onadd, onremove }: { count: number; onadd: () => void; onremove: () => void } = $props();
</script>

<div class="team-count" role="group" aria-label="Number of teams">
  <button onclick={onremove} disabled={count <= MIN_TEAMS} aria-label="One team fewer" title="One team fewer"><Minus size={20} /></button>
  <span aria-live="polite"><strong>{count}</strong> teams</span>
  <button onclick={onadd} disabled={count >= MAX_TEAMS} aria-label="One more team" title="One more team"><Plus size={20} /></button>
</div>

<style>
  .team-count {
    display: inline-flex;
    align-items: center;
    gap: 0.6rem;
    padding: 0.3rem;
    border-radius: 999px;
    background: rgb(255 250 243 / 0.1);
    font-size: 1.2rem;
  }
  strong {
    font-family: var(--display);
    font-weight: 400;
    font-size: 1.6rem;
  }
  button {
    display: grid;
    place-items: center;
    width: 2.4rem;
    height: 2.4rem;
    border: 0;
    border-radius: 50%;
    background: rgb(255 250 243 / 0.14);
    color: var(--paper);
    cursor: pointer;
  }
  button:hover:not(:disabled) {
    background: rgb(255 250 243 / 0.26);
  }
  button:disabled {
    opacity: 0.35;
    cursor: default;
  }
</style>
