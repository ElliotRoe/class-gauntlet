<script lang="ts">
  // A student's phone during Castles: choose a Team (when students choose),
  // design the Team's Castle in the lobby, vote on answers and on what to
  // attack when it's the Team's turn, and follow along the rest of the time.
  import Rich from '../rich/Rich.svelte';
  import type { CastlesView } from '../game/castles/views';
  import { student } from '../student.svelte';
  import AnswerBlock from './AnswerBlock.svelte';
  import Avatar from './Avatar.svelte';
  import BrickMeter from './BrickMeter.svelte';
  import CastleArt, { castleTones } from './CastleArt.svelte';
  import Sprite from '../art/Sprite.svelte';
  import { sheetUrl } from '../art/sheets';
  import CastleBuilder from './CastleBuilder.svelte';
  import { stampedeAt } from '../game/castles/types';
  import TypedAnswer from './TypedAnswer.svelte';
  import PhoneCountdown from './PhoneCountdown.svelte';

  let { view, seconds, countdownEnds }: { view: CastlesView; seconds: number | null; countdownEnds?: number | null } = $props();

  const me = $derived(view.me!);
  const open = $derived(view.open);
  const phase = $derived(view.phase);
  const mine = $derived(view.castles.find((c) => c.id === me.teamId));
  const standing = $derived(view.standings.find((row) => row.teamId === me.teamId));
  const castleOf = (id: string | null | undefined) => view.castles.find((c) => c.id === id);
  const letter = (i: number) => String.fromCharCode(65 + i);
  let name = $state('');
  /** Whether the student is voting to spend the Team's saved Stampede. */
  let charge = $state(false);
  $effect.pre(() => {
    if (phase !== 'CHOOSING') charge = false;
  });
  $effect.pre(() => {
    name = mine?.name ?? '';
  });


  const ours = (teamId: string | null | undefined) => !!teamId && teamId === me.teamId;
  const bricksWord = (n: number) => (n === 1 ? 'One brick' : `${['Zero', 'One', 'Two', 'Three', 'Four'][n] ?? n} bricks`);
  const incoming = (weapon: string | null, team: string | null, target: string | null) =>
    weapon === 'stampede' ? `${team}: STAMPEDE at ${target}!` : weapon === 'rogues' ? `${team} charge ${target}!` : weapon === 'arrow' ? `${team} loose an arrow at ${target}…` : `${team} fire at ${target}…`;
  /**
   * What a Team that isn't answering should do. The Steal only ever goes to the next Team, once:
   * the Team that just missed (the turn's own Team, during the Steal) watches, and only the Team
   * after the one answering can hope for a Steal.
   */
  const stealHint = $derived.by(() => {
    if (!open) return '';
    if (open.steal) return me.teamId === open.turnTeamId ? `${open.answeringName} is trying to steal it. Watch the big screen.` : 'Watch the big screen.';
    const order = view.order.filter((id) => view.castles.find((c) => c.id === id)?.inGame);
    const at = order.indexOf(open.answeringTeamId);
    const next = at >= 0 ? order[(at + 1) % order.length] : null;
    return next === me.teamId ? 'Work it out too: you might get the Steal!' : 'Work it out too!';
  });
  /** After a castle falls: the one left standing, if only one is. */
  const lastStanding = $derived.by(() => {
    const up = view.castles.filter((c) => c.inGame && !c.rogue);
    return up.length === 1 ? up[0] : null;
  });
  const mood = $derived.by(() => {
    const r = open?.result;
    if (phase === 'CHOOSING' && ours(open?.earned?.teamId)) return 'good';
    if (phase !== 'RESULT' || !r || r.incoming) return 'night';
    if (r.kind === 'knocked' && castleOf(me.teamId)?.name === r.targetName) return 'bad';
    if (r.teamName && r.teamName === mine?.name) return 'good';
    return 'night';
  });
  /** The landscape behind our castle (RESULT, FINAL): a sunny day when we scored, a smoky dusk when we were hit, night otherwise. */
  const light = $derived(phase === 'FINAL' || phase === 'ENDED' || phase === 'BUILDING' ? 'day' : mood === 'good' ? 'day' : mood === 'bad' ? 'dusk' : 'night');
  const lightIndex = $derived(['day', 'dusk', 'night'].indexOf(light));
  const scenic = $derived(phase === 'BUILDING' || phase === 'RESULT' || phase === 'FINAL' || phase === 'ENDED');
</script>

<div class="castles {mood}" class:scenic data-light={scenic ? light : null} style={mine ? `--tone: ${castleTones[mine.color].main}` : ''}>
  <header class="strip">
    <Avatar name={me.nickname} size={30} />
    <span class="me">{me.nickname}</span>
    {#if mine}<span class="tag">{mine.name}</span>{/if}
    <span class="spacer"></span>
    {#if seconds !== null && (phase === 'CHOOSING' || (phase === 'ANSWERING' && open?.countdownMs == null))}<span class="secs">{seconds}</span>{/if}
    {#if mine && phase !== 'LOBBY'}<span class="bricks">{#if mine.rogue}Rogues{:else}{mine.bricksLeft} <Sprite name="brick" scale={2} class="brick" />{/if}</span>{/if}
  </header>

  <section class="screen">
    {#if phase === 'LOBBY' || (me.canChooseTeam && !me.teamId)}
      {#if me.canChooseTeam && (!me.teamId || phase === 'LOBBY')}
        <div class="block">
          <h1>{me.teamId ? 'Your team' : 'Choose your team'}</h1>
          <div class="teams">
            {#each view.castles as c (c.id)}
              <button class="team" class:on={c.id === me.teamId} style="--tone: {castleTones[c.color].main}" onclick={() => student.chooseTeam(c.id)}>
                <CastleArt parts={c.parts} size={72} />
                <strong>{c.name}</strong>
                <small>{c.members.length} {c.members.length === 1 ? 'member' : 'members'}</small>
              </button>
            {/each}
          </div>
        </div>
      {/if}
      {#if mine && me.canCustomize}
        <div class="block design">
          <h1>Build your castle</h1>
          <CastleBuilder
            parts={mine.parts}
            size={170}
            takenColors={view.castles.filter((c) => c.id !== mine.id).map((c) => c.color)}
            onchange={(patch) => student.castleDesign(patch)}
          />
          <form
            class="name"
            onsubmit={(e) => {
              e.preventDefault();
              if (name.trim()) student.castleDesign({ name });
            }}
          >
            <input bind:value={name} maxlength="30" aria-label="Castle name" />
            <button>Rename</button>
          </form>
          <p class="note">Anyone on your team can change it. Your teacher starts the game.</p>
        </div>
      {:else if !me.canChooseTeam}
        <div class="moment">
          <Avatar name={me.nickname} size={96} />
          <h1>You’re in!</h1>
          <p>See your name on the screen?</p>
        </div>
      {/if}
    {:else if phase === 'BUILDING'}
      <!-- The castles go up on the big screen; the first question comes with the horn. -->
      <div class="moment scene" style="--vista: url({sheetUrl('vista-day')})">
        <Sprite name="orb" frame={0} scale={2} class="orb" />
        <Sprite name="cloud" frame={0} scale={2} class="cloud a" />
        <Sprite name="cloud" frame={1} scale={2} class="cloud b" />
        <div class="words">
          <h1>Building the castles…</h1>
          <p>Watch the big screen. The first question comes with the horn.</p>
        </div>
        <div class="land">
          {#if mine}<span class="rising"><CastleArt parts={mine.parts} size={144} /></span>{/if}
        </div>
      </div>
    {:else if phase === 'ANSWERING' && open && open.countdownMs !== null}
      <PhoneCountdown ends={countdownEnds} />
    {:else if phase === 'ANSWERING' && open && open.kind}
      {@const ourTurn = me.teamId === open.answeringTeamId}
      <p class="call">
        {ourTurn ? (open.steal ? 'Steal it! One brick if you’re right.' : 'Your turn!') : open.steal ? `Steal: ${open.answeringName}` : `${open.answeringName}’s turn`}
      </p>
      {#if ourTurn && open.step === 'voting' && open.options}
        <div class="prompt typed small"><Rich rich={open.rich?.prompt} text={open.prompt} /></div>
        <p class="note">Vote for your team’s answer. Most votes wins; a tie goes to the one typed first.</p>
        <div class="options" role="group" aria-label="Your team’s answers">
          {#each open.options as option (option.key)}
            <button class="option" class:picked={me.myPick === option.key} aria-pressed={me.myPick === option.key} onclick={() => student.castlePick(option.key)}>
              <span class="said">{option.text}</span>
              {#if option.count > 1}<span class="times">typed ×{option.count}</span>{/if}
              {#if open.pickTally?.[option.key]}<em>{open.pickTally[option.key]}</em>{/if}
            </button>
          {/each}
        </div>
        <p class="note">{open.voted} of {open.voters} have voted.</p>
      {:else if ourTurn && open.step === 'checking'}
        <div class="moment">
          <h1>Checking your answer…</h1>
          <p>Your teacher is looking at what your team said.</p>
        </div>
      {:else if ourTurn && me.canAnswer}
        <div class="prompt typed"><Rich rich={open.rich?.prompt} text={open.prompt} /></div>
        {#if open.missedText}<p class="note">{open.steal ? 'The other team said' : 'Said'} <s>{open.missedText}</s>, which was wrong.</p>{/if}
        {#key `${open.answeringTeamId}:${open.prompt}`}
          <TypedAnswer
            kind={open.kind}
            sent={me.myText}
            onsend={(text) => student.castleTyped(text)}
            hint={open.kind === 'short' ? 'Everyone on your team types. Then you vote on what you typed.' : 'Your team’s answer is the number most of you type.'}
          />
        {/key}
        <p class="note">{open.voted} of {open.voters} have answered.</p>
      {:else}
        <div class="prompt typed"><Rich rich={open.rich?.prompt} text={open.prompt} /></div>
        <p class="note">
          {open.step === 'voting' ? `${open.answeringName} is voting…` : open.step === 'checking' ? 'Checking the answer…' : `${open.answeringName} is typing… ${stealHint}`}
        </p>
      {/if}
    {:else if phase === 'ANSWERING' && open}
      {#if me.canAnswer}
        <p class="call">{open.steal ? 'Steal it! One brick if you’re right.' : 'Your turn!'}</p>
        <div class="prompt"><Rich rich={open.rich?.prompt} text={open.prompt} /></div>
        <p class="note">Vote with your team. Most votes wins.</p>
        <div class="pad" class:four={open.choices.length === 4}>
          {#each open.choices as text, i (i)}
            {#if open.crossedOut === i}
              <AnswerBlock index={i} {text} rich={open.rich?.choices[i]} big state="wrong" tag="Crossed out" />
            {:else}
              <AnswerBlock
                index={i}
                {text}
                rich={open.rich?.choices[i]}
                big
                state={me.myVote === null ? 'idle' : me.myVote === i ? 'chosen' : 'faded'}
                count={open.tally ? open.tally[i] : null}
                total={open.voted}
                onclick={() => student.castleVote(i)}
              />
            {/if}
          {/each}
        </div>
      {:else}
        <p class="call">{open.steal ? `Steal: ${open.answeringName}` : `${open.answeringName}’s turn`}</p>
        <div class="prompt"><Rich rich={open.rich?.prompt} text={open.prompt} /></div>
        <ol class="readonly">
          {#each open.choices as text, i (i)}
            <li class:out={open.crossedOut === i}><strong>{letter(i)}</strong> <Rich rich={open.rich?.choices[i]} {text} /></li>
          {/each}
        </ol>
        <p class="note">{stealHint}</p>
      {/if}
    {:else if phase === 'CHOOSING' && open}
      {#if me.canChoose}
        <p class="call">
          {charge
            ? 'STAMPEDE! Four bricks at:'
            : open.earned?.weapon === 'cannon'
              ? 'You got it! Fire the cannon (2 bricks):'
              : open.earned?.weapon === 'rogues'
                ? 'Rogues, charge! (1 brick):'
                : 'You got it! Loose an arrow (1 brick):'}
        </p>
        <div class="targets">
          {#each open.targets ?? [] as id (id)}
            {@const c = castleOf(id)!}
            {@const choice = charge ? stampedeAt(id) : id}
            <button class="target" class:picked={me.myTarget === choice} style="--tone: {castleTones[c.color].main}" onclick={() => student.castleTarget(choice)}>
              <CastleArt parts={c.parts} bricksLeft={c.bricksLeft} maxBricks={view.maxBricks} shield={c.shield} size={72} />
              <span><strong>{c.name}</strong><small>{c.bricksLeft} bricks{c.shield ? ' · Shield up' : ''}</small></span>
              {#if open.targetTally?.[choice]}<em>{open.targetTally[choice]}</em>{/if}
            </button>
          {/each}
          {#if open.canStampede}
            <label class="charge"><input type="checkbox" bind:checked={charge} /> Use our Stampede (4 bricks)</label>
          {/if}
          {#if open.canShield && !charge}
            <button class="target shield" class:picked={me.myTarget === 'shield'} onclick={() => student.castleTarget('shield')}>
              <Sprite name="shield-icon" scale={3} />
              <span><strong>Raise our Shield</strong><small>Blocks the next attack on us</small></span>
              {#if open.targetTally?.shield}<em>{open.targetTally.shield}</em>{/if}
            </button>
          {/if}
        </div>
        <p class="note">Vote with your team. A tie is settled at random.</p>
      {:else}
        <div class="moment">
          <h1>{open.earned?.teamName} got it</h1>
          <p>…and {open.canShield ? 'are choosing a castle, or their Shield' : 'are choosing a castle'}.</p>
          {#if open.answerText}<p>The answer: <b>{open.answerText}</b></p>{:else if open.correct !== null && open.correct >= 0}<p>The answer: {letter(open.correct)}. <Rich rich={open.rich?.choices[open.correct]} text={open.choices[open.correct]} /></p>{/if}
        </div>
      {/if}
    {:else if phase === 'RESULT' && open}
      {@const r = open.result}
      <div class="moment scene" style="--vista: url({sheetUrl(`vista-${light}`)})">
        <Sprite name="orb" frame={light === 'day' ? 0 : light === 'dusk' ? 1 : 2} scale={2} class="orb" />
        <Sprite name="cloud" frame={lightIndex * 2} scale={2} class="cloud a" />
        <Sprite name="cloud" frame={lightIndex * 2 + 1} scale={2} class="cloud b" />
        <div class="words">
        {#if r?.kind === 'missed'}
          <h1>Nobody got it</h1>
        {:else if r?.kind === 'shield'}
          <h1>{r.teamName === mine?.name ? 'Shield up!' : `${r.teamName} raised a Shield`}</h1>
        {:else if r?.incoming}
          <!-- The attack is still crossing the field on the big screen: its outcome shows when it lands there. -->
          <h1>{incoming(r.weapon, r.teamName, r.targetName)}</h1>
          <p>Watch the big screen…</p>
        {:else if r?.kind === 'blocked'}
          <h1>{r.targetName}’s Shield held!</h1>
        {:else if r}
          {@const target = castleOf(r.targetId)}
          <h1 class="shout">{r.destroyed ? `${r.targetName}’s castle fell!` : `${r.teamName} hit ${r.targetName}`}</h1>
          <p>{r.weapon === 'stampede' ? 'Stampede! ' : ''}{bricksWord(r.bricks)} knocked out.{target && !r.destroyed ? ` ${target.name}: ${target.bricksLeft} left.` : ''}</p>
          {#if r.destroyed && lastStanding}<p><b>{lastStanding.id === me.teamId ? 'Your castle' : lastStanding.name}</b> is the last castle standing!</p>{/if}
        {/if}
        {#if open.answerText}<p>The answer: <b>{open.answerText}</b></p>{:else if open.correct !== null && open.correct >= 0}<p>The answer: {letter(open.correct)}. <Rich rich={open.rich?.choices[open.correct]} text={open.choices[open.correct]} /></p>{/if}
        </div>
        <div class="land">
          {#if mine}
            <CastleArt parts={mine.parts} bricksLeft={mine.bricksLeft} maxBricks={view.maxBricks} shield={mine.shield} rogue={mine.rogue} size={144} />
            {#if !mine.rogue}<BrickMeter left={mine.bricksLeft} max={view.maxBricks} height={18} />{:else}<p class="plaque">You’re Rogues now: right answers still knock out a brick.</p>{/if}
          {/if}
        </div>
      </div>
    {:else if phase === 'FINAL' || phase === 'ENDED'}
      <div class="moment scene" style="--vista: url({sheetUrl(`vista-${light}`)})">
        <Sprite name="orb" frame={0} scale={2} class="orb" />
        <Sprite name="cloud" frame={0} scale={2} class="cloud a" />
        <Sprite name="cloud" frame={1} scale={2} class="cloud b" />
        <div class="words">
          {#if standing}<p class="rank">#{standing.rank}</p>{/if}
          <h1>{mine ? (mine.rogue ? `${mine.name}: Rogues to the end` : `${mine.name}: ${mine.bricksLeft} bricks left`) : 'Game over'}</h1>
          <p>{phase === 'ENDED' ? 'Thanks for playing!' : 'The last castle stands!'}</p>
        </div>
        <div class="land">
          {#if mine}<CastleArt parts={mine.parts} bricksLeft={mine.bricksLeft} maxBricks={view.maxBricks} rogue={mine.rogue} size={144} />{/if}
        </div>
      </div>
    {/if}
  </section>
</div>

<style>
  .castles {
    flex: 1;
    display: flex;
    flex-direction: column;
    transition: background 0.4s;
  }
  .castles.good {
    background: var(--vert);
  }
  .castles.bad {
    background: var(--gules);
  }
  /* The landscape scenes (vista-*.png from art/castles): the sky colour above the sprite matches its top band. */
  .castles.scenic[data-light='day'] {
    --sky: #3f8dc8;
    background: var(--sky);
  }
  .castles.scenic[data-light='dusk'] {
    --sky: #9b2039;
    background: var(--sky);
  }
  .castles.scenic[data-light='night'] {
    --sky: #2a1f2b;
    background: var(--sky);
  }
  .moment.scene {
    /* full bleed: undo the screen's padding */
    margin: -0.75rem;
    padding: 0;
    gap: 0;
    display: flex;
    flex-direction: column;
    position: relative;
    overflow: hidden;
    align-content: normal;
    justify-items: normal;
  }
  .scene :global(.orb) {
    position: absolute;
    top: 0.75rem;
    right: 1rem;
  }
  /* two clouds drifting slowly across the open sky, a pixel step at a time */
  .scene :global(.cloud) {
    position: absolute;
    left: 0;
    animation: drift 90s steps(240) infinite linear;
  }
  /* Both clouds keep to a strip of sky above the words (which start 4.5rem down), never crossing the heading. */
  .scene :global(.cloud.a) {
    top: 0.5rem;
    animation-delay: -30s;
  }
  .scene :global(.cloud.b) {
    top: 2.4rem;
    animation-duration: 140s;
    animation-delay: -95s;
  }
  @keyframes drift {
    from {
      transform: translateX(-80px);
    }
    to {
      transform: translateX(min(100vw, 520px));
    }
  }
  @media (prefers-reduced-motion: reduce) {
    .scene :global(.cloud) {
      animation-play-state: paused;
    }
  }
  .words {
    flex: 1;
    display: grid;
    align-content: end;
    justify-items: center;
    gap: 0.6rem;
    padding: 4.5rem 1rem 0.5rem;
    text-shadow: 0 2px 0 rgb(30 22 38 / 0.45);
  }
  .moment.scene .words p {
    color: #fffaf3;
  }
  /* 300px = the vista's 150 art px at 2×; the castle's gate sits on the road at art y 96. */
  .land {
    flex: 0 0 auto;
    align-self: stretch;
    min-height: 300px;
    display: flex;
    flex-direction: column;
    align-items: center;
    gap: 0.25rem;
    padding-top: 56px;
    box-sizing: border-box;
    background: var(--vista) repeat-x center top / 640px 300px;
    image-rendering: pixelated;
  }
  /* The phone's castle rises out of the ground in whole art pixels while the big screen builds. */
  .rising {
    display: block;
    animation: rise 4.5s steps(36) both;
    clip-path: inset(0 0 -40px 0);
  }
  @keyframes rise {
    from {
      clip-path: inset(100% 0 -40px 0);
    }
    to {
      clip-path: inset(0 0 -40px 0);
    }
  }
  .plaque {
    margin: 0 1rem;
    padding: 0.4rem 0.8rem;
    border-radius: 8px;
    background: rgb(30 22 38 / 0.6);
  }
  .strip {
    display: flex;
    align-items: center;
    gap: 0.5rem;
    padding: 0.55rem 0.75rem;
    background: rgb(0 0 0 / 0.25);
    border-bottom: 4px solid var(--tone, transparent);
  }
  .me {
    font-weight: 800;
    max-width: 8rem;
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
  }
  .tag {
    font-size: 0.7rem;
    font-weight: 800;
    text-transform: uppercase;
    letter-spacing: 0.05em;
    padding: 0.15rem 0.45rem;
    border-radius: 6px;
    background: var(--tone, rgb(255 250 243 / 0.15));
  }
  .spacer {
    flex: 1;
  }
  .secs {
    font-family: var(--display);
    font-size: 1.5rem;
    min-width: 2rem;
    text-align: center;
  }
  .bricks {
    display: inline-flex;
    align-items: center;
    gap: 0.35rem;
    font-family: var(--display);
    font-size: 1.3rem;
    background: var(--paper);
    color: var(--ink);
    padding: 0 0.6rem;
    border-radius: 8px;
  }
  .screen {
    flex: 1;
    display: flex;
    flex-direction: column;
    padding: 0.75rem;
    gap: 0.75rem;
  }
  .block {
    display: grid;
    grid-template-columns: minmax(0, 1fr);
    width: 100%;
    justify-items: center;
    gap: 0.6rem;
    text-align: center;
  }
  .block h1,
  .moment h1 {
    font-family: var(--display);
    font-weight: 400;
    font-size: 2.3rem;
    line-height: 1.05;
  }
  .design {
    width: 100%;
    min-width: 0;
    box-sizing: border-box;
    background: linear-gradient(180deg, #fffaf3, #efe2cf);
    color: var(--ink);
    border-radius: 18px;
    padding: 1rem;
    border: 4px solid var(--tone, transparent);
  }
  .name {
    display: flex;
    gap: 0.4rem;
    width: 100%;
    max-width: 20rem;
  }
  .name input {
    flex: 1;
  }
  .name input {
    font: inherit;
    font-size: 1.1rem;
    padding: 0.4rem 0.6rem;
    border: 1px solid var(--line-strong);
    border-radius: 10px;
    min-width: 0;
  }
  .name button {
    font: inherit;
    font-weight: 800;
    padding: 0.4rem 0.8rem;
    border-radius: 10px;
    border: 0;
    background: var(--ink);
    color: var(--paper);
  }
  .design .note {
    color: var(--muted);
  }
  .teams {
    display: grid;
    gap: 0.5rem;
    width: 100%;
  }
  .team {
    display: grid;
    grid-template-columns: auto 1fr auto;
    align-items: center;
    gap: 0.6rem;
    padding: 0.5rem 0.8rem;
    border-radius: 12px;
    border: 3px solid transparent;
    background: linear-gradient(180deg, #fffaf3, #efe2cf);
    color: var(--ink);
    font: inherit;
    text-align: left;
  }
  .team.on {
    border-color: var(--tone);
  }
  .team strong {
    font-family: var(--display);
    font-weight: 400;
    font-size: 1.4rem;
  }
  .moment {
    flex: 1;
    display: grid;
    align-content: center;
    justify-items: center;
    gap: 0.6rem;
    text-align: center;
    padding: 1rem;
  }
  .moment p {
    font-size: 1.15rem;
    color: rgb(255 250 243 / 0.85);
  }
  .shout {
    font-size: 2.8rem !important;
  }
  .rank {
    font-family: var(--display);
    font-size: 4.5rem !important;
    line-height: 1;
    color: var(--paper) !important;
  }
  .call {
    font-family: var(--display);
    font-size: 1.8rem;
    text-align: center;
  }
  .prompt.typed {
    --picture-max: 22vh;
    max-height: 42vh;
    overflow-y: auto;
    font-size: 1.1rem;
  }
  .prompt.typed.small {
    --picture-max: 14vh;
    max-height: 26vh;
  }
  .options {
    display: grid;
    gap: 0.5rem;
  }
  .option {
    position: relative;
    display: flex;
    align-items: center;
    gap: 0.6rem;
    min-height: 3.6rem;
    padding: 0.6rem 0.9rem;
    border: 3px solid transparent;
    border-radius: 12px;
    background: var(--paper);
    color: var(--ink);
    font: inherit;
    text-align: left;
    cursor: pointer;
  }
  .option.picked {
    border-color: var(--or);
    background: #fff3c4;
  }
  .option .said {
    flex: 1;
    font-weight: 800;
    font-size: 1.2rem;
    overflow-wrap: anywhere;
  }
  .option .times {
    font-size: 0.9rem;
    color: var(--ink-soft);
    white-space: nowrap;
  }
  .option em {
    font-style: normal;
    font-weight: 800;
    background: var(--ink);
    color: var(--paper);
    border-radius: 999px;
    min-width: 1.8rem;
    text-align: center;
    padding: 0.1rem 0.5rem;
  }
  .prompt {
    --picture-max: 26vh;
    background: var(--paper);
    color: var(--ink);
    font-family: var(--serif);
    font-weight: 700;
    font-size: 1.2rem;
    text-align: center;
    padding: 0.8rem 1rem;
    border-radius: 12px;
  }
  .note {
    text-align: center;
    color: rgb(255 250 243 / 0.8);
  }
  .pad {
    flex: 1;
    display: grid;
    gap: 0.6rem;
    grid-auto-rows: 1fr;
  }
  .pad.four {
    grid-template-columns: 1fr 1fr;
  }
  .pad :global(.block) {
    min-height: 5rem;
  }
  .readonly {
    list-style: none;
    display: grid;
    gap: 0.4rem;
  }
  .readonly li {
    padding: 0.55rem 0.8rem;
    border-radius: 10px;
    background: rgb(255 250 243 / 0.1);
  }
  .readonly li.out {
    text-decoration: line-through;
    opacity: 0.5;
  }
  .targets {
    display: grid;
    gap: 0.5rem;
  }
  .target {
    position: relative;
    display: flex;
    align-items: center;
    gap: 0.8rem;
    padding: 0.5rem 0.9rem;
    border-radius: 14px;
    border: 3px solid transparent;
    background: linear-gradient(180deg, #fffaf3, #efe2cf);
    color: var(--ink);
    font: inherit;
    text-align: left;
  }
  .target span {
    display: grid;
  }
  .target strong {
    font-family: var(--display);
    font-weight: 400;
    font-size: 1.4rem;
  }
  .target small {
    color: var(--muted);
  }
  .target.picked {
    border-color: var(--tone, var(--amber-border));
    box-shadow: 0 0 0 3px rgb(240 210 124 / 0.6);
  }
  .target.shield {
    color: var(--accent-dark);
  }
  .charge {
    display: flex;
    align-items: center;
    gap: 0.5rem;
    padding: 0.6rem 0.9rem;
    border-radius: 12px;
    background: var(--amber-strong);
    color: var(--ink);
    font-weight: 800;
  }
  .charge input {
    width: 1.3rem;
    height: 1.3rem;
  }
  .target em {
    margin-left: auto;
    font-style: normal;
    font-family: var(--display);
    font-size: 1.5rem;
  }
</style>
