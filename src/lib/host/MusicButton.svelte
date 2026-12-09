<script lang="ts">
  // The music's on/off switch and volume, for every game's host header. One
  // click turns the music off or on; the small arrow beside it opens the volume.
  // Both are remembered on this computer. The music starts on.
  import { ChevronDown, Music } from '@lucide/svelte';
  import { music } from '../music/player';

  let { size = 'tool' }: { size?: 'tool' | 'lobby' } = $props();
  let muted = $state(music.muted);
  let volume = $state(music.volume);
  let open = $state(false);
  let wrap = $state<HTMLElement>();

  function toggle() {
    muted = !muted;
    music.muted = muted;
    music.unlock();
  }

  function setVolume(v: number) {
    volume = v;
    music.volume = v;
    if (muted && v > 0) {
      muted = false;
      music.muted = false;
    }
  }

  function outside(event: PointerEvent) {
    if (open && wrap && !wrap.contains(event.target as Node)) open = false;
  }
</script>

<svelte:window onpointerdown={outside} onkeydown={(e) => e.key === 'Escape' && (open = false)} />

<span class="music {size}" bind:this={wrap} role="group" aria-label="Music">
  <button class="main" class:off={muted} onclick={toggle} aria-pressed={!muted} aria-label={muted ? 'Turn music on' : 'Turn music off'} title={muted ? 'Turn music on' : 'Turn music off'}>
    <Music size={size === 'lobby' ? 22 : 20} />
  </button>
  <button class="more" onclick={() => (open = !open)} aria-expanded={open} aria-label="Music volume" title="Music volume"><ChevronDown size={14} /></button>
  {#if open}
    <div class="pop">
      <label>
        <span>Music {muted ? 'off' : `${Math.round(volume * 100)}%`}</span>
        <input type="range" min="0" max="1" step="0.05" value={volume} oninput={(e) => setVolume(Number(e.currentTarget.value))} aria-label="Music volume" />
      </label>
    </div>
  {/if}
</span>

<style>
  .music {
    position: relative;
    display: inline-flex;
    border-radius: 10px;
    border: 1px solid rgb(255 250 243 / 0.25);
    background: rgb(255 250 243 / 0.08);
    color: var(--paper);
  }
  .music.lobby {
    border-radius: 12px;
  }
  button {
    display: grid;
    place-items: center;
    border: none;
    background: none;
    color: inherit;
    cursor: pointer;
    padding: 0;
  }
  button:hover {
    background: rgb(255 250 243 / 0.12);
  }
  .main {
    width: 2.6rem;
    height: 2.6rem;
    border-radius: 9px 0 0 9px;
  }
  .lobby .main {
    width: 3rem;
    height: 3rem;
  }
  .more {
    width: 1.4rem;
    border-left: 1px solid rgb(255 250 243 / 0.2);
    border-radius: 0 9px 9px 0;
  }
  /* Off: dimmed, with a slash through the note. */
  .main.off {
    opacity: 0.55;
    position: relative;
  }
  .main.off::after {
    content: '';
    position: absolute;
    width: 1.6rem;
    height: 2px;
    background: currentColor;
    transform: rotate(-45deg);
    border-radius: 1px;
  }
  .pop {
    position: absolute;
    right: 0;
    top: calc(100% + 0.4rem);
    z-index: 10;
    padding: 0.75rem 0.9rem;
    background: var(--paper);
    color: var(--ink);
    border-radius: 10px;
    box-shadow: var(--shadow-dialog);
    min-width: 12rem;
  }
  .lobby .pop {
    left: 0;
    right: auto;
  }
  label {
    display: grid;
    gap: 0.4rem;
    font-weight: 700;
    font-size: 0.9rem;
  }
  input {
    width: 100%;
    cursor: pointer;
  }
</style>
