<script lang="ts">
  // The Countdown on the big screen: "Next question in 3… 2… 1". The question
  // stays hidden until zero; Next or → skips it.
  let { until, label = 'Next question in', onskip }: { until: number; label?: string; onskip: () => void } = $props();

  let now = $state(Date.now());
  $effect(() => {
    const timer = setInterval(() => (now = Date.now()), 100);
    return () => clearInterval(timer);
  });
  const left = $derived(Math.max(1, Math.ceil((until - now) / 1000)));
</script>

<div class="countdown" role="status" aria-live="polite" data-testid="countdown">
  <p>{label}</p>
  <span class="n">{left}</span>
  <button class="skip" onclick={onskip}>Skip ▸</button>
</div>

<style>
  .countdown {
    flex: 1;
    display: grid;
    align-content: center;
    justify-items: center;
    gap: 0.5rem;
    text-align: center;
    color: var(--paper);
    padding: 2rem 1rem;
  }
  p {
    margin: 0;
    font-family: var(--serif);
    font-size: clamp(1.6rem, 3.5vw, 2.6rem);
  }
  .n {
    font-family: var(--display);
    font-size: clamp(7rem, 22vw, 14rem);
    line-height: 1;
  }
  .skip {
    font: inherit;
    font-weight: 700;
    padding: 0.5rem 1.2rem;
    border-radius: 10px;
    border: 1px solid rgb(255 250 243 / 0.35);
    background: rgb(255 250 243 / 0.08);
    color: var(--paper);
    cursor: pointer;
  }
</style>
