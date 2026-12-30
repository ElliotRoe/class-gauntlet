<script lang="ts">
  // Castles' setup: choose the questions, how many Teams, and whether students
  // pick their own Team. The rules are the last game's, in Settings (the gear
  // in the lobby, or ⋯ in a game).
  import { goto } from '$app/navigation';
  import { page } from '$app/state';
  import { teamNames } from '#lib/game/peril/names.ts';
  import { clampTeams, MAX_TEAMS, MIN_TEAMS } from '#lib/game/teams.ts';
  import { host } from '#lib/host.svelte.ts';
  import { castlesRules, castlesSetup, playsWithoutDevices, saveCastlesSetup } from '#lib/host/setup.ts';
  import { library } from '#lib/questions/store.svelte.ts';
  import { questionsFor, titleFor } from '#lib/setup/deck.ts';
  import QuestionList from '#lib/setup/QuestionList.svelte';
  import { plural } from '#lib/words.ts';

  const saved = castlesSetup();
  const fromBank = library.get(page.url.searchParams.get('bank') ?? '');
  let ids = $state(fromBank ? fromBank.questions.map((q) => q.id) : saved.ids);
  let teamCount = $state(saved.teamCount);
  let studentsChoose = $state(saved.assign === 'manual');
  const deck = $derived(questionsFor(library.sorted, ids));
  // Chosen beside Host on the Games page.
  const noDevices = playsWithoutDevices('castles');

  function open() {
    if (!deck.length) return;
    const count = clampTeams(teamCount);
    const assign = studentsChoose && !noDevices ? 'manual' : 'auto';
    saveCastlesSetup({ ids: deck.map((q) => q.id), teamCount: count, assign: studentsChoose ? 'manual' : 'auto' });
    host.createCastles({
      title: titleFor(library.sorted, deck),
      questions: $state.snapshot(deck),
      teamNames: teamNames(count),
      settings: { ...castlesRules(), assign },
      noDevices,
    });
    goto('/host');
  }
</script>

<svelte:head><title>Castles · Class Gauntlet</title></svelte:head>

<header class="bar">
  <a class="btn-quiet" href="/games">← Games</a>
  <h1>Castles</h1>
  {#if noDevices}<span class="no-devices">No student devices</span>{/if}
  <label class="count">
    <input type="number" min={MIN_TEAMS} max={MAX_TEAMS} bind:value={teamCount} aria-label="Number of teams" />
    teams
  </label>
  {#if !noDevices}
    <label class="choose">
      <input type="checkbox" bind:checked={studentsChoose} />
      Students choose their team
    </label>
  {/if}
  <span class="spacer"></span>
  <span class="questions">{plural(deck.length, 'question')}</span>
  <button class="btn-primary" disabled={!deck.length} onclick={open}>{noDevices ? 'Open the game ▸' : 'Open the lobby ▸'}</button>
</header>

<QuestionList bind:ids />

<style>
  .bar {
    display: flex;
    align-items: center;
    flex-wrap: wrap;
    gap: 0.9rem;
    margin-bottom: 1.1rem;
  }
  h1 {
    font-family: var(--display);
    font-weight: 400;
    font-size: 2.4rem;
    line-height: 1;
  }
  .spacer {
    flex: 1;
  }
  .count,
  .choose {
    display: flex;
    gap: 0.4rem;
    align-items: center;
  }
  .count input {
    width: 3.5rem;
    font: inherit;
    padding: 0.3rem 0.4rem;
    border: 1px solid var(--line-strong);
    border-radius: 8px;
  }
  .choose input {
    accent-color: var(--accent);
  }
  .questions {
    color: var(--muted);
  }
  .no-devices {
    display: inline-flex;
    align-items: center;
    gap: 0.35rem;
    padding: 0.3rem 0.75rem;
    border-radius: 999px;
    background: var(--accent-wash);
    color: var(--accent-dark);
    font-weight: 700;
  }
</style>
