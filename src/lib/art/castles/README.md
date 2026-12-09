# Castles art

Castles' sprites, built by the shared pipeline in `src/lib/art` (see `../README.md` for how to add a
sprite and build the sheets, and `../STYLE.md` for the app-wide style). `STYLE.md` here is Castles'
own brief (the 480×270 field, the 72×72 castle, its detail budget); `SPEC.md` lists every sprite's
size, frames, tags and pivot.

- `castle/`, `characters/`, `effects/`, `props/`, `backgrounds/`, `tiles/`, `ui/`: the sources.
  Castle parts, people, banners and flags are drawn in the Blue team tones and get a sheet per
  Team colour.
- `tools/draw-*.mjs`: the scripts that drew the first version of every sprite, on `../tools/kit.mjs`.
  Run one with `node src/lib/art/castles/tools/draw-<group>.mjs`; it writes into this folder and
  overwrites any hand edits to its sprites. Then `bun src/lib/art/build.ts`.

The components that use it: `components/CastleArt.svelte` (a Team's castle),
`components/BrickMeter.svelte`, `components/art/CastlesLogo.svelte` (the Games page tile),
`components/CastlesPhone.svelte` (the landscape behind a student's castle: `vista-day`,
`vista-dusk`, `vista-night`, with `orb` and `cloud`), `castles/Shield.svelte` (the Shield over a
castle: it rises, shimmers and flashes when hit) and `host/CastlesArena.svelte` (the battlefield).
