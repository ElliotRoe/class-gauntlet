<script lang="ts">
  // Pixel light drawn with 2×2 dithering (like Castles' sky bands) on a low-resolution canvas
  // scaled up whole, instead of smooth CSS gradients (STYLE.md §3). Fills its positioned parent.
  //   mode="dark": darkness everywhere except a round pool at (x, y), its edge stepping through
  //     25/50/75% dither, and (with `cone`, a beam's radius) a cone down to it from the top edge.
  //     Laid over SpotlightSweep's crowd, with a beam under the crowd for the light itself.
  //   mode="beam": a cone of light from the top edge down onto (x, y), ending in a pool on the floor
  //     `radius` below it, in flat palette steps with a checker between each. The versus panel's beam.
  // `level` (0–1) dims the whole light in dither steps, so it can fade in without opacity tricks.

  let {
    mode,
    x,
    y,
    radius,
    pixel = 4,
    level = 1,
    cone = 0,
  }: { mode: 'dark' | 'beam'; x: number; y: number; radius: number; pixel?: number; level?: number; cone?: number } = $props();

  let canvas = $state<HTMLCanvasElement>();
  let cols = $state(0);
  let rows = $state(0);

  $effect(() => {
    const parent = canvas?.parentElement;
    if (!parent) return;
    const size = () => {
      cols = Math.ceil(parent.clientWidth / pixel);
      rows = Math.ceil(parent.clientHeight / pixel);
    };
    size();
    const observer = new ResizeObserver(size);
    observer.observe(parent);
    return () => observer.disconnect();
  });

  const BAYER = [
    [0, 2],
    [3, 1],
  ];
  /** True if the art pixel (i, j) is lit at `density` (0–1) on the 2×2 pattern. */
  const on = (i: number, j: number, density: number) => density > (BAYER[j & 1][i & 1] + 0.5) / 4;
  const rgb = (hex: string) => [parseInt(hex.slice(1, 3), 16), parseInt(hex.slice(3, 5), 16), parseInt(hex.slice(5, 7), 16)];
  // From the master palette (PAL in art/tools/kit.mjs).
  const DARK = rgb('#1e1626');
  // The beam's steps, dim to bright: cloth C4, C3, C2, sky K2, K1.
  const BEAM = ['#4f3a2c', '#7d6248', '#bfa684', '#f6c6a2', '#ffe9c4'].map(rgb);

  $effect(() => {
    const ctx = canvas?.getContext('2d');
    if (!ctx || !cols || !rows) return;
    const image = ctx.createImageData(cols, rows);
    const cx = x / pixel, cy = y / pixel, r = Math.max(1, radius / pixel);
    const put = (i: number, j: number, [red, green, blue]: number[]) => {
      const k = (j * cols + i) * 4;
      image.data[k] = red;
      image.data[k + 1] = green;
      image.data[k + 2] = blue;
      image.data[k + 3] = 255;
    };
    // Snap to whole quarter steps, so the fade moves in visible dither steps.
    const lv = Math.round(Math.max(0, Math.min(1, level)) * 4) / 4;
    for (let j = 0; j < rows; j++)
      for (let i = 0; i < cols; i++) {
        if (mode === 'dark') {
          let d = Math.hypot(i + 0.5 - cx, j + 0.5 - cy) / r;
          // with `cone`, the dark also opens in a cone from the top edge down to the pool, so a beam
          // drawn underneath (mode="beam" with that radius) shows through it
          if (cone > 0 && j + 0.5 < cy) {
            const half = (cone / pixel) * (0.4 + 0.75 * ((j + 0.5) / cy));
            d = Math.min(d, (Math.abs(i + 0.5 - cx) / half) * 0.86);
          }
          // how dark: clear in the pool, then 25/50/75% dither, then solid
          const dark = d < 0.72 ? 0 : d < 0.86 ? 0.25 : d < 1 ? 0.5 : d < 1.14 ? 0.75 : 1;
          // light off (level 0) is all dark; each step of level clears more
          const shown = Math.min(1, dark + (1 - lv));
          if (on(i, j, shown)) put(i, j, DARK);
        } else {
          // How bright, in steps of BEAM (1 = C4 … 5 = K1). A half step is the 2×2 checker of the
          // two steps round it (0.5 is C4 on every other pixel).
          const t = (j + 0.5) / cy; // 0 at the top, 1 at (x, y)
          const half = r * (0.4 + 0.75 * Math.min(1.3, t));
          const across = Math.abs(i + 0.5 - cx) / half;
          const floor = cy + r;
          let step = 0;
          // the cone stays dim (it's light in the air); the pool on the floor is the bright part
          if (j + 0.5 <= floor) step = across < 0.45 ? 1.5 : across < 0.85 ? 1 : across < 1 ? 0.5 : 0;
          const pool = Math.hypot((i + 0.5 - cx) / (r * 1.25), (j + 0.5 - floor) / (r * 0.3));
          if (pool < 1) step = Math.max(step, pool < 0.4 ? 3.5 : pool < 0.65 ? 3 : pool < 0.85 ? 2 : 1.5);
          else if (pool < 1.15) step = Math.max(step, 0.5);
          // dim the whole light down the steps as the level falls
          const shown = step - (1 - lv) * 4;
          if (shown <= 0) continue;
          const whole = Math.floor(shown);
          const half2 = shown - whole >= 0.5;
          const tone = half2 && on(i, j, 0.5) ? whole + 1 : whole;
          if (tone > 0) put(i, j, BEAM[Math.min(tone, BEAM.length) - 1]);
        }
      }
    ctx.putImageData(image, 0, 0);
  });
</script>

<canvas bind:this={canvas} width={cols} height={rows} style="width: {cols * pixel}px; height: {rows * pixel}px" aria-hidden="true"></canvas>

<style>
  canvas {
    position: absolute;
    left: 0;
    top: 0;
    pointer-events: none;
    image-rendering: pixelated;
  }
</style>
