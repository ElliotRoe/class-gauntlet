<script lang="ts">
  // Dev only: Champion's and Peril!'s scene art, one click away (/dev/modes/<scene>).
  // Each scene drives the real projector (and, for Peril!, phone) screens from a
  // made-up game: no PIN, no network, no students. Replay starts the scene over.
  import { onDestroy, untrack } from 'svelte';
  import { RotateCcw } from '@lucide/svelte';
  import PerilPhone from '../components/PerilPhone.svelte';
  import { buildPerilView } from '../game/peril/views';
  import { host } from '../host.svelte';
  import Arena from '../host/Arena.svelte';
  import PerilArena from '../host/PerilArena.svelte';
  import { scenes, type Scene } from './modes-scenes';

  let { scene: sceneId }: { scene: string } = $props();
  const scene = $derived<Scene>(scenes.find((s) => s.id === sceneId) ?? scenes[0]);
  const groups = [...new Set(scenes.map((s) => s.group))];

  let run = $state(0);
  let phoneId = $state<string | null>(null);
  let playing = $state(false);
  const timers = new Set<number>();

  /** Sets the scene up from scratch, then plays its moment once the screens have drawn it. */
  function start(which: Scene) {
    timers.forEach((t) => clearTimeout(t));
    timers.clear();
    const { engine, phone } = which.setup();
    host.preview(engine);
    phoneId = phone ?? null;
    run++;
    const plan = which.play?.(engine);
    playing = !!plan;
    if (!plan) return;
    plan.steps.forEach((step, i) =>
      timers.add(
        window.setTimeout(
          () => {
            const command = () => {
              step();
              return { ok: true } as const;
            };
            if (host.perilEngine) host.runPeril(command);
            else host.run(command);
            if (i === plan.steps.length - 1) playing = false;
          },
          1200 + i * (plan.ms ?? 0),
        ),
      ),
    );
  }

  // A new scene (by link) starts it; nothing start reads should re-run this.
  $effect(() => {
    const which = scene;
    untrack(() => start(which));
  });

  onDestroy(() => {
    timers.forEach((t) => clearTimeout(t));
    host.close();
  });

  // Rebuilt as time passes, as a real phone's clock ticks on its own.
  let now = $state(Date.now());
  const ticker = setInterval(() => (now = Date.now()), 200);
  onDestroy(() => clearInterval(ticker));
  const phoneView = $derived(host.peril && phoneId ? (host.perilView, buildPerilView(host.peril, { now, viewerId: phoneId })) : null);
  const seconds = $derived(phoneView?.open?.remainingMs != null ? Math.ceil(phoneView.open.remainingMs / 1000) : null);
</script>

<svelte:head><title>{scene.title} · Game Mode previews</title></svelte:head>

<div class="preview">
  <nav aria-label="Scenes">
    <h1>Game Mode previews</h1>
    <p class="dev">Dev only: never shipped.</p>
    {#each groups as group (group)}
      <h2>{group}</h2>
      <ul>
        {#each scenes.filter((s) => s.group === group) as s (s.id)}
          <li><a href="/dev/modes/{s.id}" aria-current={s.id === scene.id ? 'page' : undefined}>{s.title}</a></li>
        {/each}
      </ul>
    {/each}
  </nav>

  <main>
    <header class="toolbar">
      <div class="what">
        <strong>{scene.title}</strong>
        <span>{scene.note}</span>
      </div>
      <button onclick={() => start(scene)} title="Start the scene over"><RotateCcw size={18} /> Replay</button>
      {#if playing}<span class="live">Playing…</span>{/if}
    </header>

    <div class="screens">
      <section class="projector" aria-label="Projector">
        {#key run}
          {#if host.perilView}
            <PerilArena />
          {:else if host.view}
            <Arena onsettings={() => {}} />
          {/if}
        {/key}
      </section>
      {#if phoneView?.me}
        <section class="phone" aria-label="Phone">
          {#key run}<PerilPhone view={phoneView} {seconds} />{/key}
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
