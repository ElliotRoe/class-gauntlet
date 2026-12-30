# Class Gauntlet pixel-art style guide

Every picture of a game's world or of Class Gauntlet's brand is pixel art, and it all follows this
guide (ADR 0003, `docs/adr/0003-game-art-is-pixel-art-ui-is-not.md`). It grew out of Castles' brief
(`castles/STYLE.md`), which stays as Castles' own notes on scale and detail. Read this one first,
then your Game Mode's notes, if it has any.

The style itself comes from cosprite's sample film (`~/projects/cosprite/samples/neon-rooftop/`):
low resolution scaled up whole, a small shared palette whose ramps shift hue, dark coloured outlines
used selectively, checker dithering, depth by atmosphere, and lively, quick effects. Castles moved it
from a rainy neon night into a sunny meadow; every Game Mode keeps that sunny, storybook-heraldic feel.

## 1. What is art and what is UI

**Pixel art:** anything that pictures a game's world or the brand. Castles' castles, people and
battlefield; characters; avatars; the answer symbols; lifeline icons; coins; shields; podiums;
confetti; Game Mode thumbnails; the homepage gauntlet; the favicon and the share image.

**Not pixel art (the app's own style):** anything a teacher or student operates or reads. Buttons,
panels, cards, text and fonts, timers, answer-block colours, the Peril! board and the BUZZ! button.
**There are no pixel fonts**: text is always real text in the app's fonts, never drawn into a sprite
(the one exception is a logo's wordmark, which is part of the brand picture).

A pixel sprite can sit inside a UI element (an icon on a button, an avatar on a card); the element
keeps its own style around it. A new Game Mode follows the same line.

## 2. Palette

**One master palette for everything:** `PAL` in `tools/kit.mjs` (66 colours in named ramps). Every
sprite uses only those colours. Don't add a colour for one sprite; if a ramp is genuinely missing,
add it to the master palette here, in a change of its own, so every Game Mode can use it.

| Ramp | Keys | For |
|---|---|---|
| Team tones | `T TD TL` | anything in a Team's colour (swapped per Team, see below) |
| Ink | `O O2` | outlines: deep plum-brown, never black |
| Stone | `S0`–`S4` | stone, light greys (violet shadows) |
| Openings | `D D2` | doorways, deep shade |
| Wood | `W1`–`W3` | |
| Earth | `E0`–`E4` | ground, roads, parchment shadow |
| Grass | `G0`–`G4` | grass, foliage (blue-green shadows) |
| Gold | `Y1`–`Y4` | gold, brass, coins, crowns, trophies |
| Iron | `I1`–`I3` | metal, armour, the gauntlet |
| Water | `B1`–`B4` | water, day sky |
| Sky / far hills | `K1`–`K7` | horizons, dusk, distance |
| Skin | `H1`–`H3` | |
| Cloth | `C1`–`C4` | linen, leather, hair, parchment |
| Smoke / dust | `M1`–`M4` | |
| Fire / flash | `F1`–`F5` | bursts, sparks, glints |
| Magic | `Q1`–`Q4` | shields, sparkles |
| Hearts / warnings | `R1`–`R3` | |

**Team colours are a palette swap.** Draw anything in a Team's colour in the Blue tones `T`, `TD`,
`TL`; `build.ts` writes one sheet per Team colour with those three entries swapped for the colours in
`tones.ts` (the eight heraldic Team colours). Use it for banners, tunics, flags, roofs, shields.

**Per-mode accent colours.** A Game Mode may have up to one accent ramp of 3 steps of its own, for the
thing that makes it look like itself (say, Peril!'s board blue or Champion's crown gold, if `Y` or `B`
won't do). Add it to `PAL` with the mode's prefix (`PK1`–`PK3` for Peril!, `CH1`–`CH3` for Champion),
note it in the table above, and keep it out of the other modes' sprites. Shared and brand art uses the
master ramps only. Match the UI's colours where art meets UI (an answer symbol on its answer block)
by choosing the nearest master colour, not by copying the CSS colour in.

Ramps shift hue: shadows go cooler and toward violet, highlights warmer and toward yellow. Light
comes from the **top left**.

## 3. Outlines and shading

1. **Outline** each silhouette with 1 px of `O`. Inside a shape, separate parts with a dark ramp
   colour (`S4`, `W3`, `TD`, `I3`), not `O`. Big soft things (smoke, dust, clouds, foliage tops) use a
   dark ramp colour as their outline, or none. On very small sprites (icons, avatars) the lit
   top-left edge may drop its outline to a dark ramp colour, so the shape doesn't drown in ink.
2. **Shade** with the next step down the ramp, **highlight** with the next step up: 3–4 steps per
   material. No pillow shading (shading that follows the outline all the way round).
3. **Clean lines:** no doubled pixels or jaggy L-corners on curves, nothing thinner than a pixel.
4. **Dither** only with the 2×2 checker (`checker()` in the kit): sky bands, glass, far hills, fading
   smoke, see-through things. No noise dithering.
5. **No anti-aliasing, no gradients, no blur, no glow filters, no CSS filters or opacity tricks on a
   sprite.** Glow is drawn: a bright core, a ring of the next colour, a dithered halo.
6. **Depth by atmosphere:** far layers are paler, bluer and lower in contrast; the foreground is
   darkest and most saturated.

## 4. Scale

**Whole-number scales only.** A sprite is shown at a whole number of CSS pixels per art pixel (2×,
3×, 4×…), with `image-rendering: pixelated` (`Sprite.svelte` does both). Never scale a sprite by a
fraction, never rotate it in CSS (pre-draw rotations as frames; mirroring with `flip` is fine), and
never mix sprites drawn at different resolutions in one scene: everything in a scene shares one
pixel size. Pick the scale as the biggest whole number that fits the space.

**Half steps on high-density screens.** What has to stay whole is *device* pixels per art pixel. On a
screen with `devicePixelRatio` 2, a scale of 1.5 CSS px is 3 device px, so it's crisp too. The
Castles arena picks its scale this way:

```ts
const dpr = Math.max(1, Math.round(devicePixelRatio || 1));
const scale = Math.max(1, Math.floor(dpr * fit) / dpr); // fit: the largest scale that fits, unrounded
```

`pixelScale(fit)` in `sheets.ts` does exactly this; use it for any art that fills a space.
Everything inside one scene still uses the one scale. A UI icon set beside the scene (Castles' health
and horseshoes) may use its own whole scale, about half the scene's.

## 5. Canvas sizes

Sizes are art pixels. Draw at the size in the table so things that sit side by side match.

| Kind | Canvas | Shown at | Notes |
|---|---|---|---|
| Icon (lifelines, answer symbols, coin, small UI badges) | **16×16** | 2–4× | keep a 1 px clear margin; it should read as a silhouette at 2× |
| Avatar (student) | **12×12** (an ink-outlined tile) | 3–5× | not a person: a symmetric 5×5 pattern of 2×2 blocks with two eyes and a mouth, in one colour ramp |
| Small character (villager, crowd) | 8–12 wide × 12–16 tall | the scene's scale | Castles' villagers are 8×12, guards 10×15 |
| Big character / mascot | up to 40 tall | the scene's scale | read from silhouette and motion first |
| Game Mode thumbnail (Games page tile) | **72×45** (16:10) | the largest whole scale that fits (4× at the Games page's 320 px tiles) | like `castles-logo`; may carry the mode's wordmark |
| Hero (homepage gauntlet) | **128×128** | 3× (384 px), 2× on phones | the brand's main picture |
| Favicon | **16×16** and **32×32**, drawn separately | 1× | not a scaled-down hero |
| Share image | **300×157** | 4× (1200×628) | |
| Castles battlefield | 480×270 | the arena's scale | see `castles/STYLE.md` |

A sprite's `pivot` is the pixel the code places on the anchor point it computes (feet for people,
centre for things that spin or fly).

## 6. Motion

- **Characters animate frame by frame**, drawn in the sheet: idle, walk, cheer, hit. Walk and run
  cycles 4 frames at 90–120 ms; flags and cloth 4 frames at 160–200 ms; effects 40–80 ms a frame;
  key poses hold longer. Strikes have a wind-up, a one-frame hit and a recovery.
- **Things that travel move as sprites, in code.** An arrow, a coin flying to a score, confetti, a
  sliding podium: the sprite (with its own frames, if it spins or flutters) is moved by the code
  (Web Animations or CSS) in whole art-pixel steps where it can be, not redrawn as a long sheet.
  Never move it with a fractional CSS scale or a rotation.
- **Effects** start with one bright frame (white core, yellow, orange rim), then smoke or dust that
  swells, lifts and breaks into 2–4 separate puffs, then specks.
- **Reduced motion: nothing animates.** Under `prefers-reduced-motion: reduce`, show each sprite's
  resting frame, skip travel straight to the end state, and drop loops (flags, idles, sparkles).
  Anything that tells the player something (a hit, a score) still shows, as its final frame or a
  still. Check every animated piece with reduced motion on.

## 7. Detail and readability

Art is seen from the back of a classroom on a projector. Silhouette first, then the defining
feature, then detail. Keep detail subtle enough that it never fights the silhouette. If a sprite
doesn't read at 2× on a phone or from across the room, simplify it rather than scaling it up.
