# The Class Gauntlet score

The music was written on 2026-12-03. It is wired into all four games (Champion, Classic, Peril! and Castles) on the teacher's screen. Audition and edit it at `/dev/music`, which exists only in dev. The music is in `src/lib/music/`.

## Tracks

Every track is centred on D, so any sting sits over any loop. Every instrument is synthesized in the browser, so there are no audio files: the score and its player come to about 45 KB of source, before minifying.

| Track | Kind | Key / mode | Tempo | Length | Instruments | Where |
|---|---|---|---|---|---|---|
| **Gathering at the Gate** | loop | D Mixolydian, 6/8 jig | 108 (dotted quarter) | 16 bars, 17.8 s | recorder tune; lute bass-and-strum; hurdy-gurdy drone comes in for the B half; frame drum + tambourine | Lobby, every mode |
| **The Trial** | loop, 3 levels | D Dorian, 4/4 | 132 | 8 bars, 14.5 s | recorder tune, lute arpeggios, bass viol, frame drum. **Hurry** (≤ 10 s left) adds the hurdy-gurdy drone, busier drums and tambourine. **Last 5 seconds** adds a shawm doubling the tune, war drum, and a woodblock tick-tock on every beat | Under every question |
| **The Board of Peril** | loop | G Mixolydian, 3/4 | 96 | 8 bars, 15 s | glockenspiel tune, lute arpeggio, soft recorder long notes, light drum | Peril!, while a square is picked |
| **Siege Engines** | loop | D Dorian, 4/4 | 144 | 8 bars, 13.3 s | shawm + recorder tune, horn stabs, hurdy-gurdy drone, viol, war drum, tambourine | Castles battle variant: the attacks between questions |
| **Crowned!** | 2-bar fanfare intro, then loop | D major, 4/4 | 120 | 2 + 8 bars, 4 s + 16 s | horns + war drum fanfare; then recorder tune, bells, horn pads, lute, viol, drums | Final standings, every mode |
| **Hear Ye!** | sting | D horn call | 140 | 1.7 s | two horns, war drum, finger cymbal | A question opens |
| **Huzzah!** | sting | D major arpeggio | 150 | 1.6 s | bells, lute, horn chord, drum + tambourine | Right answer |
| **Alas** | sting | D minor, falling | 140 | 1.7 s | recorder A–F–D, lute chord, viol, soft drum | Wrong answer |
| **Time's Up!** | sting | D, falling horn | 140 | 1.7 s | horns, bells, war drums, cymbal | Timer hits zero |

### What plays when (wired in, teacher's screen only)

`src/lib/music/game.ts` turns each Game Mode's session into a cue: the loop, its level, and which stings to play. `src/lib/host/GameMusic.svelte` runs it on `/host` four times a second. Student phones never load any of it.

**Champion**
- Lobby: Gathering at the Gate.
- The Spotlight picking The One (BETWEEN): silence.
- The class answers (Phase A): Hear Ye!, then The Trial, ramping on the class's clock. Pausing freezes the level at the time left; +5/+30 step it back down.
- The clock runs out: Time's Up!. The Trial carries on at Calm while The One answers, since there's no clock for The One.
- The One locks in (the 2.6 s drumroll): The Trial jumps to Last 5 seconds.
- Reveal: the loop stops, then Huzzah! if The One was right, Alas if not.
- Rescue vote: The Trial, ramping on the vote's clock, with no Hear Ye!.
- End of a round (the scoreboard): Crowned!.
- End the game (final standings): Crowned! plays its fanfare and one pass, then fades.

**Classic**
- Lobby: Gathering at the Gate.
- Each question: Hear Ye!, then The Trial, ramping on the clock (+5/+30 step it down).
- Reveal: the loop stops. If the clock ran out, Time's Up! plays first and the verdict 1.5 s later.
- The verdict is Huzzah! when more than half of those who answered were right and Alas when not; there's none when nobody answered. With no student devices, every reveal gets Huzzah!.
- Report: Crowned!.
- End: it plays out and fades.

**Peril!**
- Lobby: Gathering at the Gate.
- Board: The Board of Peril.
- A Tile opens: Hear Ye!, then The Trial. It stays Calm while reading and buzzing. With student devices, the answer and Wager clocks ramp it up. With no student devices it is Calm only.
- A wrong answer that leaves the Tile open (the buzzers re-arm for the others): Alas.
- Reveal: the loop stops, then Huzzah! if right or Alas if wrong. If nobody buzzed or answered in time, Time's Up! plays instead.
- Final standings: Crowned!.
- End: it plays out and fades.

**Castles**:
- Lobby: Gathering at the Gate.
- A Team's turn: Hear Ye!, then The Trial, ramping on its clock (Calm only with no student devices).
- A miss that passes the question to the next Team as a Steal: Alas, and the clock and ramp start again.
- A right answer: Huzzah! (or Stampede Earned! if it's the third in a row), then Siege Engines while the Team chooses its target and through the attack, with the Castles stings on each impact (see Castles stings below).
- Nobody got it: Time's Up! if the clock ran out, then Alas, and no siege.
- Final standings: Crowned!. End: it plays out and fades.
- Every Castles sound effect ducks the music under it.

**Controls**: a music button sits in every host header and lobby bar (Champion, Classic, Peril!, Castles, where it sits beside the sound-effects button): one click turns the music off or on, and the arrow beside it opens a volume slider. Both are remembered on this computer (`classgauntlet:music-muted`, `classgauntlet:music-volume`), and music is on by default. The teacher's first click or key press wakes the audio: opening the lobby already counts, and after a reload any click does. Leaving `/host` stops the music.

## How it works

- **`score.ts`**: the music, written as tracker-style text, one line per instrument (`D5 - A4 - D5 E5 F5 -`). Each part can say which intensity levels it plays at. Claude edits this file; `bun run test` fails on a bar of the wrong length.
- **`schedule.ts`**: pure beat maths, unit-tested. It finds the events due in a time window, wraps the loop so it repeats on the exact beat, and picks the beat where a level change lands.
- **`instruments.ts`**: the synthesized band.
- **`player.ts`**: the `music` singleton:
  - `play(id, level)`, `setLevel(level)`, `stop()`, `sting(id)`, `duck(seconds)`;
  - `volume` and `muted`, stored in `classgauntlet:music-volume` and `classgauntlet:music-muted`;
  - `renderOffline()` for the checks.
- **`verify.ts`**: the timing checks behind the button on `/dev/music`.

## Decisions (made without you)

1. **Composed in code; no outside tool.** See `game-music-tools.md`. None of the agent-driven music tools gives seamless loops plus intensity versions that switch on the beat at a small size. Rendered-audio MCPs make big files with fuzzy loop points; Strudel is AGPL and built for live coding; Tone.js and BeepBox are large runtimes. The co-editor is `score.ts` plus `/dev/music`, so there's no separate editor to run.
2. **Intensity by layering, not a new tempo.** All three versions of the question loop share one 8-bar loop and one tempo, and the later ones add instruments. Because the loop never jumps, a switch can land on *any* beat and the music just thickens. Kahoot speeds up; a tempo change mid-loop would need to wait for a bar line and would lurch, so I chose not to.
3. **Thresholds: Hurry at 10 s left, Last 5 seconds at 5 s.** Each switch lands on the next beat not yet handed to the audio clock: at most about 0.25 s at 132 bpm. Questions of 10 s or less start straight in Hurry. Adding time steps back down the same way.
4. **Everything on D**, so the four stings fit over every loop without retuning.
5. **Its own AudioContext and volume**, separate from `castles/sound.ts` (which I was told not to touch). The music runs through a hall reverb, a soft limiter, and a volume set at 70% of the slider squared. Default volume is 60%. Stings duck the loop to 35% while they play.
6. **The wrong-answer sting is gentle** (a falling recorder figure), not a "sad trombone". It can land on one named student in Champion.
7. **Victory has a fanfare intro and then loops**, because the standings screen stays up for an unknown time.
8. **Battle variant = Siege Engines**, a separate faster loop for Castles attacks. Castles questions still use The Trial, so the timer behaves the same in every mode.
9. **Peril! gets a quiet board loop** in 3/4, because the teacher talks over the board.
10. **Time's Up stops the loop** (a 0.15 s fade) and plays the sting, as Kahoot does.
11. **A hidden tab looks 1.6 s ahead** instead of 0.2 s. Browsers fire timers only about once a second in background tabs, and this keeps the music from stuttering there.

## Rough edges

- **I couldn't listen to any of it.** The melodies, voicings and mix are written by rule and measured with the offline renders, not tuned by ear. The synth voices (especially the lute and the hurdy-gurdy) are approximations; expect them to sound like a good chiptune band rather than real early instruments.
- **The mix is measured, not judged.** The loudness table on `/dev/music` is the place to start if something sticks out.
- **CPU.** Every note builds a few oscillators. On this VM the offline render runs about 4× faster than real time. That's fine for live playback but worth watching on old school laptops.
- **The loops are 13–18 s.** That's Kahoot-short, and they may wear thin over a 120 s question. A B section, or a second question loop to alternate with, would help.
- **No human editor yet.** You change the music by asking Claude to edit `score.ts`; a step-grid on `/dev/music` would be the next step.

## Checks (2026-12-03)

- **`bun run check`** is clean. **`bun run test`** passes, including 19 music tests: every bar's length, loops repeat beat-for-beat however the scheduler's windows fall, stings play once, and level changes land on whole beats.
- **The "Run timing checks" button on `/dev/music`** ran in headless Chrome.
  - Every loop's second and third passes line up at a lag of 0 samples, and their loudness envelopes match to between −46 dB and −76 dB.
  - The raw waveforms differ by about −31 to −57 dB. That is sub-sample jitter in Chrome's automation clock, not a seam.
  - Across each join, loudness doesn't dip below 49% of the loop's median, and there is no click: the biggest jump at the join is at most 7% of the loop's biggest.
  - On a 30 s timer, Hurry and Last 5 seconds first change the audio 0.02 ms and 0.05 ms after their beats.
- **Live playback**: every loop and sting played with no console errors. On the fake timer the switches landed on beat 12 and beat 23, both whole beats.
- **Production build**: none of the music is in it (`/dev/music` answers 404).
- **Loudness**, at the top level of each loop: about −17 to −20 dBFS RMS, peaks −4 to −7 dBFS, before the music volume (70% headroom × slider²).

## Wiring decisions (2026-12-03)

1. **One controller, not edits all over the game.** The screens only gained a music button. `GameMusic.svelte` reads the session and works out the moment, so the game's rules and screens didn't change.
2. **A reload or resume plays the loop but no stings.** No Hear Ye! for a question that was already open.
3. **Time's Up! means the clock ran out.** An answers phase that ends within 0.4 s of its deadline counts as running out; ending earlier (everyone answered, or the teacher locked it) plays no Time's Up!.
4. **Classic's verdict** is the class majority of those who answered. With no answers there is no verdict, rather than calling it a loss.
5. **Champion's verdict** is The One's answer, since the reveal is about The One.
6. **The ONE_LOCKED drumroll** borrows The Trial's Last 5 seconds layer: it's a 2.6 s moment of suspense.
7. **Ending the Session** lets Crowned! play out for about 20 s (fanfare plus one pass) and then fade, rather than cutting it or looping forever. Leaving the page stops it at once.
8. **Music stays on with the volume slider at zero.** It turns off only from the button, so "off" and "quiet" stay separate choices.

## Castles stings (composed and wired 2026-12-03)

All are in D, in the same band. **Each starts on its hit**: something sounds within 10 ms of being fired (measured by offline render). The game fires each one in the same line of code as its effect in `castles/sound.ts` and the impact's flare or dust, so the music stays on the frame at any speed. The two wind-ups (Cannon: Fire! and Stampede: Charge!) fire on the launch.

| Sting | Length | Music | Fires with (in `CastlesArena.svelte`) | Measured in `/dev/castles/<scene>` |
|---|---|---|---|---|
| Cannon: Fire! | 1.0 s | horn fifth stab, war drum | `sound.boom()` in `fireCannon` | cannon: 11–35 ms before the smoke cloud |
| Cannon: Direct Hit | 2.0 s | D major horn chord, falling bells, viol, war drum and cymbal | `land(…, 'cannon-hit')`, not blocked | cannon: 4–18 ms before the impact flare; at ½× the flight doubles and the sting follows |
| Arrow: Thunk | 0.86 s | bell A–D, lute | `land(…, 'arrow-hit')`, after `sound.thunk()` | arrow: 7 ms before the flare |
| Rogues: Bash! | 1.2 s | shawm D–F–D–A, woodblocks | the first club blow (`sound.bonk()`, swing 0) | rogues: 7 ms before the first dust |
| Stampede Earned! | 1.7 s | rising horns to D5, bells, a drum roll | the reveal of the third right in a row: it replaces Huzzah! (`castlesCue` outcome `stampede`) | stampede-earned: with the siege loop starting, 4 ms after |
| Stampede: Charge! | 1.71 s | galloping drums, rising shawm D–A, drone | `sound.thunder()` | stampede: 1.71 s before the first rider hits, so the climb tops out on the hit |
| Stampede: Crash | 2.0 s | full horn chord, bells, drums and cymbal | the first rider at the wall | stampede: 9–22 ms before the first flare |
| Shield Up | 2.0 s | rising bell arpeggio, recorder, lute | `sound.shieldUp()` | shield-up: fired with the result |
| Shield: Blocked! | 1.3 s | bell clang D+A, low horn "boing" | `sound.shieldHit()` in `land()` (and the first rider or club on a Shield) | shield-blocks: 11 ms before the clang's dust |
| A Castle Falls | 2.5 s | a gentle fall in D major (A–F♯–D), then a cheeky lift as they turn Rogue | the destroying blow, in place of the weapon's hit | destroyed: 9 ms before the flare |
| Not Twice! | 0.86 s | two woodblocks, bell A–F♯ | entering CHOOSING when last turn's target is greyed out, 1.4 s in (after Huzzah!) | not-twice: 1.44 s after Huzzah! |
| Last Castle Standing | 3.0 s | horn call up to D5, bells, drum roll and cymbal | the blow that leaves one castle, in place of A Castle Falls (then Crowned!) | last-standing (new scene): 8 ms before the flare |

How the timings were checked: a headless Chrome script opened each scene at `/dev/castles/<scene>`. It logged every music event (`window.__music.events`) and every effect element the arena adds (`.fx.flare` and `.fx.cloud`, through a MutationObserver), and compared the times. No scene logged a console error.

Wiring decisions:
- **The music ducks under every effect.** `audio()` in `sound.ts` calls `music.duck(seconds, depth)` with a length per effect: 1.6 s for the boom, the charge's length for the hooves, 2.4 s for the war horn. Overlapping ducks keep the deeper level and the later end. A muted effect doesn't duck.
- **Effects moved into D.** The Shield's chord was C major and is now D major. The Shield clang's ring was C–G–E–C and is now D–A–F♯–D. The turn chime was E–B and is now A–D.
- **No doubled cues.** With the music on, Hear Ye! replaces the turn chime, and Hear Ye! or Crowned! replace the fanfare. With the music off, the effects play as before.
- **A Stampede gets one fanfare, not two.** Stampede Earned! plays instead of Huzzah! on that reveal.
- **The castle falling waits for the last blow.** A Stampede's first rider gets the crash; A Castle Falls (or Last Castle Standing) plays when the castle actually goes. For Rogues, that is the third swing.
- **After a reload, nothing replays.** The not-twice sting needs a real phase change.
- **The previews have music.** `/dev/castles` now includes `GameMusic`, so the loops and the Director's stings play there too. The not-twice scene now plays its moment (the next Team answers right), and there is a new last-standing scene.

## Castles building intro (2026-12-05)

Before the first question the castles go up (the `BUILDING` phase, 5 s, which the teacher can skip). The pixel-art arena calls three hooks in `src/lib/castles/sound.ts`:

| Hook | What it plays | Measured on `/dev/music` (peak per 0.5 s) |
|---|---|---|
| `buildIntro(seconds = 5): () => void` | The construction bed at The Trial's 132 bpm. Stones are set down on beats 1 and 3, hammers ring on anvils tuned to D6 and A5, and saws push and pull from the second bar. It gets busier as it goes, and the timing is humanised by ±8 ms. It holds the game music silent. The returned `stop()` fades the bed and lets the music back in 0.3 s later. | bed −17 to −8 dBFS, pulsing with the bar; music under it about −43 dBFS |
| `workerGrunt(kind?: 'hup' \| 'hey' \| 'grunt')` | A small, high voice: a sawtooth through two vowel formants, with a breathy "h" before "hup" and "hey". Every call varies the pitch (±20%), the length and the vowel, so no two are alike. It plays at most once every 120 ms, and leaving out `kind` picks one at random. | −14 to −22 dBFS, so it sits in the bed |
| `horn(): number` | **Builders: Horn** (`build-horn` in `score.ts`): an A–A–D–F♯–A–D horn call at 132 bpm, 1.82 s, with bells and a drum on the top D. The band plays it, so it shares the sound of the music it leads into. It stops the bed and lets the music back in as the horn ends. It returns its length in ms. With the music off, the effects' own brass plays the same call. | horn −11 to −8 dBFS; The Trial then −18 to −9 |

How the music is held: the player has a `held` gain after the ducking stage. `music.hold(max)` brings it to 0, and stings fired meanwhile are dropped unless forced (the horn is forced). `music.release(after, fade)` brings it back. A hold lets go by itself after `max` seconds, so a missed horn can't leave the music silent.

The Director plays nothing during `BUILDING` (`castlesCue` returns the `intro` cue), and it leaves out Hear Ye! for a question that opens straight out of the intro: the horn takes that moment. Later questions get Hear Ye! as before.

The levels above were measured in headless Chrome with an analyser tapped onto each audio context's output (the music's and the effects'). No console errors.
