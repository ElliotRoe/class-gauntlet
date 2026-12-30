<script lang="ts">
  import Rich from '#lib/rich/Rich.svelte';
  import { page } from '$app/state';
  import AnswerBlock from '#lib/components/AnswerBlock.svelte';
  import Avatar from '#lib/components/Avatar.svelte';
  import Gauntlet from '#lib/components/Gauntlet.svelte';
  import LifelineIcon from '#lib/components/LifelineIcon.svelte';
  import CastlesPhone from '#lib/components/CastlesPhone.svelte';
  import ClassicPhone from '#lib/components/ClassicPhone.svelte';
  import PerilPhone from '#lib/components/PerilPhone.svelte';
  import Shape from '#lib/components/Shape.svelte';
  import TypedAnswer from '#lib/components/TypedAnswer.svelte';
  import PhoneCountdown from '#lib/components/PhoneCountdown.svelte';
  import Sprite from '#lib/art/Sprite.svelte';
  import { Dices } from '@lucide/svelte';
  import { NICKNAME_MAX } from '#lib/game/engine.ts';
  import { studentName } from '#lib/game/peril/names.ts';
  import type { Help } from '#lib/game/types.ts';
  import { cleanRoomCode, spacedCode } from '#lib/protocol.ts';
  import { CANT_REACH_GAME, online, student } from '#lib/student.svelte.ts';
  import { endHeadline, helpBlurb, helpName } from '#lib/words.ts';

  const pinFromLink = cleanRoomCode(page.url.searchParams.get('code') ?? '');
  let code = $state(pinFromLink);
  let step = $state<'pin' | 'name'>(pinFromLink.length === 6 ? 'name' : 'pin');
  let nickname = $state('');
  let powerOpen = $state(false);
  let polling = $state(false);
  let confirmLeave = $state(false);

  // Coming back to a game this device was already in: go straight back in.
  let autoTried = false;
  $effect.pre(() => {
    if (!autoTried && code.length === 6 && student.status === 'idle') {
      autoTried = true;
      const seat = student.savedSeat(code);
      if (seat) void student.join(code, seat.nickname);
    }
  });

  function submitPin(event: SubmitEvent) {
    event.preventDefault();
    if (cleanRoomCode(code).length === 6) step = 'name';
  }

  function submitName(event: SubmitEvent) {
    event.preventDefault();
    if (!nickname.trim()) return;
    history.replaceState(history.state, '', `/join?code=${code}`);
    void student.join(code, nickname);
  }

  const view = $derived(student.view);
  const me = $derived(view?.self);
  const q = $derived(view?.question ?? null);
  const phase = $derived(view?.phase);
  const iAmOne = $derived(me?.role === 'one');
  const one = $derived(view?.game?.one.nickname ?? 'The champion');
  const letter = (i: number | null | undefined) => (i == null ? '' : String.fromCharCode(65 + i));
  /** The right answer in words, once revealed: what was typed for, or the right choice's letter and words. */
  const rightWords = $derived.by(() => {
    const reveal = q?.reveal;
    if (!reveal) return '';
    if (reveal.answerText) return reveal.answerText;
    const choice = q?.choices?.[reveal.correct];
    return choice ? `${letter(reveal.correct)}: ${choice}` : letter(reveal.correct);
  });
  const tincture = (i: number | null | undefined) => ['var(--gules)', 'var(--azure)', 'var(--or)', 'var(--vert)'][i ?? 0];

  // An answer can change until the answers lock.
  const answering = $derived(phase === 'PHASE_A' && !view?.paused && !!me?.eligible && !iAmOne && q?.countdownMs === null);
  /** What a classmate (or the Champion) gave, in words: the letter, or what they typed. */
  const said = (choice: number | null | undefined, text: string | null | undefined) => (text ? `“${text}”` : letter(choice));
  const oneAnswering = $derived(phase === 'PHASE_B' && !view?.paused && iAmOne && q?.oneAnswer === null);
  const helps = $derived(view?.game?.helpsAvailable);
  const canPower = $derived(oneAnswering && !q?.helpUsed && !!helps && (helps.poll || helps.ask || helps.trust));
  let seconds = $state<number | null>(null);
  $effect(() => {
    const timer = setInterval(() => {
      seconds = student.deadline === null ? null : Math.max(0, Math.ceil((student.deadline - Date.now()) / 1000));
    }, 250);
    return () => clearInterval(timer);
  });

  function useHelp(help: Help, choice?: number) {
    student.help(help, choice);
    powerOpen = false;
    polling = false;
  }

  // The full-screen colour behind the current moment.
  const mood = $derived.by(() => {
    if (!view || !me) return 'night';
    if (phase === 'REVEAL' && q?.reveal) {
      if (iAmOne) return q.reveal.oneCorrect ? 'good' : 'bad';
      if (me.myRight === null) return 'night';
      return me.myRight ? 'good' : 'bad';
    }
    // A tapped choice tints the phone its colour; a typed answer (choice −1) has none.
    if ((phase === 'PHASE_A' || phase === 'PHASE_A_LOCKED') && (me.myAnswer ?? -1) >= 0 && !iAmOne) return 'chosen';
    if (phase === 'ONE_LOCKED' && iAmOne && (q?.oneAnswer ?? -1) >= 0) return 'chosen';
    return 'night';
  });
</script>

<svelte:head><title>{view || student.perilView || student.classicView || student.castlesView ? `${student.nickname} · Class Gauntlet` : 'Join a game · Class Gauntlet'}</title></svelte:head>

<main class="phone {mood}" style="--chosen: {tincture(iAmOne ? q?.oneAnswer : me?.myAnswer)}">
  {#if ((!view || !me) && !student.perilView?.me && !student.classicView?.me && !student.castlesView?.me) || student.status === 'idle' || student.status === 'denied' || student.status === 'connecting' || student.status === 'removed'}
    <section class="join">
      <div class="art"><Gauntlet size={120} /></div>
      <h1>Class Gauntlet</h1>
      {#if student.status === 'removed'}
        <p class="sub">Your teacher removed you from that game.</p>
      {/if}
      {#if step === 'pin'}
        <form onsubmit={submitPin}>
          <input
            class="big-input pin"
            bind:value={code}
            oninput={() => (code = cleanRoomCode(code))}
            inputmode="numeric"
            autocomplete="off"
            placeholder="Game PIN"
            aria-label="Game PIN"
          />
          <button class="go" disabled={code.length !== 6}>Enter</button>
        </form>
      {:else}
        <form onsubmit={submitName}>
          <button type="button" class="pin-chip" onclick={() => { step = 'pin'; student.leaveQuietly(); }}>PIN {spacedCode(code)} ✎</button>
          <div class="name-row">
            <input
              class="big-input"
              bind:value={nickname}
              maxlength={NICKNAME_MAX}
              autocomplete="nickname"
              placeholder="Your name"
              aria-label="Your name"
            />
            <button type="button" class="dice" title="Pick a random name" aria-label="Pick a random name" onclick={() => (nickname = studentName([nickname]))}
              ><Dices size={28} aria-hidden="true" /></button
            >
          </div>
          <button class="go" disabled={!nickname.trim() || student.status === 'connecting'}>
            {student.status === 'connecting' ? 'Joining…' : 'Join'}
          </button>
        </form>
      {/if}
      {#if student.status === 'connecting'}
        <p class="sub" role="status">
          Finding the game…{#if student.slow && student.problem !== CANT_REACH_GAME}<br />Still trying. {online()
              ? CANT_REACH_GAME
              : 'This device isn’t connected to the internet.'}{/if}
        </p>
      {/if}
      {#if student.problem}<p class="problem" role="alert">{student.problem}</p>{/if}
      {#if student.status === 'reconnecting' && student.slow}
        <button class="link" onclick={() => student.leaveQuietly()}>Join a different game</button>
      {/if}
      <p class="fine"><a href="/about">About</a> · <a href="/privacy">Privacy</a></p>
    </section>
  {:else if student.classicView?.me}
    {#if student.status === 'reconnecting'}<p class="banner">Reconnecting… your answers are safe.</p>{/if}
    <ClassicPhone view={student.classicView} {seconds} />
    {#if student.classicView.phase === 'LOBBY' || student.classicView.phase === 'ENDED'}
      <footer class="leave">
        {#if confirmLeave}
          <button class="link" onclick={() => student.leave()}>Yes, leave</button>
          <button class="link" onclick={() => (confirmLeave = false)}>Stay</button>
        {:else}
          <button class="link" onclick={() => (confirmLeave = true)}>Leave game</button>
        {/if}
      </footer>
    {/if}
  {:else if student.castlesView?.me}
    {#if student.status === 'reconnecting'}<p class="banner">Reconnecting… your team is safe.</p>{/if}
    <CastlesPhone view={student.castlesView} {seconds} />
    {#if student.castlesView.phase === 'LOBBY' || student.castlesView.phase === 'ENDED'}
      <footer class="leave">
        {#if confirmLeave}
          <button class="link" onclick={() => student.leave()}>Yes, leave</button>
          <button class="link" onclick={() => (confirmLeave = false)}>Stay</button>
        {:else}
          <button class="link" onclick={() => (confirmLeave = true)}>Leave game</button>
        {/if}
      </footer>
    {/if}
  {:else if student.perilView?.me}
    {#if student.status === 'reconnecting'}<p class="banner">Reconnecting… your points are safe.</p>{/if}
    <PerilPhone view={student.perilView} {seconds} />
    {#if student.perilView.phase === 'LOBBY' || student.perilView.phase === 'ENDED'}
      <footer class="leave">
        {#if confirmLeave}
          <button class="link" onclick={() => student.leave()}>Yes, leave</button>
          <button class="link" onclick={() => (confirmLeave = false)}>Stay</button>
        {:else}
          <button class="link" onclick={() => (confirmLeave = true)}>Leave game</button>
        {/if}
      </footer>
    {/if}
  {:else if view && me}
    <header class="strip">
      <Avatar name={me.nickname} size={30} />
      <span class="me">{me.nickname}</span>
      {#if me.role === 'crowd'}<span class="tag">Comeback Crew</span>{/if}
      {#if iAmOne && !view.game?.searching}<span class="tag gold">Champion</span>{/if}
      <span class="spacer"></span>
      {#if phase === 'PHASE_A' && seconds !== null && !iAmOne}<span class="secs">{seconds}</span>{/if}
      <span class="pts">{me.points}</span>
      {#if canPower}
        <button class="power" onclick={() => (powerOpen = true)} aria-label="Lifelines"><Sprite name="bolt" scale={2} /></button>
      {/if}
    </header>
    {#if student.status === 'reconnecting'}<p class="banner">Reconnecting… your points are safe.</p>{/if}

    <section class="screen">
      {#if phase === 'LOBBY'}
        <div class="moment">
          <Avatar name={me.nickname} size={96} />
          <h1>You’re in!</h1>
          <p>See your name on the screen?</p>
        </div>
      {:else if phase === 'BETWEEN'}
        <div class="moment">
          {#if view.game?.searching}
            <Gauntlet size={130} />
            <h1>The spotlight is searching…</h1>
            <p>Watch the big screen to see who takes up the gauntlet.</p>
          {:else if iAmOne}
            <Gauntlet size={130} />
            <h1>The spotlight is on you!</h1>
            <p>The class answers first. Then it’s your turn, with lifelines behind <Sprite name="bolt" scale={2} class="inline-sprite" />.</p>
          {:else}
            <Avatar name={one} size={84} />
            <h1>{one} takes up the gauntlet</h1>
            <p>{me.role === 'crowd' ? 'You’re on the Comeback Crew.' : `You’re up against ${one}. Answer right to stay standing.`}</p>
          {/if}
        </div>
      {:else if phase === 'PHASE_A' || phase === 'PHASE_A_LOCKED'}
        {#if iAmOne}
          <div class="moment">
            <h1>Eyes on the big screen</h1>
            <p>Your classmates are answering. Your question is next!</p>
            <p class="count">{q?.answered} / {q?.eligible}</p>
          </div>
        {:else if phase === 'PHASE_A' && q?.countdownMs !== null && me.eligible}
          <PhoneCountdown />
        {:else if answering && q?.kind}
          <div class="prompt typed"><Rich rich={q.rich?.prompt} text={q.prompt ?? ''} /></div>
          {#key q.attemptId}
            <TypedAnswer kind={q.kind} sent={me.myText} onsend={(text) => student.answerTyped(text)} />
          {/key}
        {:else if answering && q?.choices}
          <div class="prompt"><Rich rich={q.rich?.prompt} text={q.prompt ?? ''} /></div>
          <div class="pad" class:four={q.choices.length === 4}>
            {#each q.choices as text, i (i)}
              <AnswerBlock
                index={i}
                {text}
                rich={q.rich?.choices[i]}
                big
                state={me.myAnswer === null ? 'idle' : me.myAnswer === i ? 'chosen' : 'faded'}
                onclick={() => student.answer(i)}
              />
            {/each}
          </div>
          {#if me.myAnswer !== null}<p class="changeable">Locked in. Tap another to change it until time’s up.</p>{/if}
        {:else if me.myAnswer !== null}
          <div class="moment">
            {#if me.myText}<p class="typed-stamp">{me.myText}</p>{:else}<div class="stamp"><Shape index={me.myAnswer} size={72} /></div>{/if}
            <h1>Locked in!</h1>
            <p>{q?.answered} of {q?.eligible} answered</p>
          </div>
        {:else if phase === 'PHASE_A_LOCKED'}
          <div class="moment"><h1>Time’s up!</h1><p>No answer this round. You’ll get the next one.</p></div>
        {:else}
          <div class="moment"><h1>Hang tight</h1><p>You’ll jump in on the next question.</p></div>
        {/if}
      {:else if phase === 'ONE_LOCKED' && q?.checking}
        <div class="moment">
          <h1>Checking answers…</h1>
          <p>Your teacher is looking over what was typed.</p>
        </div>
      {:else if phase === 'PHASE_B' || phase === 'ONE_LOCKED'}
        {#if oneAnswering && q?.kind}
          <div class="prompt typed"><Rich rich={q.rich?.prompt} text={q.prompt ?? ''} /></div>
          {#if q.helpResult}
            <p class="help-note">
              {#if q.helpResult.type === 'poll'}
                <b>Poll:</b> {q.helpResult.count} of {q.helpResult.total} typed “{q.helpResult.text}”.
              {:else if q.helpResult.type === 'ask'}
                <b>Ask Two:</b> listen to {q.helpResult.speakers.map((s) => s.nickname).join(' and ')}.
              {/if}
            </p>
          {/if}
          {#key q.attemptId}
            <TypedAnswer kind={q.kind} onsend={(text) => student.oneAnswerTyped(text)} hint="Your answer is final once you send it." />
          {/key}
        {:else if oneAnswering && q?.choices}
          <div class="prompt"><Rich rich={q.rich?.prompt} text={q.prompt ?? ''} /></div>
          {#if q.helpResult}
            <p class="help-note">
              {#if q.helpResult.type === 'poll'}
                <b>Poll:</b> {q.helpResult.count} of {q.helpResult.total} chose {letter(q.helpResult.choice)}.
              {:else if q.helpResult.type === 'ask'}
                <b>Ask Two:</b> listen to {q.helpResult.speakers.map((s) => s.nickname).join(' and ')}.
              {/if}
            </p>
          {/if}
          <div class="pad" class:four={q.choices.length === 4}>
            {#each q.choices as text, i (i)}
              <AnswerBlock index={i} {text} rich={q.rich?.choices[i]} big onclick={() => student.oneAnswer(i)} />
            {/each}
          </div>
        {:else if iAmOne}
          <div class="moment">
            {#if q?.oneText}<p class="typed-stamp">{q.oneText}</p>{:else}<div class="stamp"><Shape index={q?.oneAnswer ?? 0} size={72} /></div>{/if}
            <h1>Final answer{q?.oneText ? '' : `: ${letter(q?.oneAnswer)}`}</h1>
            <p>Look at the big screen…</p>
          </div>
        {:else}
          <div class="moment">
            {#if me.isSpeaker}
              <h1 class="shout">Speak up!</h1>
              <p>Tell {one} out loud why you chose <b>{said(me.myAnswer, me.myText)}</b>.</p>
            {:else}
              <Avatar name={one} size={84} />
              <h1>{phase === 'ONE_LOCKED' ? `${one} has answered…` : `${one} is thinking…`}</h1>
              <p>{me.myAnswer !== null ? `You said ${said(me.myAnswer, me.myText)}.` : 'Watch the big screen.'}</p>
            {/if}
          </div>
        {/if}
      {:else if phase === 'REVEAL' && q?.reveal}
        <div class="moment">
          {#if iAmOne}
            <h1 class="shout">{q.reveal.oneCorrect ? 'You’re right!' : 'Not this time'}</h1>
            <p>{q.reveal.oneCorrect ? `+${me.delta} points, and the Prize Pot grows.` : 'You lost a chance.'}</p>
            {#if !q.reveal.oneCorrect || view.game?.result}<p>The answer was {rightWords}.</p>{/if}
          {:else if me.myAnswer === null}
            <h1>No answer</h1>
            <p>The answer was {rightWords}.</p>
          {:else if me.myRight}
            <h1 class="shout">Correct!</h1>
            <p class="plus">+{me.delta}</p>
            {#if me.streak > 1}<p>{me.streak} in a row</p>{/if}
            {#if view.game?.result}<p>The answer was {rightWords}.</p>{/if}
          {:else}
            <h1 class="shout">Not quite</h1>
            <p>The answer was {rightWords}.</p>
          {/if}
          {#if me.demoted}<p class="crew-note">You fall to the Comeback Crew.</p>{/if}
          {#if q.reveal.rescueEarned && !view.game?.result}
            <p class="reward"><Sprite name="burst" scale={2} class="inline-sprite" /> <b>Boom! The class has earned a reward:</b> {view.game?.crowdCount ? 'a vote to bring someone back.' : 'a Rescue, saved for later.'}</p>
          {/if}
          {#if view.game?.result}
            <p class="over">{endHeadline(view.game.result.reason, one, view.game.result.bankedByOne)}</p>
            {#if me.payout > 0}<p class="plus">+{me.payout} in the finish!</p>{/if}
          {/if}
        </div>
      {:else if phase === 'RESCUE' && view.rescue}
        {@const rescue = view.rescue}
        <div class="moment">
          {#if rescue.settled}
            {#if rescue.rescued?.id === me.id}
              <h1 class="shout">You’re back!</h1>
              <p>The class voted you out of the Comeback Crew.</p>
            {:else if rescue.rescued}
              <h1>{rescue.rescued.nickname} is back in the class</h1>
            {:else}
              <h1>Nobody came back</h1>
            {/if}
          {:else if me.role === 'mob'}
            <h1>Rescue!</h1>
            <p>Vote one of the Comeback Crew back into the class.</p>
            <div class="rescue-picks">
              {#each rescue.candidates as c (c.id)}
                <button class:picked={me.rescueVote === c.id} aria-pressed={me.rescueVote === c.id} onclick={() => student.rescueVote(c.id)}>
                  {c.nickname}
                </button>
              {/each}
            </div>
          {:else if me.role === 'crowd'}
            <h1>The class is voting…</h1>
            <p>They’re bringing one of the Comeback Crew back. Fingers crossed!</p>
          {:else}
            <h1>The class earned a Rescue</h1>
            <p>They’re voting someone back from the Comeback Crew.</p>
          {/if}
        </div>
      {:else if phase === 'LEADERBOARD' || phase === 'ENDED'}
        <div class="moment">
          <p class="rank">#{me.rank}</p>
          <h1>{me.points} points</h1>
          {#if phase === 'LEADERBOARD' && view.pendingNextOne?.id === me.id}
            <p class="crew-note">You’re the next champion!</p>
          {:else}
            <p>{phase === 'ENDED' ? 'Thanks for playing!' : 'Next round coming up.'}</p>
          {/if}
        </div>
      {/if}
    </section>

    {#if phase === 'LOBBY' || phase === 'ENDED'}
      <footer class="leave">
        {#if confirmLeave}
          <button class="link" onclick={() => student.leave()}>Yes, leave</button>
          <button class="link" onclick={() => (confirmLeave = false)}>Stay</button>
        {:else}
          <button class="link" onclick={() => (confirmLeave = true)}>Leave game</button>
        {/if}
      </footer>
    {/if}

    {#if view.paused}
      <div class="veil" role="status"><h1>Paused</h1><p>{view.pauseReason === 'one_disconnected' ? `Waiting for ${one}…` : 'Hold on a moment.'}</p></div>
    {/if}
  {/if}

  {#if powerOpen && helps && q?.choices}
    <div class="sheet-back" onclick={() => (powerOpen = false)} role="presentation"></div>
    <div class="sheet" role="dialog" aria-label="Lifelines">
      <h2>Lifelines <small>one per question</small></h2>
      {#if polling}
        <p>Which answer should the class tell you about?</p>
        <div class="poll-pick">
          {#each q.choices as _, i (i)}
            <button style="background: {tincture(i)}" onclick={() => useHelp('poll', i)} aria-label="Poll answer {letter(i)}"><Shape index={i} size={32} /></button>
          {/each}
        </div>
        <button class="link" onclick={() => (polling = false)}>Back</button>
      {:else}
        {#each ['poll', 'ask', 'trust'] as const as h (h)}
          <button class="life" disabled={!helps[h]} onclick={() => (h === 'poll' && !q.kind ? (polling = true) : useHelp(h))}>
            <span class="ico"><LifelineIcon help={h} /></span>
            <span><strong>{helpName[h]}</strong><small>{helps[h] ? helpBlurb[h] : 'Already used this round'}</small></span>
          </button>
        {/each}
      {/if}
    </div>
  {/if}

  {#if student.notice}<p class="toast" role="status">{student.notice}</p>{/if}
</main>

<style>
  .phone {
    min-height: 100dvh;
    display: flex;
    flex-direction: column;
    color: var(--paper);
    background:
      radial-gradient(ellipse 90% 40% at 50% -5%, rgb(240 170 90 / 0.22), transparent 70%),
      var(--night);
    transition: background 0.4s;
  }
  .phone.chosen {
    background: var(--chosen);
  }
  .phone.good {
    background: var(--vert);
  }
  .phone.bad {
    background: var(--gules);
  }

  /* Joining */
  .join {
    flex: 1;
    display: grid;
    align-content: center;
    justify-items: center;
    gap: 1rem;
    padding: 2rem 1.25rem;
    text-align: center;
  }
  .join h1 {
    font-family: var(--display);
    font-weight: 400;
    font-size: 3rem;
    line-height: 1;
  }
  .join form {
    width: min(22rem, 100%);
    display: grid;
    gap: 0.7rem;
  }
  .big-input {
    width: 100%;
    padding: 0.9rem;
    border: none;
    border-radius: 10px;
    background: var(--paper);
    color: var(--ink);
    font: inherit;
    font-weight: 800;
    font-size: 1.4rem;
    text-align: center;
  }
  .name-row {
    display: flex;
    gap: 0.5rem;
  }
  .name-row .big-input {
    flex: 1;
    min-width: 0;
  }
  .dice {
    flex: none;
    width: 3.6rem;
    border: none;
    border-radius: 10px;
    background: rgb(255 250 243 / 0.12);
    color: inherit;
    display: grid;
    place-items: center;
    cursor: pointer;
  }
  .dice:active {
    transform: translateY(2px);
  }
  .big-input.pin {
    font-family: var(--display);
    font-weight: 400;
    font-size: 2.2rem;
    letter-spacing: 0.15em;
  }
  .big-input::placeholder {
    color: #a8998a;
    letter-spacing: normal;
  }
  .go {
    padding: 0.9rem;
    border: none;
    border-radius: 10px;
    background: var(--accent);
    color: var(--paper);
    font: inherit;
    font-weight: 800;
    font-size: 1.3rem;
    box-shadow: inset 0 -5px 0 rgb(0 0 0 / 0.2);
  }
  .go:disabled {
    opacity: 0.5;
  }
  .pin-chip {
    justify-self: center;
    background: rgb(255 250 243 / 0.12);
    color: var(--paper);
    border: none;
    border-radius: 999px;
    padding: 0.3rem 0.9rem;
    font: inherit;
    font-weight: 700;
  }
  .sub {
    color: rgb(255 250 243 / 0.75);
  }
  .fine {
    margin-top: 1rem;
    font-size: 0.82rem;
    color: rgb(255 250 243 / 0.5);
  }
  .fine a {
    color: inherit;
  }
  .problem {
    background: var(--paper);
    color: var(--bad);
    font-weight: 700;
    padding: 0.6rem 0.9rem;
    border-radius: 10px;
    max-width: 22rem;
  }
  .link {
    background: none;
    border: none;
    color: rgb(255 250 243 / 0.75);
    text-decoration: underline;
    font: inherit;
    padding: 0.5rem;
  }

  /* In the game */
  .strip {
    display: flex;
    align-items: center;
    gap: 0.5rem;
    padding: 0.55rem 0.75rem;
    background: rgb(0 0 0 / 0.25);
  }
  .me {
    font-weight: 800;
    max-width: 9rem;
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
    background: rgb(255 250 243 / 0.15);
  }
  .tag.gold {
    background: var(--amber-strong);
    color: var(--night);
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
  .pts {
    font-family: var(--display);
    font-size: 1.5rem;
    background: var(--paper);
    color: var(--ink);
    padding: 0 0.6rem;
    border-radius: 8px;
  }
  .power {
    width: 2.6rem;
    height: 2.6rem;
    border-radius: 50%;
    border: none;
    background: var(--amber-strong);
    display: grid;
    place-items: center;
    box-shadow: 0 0 0 0 rgb(240 210 124 / 0.6);
    animation: glow 1.6s infinite;
  }
  @keyframes glow {
    70% {
      box-shadow: 0 0 0 12px rgb(240 210 124 / 0);
    }
  }
  .banner {
    background: var(--amber);
    color: #6b4a00;
    font-weight: 700;
    text-align: center;
    padding: 0.4rem;
  }
  .screen {
    flex: 1;
    display: flex;
    flex-direction: column;
    padding: 0.75rem;
    gap: 0.75rem;
  }
  .moment {
    flex: 1;
    display: grid;
    align-content: center;
    justify-items: center;
    gap: 0.6rem;
    text-align: center;
    padding: 1rem;
    animation: pop 0.35s both;
  }
  .moment h1 {
    font-family: var(--display);
    font-weight: 400;
    font-size: 2.6rem;
    line-height: 1.05;
  }
  .moment p {
    font-size: 1.15rem;
    color: rgb(255 250 243 / 0.85);
  }
  .shout {
    font-size: 3.4rem !important;
  }
  .plus {
    font-family: var(--display);
    font-size: 2.6rem !important;
    color: var(--paper) !important;
    background: rgb(0 0 0 / 0.2);
    padding: 0 1rem;
    border-radius: 10px;
  }
  .count,
  .rank {
    font-family: var(--display);
    font-size: 3rem !important;
    color: var(--paper) !important;
  }
  .rank {
    font-size: 4.5rem !important;
    line-height: 1;
  }
  .crew-note,
  .over {
    background: rgb(0 0 0 / 0.22);
    padding: 0.6rem 0.9rem;
    border-radius: 10px;
    font-weight: 700;
  }
  :global(.inline-sprite) {
    display: inline-block !important;
    vertical-align: -0.3em;
  }
  .reward {
    padding: 0.6rem 0.9rem;
    border-radius: 10px;
    border: 2px solid #f0d27c;
    background: rgb(240 210 124 / 0.2);
  }
  .rescue-picks {
    display: grid;
    gap: 0.5rem;
    width: min(22rem, 100%);
    margin-top: 0.4rem;
  }
  .rescue-picks button {
    padding: 0.85rem 1rem;
    border: 2px solid rgb(255 250 243 / 0.4);
    border-radius: 12px;
    background: rgb(0 0 0 / 0.18);
    color: var(--paper);
    font: inherit;
    font-size: 1.2rem;
    font-weight: 700;
    cursor: pointer;
  }
  .rescue-picks button.picked {
    border-color: #f0d27c;
    background: rgb(240 210 124 / 0.3);
  }
  .stamp {
    display: grid;
    place-items: center;
    width: 7rem;
    height: 7rem;
    border-radius: 50%;
    background: rgb(0 0 0 / 0.18);
  }
  .prompt {
    --picture-max: 30vh;
    background: var(--paper);
    color: var(--ink);
    font-family: var(--serif);
    font-weight: 700;
    font-size: 1.2rem;
    text-align: center;
    padding: 0.8rem 1rem;
    border-radius: 12px;
  }
  .prompt.typed {
    --picture-max: 22vh;
    max-height: 42vh;
    overflow-y: auto;
    font-size: 1.1rem;
  }
  .changeable {
    margin: 0;
    text-align: center;
    font-size: 0.95rem;
    color: rgb(255 250 243 / 0.9);
  }
  .typed-stamp {
    max-width: 100%;
    overflow-wrap: anywhere;
    font-family: var(--display);
    font-size: 2.2rem !important;
    line-height: 1.1;
    color: var(--paper) !important;
    background: rgb(0 0 0 / 0.18);
    padding: 0.4rem 1rem;
    border-radius: 12px;
  }
  .help-note {
    background: var(--amber);
    color: #4a3300;
    padding: 0.5rem 0.8rem;
    border-radius: 10px;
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
    min-height: 5.5rem;
    flex-direction: column;
    /* Stacked in a column: wrapping would set the shape and a long answer side by side. */
    flex-wrap: nowrap;
    justify-content: center;
    text-align: center;
    gap: 0.5rem;
  }
  .pad :global(.block .mark svg) {
    width: 3.2rem;
    height: 3.2rem;
  }
  .pad :global(.block .mark) {
    flex: none;
  }
  .pad :global(.block .text) {
    flex: none;
    align-self: stretch;
    text-align: center;
    font-size: 1.5rem;
  }
  .leave {
    display: flex;
    justify-content: center;
    padding-bottom: 1rem;
  }
  .veil {
    position: fixed;
    inset: 0;
    display: grid;
    place-content: center;
    text-align: center;
    background: rgb(20 14 10 / 0.85);
  }
  .veil h1 {
    font-family: var(--display);
    font-weight: 400;
    font-size: 3rem;
  }

  /* Lifelines sheet */
  .sheet-back {
    position: fixed;
    inset: 0;
    background: rgb(0 0 0 / 0.5);
  }
  .sheet {
    position: fixed;
    left: 0;
    right: 0;
    bottom: 0;
    display: grid;
    gap: 0.6rem;
    padding: 1.25rem 1rem calc(1.25rem + env(safe-area-inset-bottom));
    background: var(--paper);
    color: var(--ink);
    border-radius: 18px 18px 0 0;
    animation: rise 0.25s both;
  }
  .sheet h2 {
    font-family: var(--display);
    font-weight: 400;
    font-size: 2rem;
  }
  .sheet h2 small {
    font-family: var(--sans);
    font-size: 0.85rem;
    color: var(--muted);
  }
  .life {
    display: flex;
    align-items: center;
    gap: 0.8rem;
    text-align: left;
    padding: 0.8rem;
    border-radius: 12px;
    border: 1px solid var(--line-strong);
    background: #fff;
    font: inherit;
    color: inherit;
  }
  .life:disabled {
    opacity: 0.45;
  }
  .life span:last-child {
    display: grid;
  }
  .life small {
    color: var(--muted);
  }
  .ico {
    display: grid;
    place-items: center;
    width: 2.6rem;
    height: 2.6rem;
    border-radius: 50%;
    background: var(--amber-strong);
    color: var(--night);
    flex: none;
  }
  .poll-pick {
    display: grid;
    grid-auto-flow: column;
    gap: 0.5rem;
  }
  .poll-pick button {
    display: grid;
    place-items: center;
    height: 4rem;
    border: none;
    border-radius: 10px;
  }
  .sheet .link {
    color: var(--muted);
  }
  .toast {
    position: fixed;
    left: 50%;
    bottom: 1rem;
    transform: translateX(-50%);
    background: var(--paper);
    color: var(--ink);
    font-weight: 700;
    padding: 0.6rem 1rem;
    border-radius: 10px;
    box-shadow: var(--shadow-dialog);
    max-width: calc(100% - 2rem);
  }
</style>
