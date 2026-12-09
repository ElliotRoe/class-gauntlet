<script lang="ts">
  // Pixel light drawn with 2×2 dithering (like Castles' sky bands) on a low-resolution canvas
  // scaled up whole, instead of smooth CSS gradients (STYLE.md §3). Fills its positioned parent.
  //   mode="dark": darkness everywhere except a round pool of light at (x, y), its edge stepping
  //     through 25/50/75% dither. SpotlightSweep's spotlight.
  //   mode="beam": a cone of light from the top down onto (x, y), ending in a pool on the floor
  //     `radius` below it. The versus panel's beam.
  // `level` (0–1) dims the whole light in dither steps, so it can fade in without opacity tricks.

  let {
    mode,
    x,
    y,
    radius,
    pixel = 4,
    level = 1,
  }: { mode: 'dark' | 'beam'; x: number; y: number; radius: number; pixel?: number; level?: number } = $props();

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
  // From the master palette (PAL in art/tools/kit.mjs): D and K1.
  const DARK = rgb('#1e1626');
  const LIGHT = rgb('#ffe9c4');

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
          const d = Math.hypot(i + 0.5 - cx, j + 0.5 - cy) / r;
          // how dark: clear in the pool, then 25/50/75% dither, then solid
          const dark = d < 0.72 ? 0 : d < 0.86 ? 0.25 : d < 1 ? 0.5 : d < 1.14 ? 0.75 : 1;
          // light off (level 0) is all dark; each step of level clears more
          const shown = Math.min(1, dark + (1 - lv));
          if (on(i, j, shown)) put(i, j, DARK);
        } else {
          // a cone from just above the top edge, widening to the pool round (x, y)
          const top = -2;
          const t = (j + 0.5 - top) / (cy - top);
          const half = r * (0.55 + 0.6 * Math.min(1.4, t));
          const inCone = j + 0.5 <= cy + r && Math.abs(i + 0.5 - cx) <= half;
          const pool = Math.hypot((i + 0.5 - cx) / (r * 1.3), (j + 0.5 - (cy + r)) / (r * 0.22));
          let density = 0;
          if (pool <= 0.6) density = 0.25;
          else if (pool <= 1 || inCone) density = 0.125;
          density *= lv;
          // 12.5% uses every other lit pixel of the 25% pattern
          if (density >= 0.25 ? on(i, j, density) : density > 0 && on(i, j, 0.25) && ((i >> 1) + (j >> 1)) % 2 === 0) put(i, j, LIGHT);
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
