# Class Gauntlet art

All game art is pixel art, drawn with [cosprite](https://github.com/gracelungu/cosprite) and built
into sprite sheets here. `STYLE.md` is the style guide every sprite follows; read it first.
`/dev/art` (dev server only) shows every sheet.

```
src/lib/art/
  STYLE.md        the app-wide style guide
  build.ts        sprites → sheets/*.png + sheets.json
  sheets.ts       sheet metadata, URLs, frame CSS, frame playback, pixelScale()
  Sprite.svelte   shows one frame of a sheet, or plays a tag
  tones.ts        the eight Team colours, as the tones the palette swap uses
  tools/kit.mjs   the drawing kit: the master palette PAL, Grid, checker, rng, writeSprite
  castles/        Castles' sprites (castle/, characters/, effects/, …), its draw scripts, SPEC.md, STYLE.md
  champion/  peril/  shared/  brand/   the other Game Modes, art shared between them, and the brand
  sheets/, sheets.json                 built output (committed; don't edit by hand)
```

`shared/` is art more than one Game Mode uses (answer symbols, avatars, coins, lifeline icons,
podium, confetti; drawn by `shared/tools/draw-shared.mjs`, shown on `/dev/pieces`). Avatars are the one
exception to sprite sheets: `shared/avatar.ts` draws each 12×12 avatar from the nickname at run time, in `palette.ts`'s
copy of the master palette. `brand/` is the homepage gauntlet, Game Mode thumbnails, favicon and share image.
Things that belong to one Game Mode's code, like Castles' `Shield.svelte`, stay with that mode
(`src/lib/castles/`).

## Add a sprite

1. Draw it as a cosprite sprite (`cosprite/sprite@1`, indexed, the master palette) and save it as
   `src/lib/art/<mode>/<group>/<name>.sprite.json`, for example `shared/icons/coin.sprite.json`. The
   group folder is free-form; it only sorts the gallery. **The name must be unique across all of
   `src/lib/art`**: the build stops if two sprites share one.
   - **By code:** write a script in `<mode>/tools/draw-<thing>.mjs` on the kit
     (`import { Grid, writeSprite, checker, rng } from '../../tools/kit.mjs'`), call
     `writeSprite('<group>/<name>.sprite.json', frames, { durations, tags, pivot })`, and run it with
     `node src/lib/art/<mode>/tools/draw-<thing>.mjs`. It writes into that mode's folder.
     Re-running a script overwrites any hand edits to its sprites.
   - **By hand in cosprite's editor:** cosprite writes its own agent files (`AGENTS.md`, `CLAUDE.md`,
     `.claude/`, `.studio/`) into the folder it opens, so work in a folder outside the repo and copy
     the sprite back:
     ```bash
     mkdir -p ~/art-work && cp -r src/lib/art/castles/* ~/art-work/
     node ~/projects/cosprite/server/index.mjs --workspace ~/art-work
     ```
   Anything in a Team's colour is drawn in the Blue tones `T`, `TD`, `TL` (see STYLE.md).
2. Build the sheets:
   ```bash
   bun src/lib/art/build.ts
   ```
   Each sprite becomes one horizontal strip of frames, `sheets/<name>.png`, or one per Team colour
   (`sheets/<name>-gules.png`, …) if it uses the Team tones. `sheets.json` records each sheet's size,
   frame durations, tags, pivot, mode and group.
3. Show it:
   ```svelte
   <script>
     import Sprite from '#lib/art/Sprite.svelte';
   </script>

   <Sprite name="coin" scale={3} />                        <!-- frame 0 -->
   <Sprite name="coin" scale={3} tag="spin" loop />        <!-- play a tag -->
   <Sprite name="guard" scale={3} color="vert" tag="walk" loop flip />
   ```
   Nothing needs registering: the game finds a sheet by name. For art that moves through a scene,
   `sheets.ts` has `sheet(name)` (size, frames, pivot), `sheetUrl(name, color)`, `frameCss()`,
   `playFrames()` and `tagRange()`; Castles' arena uses them. Use `pixelScale(fit)` to choose a
   scale that stays crisp (STYLE.md §4), and show resting frames under reduced motion (§6).
4. Check it in `/dev/art`, at every scale it's used at and in every Team colour it takes.

Check a sprite file on its own with cosprite's CLI:
`node ~/projects/cosprite/bin/sprite.mjs render <file> /tmp/<name>.png --sheet --scale 8`.
