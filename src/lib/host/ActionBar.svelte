<script lang="ts">
  // The teacher's main buttons (Show the answer, Next, Arm buzzers…) in a bar
  // fixed to the bottom of the screen, so a long question or a tall Picture
  // can never push them out of reach.
  import type { Snippet } from 'svelte';

  let { children, status }: { children: Snippet; status?: Snippet } = $props();
</script>

<div class="action-bar" data-testid="action-bar">
  <div class="status">{#if status}{@render status()}{/if}</div>
  <div class="buttons">{@render children()}</div>
</div>
<div class="spacer" aria-hidden="true"></div>

<style>
  .action-bar {
    position: fixed;
    left: 0;
    right: 0;
    bottom: 0;
    z-index: 40;
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 1rem;
    padding: 0.7rem clamp(1rem, 3vw, 2.5rem) calc(0.7rem + env(safe-area-inset-bottom));
    background: rgb(20 16 14 / 0.88);
    backdrop-filter: blur(6px);
    border-top: 1px solid rgb(255 250 243 / 0.15);
    color: var(--paper);
  }
  .status {
    flex: 1;
    min-width: 0;
    font-size: 1.15rem;
  }
  .buttons {
    display: flex;
    flex-wrap: wrap;
    justify-content: flex-end;
    align-items: center;
    gap: 0.6rem;
  }
  /* Room at the end of the page, so nothing hides behind the bar. */
  .spacer {
    height: 5rem;
    flex: none;
  }
</style>
