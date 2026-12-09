<script lang="ts">
  // +5 and +30 beside a running timer: more time for this question only. The
  // rule in Settings stays as it is.
  let { onextend }: { onextend: (seconds: number) => void } = $props();
</script>

<span class="more" role="group" aria-label="More time">
  <button onclick={() => onextend(5)} title="Add 5 seconds" aria-label="Add 5 seconds">+5</button>
  <button onclick={() => onextend(30)} title="Add 30 seconds" aria-label="Add 30 seconds">+30</button>
</span>

<style>
  .more {
    display: inline-flex;
    gap: 0.35rem;
  }
  button {
    font: inherit;
    font-weight: 800;
    font-size: 0.95rem;
    padding: 0.35rem 0.6rem;
    border-radius: 999px;
    border: 1px solid rgb(255 250 243 / 0.35);
    background: rgb(255 250 243 / 0.1);
    color: var(--paper);
    cursor: pointer;
  }
  button:hover {
    background: rgb(255 250 243 / 0.2);
  }
</style>
