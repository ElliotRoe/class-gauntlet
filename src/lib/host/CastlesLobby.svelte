<script lang="ts">
  // Castles' waiting room. Every Team has a Castle card: students build it on
  // their phones, or (with no student devices) come up and build it here, part
  // by part. The teacher can add or remove Teams, rename or rebuild any Castle,
  // move students between Teams, or shuffle everyone.
  import { Dices, Hammer, Settings } from '@lucide/svelte';
  import Avatar from '../components/Avatar.svelte';
  import CastleArt, { castleTones } from '../components/CastleArt.svelte';
  import CastleBuilder from '../components/CastleBuilder.svelte';
  import type { CastlePatch } from '../game/castles/engine';
  import { randomParts } from '../game/castles/parts';
  import { teamName } from '../game/peril/names';
  import { host } from '../host.svelte';
  import JoinBanner from './JoinBanner.svelte';
  import MusicButton from './MusicButton.svelte';
  import { castlesSetup, saveCastlesSetup } from './setup';
  import TeamCount from './TeamCount.svelte';

  let { onsettings }: { onsettings: () => void } = $props();

  const s = $derived(host.castles!);
  const v = $derived(host.castlesView!);
  const unassigned = $derived(s.players.filter((p) => !p.teamId));
  const ready = $derived(s.noDevices || v.castles.filter((c) => c.inGame).length >= 2);
  let menuFor = $state('');
  let dragging = $state('');

  const change = (teamId: string, patch: CastlePatch) => host.runCastles((e) => e.customizeFor(teamId, patch));

  // The castle being built, in the builder dialog.
  let building = $state<string | null>(null);
  let builder: HTMLDialogElement;
  const built = $derived(v.castles.find((c) => c.id === building));
  function build(teamId: string) {
    building = teamId;
    builder.showModal();
  }

  // One Team more or fewer; the next game's setup starts from the new number.
  function resize(by: 1 | -1) {
    host.runCastles((e) => (by > 0 ? e.addTeam(teamName(s.teams.map((t) => t.name))) : e.removeTeam()));
    saveCastlesSetup({ ...castlesSetup(), teamCount: s.teams.length });
  }

  // The dice: a new name and a new castle, in the Team's own colour.
  function reroll(teamId: string) {
    const others = s.teams.filter((t) => t.id !== teamId).map((t) => t.name);
    const color = v.castles.find((c) => c.id === teamId)?.color;
    change(teamId, { name: teamName(others), ...(color ? randomParts(color) : {}) });
  }

  function move(playerId: string, teamId: string) {
    host.runCastles((e) => e.moveToTeam(playerId, teamId));
    menuFor = '';
  }

  // On a short screen the builder's castle is smaller, so Done stays in view.
  let windowHeight = $state(900);
</script>

<svelte:window bind:innerHeight={windowHeight} />

{#snippet chip(p: (typeof s.players)[number])}
  <li class:away={!p.connected} draggable="true" ondragstart={() => (dragging = p.id)} ondragend={() => (dragging = '')}>
    <button class="chip" onclick={() => (menuFor = menuFor === p.id ? '' : p.id)} aria-expanded={menuFor === p.id}>
      <Avatar name={p.nickname} size={28} />
      <span>{p.nickname}</span>
    </button>
    {#if menuFor === p.id}
      <div class="menu">
        {#each s.teams.filter((t) => t.id !== p.teamId) as team (team.id)}
          <button onclick={() => move(p.id, team.id)}>Move to {team.name}</button>
        {/each}
        <button
          class="danger"
          onclick={() => {
            host.kick(p.id);
            menuFor = '';
          }}>Remove</button
        >
      </div>
    {/if}
  </li>
{/snippet}

<div class="lobby">
  {#if !s.noDevices}<JoinBanner />{/if}

  <div class="bar">
    <button class="icon-btn" onclick={onsettings} aria-label="Settings" title="Settings"><Settings size={22} /></button>
    <MusicButton size="lobby" />
    {#if !s.noDevices}<span class="count"><strong>{s.players.length}</strong> {s.players.length === 1 ? 'player' : 'players'}</span>{/if}
    <TeamCount count={s.teams.length} onadd={() => resize(1)} onremove={() => resize(-1)} />
    <span class="title">Castles · {s.title}</span>
    {#if !s.noDevices}<button class="ghost" disabled={!s.players.length} onclick={() => host.runCastles((e) => e.shuffleTeams())}>Shuffle teams</button>{/if}
    <button class="start" disabled={!ready} onclick={() => host.runCastles((e) => e.start())}>Start</button>
  </div>
  {#if host.notice}<p class="notice" role="alert">{host.notice}</p>{/if}

  <p class="split">
    {#if s.noDevices}
      Split the class into these teams. Teams come up together and build their castles side by side: towers, keep, tops, flags and colours. The dice picks a name and castle at random.
    {:else}
      Build your castle on your device: mix and match its towers, keep, tops, flags and colours.
    {/if}
  </p>

  {#if unassigned.length}
    <section class="unassigned">
      <h2>Choosing a team</h2>
      <ul class="players">
        {#each unassigned as p (p.id)}{@render chip(p)}{/each}
      </ul>
    </section>
  {/if}

  <!-- More than four Teams: shorter cards (the castle beside its name, Build button and players), so both rows fit with every control. -->
  <div class="castles" class:compact={!s.noDevices && v.castles.length > 4} style="--cols: {Math.ceil(v.castles.length / 2)}">
    {#each v.castles as castle (castle.id)}
      <section
        class="card"
        class:empty={!castle.inGame}
        class:target={!!dragging}
        style="--tone: {castleTones[castle.color].main}"
        ondragover={(e) => e.preventDefault()}
        ondrop={() => dragging && move(dragging, castle.id)}
        role="group"
        aria-label={castle.name}
      >
        <div class="name-row">
          <input class="name" value={castle.name} aria-label="Castle name" onchange={(e) => change(castle.id, { name: e.currentTarget.value })} />
          <button class="dice" title="Random name and castle" aria-label="Random name and castle for {castle.name}" onclick={() => reroll(castle.id)}><Dices size={20} /></button>
        </div>
        {#if s.noDevices}
          <!-- Every team builds at once on the one screen, so each card is its own builder (its dice are beside the name). -->
          <CastleBuilder
            parts={castle.parts}
            size={150}
            random={false}
            takenColors={v.castles.filter((c) => c.id !== castle.id).map((c) => c.color)}
            onchange={(patch) => change(castle.id, patch)}
          />
        {:else}
          <button class="stage" onclick={() => build(castle.id)} aria-label="Build {castle.name}’s castle">
            <CastleArt parts={castle.parts} size={!s.noDevices && v.castles.length > 4 ? 144 : 150} label="{castle.name}’s castle" />
          </button>
          <button class="build" onclick={() => build(castle.id)}><Hammer size={18} /> Build</button>
          <ul class="players">
            {#each s.players.filter((p) => p.teamId === castle.id) as p (p.id)}{@render chip(p)}{/each}
          </ul>
          {#if !castle.inGame}<p class="waiting">Waiting for a student</p>{/if}
        {/if}
      </section>
    {/each}
  </div>
</div>

<dialog bind:this={builder} class="builder" aria-label="Build a castle" onclose={() => (building = null)}>
  {#if built}
    <h2 style="--tone: {castleTones[built.color].main}">{built.name}</h2>
    <CastleBuilder
      parts={built.parts}
      size={windowHeight < 800 ? 180 : 240}
      takenColors={v.castles.filter((c) => c.id !== built.id).map((c) => c.color)}
      onchange={(patch) => change(built.id, patch)}
    />
    {#if host.notice}<p class="problem" role="alert">{host.notice}</p>{/if}
    <div class="actions"><button class="btn-primary" onclick={() => builder.close()}>Done</button></div>
  {/if}
</dialog>

<style>
  .builder {
    min-width: min(30rem, 92vw);
  }
  .builder h2 {
    font-family: var(--display);
    font-weight: 400;
    font-size: 2rem;
    text-align: center;
    border-bottom: 4px solid var(--tone);
    margin-bottom: 0.5rem;
  }
  .builder .actions {
    display: flex;
    justify-content: center;
    margin-top: 0.75rem;
  }
  .problem {
    color: var(--bad);
    text-align: center;
  }
  .build {
    display: inline-flex;
    align-items: center;
    gap: 0.35rem;
    font: inherit;
    font-weight: 800;
    padding: 0.4rem 1rem;
    border-radius: 999px;
    border: 1px solid var(--line-strong);
    background: var(--paper);
    color: var(--ink);
    cursor: pointer;
  }
  .lobby {
    min-height: 100vh;
    display: flex;
    flex-direction: column;
    gap: 1.1rem;
    padding: 1.25rem clamp(1rem, 3vw, 2.5rem) 2rem;
    color: var(--paper);
  }
  .bar {
    display: flex;
    align-items: center;
    gap: 1rem;
    flex-wrap: wrap;
  }
  .icon-btn {
    display: grid;
    place-items: center;
    width: 3rem;
    height: 3rem;
    border-radius: 12px;
    border: 1px solid rgb(255 250 243 / 0.25);
    background: rgb(255 250 243 / 0.08);
    color: var(--paper);
    cursor: pointer;
  }
  .count {
    font-size: 1.2rem;
    background: rgb(255 250 243 / 0.1);
    padding: 0.5rem 1rem;
    border-radius: 999px;
  }
  .count strong {
    font-family: var(--display);
    font-weight: 400;
    font-size: 1.6rem;
  }
  .title {
    flex: 1;
    text-align: center;
    color: rgb(255 250 243 / 0.6);
    font-family: var(--serif);
    font-style: italic;
  }
  .ghost,
  .start {
    font: inherit;
    font-weight: 800;
    padding: 0.8rem 1.4rem;
    border-radius: 12px;
    cursor: pointer;
  }
  .ghost {
    border: 1px solid rgb(255 250 243 / 0.35);
    background: transparent;
    color: var(--paper);
  }
  .start {
    font-size: 1.3rem;
    padding: 0.8rem 2.4rem;
    border: none;
    background: var(--paper);
    color: var(--ink);
    box-shadow: inset 0 -5px 0 rgb(0 0 0 / 0.18);
  }
  .ghost:disabled,
  .start:disabled {
    opacity: 0.4;
    cursor: default;
  }
  .notice {
    text-align: center;
    color: var(--amber-strong);
  }
  .split {
    text-align: center;
    font-size: 1.2rem;
    color: rgb(255 250 243 / 0.8);
  }
  .unassigned h2 {
    font-family: var(--serif);
    font-size: 1rem;
    color: rgb(255 250 243 / 0.7);
    margin-bottom: 0.5rem;
  }
  .castles {
    display: grid;
    grid-template-columns: repeat(auto-fit, minmax(16rem, 1fr));
    gap: 1rem;
  }
  .card {
    display: grid;
    justify-items: center;
    align-content: start;
    gap: 0.6rem;
    padding: 1rem;
    border-radius: 18px;
    /* A parchment card, so the castles' dark outlines show on the dark hall. */
    background: linear-gradient(180deg, #fffaf3, #f2e6d8);
    color: var(--ink);
    border: 4px solid var(--tone);
    box-shadow: var(--shadow-lift);
  }
  .castles.compact {
    grid-template-columns: repeat(var(--cols), minmax(0, 1fr));
  }
  @media (max-width: 1100px) {
    .castles.compact {
      grid-template-columns: repeat(auto-fill, minmax(15rem, 1fr));
    }
  }
  .compact .card {
    grid-template-columns: auto 1fr;
    grid-template-areas: 'name name' 'art build' 'art players' 'art waiting';
    align-items: center;
    justify-items: center;
    gap: 0.3rem 0.5rem;
    padding: 0.6rem 0.8rem;
  }
  .compact .name-row {
    grid-area: name;
  }
  .compact .name {
    font-size: 1.4rem;
  }
  .compact .stage {
    grid-area: art;
    padding: 0;
  }
  .compact .build {
    grid-area: build;
    align-self: end;
  }
  .compact .players {
    grid-area: players;
    align-self: start;
  }
  .compact .waiting {
    grid-area: waiting;
  }
  .card.empty {
    opacity: 0.6;
  }
  .card.target {
    outline: 3px dashed rgb(255 250 243 / 0.6);
  }
  .name-row {
    display: flex;
    align-items: center;
    gap: 0.3rem;
    width: 100%;
  }
  .name {
    font-family: var(--display);
    font-size: 1.7rem;
    background: transparent;
    border: 0;
    border-bottom: 1px dashed var(--line-strong);
    color: var(--ink);
    width: 100%;
    text-align: center;
  }
  .dice {
    border: 0;
    background: none;
    color: var(--muted);
    cursor: pointer;
  }
  .stage {
    border: 0;
    background: none;
    padding: 0 0 0.6rem;
    cursor: pointer;
  }
  .players {
    list-style: none;
    display: flex;
    flex-wrap: wrap;
    justify-content: center;
    gap: 0.4rem;
  }
  .waiting {
    color: var(--muted);
    font-style: italic;
  }
  li {
    position: relative;
  }
  .chip {
    display: inline-flex;
    align-items: center;
    gap: 0.45rem;
    padding: 0.25rem 0.8rem 0.25rem 0.25rem;
    border-radius: 999px;
    border: 1px solid var(--line);
    background: var(--paper);
    color: var(--ink);
    font: inherit;
    font-weight: 800;
    cursor: pointer;
  }
  .unassigned .chip {
    border: 0;
  }
  .away {
    opacity: 0.5;
  }
  .menu {
    position: absolute;
    top: calc(100% + 0.35rem);
    left: 0;
    z-index: 5;
    display: grid;
    min-width: 13rem;
    padding: 0.35rem;
    background: var(--paper);
    border-radius: 10px;
    box-shadow: var(--shadow-dialog);
  }
  .menu button {
    text-align: left;
    background: none;
    border: none;
    padding: 0.55rem 0.75rem;
    border-radius: 6px;
    font: inherit;
    color: var(--ink);
    cursor: pointer;
  }
  .menu button:hover {
    background: var(--paper-low);
  }
  .menu .danger {
    color: var(--bad);
  }
</style>
