<script lang="ts">
  // Dev only: the music desk (/dev/music). Play every loop and sting, run a
  // fake question timer that ramps the question loop up as it runs out, and
  // run the offline timing checks. The score is src/lib/music/score.ts.
  import { onDestroy, onMount } from 'svelte';
  import { Play, Square, Volume2, VolumeX } from '@lucide/svelte';
  import * as sound from '../castles/sound';
  import { music, type Position } from '../music/player';
  import { levelFor } from '../music/schedule';
  import { castleStings, loops, stings } from '../music/score';
  import { checkLevels, checkSeam, checkSwitches, type LevelResult, type SeamResult, type SwitchResult } from '../music/verify';

  let playing = $state<string | null>(null);
  let position = $state<Position | null>(null);
  let volume = $state(music.volume);
  let muted = $state(music.muted);
  let log = $state<string[]>([]);

  // The fake question timer.
  let length = $state(30);
  let left = $state(30);
  let running = $state(false);
  let lastTick = 0;
  const level = $derived(levelFor(left));
  const questionLevels = loops.find((l) => l.id === 'question')!.levels!;

  function note(line: string) {
    log = [`${new Date().toLocaleTimeString()} ${line}`, ...log].slice(0, 12);
  }

  function toggle(id: string) {
    if (playing === id) {
      music.stop();
      note(`stopped ${id}`);
    } else {
      music.play(id, id === 'question' ? levelFor(left) : 0);
      note(`playing ${id}`);
    }
    playing = music.playing;
  }

  function sting(id: string) {
    music.sting(id);
    note(`sting: ${id}`);
  }

  // The Castles building intro: the bed, builders grunting now and then, the horn, then the first question.
  let intro: { stop: () => void; timers: number[] } | null = null;
  function stopIntro() {
    intro?.timers.forEach((t) => clearTimeout(t));
    intro?.stop();
    intro = null;
  }
  function wholeIntro(seconds = 5) {
    stopIntro();
    music.unlock();
    if (!music.playing) music.play('lobby');
    const stop = sound.buildIntro(seconds);
    const timers: number[] = [];
    // Builders grunt at random, a little more often as the work speeds up.
    for (let at = 400; at < seconds * 1000 - 300; at += 350 + Math.random() * 600) timers.push(window.setTimeout(() => sound.workerGrunt(), at));
    timers.push(
      window.setTimeout(() => {
        // The game opens the first question as the horn sounds: its loop starts held and comes in as the horn ends.
        music.play('question', 0);
        playing = music.playing;
        note(`horn (${sound.horn()} ms) → The Trial`);
        intro = null;
      }, seconds * 1000),
    );
    intro = { stop, timers };
    note(`building intro (${seconds} s), music held`);
  }
  function bedOnly() {
    stopIntro();
    music.unlock();
    intro = { stop: sound.buildIntro(5), timers: [window.setTimeout(() => (music.release(0), (intro = null)), 5000)] };
    note('construction bed (5 s), music held');
  }

  /** Sets the question loop's intensity for the time left, if it's playing. */
  function follow() {
    if (music.playing !== 'question') return;
    const beat = music.setLevel(levelFor(left));
    if (beat !== null) note(`→ ${questionLevels[levelFor(left)]} from beat ${beat} (bar ${Math.floor((beat % 32) / 4) + 1}, beat ${(beat % 4) + 1})`);
  }

  function startTimer() {
    if (left <= 0) left = length;
    if (music.playing !== 'question') {
      music.sting('open');
      music.play('question', levelFor(left));
      playing = music.playing;
      note('question opens');
    }
    running = true;
    lastTick = performance.now();
  }

  function resetTimer() {
    running = false;
    left = length;
    follow();
  }

  function addTime(seconds: number) {
    left = Math.min(120, left + seconds);
    follow();
  }

  let frame = 0;
  function animate(now: number) {
    if (running) {
      left = Math.max(0, left - (now - lastTick) / 1000);
      lastTick = now;
      follow();
      if (left <= 0) {
        running = false;
        music.stop(0.15);
        music.sting('timeup');
        playing = music.playing;
        note("time's up");
      }
    }
    position = music.position();
    frame = requestAnimationFrame(animate);
  }
  onMount(() => (frame = requestAnimationFrame(animate)));
  onDestroy(() => {
    stopIntro();
    cancelAnimationFrame(frame);
    music.stop(0.1);
  });

  $effect(() => {
    music.volume = volume;
  });
  $effect(() => {
    music.muted = muted;
  });

  // Timing checks.
  let checking = $state(false);
  let seams = $state<SeamResult[]>([]);
  let switches = $state<SwitchResult[]>([]);
  let levels = $state<LevelResult[]>([]);
  async function runChecks() {
    checking = true;
    try {
      seams = [];
      for (const l of loops) seams = [...seams, await checkSeam(l.id)];
      switches = await checkSwitches();
      levels = await checkLevels();
      (window as unknown as { __musicChecks: unknown }).__musicChecks = { seams, switches, levels };
    } finally {
      checking = false;
    }
  }

  const fmt = (n: number, digits = 1) => (Number.isFinite(n) ? n.toFixed(digits) : '−∞');
</script>

<main>
  <header>
    <h1>Music desk</h1>
    <p>Every loop and sting of the Class Gauntlet score, synthesized live. Edit <code>src/lib/music/score.ts</code> and this page reloads.</p>
    <div class="mixer">
      <button class="icon" aria-label={muted ? 'Unmute music' : 'Mute music'} onclick={() => (muted = !muted)}>
        {#if muted}<VolumeX size={20} />{:else}<Volume2 size={20} />{/if}
      </button>
      <label>Music volume <input type="range" min="0" max="1" step="0.01" bind:value={volume} /></label>
      <span class="dim">{Math.round(volume * 100)}%{muted ? ' (muted)' : ''}</span>
    </div>
  </header>

  <section>
    <h2>Loops</h2>
    <div class="cards">
      {#each loops as t (t.id)}
        <article class:on={playing === t.id}>
          <button class="play" onclick={() => toggle(t.id)} aria-label={playing === t.id ? `Stop ${t.title}` : `Play ${t.title}`} data-track={t.id}>
            {#if playing === t.id}<Square size={18} />{:else}<Play size={18} />{/if}
          </button>
          <div>
            <h3>{t.title}</h3>
            <p class="dim">{t.key} · {t.bpm} bpm · {t.intro ? `${t.intro.bars}-bar intro, then ` : ''}{t.body.bars}-bar loop</p>
            <p>{t.use}</p>
            {#if position && position.track === t.id}
              <p class="pos">
                {position.inIntro ? 'Intro' : 'Bar'} <b>{position.bar}</b> · beat
                {#each Array(t.beatsPerBar) as _, i (i)}<span class="dot" class:lit={position.beatInBar === i + 1}></span>{/each}
                {#if t.levels}· <b>{t.levels[position.level]}</b>{/if}
              </p>
            {/if}
          </div>
        </article>
      {/each}
    </div>
  </section>

  <section>
    <h2>Question timer</h2>
    <p class="dim">Starts the question loop with its opening sting. Under 10 s it moves to Hurry, under 5 s to Last 5 seconds, on the next beat. At zero the loop stops and Time's Up plays.</p>
    <div class="timer">
      <label>
        Question length
        <select bind:value={length} onchange={() => resetTimer()}>
          {#each [5, 10, 20, 30, 60, 120] as s (s)}<option value={s}>{s} s</option>{/each}
        </select>
      </label>
      <button onclick={() => (running ? (running = false) : startTimer())} data-action="timer">{running ? 'Pause' : 'Start'}</button>
      <button onclick={resetTimer}>Reset</button>
      <button onclick={() => addTime(5)}>+5</button>
      <button onclick={() => addTime(30)}>+30</button>
    </div>
    <div class="scrub">
      <input type="range" min="0" max={Math.max(length, left)} step="0.1" bind:value={left} oninput={follow} aria-label="Seconds left" />
      <span class="big">{Math.ceil(left)} s</span>
      <span class="level level-{level}">{questionLevels[level]}</span>
    </div>
  </section>

  <section>
    <h2>Stings</h2>
    <div class="stings">
      {#each stings as t (t.id)}
        <button onclick={() => sting(t.id)} title={t.use} data-sting={t.id}><b>{t.title}</b><span class="dim">{t.use}</span></button>
      {/each}
    </div>
  </section>

  <section>
    <h2>Castles stings</h2>
    <p class="dim">Each starts on its hit: the game fires it on the animation’s impact frame, with the sound effect. Play one over Siege Engines to hear it in context.</p>
    <div class="stings">
      {#each castleStings as t (t.id)}
        <button onclick={() => sting(t.id)} title={t.use} data-sting={t.id}><b>{t.title}</b><span class="dim">{t.use}</span></button>
      {/each}
    </div>
  </section>

  <section>
    <h2>Castles building intro</h2>
    <p class="dim">Before the first question the castles go up: a construction bed (sound effects, at The Trial's 132 bpm) with builders grunting, then the horn calls the first question. The music is held silent under the bed and comes back in as the horn ends. The effects follow the Castles sound switch, not the music's.</p>
    <div class="stings">
      <button onclick={() => wholeIntro(5)} data-intro="whole"><b>Whole intro</b><span class="dim">5 s of building over the lobby, the horn, then The Trial</span></button>
      <button onclick={bedOnly} data-intro="bed"><b>Construction bed</b><span class="dim">sound.buildIntro(5): hammers on D and A, saws, stones, mallets</span></button>
      {#each ['hup', 'hey', 'grunt'] as const as kind (kind)}
        <button onclick={() => sound.workerGrunt(kind)} data-intro={kind}><b>Builder: “{kind}”</b><span class="dim">sound.workerGrunt('{kind}'): different every time</span></button>
      {/each}
      <button onclick={() => note(`horn ${sound.horn()} ms`)} data-intro="horn"><b>Horn</b><span class="dim">sound.horn(): Builders: Horn, and lets held music back in</span></button>
      <button onclick={stopIntro} data-intro="stop"><b>Stop intro</b><span class="dim">the stop() buildIntro returns</span></button>
    </div>
  </section>

  <section>
    <h2>Where each piece goes</h2>
    <table>
      <thead><tr><th>Game Mode</th><th>Lobby</th><th>Between questions</th><th>Question</th><th>End</th></tr></thead>
      <tbody>
        <tr><td>Champion</td><td>Gathering at the Gate</td><td>silence while the Spotlight picks; Crowned! after a round</td><td>Hear Ye! → The Trial (ramps on the class's clock; Calm for The One; Last 5 seconds for the drumroll) → Huzzah! / Alas for The One</td><td>Crowned!, one pass, then fades</td></tr>
        <tr><td>Classic</td><td>Gathering at the Gate</td><td>—</td><td>Hear Ye! → The Trial (ramps) → Time's Up! → Huzzah! (most right) / Alas</td><td>Crowned! on the report</td></tr>
        <tr><td>Peril!</td><td>Gathering at the Gate</td><td>The Board of Peril</td><td>Hear Ye! → The Trial (answer clock ramps) → Alas per wrong try → Huzzah! / Alas / Time's Up!</td><td>Crowned!</td></tr>
        <tr><td>Castles</td><td>Gathering at the Gate</td><td>Siege Engines (choosing and attacks), with the Castles stings on each impact</td><td>First question: building intro (music held) → horn → The Trial. Then Hear Ye! → The Trial → Huzzah! / Alas</td><td>Crowned!</td></tr>
      </tbody>
    </table>
  </section>

  <section>
    <h2>Timing checks</h2>
    <p class="dim">Offline renders: each loop's pass 2 against pass 3 (loudness envelope, best-aligning lag, raw waveform), loudness and clicks across the join, and where the question loop's intensity changes land.</p>
    <button onclick={runChecks} disabled={checking} data-action="checks">{checking ? 'Rendering…' : 'Run timing checks'}</button>
    {#if seams.length}
      <table>
        <thead><tr><th>Loop</th><th>Length</th><th>Pass 2 vs 3: envelope / lag / waveform</th><th>Quietest at join</th><th>Biggest jump at join</th><th></th></tr></thead>
        <tbody>
          {#each seams as s (s.id)}
            <tr><td>{s.id}</td><td>{fmt(s.loopSeconds, 2)} s @ {s.rate} Hz</td><td>{fmt(s.envelopeDiffDb)} dB / {s.lag} samples / {fmt(s.passDiffDb)} dB</td><td>{fmt(s.dipRatio * 100, 0)}% of median</td><td>{fmt(s.clickRatio * 100, 0)}% of the loop's biggest</td><td class:bad={!s.ok}>{s.ok ? 'seamless' : 'CHECK'}</td></tr>
          {/each}
        </tbody>
      </table>
    {/if}
    {#if switches.length}
      <table>
        <thead><tr><th>Switch to</th><th>On beat</th><th>Beat time</th><th>Audio changes at</th><th>Error</th><th></th></tr></thead>
        <tbody>
          {#each switches as s (s.beat)}
            <tr><td>{questionLevels[s.level]}</td><td>{s.beat}</td><td>{fmt(s.expectedSeconds, 4)} s</td><td>{fmt(s.firstDifferenceSeconds, 4)} s</td><td>{fmt(s.errorMs, 2)} ms</td><td class:bad={!s.ok}>{s.ok ? 'on the beat' : 'CHECK'}</td></tr>
          {/each}
        </tbody>
      </table>
    {/if}
    {#if levels.length}
      <table>
        <thead><tr><th>Track</th><th>Kind</th><th>Peak</th><th>Loudness (RMS)</th></tr></thead>
        <tbody>
          {#each levels as l (l.id)}
            <tr><td>{l.id}</td><td>{l.kind}</td><td>{fmt(l.peakDb)} dBFS</td><td>{fmt(l.rmsDb)} dBFS</td></tr>
          {/each}
        </tbody>
      </table>
    {/if}
  </section>

  {#if log.length}
    <section>
      <h2>Log</h2>
      <ul class="log">{#each log as line, i (i)}<li>{line}</li>{/each}</ul>
    </section>
  {/if}
</main>

<style>
  main {
    max-width: 960px;
    margin: 0 auto;
    padding: 24px 16px 64px;
    font-family: system-ui, sans-serif;
    color: #2b2118;
  }
  :global(body) {
    background: #f6efe1;
  }
  h1 {
    margin: 0 0 4px;
    font-size: 28px;
  }
  h2 {
    font-size: 18px;
    margin: 28px 0 8px;
  }
  h3 {
    margin: 0;
    font-size: 16px;
  }
  p {
    margin: 4px 0;
  }
  .dim {
    color: #7a6a58;
    font-size: 13px;
  }
  .mixer,
  .timer,
  .scrub {
    display: flex;
    gap: 12px;
    align-items: center;
    flex-wrap: wrap;
    margin-top: 10px;
  }
  button {
    cursor: pointer;
    border: 1px solid #b9a37f;
    background: #fffaf0;
    border-radius: 8px;
    padding: 6px 12px;
    font: inherit;
    color: inherit;
  }
  button:hover {
    background: #fff3d6;
  }
  button:disabled {
    cursor: wait;
    opacity: 0.6;
  }
  .icon,
  .play {
    display: grid;
    place-items: center;
    width: 40px;
    height: 40px;
    padding: 0;
    flex: none;
  }
  .cards {
    display: grid;
    gap: 10px;
  }
  article {
    display: flex;
    gap: 12px;
    padding: 12px;
    border: 1px solid #dccaa6;
    border-radius: 10px;
    background: #fffaf0;
  }
  article.on {
    border-color: #a5652a;
    box-shadow: 0 0 0 2px #e7b46b inset;
  }
  .pos {
    font-size: 14px;
  }
  .dot {
    display: inline-block;
    width: 10px;
    height: 10px;
    border-radius: 50%;
    background: #e2d4b8;
    margin: 0 2px;
  }
  .dot.lit {
    background: #a5652a;
  }
  .scrub input {
    flex: 1;
    min-width: 200px;
  }
  .big {
    font-size: 28px;
    font-variant-numeric: tabular-nums;
    min-width: 70px;
    text-align: right;
  }
  .level {
    padding: 4px 10px;
    border-radius: 99px;
    font-weight: 600;
  }
  .level-0 {
    background: #dfeedd;
  }
  .level-1 {
    background: #fbe3b4;
  }
  .level-2 {
    background: #f6c0b0;
  }
  .stings {
    display: grid;
    grid-template-columns: repeat(auto-fill, minmax(200px, 1fr));
    gap: 8px;
  }
  .stings button {
    display: flex;
    flex-direction: column;
    align-items: flex-start;
    text-align: left;
    gap: 2px;
    padding: 10px 12px;
  }
  table {
    border-collapse: collapse;
    width: 100%;
    margin-top: 10px;
    font-size: 13px;
    display: block;
    overflow-x: auto;
  }
  th,
  td {
    border-bottom: 1px solid #e2d4b8;
    padding: 5px 8px;
    text-align: left;
    vertical-align: top;
  }
  td.bad {
    color: #b3261e;
    font-weight: 700;
  }
  .log {
    font-family: ui-monospace, monospace;
    font-size: 12px;
    padding-left: 16px;
  }
</style>
