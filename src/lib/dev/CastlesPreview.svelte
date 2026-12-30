<script lang="ts">
  // Dev only: every Castles animation and stage, one click away (/dev/castles/<scene>).
  // Each scene drives the real projector and phone screens from a made-up game:
  // no PIN, no network, no students. Replay starts the scene over; ½× slows
  // every animation; the speaker turns the sound on and off.
  import { onDestroy, untrack } from 'svelte';
  import { Pause, Play, RotateCcw, Volume2, VolumeX } from '@lucide/svelte';
  import CastlesPhone from '../components/CastlesPhone.svelte';
  import { pace } from '../castles/pace';
  import * as sound from '../castles/sound';
  import { buildCastlesView } from '../game/castles/views';
  import { host } from '../host.svelte';
  import CastlesArena from '../host/CastlesArena.svelte';
  import CastlesLobby from '../host/CastlesLobby.svelte';
  import GameMusic from '../host/GameMusic.svelte';
  import { scenes, type Scene } from './castles-scenes';

  let { scene: sceneId }: { scene: string } = $props();
  const scene = $derived<Scene>(scenes.find((s) => s.id === sceneId) ?? scenes[0]);
  const groups = [...new Set(scenes.map((s) => s.group))];

  let run = $state(0);
  let phoneId = $state<string | null>(null);
  let slow = $state(false);
  let muted = $state(sound.isMuted());
  let playing = $state(false);
  const timers = new Set<number>();

  /** Sets the scene up from scratch, then plays its moment once the screens have drawn it. */
  function start(which: Scene) {
    timers.forEach((t) => clearTimeout(t));
    timers.clear();
    const { rig, phone } = which.setup();
    host.previewCastles(rig.engine);
    phoneId = phone ?? null;
    run++;
    const plan = which.play?.(rig);
    playing = !!plan;
    if (!plan) return;
    const gap = (plan.ms ?? 0) * pace.factor;
    plan.steps.forEach((step, i) =>
      timers.add(
        window.setTimeout(
          () => {
            host.runCastles(() => {
              step();
              return { ok: true };
            });
            if (i === plan.steps.length - 1) playing = false;
          },
          900 * pace.factor + i * gap,
        ),
      ),
    );
  }

  $effect(() => {
    pace.factor = slow ? 2 : 1;
  });
  // A new scene (by link) starts it; nothing start reads should re-run this.
  $effect(() => {
    const which = scene;
    untrack(() => start(which));
  });

  // At half speed, slow down every animation on the page (CSS ones and the battlefield's own).
  let frame = 0;
  function steady() {
    const rate = 1 / pace.factor;
    for (const animation of document.getAnimations()) if (animation.playbackRate !== rate) animation.playbackRate = rate;
    frame = requestAnimationFrame(steady);
  }
  frame = requestAnimationFrame(steady);

  onDestroy(() => {
    cancelAnimationFrame(frame);
    timers.forEach((t) => clearTimeout(t));
    pace.factor = 1;
    host.close();
  });

  // The phone's view is rebuilt as time passes, as a real phone's clock and Countdown tick on their own.
  let now = $state(Date.now());
  const ticker = setInterval(() => (now = Date.now()), 200);
  onDestroy(() => clearInterval(ticker));
  const phoneView = $derived(host.castles && phoneId ? (host.castlesView, buildCastlesView(host.castles, { now, viewerId: phoneId })) : null);
  const countdownEnds = $derived(phoneView?.open?.countdownMs != null ? now + phoneView.open.countdownMs : null);
  const seconds = $derived(phoneView?.open?.remainingMs != null ? Math.ceil(phoneView.open.remainingMs / 1000) : null);

  function toggleSound() {
    muted = !muted;
    sound.setMuted(muted);
  }
</script>

<svelte:head><title>{scene.title} · Castles previews</title></svelte:head>
<!-- The game's music too, as on the real projector (its own button is in the arena header). -->
<GameMusic />

<div class="preview">
  <nav aria-label="Scenes">
    <h1>Castles previews</h1>
    <p class="dev">Dev only: never shipped.</p>
    {#each groups as group (group)}
      <h2>{group}</h2>
      <ul>
        {#each scenes.filter((s) => s.group === group) as s (s.id)}
          <li><a href="/dev/castles/{s.id}" aria-current={s.id === scene.id ? 'page' : undefined}>{s.title}</a></li>
        {/each}
      </ul>
    {/each}
  </nav>

  <main>
    <header class="toolbar">
      <div class="what">
        <strong>{scene.title}</strong>
        <span>{scene.note}{slow ? ' (Half speed: sounds play at normal speed.)' : ''}</span>
      </div>
      <button onclick={() => start(scene)} title="Start the scene over"><RotateCcw size={18} /> Replay</button>
      <button
        class:on={slow}
        aria-pressed={slow}
        onclick={() => {
          slow = !slow;
          pace.factor = slow ? 2 : 1;
          start(scene);
        }}
        title="Play the scene again at half speed. Sounds still play at normal speed."
      >
        {#if slow}<Pause size={18} />{:else}<Play size={18} />{/if} ½×
      </button>
      <button onclick={toggleSound} aria-label={muted ? 'Turn sound on' : 'Mute'} title={muted ? 'Turn sound on' : 'Mute'}>
        {#if muted}<VolumeX size={18} />{:else}<Volume2 size={18} />{/if}
      </button>
      {#if playing}<span class="live">Playing…</span>{/if}
    </header>

    <div class="screens">
      <section class="projector" aria-label="Projector">
        {#key run}
          {#if host.castles?.phase === 'LOBBY'}
            <div class="hall"><CastlesLobby onsettings={() => {}} /></div>
          {:else if host.castlesView}
            <CastlesArena embedded onsettings={() => {}} />
          {/if}
        {/key}
      </section>
      {#if phoneView?.me}
        <section class="phone" aria-label="Phone">
          <CastlesPhone view={phoneView} {seconds} {countdownEnds} />
        </section>
      {/if}
    </div>
  </main>
</div>

<style>
  .preview {
    display: grid;
    grid-template-columns: 17rem 1fr;
    height: 100vh;
    background: #1b1511;
    color: var(--paper);
  }
  nav {
    overflow-y: auto;
    padding: 1rem;
    border-right: 1px solid rgb(255 250 243 / 0.12);
  }
  nav h1 {
    font-family: var(--display);
    font-weight: 400;
    font-size: 1.7rem;
  }
  .dev {
    font-size: 0.8rem;
    color: var(--amber-strong);
    margin-bottom: 0.5rem;
  }
  nav h2 {
    margin-top: 0.9rem;
    font-size: 0.75rem;
    letter-spacing: 0.08em;
    text-transform: uppercase;
    color: rgb(255 250 243 / 0.55);
  }
  nav ul {
    list-style: none;
    display: grid;
    gap: 0.1rem;
    margin-top: 0.3rem;
  }
  nav a {
    display: block;
    padding: 0.35rem 0.55rem;
    border-radius: 6px;
    color: rgb(255 250 243 / 0.85);
    text-decoration: none;
    font-size: 0.92rem;
  }
  nav a:hover {
    background: rgb(255 250 243 / 0.08);
  }
  nav a[aria-current='page'] {
    background: var(--paper);
    color: var(--ink);
    font-weight: 700;
  }
  main {
    display: grid;
    grid-template-rows: auto 1fr;
    min-width: 0;
    min-height: 0;
  }
  .toolbar {
    display: flex;
    align-items: center;
    gap: 0.6rem;
    padding: 0.6rem 1rem;
    border-bottom: 1px solid rgb(255 250 243 / 0.12);
  }
  .what {
    flex: 1;
    display: grid;
  }
  .what span {
    font-size: 0.85rem;
    color: rgb(255 250 243 / 0.7);
  }
  .toolbar button {
    display: inline-flex;
    align-items: center;
    gap: 0.35rem;
    font: inherit;
    font-weight: 700;
    padding: 0.4rem 0.8rem;
    border-radius: 8px;
    border: 1px solid rgb(255 250 243 / 0.3);
    background: rgb(255 250 243 / 0.08);
    color: var(--paper);
    cursor: pointer;
  }
  .toolbar button.on {
    background: var(--amber-strong);
    color: var(--ink);
  }
  .live {
    font-size: 0.85rem;
    color: var(--amber-strong);
  }
  .screens {
    display: flex;
    gap: 1rem;
    padding: 1rem;
    min-height: 0;
  }
  .projector {
    position: relative;
    flex: 1;
    min-width: 0;
    border-radius: 10px;
    overflow: hidden;
    background: #000;
  }
  .hall {
    position: absolute;
    inset: 0;
    overflow-y: auto;
    background:
      radial-gradient(ellipse 70% 50% at 50% -10%, rgb(240 170 90 / 0.22), transparent 70%),
      var(--night);
  }
  .phone {
    flex: none;
    width: calc(390px + 16px);
    align-self: center;
    height: min(740px, 100%);
    overflow-y: auto;
    display: flex;
    flex-direction: column;
    border-radius: 28px;
    border: 8px solid #0d0a08;
    color: var(--paper);
    background:
      radial-gradient(ellipse 90% 40% at 50% -5%, rgb(240 170 90 / 0.22), transparent 70%),
      var(--night);
  }
</style>
