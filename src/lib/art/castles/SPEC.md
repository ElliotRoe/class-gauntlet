# Castles pixel-art asset spec

Read `../STYLE.md` and `STYLE.md` first. Every sprite is drawn by code in `tools/draw-<group>.mjs` using
`../tools/kit.mjs` (`Grid`, `writeSprite`, `rng`, `checker`, the palette `PAL`), and written as a cosprite
`.sprite.json` under the folder given. Coordinates are art pixels; **1 px = 10/3 stage units**
(the field is 480×270; a castle's 240-unit canvas is 72×72).

> **Current sizes.** The set was first drawn at 320×180 (48 px castles), and every sprite was then
> redrawn at 1.5× for more detail. The groups below still describe each sprite's content, frames and
> tags; for the current size and pivot of every sprite, `../sheets.json` is the source of truth. The
> placement contract the code depends on:
> - Castle parts are 72×72 with pivot (36,68); the foot is row 68. The keep wall spans x 21–50.
>   Keep tops peak at row 11 (cols 35–36), or row 15 for battlements, whose crenels are cols 24–26,
>   31–33, 38–40 and 45–47. Towers are drawn as the left tower, symmetric about x = 12.5 with a 2 px
>   finial at cols 12–13; tower tops peak at row 16, or row 19 for battlements.
> - Flags are 15×15, pole in column 1, pivot (1,14). The mound is 78×18 at castle (−3,64).
> - The cannon mount is 30×57 at castle x 21, pivot (15,1); the barrel is 42×42 ×24, pivot (21,21).
>   The shield is 88×84 at castle (−8,−5), enclosing the whole castle and its foot.
> - People: guard 10×15, peek 8×6, villagers 8×12, Rogue 18×21, horse 36×27, herald 21×24, archer 21×24.
> - Glow: glow-ring 120×34, centred on the castle's foot (castle row 68): one ring round the mound, shown
>   as its back half behind the castle and its front half over it (also, still, in sky blue, as the
>   marker on each Castle that may be hit).
> - The slim tower carries a 2-px recessed wall (cols 19–20) joining its shaft to the keep.
> - field 480×270; field-wide 720×405, whose region x 120–599, y 68–337 is the field exactly.

Check your sprites with cosprite's CLI:
`node ~/projects/cosprite/bin/sprite.mjs render <file> .studio/tmp/<name>.png --sheet --scale 8`, then look
at the PNG. Previews go in `.studio/tmp/` only.

Sizes below are fixed: the game positions sprites by them. "Pivot" is the pixel the game places on the
anchor point it computes (write it as the sprite's `pivot`).

## A. Keeps and keep tops (`castle/`), agent A
The castle is layers stacked on one **48×48** canvas (the vector 240×240 ÷ 5), exactly like the vector
parts: draw each part on its own full 48×48 canvas, at the same place it sits in its SVG.
- `castle/keep-keep.sprite.json`, `keep-gatehouse`, `keep-hall`, `keep-chapel`: 48×48, **3 frames**:
  0 whole, 1 cracked (the vector `damage-1` layer: cracks, a chipped stone or two), 2 crumbling
  (`damage-2`: bigger cracks, Bricks missing, a broken corner). Tags `whole` 0–0, `cracked` 1–1, `crumbling` 2–2.
  The building's foot is on row 45 (vector y = 228, the ground line).
- `castle/top-keep-cone`, `top-keep-battlements`, `top-keep-dome`, `top-keep-spire`: 48×48, 1 frame.
  The battlements top must leave gaps (crenels) centred at x ≈ 17, 22, 26, 31 (vector 85.5, 108.5, 131.5,
  154.5), where a guard's head can show.
- `castle/ruins.sprite.json`: 48×48, 1 frame: the destroyed castle (vector `ruins.svg`): broken wall
  stumps, a dark arch, a heap of stones, and a torn team flag on a leaning pole. No ground disc: it
  stands on the mound like a castle.

## B. Towers, tower tops, flags and the mound (`castle/`), agent B
- `castle/tower-round`, `tower-square`, `tower-slim`, `tower-bastion`: 48×48, 3 frames (whole, cracked,
  crumbling; tags as in A). Drawn as the **left** tower, where the vector draws it; the game mirrors it
  for the right tower, so keep it readable mirrored.
- `castle/top-tower-cone`, `top-tower-battlements`, `top-tower-dome`, `top-tower-spire`: 48×48, 1 frame (left side).
- `castle/flag-banner`, `flag-gonfalon`, `flag-pennant`, `flag-swallowtail`: **10×10**, 5 frames: 0–3 a
  waving loop (180 ms each, tag `wave` 0–3), 4 tattered and drooping (tag `tattered` 4–4). The pole is
  column x = 1 (gold finial on top), and its **foot is pixel (1, 9) = the pivot**. The cloth flies to the
  right in team tones. The game puts the pivot on the flag anchor: tower tops at vector (44, 52) for
  cone/dome/spire and (44, 64) for battlements; keep tops at (120, 36) and (120, 50) for battlements.
- `castle/mound.sprite.json`: **52×12**, 1 frame. A brown earth mound, **not** a green disc with a raised rim:
  a broad, flat, lit top (rows 1–3) that the castle stands on, and sides that **slope down into the
  ground**, reaching the bottom row at both ends, with a few pebbles. Its bottom 2–3 rows blend into
  the clearing's dirt (`E2`/`E3`, a little checker into `E1`), since it sits in a dirt clearing at the end
  of the roads. The game places it at castle-canvas (−2, 43), so its top surface meets the buildings'
  foot (row 45 of the castle). Pivot (26, 2). Reference: `scenery/mound.svg`.

## C. People and animals (`characters/`), agent C
All face **right** (the game flips them). Team tones on clothing. Feet on the bottom row; pivot =
bottom centre.
- `characters/guard.sprite.json`: 7×10, 4 frames walk (tag `walk`, 120 ms), helmet and spear. Paces
  behind the battlements; only head and shoulders show between merlons.
- `characters/peek.sprite.json`: 5×4, 1 frame: a head with a team-coloured hat, popping up between merlons.
- `characters/villager-a`, `villager-b`, `villager-c`: 5×8, 4-frame walk each (120 ms): (a) baker with a
  basket, (b) farmer with a pitchfork and straw hat, (c) child. Readable as different silhouettes.
- `characters/rogue.sprite.json`: **12×14**. Frames: 0–3 `run` (90 ms), 4–6 `bash` (wind-up 120 ms,
  hit 60 ms, recover 100 ms) swinging a club, 7 `idle` (camping by the ruins). Hooded, team-coloured hood
  and cape, club.
- `characters/horse.sprite.json`: **24×18**, a knight on a horse with a team caparison and lance.
  Frames 0–3 `gallop` (80 ms), 4 `rear` (when it hits the wall). Pivot at the hooves' centre.
- `characters/herald.sprite.json`: **14×16**, the herald with a war horn and a team banner hanging from
  it. Frames 0 `idle`, 1–3 `blow` (raise, blast, blast with cheeks puffed, 150 ms), tag each.
- `characters/archer.sprite.json`: 21×24 (added later, at the 1.5× resolution), the herald's cap and
  tunic with a longbow. Frames 0 `ready`, 1–2 `draw`, 3 `loose`; pivot (6, 23). He rises on the
  battlements of the tower nearer the target, so the Arrow leaves his bow against open sky.

## D. Weapons and effects (`props/`, `effects/`), agent D
- `props/cannon-mount.sprite.json`: **20×38**, 1 frame: the wooden lifting arm (vector
  `cannon-mount.svg` ×1.6 ÷ 5). The barrel's pivot is at pixel **(10, 1)**; set it as the sprite's pivot.
- `props/cannon-barrel.sprite.json`: **28×28**, **24 frames**: the brass barrel pre-rotated every 15°
  clockwise (frame k = k × 15°, 0° pointing right, 90° pointing down), turning about the canvas centre
  (14, 14) = pivot. The barrel is about 18×7 (vector 80×30 ×1.12 ÷ 5): 7 px behind the pivot, 11 in
  front, with its muzzle at 10–11 px from the pivot. Each frame must look clean (redraw, don't just
  nearest-neighbour rotate).
- `props/fuse-spark.sprite.json`: 5×5, 3 frames, 60 ms (tag `fizz`).
- `effects/cannonball.sprite.json`: 6×6, 1 frame.
- `effects/arrow.sprite.json`: **17×17**, **24 frames**, pre-rotated every 15° like the barrel, about
  the centre (8, 8); the arrow is about 15 px long with a team-coloured fletching.
- `effects/boom.sprite.json`: **40×40**, 7 frames (60, 60, 80, 120, 140, 160, 180 ms): flash star, fireball,
  smoke ball swelling, lifting, breaking into puffs, specks. Pivot (20, 22).
- `effects/puff.sprite.json`: 16×16, 5 frames: the cannon's muzzle smoke. Pivot (8, 10).
- `effects/dust-small.sprite.json`: **24×14**, 6 frames (a Rogue's club strike, a rider's hoofbeats).
  Pivot (12, 12).
- `effects/dust-big.sprite.json`: **64×26**, 7 frames (a cannonball or stampede hitting a castle): a
  ground-hugging dust cloud rolling outwards, lifting, breaking up. Pivot (32, 22).
- `effects/chip.sprite.json`: 4×4, 4 frames: a stone chip tumbling (rotations), 60 ms.
- `effects/flare.sprite.json`: 32×32, 4 frames, 60 ms: a white-gold flash where something heavy lands.
- `effects/shield.sprite.json`: **56×50**: the Shield, a glowing glass cylinder round a castle (vector
  `.barrier` in CastlesArena: from 4% outside the castle on each side, up to 92% of its height, with a
  bright elliptical rim on top and a band of light sweeping round). Frames: 0–5 `rise` (out of the
  ground, 60 ms), 6–11 `idle` loop (the light band sweeping round, 120 ms), 12–14 `hit` (a flash and
  ripple where it's struck, 60 ms). Use checker dither and `Q1–Q4` so the castle shows through. Pivot
  (28, 49): bottom centre on the castle's ground line.

## E. Scenery, icons and the logo (`backgrounds/`, `ui/`), agent E
- `backgrounds/field.sprite.json`: **320×180**, 1 frame: the whole battlefield behind the castles,
  composed like `scenery/field.svg` (render it at 320×180 to trace the layout): a sky band at the top
  (dusky violet to warm peach, checker-dithered bands), far hills (pale, blue-green), a tree line, the
  meadow, trees, pines, bushes, rocks and flowers round the edges, and the pond at the bottom right. Keep
  the meadow where the castles stand clear: the ellipse centred (160, 94) with radii (113, 57), plus 30 px
  round it. **No roads or clearings**: the game draws those at run time.
- `backgrounds/tree`, `pine`, `bush`, `rocks`: the separate scenery sprites (tree 14×16, pine 9×15, bush 11×7,
  rocks 11×7), matching the ones baked into the field.
- `ui/health.sprite.json` 12×12 (a heart or castle brick-heart, as `icons/health.svg`), `ui/horseshoe` 12×12,
  `ui/horseshoe-empty` 12×12, `ui/stampede` 14×14 (`icons/stampede.svg`): UI icons, crisp at 2–4×.
- `ui/brick` and `ui/brick-gone`: 10×6 each (`brick.svg`, `brick-gone.svg`).
- `ui/castles-logo.sprite.json`: **48×30**, the Castles game's icon for the Games page (reference
  `CastlesLogo.svelte`: an SVG with viewBox 480×300); 4 frames with its flag waving (180 ms).
- `tiles/road.sprite.json`: 8×8 seamless dirt tile (the `tileset` skill) and `tiles/clearing.sprite.json`
  8×8, a slightly lighter, trodden dirt tile, both in the earth ramp.
