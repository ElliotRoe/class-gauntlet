# Game music tools a coding agent can drive

Researched 2026-12-03, about 15 minutes. Question: is there a "cosprite for music"? That would be a tool Claude Code drives (CLI, MCP server, skill or local web app) to compose, edit and export short game loops, ideally open source. Star counts and push dates come from the GitHub API on that day. The small MCP repos are young, so their maturity hasn't been checked beyond those numbers.

**Short answer: nothing fits well enough.** No existing tool is a local co-editor for game music the way [cosprite](https://github.com/gracelungu/cosprite) is for sprites. cosprite's README lists "tracker music" only as an asset type it can *preview*. It says nothing about how tracker music is made or edited. Sound generation there goes through an ElevenLabs connector. So Class Gauntlet composes in code: a small text score format that the agent edits, played by a Web Audio synth that is already in the project's style (see "Choice" below).

## The options

| Tool | What it does | How Claude drives it | Licence | Maturity | Output | Fit for Class Gauntlet |
|---|---|---|---|---|---|---|
| [MusicMCP](https://github.com/gmoddev/MusicMCP) | A song project (notes, chords, drums, sections, mixer) that it renders and checks (peaks, clipping, silence) | stdio MCP tools | MIT | 3★, pushed 2026-08, experimental | WAV/stems/MIDI (FLAC/MP3), MusicXML, DAWproject | Rendered audio: heavy files, loop points and layer sync are awkward |
| [FamiStudio-mcp](https://github.com/btdt/FamiStudio-mcp) | Turns a JSON song spec into a FamiStudio `.fms` file, then validates, diffs and exports it | 13 MCP tools; needs FamiStudio installed | MIT | 2★, pushed 2026-09 | WAV/MP3/OGG, NSF | NES chiptune only; audio files |
| [midi-mcp-server](https://github.com/tubone24/midi-mcp-server) | Turns text note data into a MIDI file (midi-writer-js) | MCP, stdio or HTTP | MIT | 63★, pushed 2026-04 | `.mid` | MIDI still needs a synth in the browser |
| [music.build](https://github.com/deer/music.build) | A typed music-theory library | MCP | unclear | 5★, pushed 2026-06 | MIDI, LilyPond | Notation, not game audio |
| [live-coding-music-mcp](https://github.com/williamzujkowski/live-coding-music-mcp) (Strudel) | Drives the strudel.cc REPL; generates and analyses patterns | MCP + browser automation | **AGPL-3.0** | 252★, pushed 2026-11, the most active | A live Strudel session, MIDI | Built for live coding, not for shipping loops; AGPL |
| [Strudel](https://github.com/tidalcycles/strudel) (TidalCycles in JS) | Pattern language with a browser REPL | Agent writes pattern text | **AGPL-3.0** | 3k★, development moved to Codeberg | Runtime JS (large) | Too big to bundle; AGPL |
| [BeepBox](https://github.com/johnnesky/beepbox) / [JummBox](https://github.com/jummbus/jummbox) | A lovely in-browser chiptune tracker | Agent writes the URL-hash or JSON song (undocumented, lossy JSON) | MIT | 1.2k★ / 194★ | Audio export, or the synth bundled | Format undocumented; synth too big for one feature |
| [Tone.js](https://github.com/Tonejs/Tone.js) | Web Audio framework with a tempo transport | Agent writes JS | MIT | 15k★, active | Runtime JS | Works, but a large dependency for what the game's raw Web Audio already does |
| [abcjs](https://github.com/paulrosen/abcjs) | ABC notation: renders sheet music, plays it | Agent writes ABC text | MIT (badge says NOASSERTION) | 2.4k★, active | Notation; audio via fetched soundfonts | Notation-first; soundfonts are heavy |
| [ZzFXM](https://github.com/keithclark/ZzFXM) | Tiny js13k tracker-song player (the music half of ZzFX) | Agent writes the song array | MIT | 474★, last push 2023-12 | Runtime JS, a few KB | Closest in spirit, but unmaintained and not agent-oriented; no intensity layers |

Also seen but not checked in depth: `mml-composemusic-mcp` (agent-written MML → chiptune WAV), other unofficial Strudel bridges. No Tone.js MCP or BeepBox MCP turned up.

## Choice: compose in code, with a score format made for an agent to edit

What the game needs:

- **Seamless loops**: the loop point is exact to the sample, with no file-encoding padding.
- **Intensity versions that switch on the beat** as the timer runs low.
- **Tiny size and no new dependency**: `package.json` is shared with other sessions right now.
- The same sound world as `src/lib/castles/sound.ts`.

Rendered audio files (the MCP tools) make the first two hard and the third costly. Strudel is AGPL and is a live-coding environment. Tone.js and BeepBox would mean adding a big runtime to get what about 300 lines of Web Audio do.

So the music lives in `src/lib/music/`:

- `score.ts`: every track as **tracker-style text patterns**, one line per instrument, one token per grid step (`D5 - F5 .`, drums `K . s t`). This is the file Claude edits, as cosprite has Claude edit sprite files. Every part says which intensity levels it plays at.
- `notation.ts`: parses and validates patterns (bar lengths, loop lengths). Unit-tested, so a malformed edit fails `bun run test` instead of drifting out of time.
- `schedule.ts`: pure beat maths. Which events fall in a time window, how a loop wraps, where the next beat is for a level switch. Unit-tested.
- `instruments.ts`: synthesized lute, recorder, hurdy-gurdy drone, shawm, horn, bells, viol bass, frame drums, tabor, tambourine, woodblock.
- `player.ts`: a look-ahead scheduler on its own AudioContext, with its own volume and mute saved in localStorage, ducking and an offline render.
- `/dev/music`: the co-editor half. You listen, scrub the fake timer, fire stings and run the timing checks while Claude edits `score.ts`; Vite hot-reloads it.

If a human-friendly editor is wanted later, a step-grid editor on `/dev/music` that writes back to `score.ts` is a natural next step. It is a few hours of work, not a new dependency.
