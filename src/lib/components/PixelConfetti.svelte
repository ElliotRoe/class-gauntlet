<script lang="ts">
  // Pixel confetti over the whole screen (shared by every Game Mode): chunky
  // square pieces in the master palette with a few spinning coins, drawn on a
  // low-resolution canvas scaled up whole, so every piece sits on the art grid.
  // Call `burst()` (bind:this) or change `fire` to throw some. Nothing is drawn
  // when the viewer asks for reduced motion.
  import { onMount } from 'svelte';
  import { PAL, type PaletteKey } from '../art/palette';
  import { sheet, sheetUrl } from '../art/sheets';

  let {
    fire = 0,
    scale = 4,
    count = 70,
  }: {
    /** Bursts each time this changes (to anything but 0). */
    fire?: number;
    /** CSS px per art px. */
    scale?: number;
    /** Pieces per burst, from each side. */
    count?: number;
  } = $props();

  /** Light and shaded faces of each piece's colour. */
  const RAMPS: [PaletteKey, PaletteKey][] = [
    ['R1', 'R2'],
    ['Y1', 'Y2'],
    ['B2', 'B3'],
    ['G1', 'G2'],
    ['Q2', 'Q3'],
    ['F3', 'F4'],
    ['S0', 'S1'],
    ['K3', 'K4'],
  ];
  /** A piece's tumble: wide, square, narrow, square (art px). */
  const SHAPES: [number, number][] = [
    [3, 2],
    [2, 2],
    [1, 3],
    [2, 2],
  ];
  type Piece = { x: number; y: number; vx: number; vy: number; ramp: number; coin: boolean; phase: number; rate: number; life: number };

  let canvas = $state<HTMLCanvasElement>();
  let pieces: Piece[] = [];
  let frame = 0;
  let coinImage: HTMLImageElement | null = null;
  const COIN = sheet('coin-small');

  onMount(() => {
    coinImage = new Image();
    coinImage.src = sheetUrl('coin-small');
    return () => cancelAnimationFrame(frame);
  });

  let lastFire = 0;
  $effect(() => {
    if (fire && fire !== lastFire) {
      lastFire = fire;
      burst();
    }
  });

  /** Throws confetti: from both bottom corners (`sides`, the default) or down from the top. */
  export function burst(options: { from?: 'sides' | 'top'; count?: number } = {}) {
    if (!canvas || matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    const w = Math.ceil(innerWidth / scale);
    const h = Math.ceil(innerHeight / scale);
    if (canvas.width !== w || canvas.height !== h) {
      canvas.width = w;
      canvas.height = h;
    }
    canvas.style.width = `${w * scale}px`;
    canvas.style.height = `${h * scale}px`;
    const n = options.count ?? count;
    const speed = Math.sqrt(h) * 0.9;
    const add = (x: number, y: number, vx: number, vy: number) =>
      pieces.push({
        x,
        y,
        vx,
        vy,
        ramp: Math.floor(Math.random() * RAMPS.length),
        coin: Math.random() < 0.1,
        phase: Math.floor(Math.random() * 4),
        rate: 70 + Math.random() * 90,
        life: 0,
      });
    if (options.from === 'top') {
      for (let i = 0; i < n * 2; i++) add(Math.random() * w, -Math.random() * h * 0.3, (Math.random() - 0.5) * 2, Math.random() * 2);
    } else {
      for (const side of [0, 1]) {
        for (let i = 0; i < n; i++) {
          const angle = ((side ? 120 : 60) + (Math.random() - 0.5) * 50) * (Math.PI / 180);
          const v = speed * (0.55 + Math.random() * 0.6);
          add(side ? w : 0, h * 0.85, Math.cos(angle) * v, -Math.sin(angle) * v);
        }
      }
    }
    cancelAnimationFrame(frame);
    let last = performance.now();
    const tick = (now: number) => {
      // rAF's timestamp can be a touch earlier than `last` on the first frame
      const dt = Math.max(0, Math.min(50, now - last)) / 16.7;
      last = now;
      step(dt, now, w, h);
      if (pieces.length) frame = requestAnimationFrame(tick);
    };
    frame = requestAnimationFrame(tick);
  }

  function step(dt: number, now: number, w: number, h: number) {
    const ctx = canvas?.getContext('2d');
    if (!ctx) return;
    ctx.clearRect(0, 0, w, h);
    for (const p of pieces) {
      p.vy += 0.09 * dt;
      p.vx *= 0.985 ** dt;
      p.vy *= 0.985 ** dt;
      if (p.vy > 1.2) p.vy = 1.2; // flutter down slowly once it's falling
      p.vx += Math.sin(now / 300 + p.rate) * 0.02 * dt;
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      p.life += dt * 16.7;
      const turn = (p.phase + Math.floor(Math.max(0, p.life) / p.rate)) % SHAPES.length;
      const x = Math.round(p.x);
      const y = Math.round(p.y);
      if (p.coin && coinImage?.complete) {
        ctx.drawImage(coinImage, turn * COIN.w, 0, COIN.w, COIN.h, x - (COIN.w >> 1), y - (COIN.h >> 1), COIN.w, COIN.h);
        continue;
      }
      const [sw, sh] = SHAPES[turn];
      const [lit, shade] = RAMPS[p.ramp];
      ctx.fillStyle = PAL[turn === 2 ? shade : lit];
      ctx.fillRect(x, y, sw, sh);
      if (sw > 1 && sh > 1) {
        ctx.fillStyle = PAL[shade];
        ctx.fillRect(x + sw - 1, y + sh - 1, 1, 1);
      }
    }
    pieces = pieces.filter((p) => p.y < h + 10 && p.x > -10 && p.x < w + 10 && p.life < 9000);
  }
</script>

<div class="confetti" aria-hidden="true">
  <canvas bind:this={canvas} width="1" height="1"></canvas>
</div>

<style>
  .confetti {
    position: fixed;
    inset: 0;
    overflow: hidden;
    pointer-events: none;
    z-index: 50;
  }
  canvas {
    display: block;
    image-rendering: pixelated;
  }
</style>
