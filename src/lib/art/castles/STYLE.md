# Castles pixel-art style brief

These are Castles' own notes. The app-wide pixel style guide is `src/lib/art/STYLE.md`; where the two differ, Castles keeps the rules below for its own art.

Taken from cosprite's sample film (`~/projects/cosprite/samples/neon-rooftop/video/neon-rooftop-16x9.mp4`,
frames in `drafts/style-reference.png`) and moved from its rainy neon night into Castles' sunny meadow.
Every Castles asset follows it.

## What the sample does
- **Low resolution, scaled up whole:** the film is drawn at 320×180 and shown at 6× on a 1080p
  screen. Characters are about 30–40 px tall; nothing is smooth or anti-aliased.
- **A limited, shared palette** (~30 colours) whose ramps shift hue: shadows go cooler and toward
  violet, highlights warmer and toward yellow, instead of just darker and lighter.
- **Dark coloured outlines, used selectively:** outlines are deep plum or navy, never pure black, and
  the lit side of a shape often drops its outline or uses a dark ramp colour instead.
- **Checker dithering** blends big gradients (sky, distant buildings, hazes) and stands in for
  transparency.
- **Depth by atmosphere:** far layers are paler, bluer and lower in contrast; the foreground is darkest
  and most saturated.
- **Lively effects:** bursts start with one bright frame (white core, yellow, orange rim), then smoke or
  dust that swells, lifts and breaks up into separate puffs and specks. Particles (sparks, chips, specks)
  sell every impact.
- **Smooth, quick motion:** 25 fps with short frames (40–80 ms) for effects and strikes, longer holds
  on key poses.

## The Castles rules
1. **Scale.** The battlefield is **480×270 art pixels** (1600×900 stage units × 0.3): **1 art pixel =
   10/3 units**. A castle's 240×240 canvas is **72×72 px**. Everything is shown at a whole-number scale
   (4× on a 1080p projector) and every sprite on screen shares that one pixel size: never mix sprites
   drawn at different resolutions, scale a sprite by a fraction, or rotate it in CSS; pre-draw rotations
   as frames. (The first version was 320×180 with 48 px castles, which felt cramped; the extra pixels go
   into detail, not into bigger castles.) Around the field, `field-wide` (720×405) carries the same scenery
   on into whatever margin the whole-number scale leaves.
2. **Palette.** Only the master palette in `../tools/kit.mjs` (see `../STYLE.md`, the app-wide guide, which this brief follows). The three team tones `T`, `TD`, `TL` (in
   Blue) are swapped per Team at build time; use them for anything in the Team's colour: roofs, banners, shields, flags, tunics, caparisons. Light comes
   from the **top left**.
3. **Ramps.** 3–4 steps per material: stone `S0–S4` (violet shadows), wood `W1–W3`, earth `E0–E4`,
   grass `G0–G4` (blue-green shadows), gold `Y1–Y4`, iron `I1–I3`. Shade with the next step down, highlight
   with the next step up; no pillow shading (shading that follows the outline all round).
4. **Outlines.** 1 px in `O` (plum-brown) round each silhouette. Inside a shape, separate parts with a
   dark ramp colour (`S4`, `W3`, `TD`), not `O`. Big soft things (smoke, dust, clouds, foliage tops) use
   a dark ramp colour as their outline, or none. No doubled pixels or jaggy L-corners on curves.
5. **Detail budget.** At 72 px a castle has room for real detail: stone courses, deep battlements,
   windows with sills, a gate with a portcullis or studded door, a banner with an emblem. Keep it
   subtle enough that the silhouette and the defining feature of each part (the gatehouse portcullis,
   the chapel's rose window, the hall's three windows, the round tower's cross slit) still lead. Drop
   anything thinner than a pixel. People are small (villagers about 8–12 px tall): a face, a
   team-coloured tunic and trim, legs. Their read comes from silhouette and motion first.
6. **Dithering.** Use the checker (`checker()` in the kit) for sky bands, the Shield's glass, far hills
   and fading smoke. No noise dithering.
7. **Animation.** Effects run 40–80 ms a frame; walk and run cycles 4 frames at 90–120 ms; gallops 4
   frames at 70–90 ms; flags wave over 4 frames at 160–200 ms. Strikes have a wind-up, a 1-frame hit and
   a recovery. Dust and smoke end by breaking into 2–4 separate puffs, then specks.
8. **No anti-aliasing, no gradients, no blur, no glow filters.** Glow is drawn: a bright core, a ring
   of the next colour, a dithered halo.
