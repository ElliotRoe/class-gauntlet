<script lang="ts">
  // The Countdown on a phone: "Next question in 3… 2… 1", the question kept
  // hidden until it reaches zero.
  import { student } from '../student.svelte';

  /** When it ends; a phone uses the time its own view arrived (student.countdownEnds), the dev previews pass their own. */
  let { ends }: { ends?: number | null } = $props();
  let now = $state(Date.now());
  $effect(() => {
    const timer = setInterval(() => (now = Date.now()), 100);
    return () => clearInterval(timer);
  });
  const until = $derived(ends ?? student.countdownEnds);
  const left = $derived(until === null ? 0 : Math.max(1, Math.ceil((until - now) / 1000)));
</script>

<div class="countdown" role="status" aria-live="polite">
  <p>Next question in</p>
  <span class="n">{left}</span>
</div>

<style>
  .countdown {
    flex: 1;
    display: grid;
    align-content: center;
    justify-items: center;
    gap: 0.25rem;
    text-align: center;
  }
  p {
    margin: 0;
    font-size: 1.3rem;
    font-weight: 700;
  }
  .n {
    font-family: var(--display);
    font-size: 7rem;
    line-height: 1;
  }
</style>
