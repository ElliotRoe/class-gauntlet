<script lang="ts">
  // Castles on the projector: the whole screen is the battlefield. Castles
  // stand round a meadow joined by winding dirt roads; guards pace behind the
  // battlements and villagers mill about. The question sits on a big card in
  // the middle; once a Team answers right the card gets out of the way and the
  // teacher (or the Team's phones) picks a castle on the field. Every attack
  // winds up and lands hard: the cannon cranks up from behind the keep, aims
  // and fires; an arrow is drawn back and loosed; Rogues scamper down the road
  // and bash the walls; a war horn sounds and the Stampede thunders in.
  import { onDestroy } from 'svelte';
  import { Volume2, VolumeX } from '@lucide/svelte';
  import Rich from '../rich/Rich.svelte';
  import AnswerBlock from '../components/AnswerBlock.svelte';
  import CastleArt, { castleTones } from '../components/CastleArt.svelte';
  import CastleShield from '../castles/Shield.svelte';
  import Sprite from '../art/Sprite.svelte';
  import { playFrames, sheet, sheetUrl, tagRange } from '../art/sheets';
  import type { CastleColor } from '../game/castles/types';
  import TimerRing from '../components/TimerRing.svelte';
  import { alongRoad, ARC_HEIGHT, arcAt, arcPath, castleLayout, roads as roadsBetween, STAGE, type Point } from '../castles/battle';
  import * as sound from '../castles/sound';
  import { music } from '../music/player';
  import MusicButton from './MusicButton.svelte';
  import { pace } from '../castles/pace';
  import type { CastleView } from '../game/castles/views';
  import { BUILD_MS, stampedeAt, STAMPEDE_STREAK, type Weapon } from '../game/castles/types';
  import { host } from '../host.svelte';
  import { spacedCode } from '../protocol';
  import MoreTime from './MoreTime.svelte';
  import HostCountdown from './HostCountdown.svelte';
  import ReviewMisses from './ReviewMisses.svelte';
  import TeacherEntry from './TeacherEntry.svelte';
  import { answerText, matchKey } from '../game/answers';
  import { choiceOf, hostKey } from './keys';

  /** `embedded`: fill the element it's in instead of the whole window (the dev previews). */
  let { onsettings, embedded = false }: { onsettings: () => void; embedded?: boolean } = $props();

  // Pixel art: 1 art px = 10/3 stage units, so the field is 480×270 art px, drawn at
  // S CSS px per art px: the biggest scale that fits the screen and is still a whole
  // number of device pixels (so 1.5 on a retina screen), keeping every art pixel crisp.
  const ART = 10 / 3;
  let boxW = $state(1600);
  let boxH = $state(900);
  // State, not derived: the attack animations read it after the arena may have gone (on leaving mid-attack).
  let S = $state(1);
  $effect.pre(() => {
    const dpr = Math.max(1, Math.round(globalThis.devicePixelRatio || 1));
    S = Math.max(1, Math.floor(dpr * Math.min(boxW / (STAGE.width / ART), boxH / (STAGE.height / ART))) / dpr);
  });
  /** UI icons (health, horseshoes) at about half the field's scale. */
  const iconScale = $derived(Math.max(1, Math.round(S / 2)));
  // The cannon's drawing: its lifting arm (60×120) with the barrel's pivot on the platform, and the barrel (80×30).
  const CANNON = { mountPivot: { x: 30, y: 4 }, barrelPivot: { x: 33, y: 15 }, muzzle: { x: 77, y: 15 } };
  // On the castle's 240 canvas the arm is 96 wide (1.6× its drawing) and the barrel 90 long (1.12×).
  const MOUNT = 1.6;
  const BARREL = 1.12;

  const s = $derived(host.castles!);
  const v = $derived(host.castlesView!);
  const open = $derived(v.open);
  const phase = $derived(v.phase);
  const done = $derived(phase === 'FINAL' || phase === 'ENDED');
  const deadline = $derived(s.open?.deadline ?? null);
  const reduced = typeof matchMedia !== 'undefined' && matchMedia('(prefers-reduced-motion: reduce)').matches;
  let menuOpen = $state(false);
  let muted = $state(sound.isMuted());

  // ── Where everything stands (stage units: 1600 × 900) ─────────────────
  const playing = $derived(v.order.map((id) => v.castles.find((c) => c.id === id)).filter((c): c is CastleView => !!c));
  const layout = $derived(castleLayout(playing.length));
  const spots = $derived(layout.spots);
  /** Pixel castles are always 72 art px (their 240-unit canvas, whole). */
  const size = 240;
  const indexOf = (id: string | null | undefined) => playing.findIndex((c) => c.id === id);
  /** A point on a Castle's 240×240 drawing, on the stage. */
  const onCastle = (i: number, x: number, y: number): Point => ({ x: spots[i].x - size / 2 + (x / 240) * size, y: spots[i].y - size / 2 + (y / 240) * size });
  const foot = (i: number) => onCastle(i, 120, 236);
  const keepMiddle = (i: number) => onCastle(i, 120, 150);
  const roads = $derived(roadsBetween(spots.map((_, i) => foot(i))));

  // ── The roads and clearings, in pixels ────────────────────────────────
  let roadCanvas = $state<HTMLCanvasElement>();
  const EARTH = { edge: [0x7f, 0x4f, 0x30], dirt: [0xb0, 0x7a, 0x45], worn: [0xd9, 0xa8, 0x6a], lit: [0xec, 0xc9, 0x8e] } as const;
  $effect(() => {
    const canvas = roadCanvas;
    if (!canvas) return;
    const W = 480, H = 270;
    const layer = (fill: (set: (x: number, y: number) => void) => void) => {
      const mask = new Uint8Array(W * H);
      fill((x, y) => { x = Math.round(x); y = Math.round(y); if (x >= 0 && y >= 0 && x < W && y < H) mask[y * W + x] = 1; });
      return mask;
    };
    const brush = (set: (x: number, y: number) => void, cx: number, cy: number, r: number) => {
      for (let y = Math.floor(cy - r); y <= cy + r; y++) for (let x = Math.floor(cx - r); x <= cx + r; x++) if ((x + 0.5 - cx) ** 2 + (y + 0.5 - cy) ** 2 <= r * r) set(x, y);
    };
    const along = (set: (x: number, y: number) => void, r: number) => {
      for (const road of roads) for (let i = 0; i <= 240; i++) {
        const t = i / 240, u = 1 - t;
        brush(set, (u * u * road.from.x + 2 * u * t * road.control.x + t * t * road.to.x) / ART, (u * u * road.from.y + 2 * u * t * road.control.y + t * t * road.to.y) / ART, r);
      }
    };
    const clearing = (set: (x: number, y: number) => void, rx: number, ry: number) => {
      spots.forEach((_, i) => {
        const c = { x: foot(i).x / ART, y: (foot(i).y + size * 0.04) / ART };
        for (let y = Math.floor(c.y - ry); y <= c.y + ry; y++) for (let x = Math.floor(c.x - rx); x <= c.x + rx; x++) if (((x + 0.5 - c.x) / rx) ** 2 + ((y + 0.5 - c.y) / ry) ** 2 <= 1) set(x, y);
      });
    };
    const edge = layer((set) => { along(set, 5.25); clearing(set, (size * 0.6) / ART, (size * 0.125) / ART); });
    const dirt = layer((set) => { along(set, 3.9); clearing(set, (size * 0.575) / ART, (size * 0.105) / ART); });
    const worn = layer((set) => along(set, 1.2));
    const ctx = canvas.getContext('2d')!;
    const img = ctx.createImageData(W, H);
    for (let i = 0; i < W * H; i++) {
      const x = i % W, y = Math.floor(i / W);
      const c = worn[i] && (x + y) % 2 === 0 ? EARTH.worn : dirt[i] ? ((x * 7 + y * 13) % 29 === 0 ? EARTH.worn : EARTH.dirt) : edge[i] ? EARTH.edge : null;
      if (!c) continue;
      img.data.set([c[0], c[1], c[2], 255], i * 4);
    }
    ctx.putImageData(img, 0, 0);
  });

  // ── What the field shows: held back while an attack plays ─────────────
  let shown = $state.raw<CastleView[]>([]);
  let animating = $state(false);
  const shownOf = (id: string) => shown.find((c) => c.id === id) ?? v.castles.find((c) => c.id === id)!;
  let shaking = $state<Record<string, number>>({});
  let flashing = $state<string | null>(null);
  let quake = $state(0);
  let busyRogues = $state<string | null>(null);
  /** The cannon on show: which castle, whether it's up, where it aims, and whether it just fired. */
  let gun = $state<null | { castleId: string; up: boolean; aim: number; flip: boolean; recoil: boolean; spark: boolean }>(null);
  /** The barrel's drawn angle frame (every 15°), stepped towards `gun.aim`. */
  const barrelFrame = (deg: number) => (((Math.round(deg / 15) % 24) + 24) % 24);

  // ── Choosing a target on the field ────────────────────────────────────
  const chooser = $derived(phase === 'CHOOSING' ? (open?.earned?.teamId ?? null) : null);
  let stampedeMode = $state(false);
  $effect(() => {
    if (phase !== 'CHOOSING') stampedeMode = false;
  });
  const weapon = $derived<Weapon>(stampedeMode ? 'stampede' : (open?.earned?.weapon ?? 'cannon'));
  const targets = $derived(new Set(open?.targets ?? []));
  const pickable = $derived(new Set(v.noDevices && phase === 'CHOOSING' ? (open?.targets ?? []) : []));
  let aim = $state<string | null>(null);
  const aimPath = (fromId: string, toId: string, kind: Weapon) => {
    const a = indexOf(fromId);
    const b = indexOf(toId);
    if (a < 0 || b < 0) return '';
    if (kind === 'stampede' || kind === 'rogues') return roads.find((r) => (r.a === a && r.b === b) || (r.a === b && r.b === a))?.d ?? '';
    return arcPath(keepMiddle(a), keepMiddle(b), kind === 'arrow' ? ARC_HEIGHT.arrow : ARC_HEIGHT.cannon);
  };
  const aims = $derived(chooser ? (open?.targets ?? []).map((id) => ({ id, d: aimPath(chooser, id, weapon) })) : []);
  // The aim lines are dotted pixel paths on the art grid (480×270): each path is
  // sampled once per art pixel, and every `AIM_GAP`th sample gets a dot. The one
  // being aimed at marches (its dots step along a pixel at a time).
  const AIM_GAP = 7;
  let roadsSvg = $state<SVGSVGElement>();
  const aimSamples = $derived.by(() => {
    const svg = roadsSvg;
    if (!svg) return [];
    return aims.map(({ id, d }) => {
      const path = document.createElementNS('http://www.w3.org/2000/svg', 'path');
      path.setAttribute('d', d);
      svg.appendChild(path);
      const length = d ? path.getTotalLength() / ART : 0;
      const points: [number, number][] = [];
      for (let k = 0; k <= length; k++) {
        const p = path.getPointAtLength(k * ART);
        points.push([Math.round(p.x / ART), Math.round(p.y / ART)]);
      }
      path.remove();
      return { id, points };
    });
  });
  let march = $state(0);
  $effect(() => {
    if (reduced || !aim) return;
    const timer = setInterval(() => (march = (march + 1) % AIM_GAP), 110);
    return () => clearInterval(timer);
  });
  /**
   * Only the Castle being aimed at (hovered or focused, on the teacher's screen) gets its path, marching;
   * every Castle that may be hit is marked at its own foot instead (a sky-blue arc), so paths never
   * cross the field together.
   */
  const aimDots = (points: [number, number][], on: boolean) =>
    on ? points.filter((_, k) => (k + AIM_GAP - march) % AIM_GAP === 0 && k > 3 && k < points.length - 4) : [];
  function attack(id: string) {
    host.runCastles((e) => e.chooseFor(stampedeMode ? stampedeAt(id) : id));
  }

  // ── Effects layer: sprites flown across the stage ─────────────────────
  let layer: HTMLDivElement;
  const timers = new Set<number>();
  const wait = (ms: number) => new Promise<void>((resolve) => timers.add(window.setTimeout(resolve, (reduced ? Math.min(ms, 120) : ms) * pace.factor)));
  /** Runs `fn` after `ms` (stretched at half speed). */
  const later = (fn: () => void, ms: number) => timers.add(window.setTimeout(fn, ms * pace.factor));
  onDestroy(() => timers.forEach((t) => clearTimeout(t)));

  /** Which sheet each of the arena's sprites uses. */
  const SHEET: Record<string, string> = { debris: 'chip', cannonball: 'cannonball', arrow: 'arrow', herald: 'herald', archer: 'archer', horse: 'horse', rogue: 'rogue' };
  /** Puts a pixel sprite on the stage, centred on `at` (its width is fixed by its drawing). */
  function place(name: string, at: Point, _width: number, options: { flip?: boolean; style?: CastleColor; className?: string; frame?: number } = {}) {
    const key = SHEET[name] ?? name;
    const m = sheet(key);
    const el = document.createElement('div');
    el.className = `fx ${options.className ?? ''}`;
    const c = snap(at);
    el.setAttribute('style', `left: ${c.left}; top: ${c.top}; width: ${m.w * S}px; height: ${m.h * S}px; margin: ${-Math.floor(m.h / 2) * S}px 0 0 ${-Math.floor(m.w / 2) * S}px; background-image: url(${sheetUrl(key, options.style)}); background-size: ${m.w * m.frames.length * S}px ${m.h * S}px; background-position: ${-(options.frame ?? 0) * m.w * S}px 0; image-rendering: pixelated; ${options.flip ? 'transform: scaleX(-1);' : ''}`);
    el.dataset.sheet = key;
    layer?.append(el);
    return el;
  }
  /** Plays a tag of the sprite an element shows (looping, or once, optionally stretched to `ms`). */
  const cycle = (el: HTMLElement, tag: string, options: { loop?: boolean; ms?: number } = {}) => playFrames(el, el.dataset.sheet!, S, tagRange(el.dataset.sheet!, tag), options);
  const mirror = (flip: boolean) => (flip ? 'scaleX(-1)' : '');
  /** A stage point, snapped to the art-pixel grid, as CSS px. */
  const snap = (p: Point) => ({ left: `${Math.round(p.x / ART) * S}px`, top: `${Math.round(p.y / ART) * S}px` });
  const at = (p: Point) => snap(p);
  const ease = (name: string) => (t: number) => (name === 'ease-in' ? t * t : name === 'ease-out' ? 1 - (1 - t) * (1 - t) : name === 'ease-in-out' ? (t < 0.5 ? 2 * t * t : 1 - 2 * (1 - t) * (1 - t)) : t);
  /**
   * Moves an element through keyframes like Element.animate, but on the art-pixel grid: positions are
   * resampled every 40 ms (25 fps, like the sample film) and snapped to whole art pixels, held in between.
   */
  function animate(el: HTMLElement, keys: Keyframe[], ms: number, easing = 'linear') {
    const duration = reduced ? 1 : ms;
    const n = keys.length;
    const offs = keys.map((k, i) => (typeof k.offset === 'number' ? k.offset : n === 1 ? 0 : i / (n - 1)));
    const num = (k: Keyframe, prop: 'left' | 'top' | 'opacity') => (k[prop] === undefined ? null : parseFloat(String(k[prop])));
    const steps = Math.max(2, Math.round(ms / 40));
    const out: Keyframe[] = [];
    const e = ease(easing);
    for (let i = 0; i <= steps; i++) {
      const t = e(i / steps);
      let j = 0;
      while (j < n - 2 && t > offs[j + 1]) j++;
      const a = keys[j], b = keys[Math.min(j + 1, n - 1)];
      const span = offs[Math.min(j + 1, n - 1)] - offs[j] || 1;
      const u = Math.max(0, Math.min(1, (t - offs[j]) / span));
      const key: Keyframe = { offset: i / steps, easing: 'step-end' };
      for (const prop of ['left', 'top', 'opacity'] as const) {
        const x = num(a, prop), y = num(b, prop);
        if (x === null && y === null) continue;
        const v = x === null ? y! : y === null ? x : x + (y - x) * u;
        key[prop] = prop === 'opacity' ? v : `${Math.round(v / S) * S}px`;
      }
      const tr = (u < 1 ? a.transform : b.transform) ?? a.transform;
      if (tr !== undefined) key.transform = String(tr).replace(/translate\(-50%, -?\d+%\)\s*/g, '').trim() || 'none';
      out.push(key);
    }
    return el.animate(out, { duration, fill: 'forwards' }).finished.catch(() => {});
  }

  function shake(id: string, strength = 1) {
    shaking = { ...shaking, [id]: strength };
    later(() => (shaking = { ...shaking, [id]: 0 }), 550);
  }
  function rumble(strength: number) {
    quake = strength;
    later(() => (quake = 0), 600);
  }

  /** A cloud: dust or smoke, played frame by frame where it rises (the frames swell, lift and break up). */
  function cloud(name: 'dust' | 'boom', where: Point, width: number, ms = 900) {
    const key = name === 'boom' ? (width >= size * 0.45 ? 'boom' : 'puff') : width >= size * 0.6 ? 'dust-big' : 'dust-small';
    const m = sheet(key);
    const el = document.createElement('div');
    el.className = 'fx cloud';
    const c = snap(where);
    el.setAttribute('style', `left: ${c.left}; top: ${c.top}; width: ${m.w * S}px; height: ${m.h * S}px; margin: ${-m.pivot.y * S}px 0 0 ${-m.pivot.x * S}px; background-image: url(${sheetUrl(key)}); background-size: ${m.w * m.frames.length * S}px ${m.h * S}px; image-rendering: pixelated`);
    layer?.append(el);
    const play = playFrames(el, key, S, [0, m.frames.length - 1], { ms: reduced ? 1 : ms });
    void play.finished.catch(() => {}).then(() => el.remove());
  }

  /** A white-gold flash where something heavy lands. */
  function flare(where: Point, _width: number) {
    const m = sheet('flare');
    const el = document.createElement('div');
    el.className = 'fx flare';
    const c = snap(where);
    el.setAttribute('style', `left: ${c.left}; top: ${c.top}; width: ${m.w * S}px; height: ${m.h * S}px; margin: ${-Math.floor(m.h / 2) * S}px 0 0 ${-Math.floor(m.w / 2) * S}px; background-image: url(${sheetUrl('flare')}); background-size: ${m.w * m.frames.length * S}px ${m.h * S}px; image-rendering: pixelated`);
    layer?.append(el);
    void playFrames(el, 'flare', S, [0, m.frames.length - 1], { ms: reduced ? 1 : 380 }).finished.catch(() => {}).then(() => el.remove());
  }

  /** Stones knocked flying out of a castle, tumbling. */
  function debris(where: Point, count: number, spread = 1) {
    for (let k = 0; k < count; k++) {
      const el = place('debris', where, 0);
      cycle(el, 'tumble', { loop: true });
      const dx = (Math.random() - 0.5) * size * 1.4 * spread;
      const up = size * (0.35 + Math.random() * 0.4) * spread;
      const keys = Array.from({ length: 13 }, (_, i) => {
        const t = i / 12;
        const x = where.x + dx * t;
        const y = where.y - up * 4 * t * (1 - t) + size * 0.3 * t;
        return { left: at({ x, y }).left, top: at({ x, y }).top, opacity: t > 0.85 ? (1 - t) * 6 : 1 };
      });
      void animate(el, keys, 800 + Math.random() * 300).then(() => el.remove());
    }
  }

  /** What the attack playing now does when it lands: whether it destroys the castle, and whether that leaves one standing. */
  let impact = { destroyed: false, last: false };
  /** The music for a blow landing: the weapon's hit, or a castle falling (kindly), or the last castle standing. */
  function hitSting(hit: string | null) {
    if (impact.destroyed) music.sting(impact.last ? 'last-standing' : 'destroyed');
    else if (hit) music.sting(hit);
  }

  /** The hit lands on a castle: heavy, with dust and stones; or it bounces off the Shield. `hit` is the weapon's sting. */
  async function land(targetId: string, where: Point, blocked: boolean, heavy: number, hit: string | null = null) {
    const i = indexOf(targetId);
    if (blocked) {
      flashing = targetId;
      sound.shieldHit();
      music.sting('shield-block');
      cloud('boom', where, size * 0.5, 700);
      rumble(0.6);
      await wait(700);
      flashing = null;
      return;
    }
    sound.crash(heavy);
    hitSting(hit);
    flare(where, size * (0.7 + 0.3 * heavy));
    cloud('boom', where, size * (0.6 + 0.3 * heavy), 1000);
    cloud('dust', onCastle(i, 120, 222), size * (0.9 + 0.4 * heavy), 1400);
    debris(where, Math.round(4 + 3 * heavy), heavy);
    shake(targetId, heavy);
    rumble(heavy);
  }

  /** Lets the field catch up: bricks fall, castles crumble, Shields come up or go. */
  function catchUp() {
    shown = host.castlesView?.castles ?? shown;
    tellLanded();
  }
  /** The attack has landed on the big screen: phones may now show what it did (they show it incoming till then). */
  function tellLanded() {
    if (host.castles?.phase === 'RESULT' && host.castles.open?.result?.landed === false) host.runCastles((e) => e.landed());
  }

  // ── The attacks ────────────────────────────────────────────────────────
  async function fireCannon(attackerId: string, targetId: string, blocked: boolean, heavy: number) {
    const a = indexOf(attackerId);
    const b = indexOf(targetId);
    const flip = spots[b].x < spots[a].x;
    // The barrel's pivot, once the arm is up: the platform's pivot point, at the top of the keep.
    const mountTop = 4;
    const pivot = onCastle(a, 120 - 48 + CANNON.mountPivot.x * MOUNT, mountTop + CANNON.mountPivot.y * MOUNT);
    const hit = blocked ? { x: spots[b].x + (spots[a].x < spots[b].x ? -1 : 1) * size * 0.55, y: keepMiddle(b).y } : keepMiddle(b);
    const launch = arcAt(pivot, hit, ARC_HEIGHT.cannon, 0).angle;
    const local = flip ? 180 - launch : launch;
    const aimAngle = ((local + 540) % 360) - 180;

    gun = { castleId: attackerId, up: false, aim: 0, flip, recoil: false, spark: false };
    await wait(60);
    sound.crank(1.6);
    gun = { ...gun, up: true };
    await wait(1000);
    // Swing up through the drawn angles, a frame at a time.
    for (let k = 1; k <= 7; k++) {
      gun = { ...gun, aim: (aimAngle * k) / 7 };
      await wait(100);
    }
    gun = { ...gun, spark: true };
    sound.fuse(0.6);
    await wait(650);
    // Fire.
    sound.boom();
    music.sting('cannon-fire');
    gun = { ...gun, recoil: true, spark: false };
    rumble(0.5);
    const barrelLength = (CANNON.muzzle.x - CANNON.barrelPivot.x) * BARREL * (size / 240);
    const radians = (launch * Math.PI) / 180;
    const muzzle = { x: pivot.x + Math.cos(radians) * barrelLength, y: pivot.y + Math.sin(radians) * barrelLength };
    cloud('boom', muzzle, size * 0.3, 600);
    const ball = place('cannonball', muzzle, size * 0.11);
    sound.whistle(1.15);
    const frames = Array.from({ length: 31 }, (_, i) => ({ ...at(arcAt(muzzle, hit, ARC_HEIGHT.cannon, i / 30)), transform: 'translate(-50%, -50%)' }));
    await animate(ball, frames, 1150);
    ball.remove();
    await land(targetId, hit, blocked, heavy, 'cannon-hit');
    catchUp();
    await wait(500);
    gun = { ...gun, up: false, recoil: false };
    await wait(700);
    gun = null;
  }

  async function loose(attackerId: string, targetId: string, blocked: boolean, heavy: number, style: CastleColor) {
    const a = indexOf(attackerId);
    const b = indexOf(targetId);
    // The archer stands up on the battlements of the tower nearer the target, against open sky,
    // and the Arrow leaves his bow (a little in front of his middle, at the grip), not a window.
    const leftwards = spots[b].x < spots[a].x;
    const archerAt = onCastle(a, leftwards ? 44 : 196, 56);
    const archer = place('archer', archerAt, size * 0.3, { flip: leftwards, style });
    const from = { x: archerAt.x + (leftwards ? -1 : 1) * 16, y: archerAt.y - 3 };
    const hit = blocked ? { x: spots[b].x + (spots[a].x < spots[b].x ? -1 : 1) * size * 0.55, y: keepMiddle(b).y } : keepMiddle(b);
    const launch = arcAt(from, hit, ARC_HEIGHT.arrow, 0).angle;
    cycle(archer, 'draw', { ms: 800 });
    const arrowFrame = (deg: number) => (((Math.round(deg / 15) % 24) + 24) % 24);
    const arrow = place('arrow', from, size * 0.32, { style, frame: arrowFrame(launch) });
    const radians = (launch * Math.PI) / 180;
    // Drawn back along the line of fire, quivering, then loosed.
    sound.creak(0.8);
    await animate(arrow, [
      { ...at(from) },
      { ...at({ x: from.x - Math.cos(radians) * size * 0.1, y: from.y - Math.sin(radians) * size * 0.1 }) },
    ], 800, 'ease-in');
    await wait(150);
    cycle(archer, 'loose');
    sound.loose();
    const start = { x: from.x - Math.cos(radians) * size * 0.1, y: from.y - Math.sin(radians) * size * 0.1 };
    const m = sheet('arrow');
    const steps = 18;
    const flight = Array.from({ length: steps + 1 }, (_, i) => {
      const t = (i / steps) ** 2;
      const p = arcAt(start, hit, ARC_HEIGHT.arrow, t);
      return { ...at(p), backgroundPosition: `${-arrowFrame(p.angle) * m.w * S}px 0`, offset: i / steps, easing: 'step-end' };
    });
    await arrow.animate(flight, { duration: reduced ? 1 : 700, fill: 'forwards' }).finished.catch(() => {});
    archer.remove();
    if (blocked) arrow.remove();
    else sound.thunk();
    await land(targetId, hit, blocked, heavy, 'arrow-hit');
    catchUp();
    await wait(400);
    void animate(arrow, [{ opacity: 1 }, { opacity: 0 }], 500).then(() => arrow.remove());
  }

  /**
   * Ground attacks (a Stampede, Rogues) come down the road, then leave it for
   * the castle's wall on the side the road arrives from, and strike there:
   * low on that wall, or on the Shield's cylinder in front of it. They never
   * stop on the name label below the castle.
   */
  function groundRoute(a: number, b: number, blocked: boolean) {
    const near = alongRoad(roads, a, b, 0.7);
    const side = Math.abs(near.x - spots[b].x) > 2 ? Math.sign(near.x - spots[b].x) : spots[a].x <= spots[b].x ? -1 : 1;
    // On the castle's 240 canvas: its walls span x 16–224, the Shield's cylinder x −10–250; the ground line is y 228.
    const reach = blocked ? 132 : 104;
    const hit = onCastle(b, 120 + side * reach, blocked ? 170 : 198);
    /** Where an attacker in lane `lane` (castle units, across the road) stands when it strikes. */
    const stand = (lane: number) => onCastle(b, 120 + side * (reach + 24 + Math.abs(lane) * 0.4), 226 + lane * 0.5);
    /** An attacker's feet `u` of the way (0–1) from its own gate to where it strikes. */
    const at = (u: number, lane: number): Point => {
      const off = (lane / 240) * size;
      if (u <= 0.75) {
        const p = alongRoad(roads, a, b, (u / 0.75) * 0.7);
        const r = (p.angle * Math.PI) / 180;
        return { x: p.x - Math.sin(r) * off, y: p.y + Math.cos(r) * off };
      }
      const r = (near.angle * Math.PI) / 180;
      const from = { x: near.x - Math.sin(r) * off, y: near.y + Math.cos(r) * off };
      const to = stand(lane);
      const k = (u - 0.75) / 0.25;
      return { x: from.x + (to.x - from.x) * k, y: from.y + (to.y - from.y) * k };
    };
    return { side, hit, stand, at };
  }
  /**
   * Whether feet at `p` would be behind some castle's stonework (its walls span x 16–224 of the
   * 240 canvas; from the tower tops down to the ground line, y 228): a traveller there is hidden
   * until it clears the corner, never drawn over the battlements.
   */
  const behindStone = (p: Point) => spots.some((c) => Math.abs(p.x - c.x) < 104 && p.y > c.y - 70 && p.y < c.y + 104);
  /** Which way a traveller faces at step i of a route of points: the way it's going (flip = leftwards). */
  const facing = (points: Point[], i: number, fallback: boolean) => {
    for (let j = i; j < points.length - 1; j++) {
      const dx = points[j + 1].x - points[j].x;
      if (Math.abs(dx) > 0.5) return dx < 0;
    }
    return fallback;
  };

  async function stampede(attackerId: string, targetId: string, blocked: boolean, heavy: number, style: CastleColor) {
    const a = indexOf(attackerId);
    const b = indexOf(targetId);
    const route = groundRoute(a, b, blocked);
    // Riders face the wall they charge: on its right side they ride leftwards.
    const flip = route.side === 1;
    // The war horn: a herald on the walls, then the charge.
    const heraldFlip = spots[b].x < spots[a].x;
    const herald = place('herald', onCastle(a, heraldFlip ? 196 : 44, 70), size * 0.3, { flip: heraldFlip, style });
    later(() => cycle(herald, 'blow', { loop: true }), 400);
    void animate(herald, [{ transform: `translate(-50%, 0%) ${mirror(heraldFlip)}`, opacity: 0 }, { transform: `translate(-50%, -50%) ${mirror(heraldFlip)}`, opacity: 1 }], 400, 'ease-out');
    sound.warHorn();
    await wait(1700);
    sound.thunder(2.6);
    music.sting('stampede-charge');
    const riders = 5;
    const run = 1700;
    const lift = size * 0.15; // from a horse's hooves to the middle of its picture
    const impacts: Promise<void>[] = [];
    for (let k = 0; k < riders; k++) {
      const lane = (k - (riders - 1) / 2) * 16;
      const horse = place('horse', route.at(0, lane), size * 0.46, { flip, style, className: 'runner' });
      cycle(horse, 'gallop', { loop: true });
      const steps = 40;
      const strike = route.stand(lane);
      // Down the road and up to the wall, galloping (a bob each stride); then wheeling away into the dust.
      // Turning as the road turns, and out of sight while the road runs behind a castle.
      const feet = Array.from({ length: steps + 1 }, (_, i) => route.at(i / steps, lane));
      const frames = feet.map((p, i) => {
        const bob = Math.abs(Math.sin(i * 1.3)) * 9;
        return { ...at({ x: p.x, y: p.y - lift - bob }), transform: `translate(-50%, -50%) ${mirror(facing(feet, i, flip))}`, opacity: behindStone(p) ? 0 : 1, easing: 'linear' };
      });
      const away = { x: strike.x + route.side * size * 0.25, y: strike.y + size * 0.18 };
      const start = k * 260;
      impacts.push(
        (async () => {
          await wait(start);
          // Dust kicks up behind each rider as it runs.
          for (let d = 1; d < 6; d++) if (!behindStone(route.at(d / 6, lane))) later(() => cloud('dust', route.at(d / 6, lane), size * 0.32, 800), start + (d / 6) * run);
          await animate(horse, frames, run);
          await animate(horse, [
            { ...at({ x: strike.x, y: strike.y - lift }), transform: `translate(-50%, -50%) ${mirror(!flip)}`, opacity: 1 },
            { ...at({ x: away.x, y: away.y - lift }), transform: `translate(-50%, -50%) ${mirror(!flip)}`, opacity: 0 },
          ], 500, 'ease-in');
          horse.remove();
        })(),
      );
      // Each rider's hit, right where it strikes the wall: a big poof of dust, and the castle feels it.
      later(() => {
        const where = { x: route.hit.x, y: route.hit.y + (lane / 240) * size * 0.6 };
        if (blocked) {
          flashing = targetId;
          sound.shieldHit();
          if (k === 0) music.sting('shield-block');
          cloud('dust', where, size * 0.7, 1000);
        } else {
          sound.crash(0.7);
          // The first rider to reach the wall gets the music; a castle falling waits for the last blow (land, below).
          if (k === 0) music.sting('stampede-hit');
          flare(where, size * 0.5);
          cloud('dust', where, size * 0.8, 1300);
          debris(where, 2, 0.7);
          shake(targetId, 0.9);
          rumble(0.7);
        }
      }, reduced ? 0 : start + run);
    }
    void animate(herald, [{ opacity: 1 }, { opacity: 0 }], 600).then(() => herald.remove());
    await Promise.all(impacts);
    flashing = null;
    if (!blocked && heavy > 1.2) await land(targetId, route.hit, false, heavy);
    catchUp();
  }

  async function rogues(attackerId: string, targetId: string, blocked: boolean, heavy: number, style: CastleColor) {
    const a = indexOf(attackerId);
    const b = indexOf(targetId);
    const route = groundRoute(a, b, blocked);
    // They face the wall they bash: on its right side they face left.
    const flip = route.side === 1;
    busyRogues = attackerId;
    sound.scamper(1.8);
    const lift = size * 0.15; // from a Rogue's feet to the middle of its picture
    const band = [0, 1, 2, 3].map((k) => {
      const lane = (k - 1.5) * 18;
      const el = place('rogue', route.at(0, lane), size * 0.2, { flip, style, className: 'runner' });
      cycle(el, 'run', { loop: true });
      return { el, lane, lag: k * 110 };
    });
    const run = 1700;
    // Scrappy little hops down the road and over to the wall.
    const hop = (k: number, lane: number, there: boolean) => {
      const feet = Array.from({ length: 33 }, (_, i) => route.at(there ? i / 32 : 1 - i / 32, lane));
      return feet.map((p, i) => {
        const h = Math.abs(Math.sin(i * 0.9 + k)) * 14;
        // Facing the way they run, and hidden while the road runs behind a castle.
        return { ...at({ x: p.x, y: p.y - lift - h }), transform: `translate(-50%, -50%) ${mirror(facing(feet, i, there ? flip : !flip))}`, opacity: behindStone(p) ? 0 : 1 };
      });
    };
    await Promise.all(band.map(async (r, k) => {
      await wait(r.lag);
      await animate(r.el, hop(k, r.lane, true), run);
    }));
    // Bash, bash, bash: each Rogue lunges at the wall, and the dust flies where the clubs land.
    for (const r of band) r.el.getAnimations().forEach((x) => (x.effect as KeyframeEffect | null)?.getKeyframes().some((k) => 'backgroundPosition' in k) && x.cancel());
    for (let swing = 0; swing < 3; swing++) {
      for (const r of band) {
        cycle(r.el, 'bash', { ms: 260 });
        const stand = route.stand(r.lane);
        const lunge = { x: stand.x - route.side * size * 0.06, y: stand.y };
        void animate(r.el, [
          { ...at({ x: stand.x, y: stand.y - lift }) },
          { ...at({ x: lunge.x, y: lunge.y - lift }), offset: 0.4 },
          { ...at({ x: stand.x, y: stand.y - lift }) },
        ], 260, 'ease-in-out');
      }
      await wait(110);
      if (blocked) {
        flashing = targetId;
        sound.shieldHit();
        if (swing === 0) music.sting('shield-block');
        cloud('dust', route.hit, size * 0.3, 500);
      } else {
        sound.bonk();
        if (swing === 0) music.sting('rogues-bash');
        cloud('dust', route.hit, size * 0.38, 650);
        shake(targetId, 0.4);
        if (swing === 2) {
          debris(route.hit, 3, 0.5);
          sound.crash(heavy * 0.6);
          hitSting(null);
          catchUp();
        }
      }
      await wait(280);
    }
    flashing = null;
    catchUp();
    // And scamper home, slamming the door behind them.
    for (const r of band) cycle(r.el, 'run', { loop: true });
    sound.homecoming();
    await Promise.all(band.map(async (r, k) => {
      await wait(r.lag / 2);
      await animate(r.el, hop(k, r.lane, false), 1200);
      r.el.remove();
    }));
    busyRogues = null;
  }


  // Each change to the game: sounds for a new moment, and each new result played once. While an attack
  // plays the field keeps showing the castles as they were; it catches up when the blow lands.
  let played = '';
  let lastPhase = '';
  /** The first look: whatever result is already up (after a reload, say) is shown as it is, not played again. */
  let first = true;
  $effect(() => {
    const view = v;
    const r = view.open?.result;
    const entering = view.phase !== lastPhase;
    // With the music on, Hear Ye! and Crowned! (GameMusic) mark these moments; the effects stand in when it's off.
    const bare = music.muted;
    const was = lastPhase;
    lastPhase = view.phase;
    if (entering && view.phase === 'BUILDING') startBuilding();
    if (entering && was === 'BUILDING') {
      // The horn: the castles are built (or the teacher skipped) and the first question is up. It ends the construction bed itself.
      if (view.phase === 'ANSWERING') {
        stopLoop = null;
        sound.horn();
      }
      stopBuilding();
    } else if (entering && view.phase === 'ANSWERING' && bare) sound.chime();
    if (entering && view.phase === 'FINAL' && bare) sound.fanfare();
    // Not twice in a row: the castle hit last turn is greyed out while the Team aims (after Huzzah!).
    const barred = s.lastTargetId && view.castles.find((c) => c.id === s.lastTargetId && !c.rogue);
    if (entering && view.phase === 'CHOOSING' && was && barred && open?.targets && !open.targets.includes(barred.id)) later(() => music.sting('not-twice'), 1400);
    const key = r ? `${view.open?.turnTeamId}:${s.open?.index}:${s.deckPos}:${r.kind}:${r.targetId}` : '';
    if (first) {
      first = false;
      played = key;
    }
    if (view.phase === 'RESULT' && r && key !== played) {
      played = key;
      if (r.kind === 'shield') {
        sound.shieldUp();
        music.sting('shield-up');
      }
      impact = { destroyed: !!r.destroyed, last: r.destroyed && view.castles.filter((c) => c.inGame && !c.rogue).length === 1 };
      if (r.kind !== 'missed' && r.kind !== 'shield' && r.teamId && r.targetId && r.weapon) {
        animating = true;
        const style: CastleColor = view.castles.find((c) => c.id === r.teamId)!.color;
        const heavy = r.destroyed ? 1.5 : r.weapon === 'stampede' ? 1.3 : r.weapon === 'cannon' ? 1 : 0.7;
        const blocked = r.kind === 'blocked';
        const play =
          r.weapon === 'cannon'
            ? fireCannon(r.teamId, r.targetId, blocked, heavy)
            : r.weapon === 'arrow'
              ? loose(r.teamId, r.targetId, blocked, heavy, style)
              : r.weapon === 'stampede'
                ? stampede(r.teamId, r.targetId, blocked, heavy, style)
                : rogues(r.teamId, r.targetId, blocked, heavy, style);
        void play.finally(() => {
          catchUp();
          animating = false;
        });
        return;
      }
    }
    if (!animating) {
      shown = view.castles;
      // Nothing flying (a reload mid-result, say): phones needn't wait for it.
      if (view.phase === 'RESULT') queueMicrotask(tellLanded);
    }
  });

  // ── The scenery past field-wide, out to the screen's edges ────────────
  /** The backdrop covers the whole screen (and a little more, for the quake); its tiles line up with field x 0. */
  const beyond = $derived.by(() => {
    const px = Math.ceil((boxW - 480 * S) / 2) + 40;
    const py = Math.ceil((boxH - 270 * S) / 2) + 40;
    const url = (name: string) => `url(${sheetUrl(name)})`;
    const skyTop = py - 68 * S;
    return [
      `left: ${-px}px; top: ${-py}px; width: ${480 * S + 2 * px}px; height: ${270 * S + 2 * py}px`,
      `background-image: ${url('forest-edge')}, ${url('sky-strip')}, linear-gradient(#6a66a8, #6a66a8), ${url('forest')}`,
      `background-size: ${96 * S}px ${96 * S}px, ${2 * S}px ${124 * S}px, 100% ${Math.max(0, skyTop + S)}px, ${96 * S}px ${64 * S}px`,
      `background-position: ${px}px ${py + 24 * S}px, ${px}px ${skyTop}px, 0 0, ${px}px ${py + 120 * S}px`,
      `background-repeat: repeat-x, repeat-x, no-repeat, repeat`,
    ].join('; ');
  });

  // ── The building intro: the castles go up before the first question ───
  const building = $derived(phase === 'BUILDING');
  /** How far into the build the field was when it started showing it (ms), so a reload mid-build carries on from there. */
  let builtAlready = $state(0);
  let stopLoop: (() => void) | null = null;
  let grunts = 0;
  function startBuilding() {
    const left = Math.max(0, (s.buildingUntil ?? Date.now()) - Date.now());
    builtAlready = Math.max(0, BUILD_MS - left);
    stopLoop?.();
    stopLoop = sound.buildIntro(left / 1000);
    window.clearInterval(grunts);
    grunts = window.setInterval(() => Math.random() < 0.45 && sound.workerGrunt(), 700);
  }
  function stopBuilding() {
    stopLoop?.();
    stopLoop = null;
    window.clearInterval(grunts);
  }
  onDestroy(stopBuilding);
  /** Each castle's crew: what they carry or do, where they start and run to (art px on its 72×72 canvas), and their timing. */
  const crew = [
    { tag: 'stone', x: -16, y: 53, run: 34, ms: 2600, delay: 0 },
    { tag: 'plank', x: 62, y: 54, run: -36, ms: 3000, delay: -900 },
    { tag: 'hammer', x: -4, y: 54, run: 0, ms: 0, delay: 0 },
    { tag: 'hammer', x: 44, y: 26, run: 0, ms: 0, delay: -200, flip: true },
    { tag: 'walk', x: 70, y: 53, run: -20, ms: 2200, delay: -1500 },
  ];

  // ── Keeping the question card off the answering castle ────────────────
  /** Room the card leaves at the top of the field (under the HUD) and at the bottom, in stage units. */
  const CARD_TOP = 70;
  const CARD_BOTTOM = 8;
  /** The card is never taller than the field, so its answer row and buttons stay on screen. */
  const cardMax = $derived(((STAGE.height - CARD_TOP - CARD_BOTTOM) * S) / ART);
  /** The clear middle of the field (battle.ts keeps every Castle, name and stat out of it): the card and banner go there, sized to fit it. */
  const free = $derived(layout.free);
  /** Too short for the card's usual stack (six or more Teams): the card lays out in two columns across the band. */
  const band = $derived(free.y1 - free.y0 < 330);
  const middleStyle = $derived(
    `left: ${(((free.x0 + free.x1) / 2) / STAGE.width) * 100}%; top: ${(((free.y0 + free.y1) / 2) / STAGE.height) * 100}%; --free-w: ${((free.x1 - free.x0) / STAGE.width) * 100}cqw; --free-h: ${(((free.y1 - free.y0) * S) / ART)}px`,
  );
  /** A Castle with no sky above its flags (or with the teacher's choices there) wears its Answering / Aiming label on its nameplate. */
  const labelOnName = (i: number, castleId: string) => spots[i].y < 300 || (phase === 'CHOOSING' && chooser === castleId && v.noDevices && !!(open?.canShield || open?.canStampede));

  // ── Words ─────────────────────────────────────────────────────────────
  const verb: Record<Weapon, string> = { cannon: 'fire the cannon', arrow: 'loose an arrow', rogues: 'send the Rogues', stampede: 'STAMPEDE' };
  const worth: Record<Weapon, number> = { cannon: 2, arrow: 1, rogues: 1, stampede: 4 };
  const headline = $derived.by(() => {
    if (!open) return '';
    const r = open.result;
    if (phase === 'CHOOSING') return `${open.earned?.teamName} got it!`;
    if (!r) return '';
    if (animating)
      return r.weapon === 'stampede'
        ? `${r.teamName}: STAMPEDE!`
        : r.weapon === 'rogues'
          ? `${r.teamName} charge ${r.targetName}!`
          : r.weapon === 'arrow'
            ? `${r.teamName} loose an arrow at ${r.targetName}`
            : `${r.teamName} fire at ${r.targetName}!`;
    if (r.kind === 'missed') return 'Nobody got that one';
    if (r.kind === 'shield') return `${r.teamName} raised a Shield!`;
    if (r.kind === 'blocked') return `${r.targetName}’s Shield held!`;
    if (r.destroyed && lastOne) return `${lastOne.name}: the last castle standing!`;
    if (r.destroyed) return `${r.targetName}’s castle has fallen!`;
    return `${r.teamName} knocked ${r.bricks === 1 ? 'a brick' : `${r.bricks} bricks`} out of ${r.targetName}`;
  });
  /**
   * The third right answer: all three horseshoes show lit for a beat (EARN_HOLD_MS) before they
   * give way to the Stampede badge, so the class sees what earned it.
   */
  const EARN_HOLD_MS = 1200;
  let earning = $state(new Set<string>());
  let savedBefore = new Map<string, number>();
  $effect(() => {
    const now = new Map(v.castles.map((c) => [c.id, c.stampedes]));
    for (const [id, n] of now) {
      if (n > (savedBefore.get(id) ?? n)) {
        earning = new Set([...earning, id]);
        later(() => (earning = new Set([...earning].filter((x) => x !== id))), EARN_HOLD_MS);
      }
    }
    savedBefore = now;
  });
  /** Once a castle falls and only one still stands: that one. The game is won; Next shows the standings. */
  const lastOne = $derived.by(() => {
    if (phase !== 'RESULT' || !open?.result?.destroyed) return null;
    const up = v.castles.filter((c) => c.inGame && !c.rogue);
    return up.length === 1 ? up[0] : null;
  });
  const letter = (i: number) => String.fromCharCode(65 + i);
  const teamTone = (id: string | null | undefined) => {
    const castle = v.castles.find((c) => c.id === id);
    return castle ? castleTones[castle.color].main : 'var(--or)';
  };

  /** While the Countdown before the question runs: when it ends. */
  const countdownUntil = $derived(phase === 'ANSWERING' && open?.countdownMs != null ? (s.open?.countdownUntil ?? null) : null);

  function onkeydown(event: KeyboardEvent) {
    if (event.target instanceof HTMLInputElement || event.target instanceof HTMLTextAreaElement) return;
    const key = hostKey(event);
    if (countdownUntil !== null && key?.kind === 'next') {
      event.preventDefault();
      host.runCastles((e) => e.skipCountdown());
      return;
    }
    // With no student devices, A–D (or 1–4) enter the choice the Team said.
    if (v.noDevices && phase === 'ANSWERING' && open && !open.kind && countdownUntil === null) {
      const choice = choiceOf(key, open.choices.length);
      if (choice !== null && choice !== open.crossedOut) {
        event.preventDefault();
        host.runCastles((e) => e.answerFor(choice));
        return;
      }
    }
    if (phase === 'RESULT' && !animating && (event.key === 'Enter' || event.key === 'ArrowRight' || event.key === ' ')) {
      event.preventDefault();
      host.runCastles((e) => e.next());
    }
  }

  function toggleSound() {
    muted = !muted;
    sound.setMuted(muted);
  }
</script>

<svelte:window {onkeydown} />

{#snippet cannonArm()}
  {#if gun}
    <!-- The arm (30×57) rises from behind the keep; the barrel (42×42, every 15°) turns on its pivot (15, 1). -->
    <span class="cannon" class:up={gun.up} class:flip={gun.flip} style="--s: {S}px">
      <Sprite name="cannon-mount" scale={S} />
      <span class="barrel" class:recoil={gun.recoil} style="left: {(15 - 21) * S}px; top: {(1 - 21) * S}px; --dx: {-Math.round(Math.cos((gun.aim * Math.PI) / 180) * 3) * S}px; --dy: {-Math.round(Math.sin((gun.aim * Math.PI) / 180) * 3) * S}px">
        <Sprite name="cannon-barrel" scale={S} frame={barrelFrame(gun.aim)} />
        {#if gun.spark}
          <Sprite name="fuse-spark" scale={S} tag="*" loop style="position: absolute; left: {(21 - 4 - Math.round(Math.cos((gun.aim * Math.PI) / 180) * 9)) * S}px; top: {(21 - 7 - Math.round(Math.sin((gun.aim * Math.PI) / 180) * 9)) * S}px" />
        {/if}
      </span>
    </span>
  {/if}
{/snippet}

<div class="battlefield" class:embedded bind:clientWidth={boxW} bind:clientHeight={boxH}>
  <div class="stage" class:quake={quake > 0} style="--quake: {quake}; width: {480 * S}px; height: {270 * S}px">
    <!-- The same scenery carries on past the field, filling whatever margin the whole-number scale leaves. -->
    <!-- Past field-wide, to the screen's edges: the plain sky, the tree line and a forest that tiles both ways (art/castles: sky-strip, forest-edge, forest). -->
    <div class="beyond" aria-hidden="true" style={beyond}></div>
    <div class="surround" aria-hidden="true" style="left: {-120 * S}px; top: {-68 * S}px"><Sprite name="field-wide" scale={S} /></div>
    <div class="field" aria-hidden="true"><Sprite name="field" scale={S} /></div>
    <canvas class="roads-px" width="480" height="270" bind:this={roadCanvas} aria-hidden="true"></canvas>

    <svg class="roads" viewBox="0 0 {STAGE.width / ART} {STAGE.height / ART}" shape-rendering="crispEdges" bind:this={roadsSvg} aria-hidden="true">
      {#each aimSamples as a (a.id)}
        {@const on = aim === a.id}
        <g class="aim" class:on>
          {#each aimDots(a.points, on) as [x, y], k (k)}
            {#if on}
              <rect x={x - 1} y={y - 1} width="3" height="3" fill="#2f74d8" /><rect x={x - 1} y={y - 1} width="2" height="2" fill="#ecfcff" />
            {:else}
              <rect x={x - 1} y={y - 1} width="2" height="2" fill="#2f74d8" /><rect x={x - 1} y={y - 1} width="1" height="1" fill="#a6e6ff" />
            {/if}
          {/each}
        </g>
      {/each}
    </svg>

    {#each playing as castle, i (castle.id)}
      {@const look = shownOf(castle.id)}
      {@const now = (phase === 'ANSWERING' || phase === 'CHOOSING') && (open?.earned?.teamId ?? open?.answeringTeamId) === castle.id}
      {@const canPick = pickable.has(castle.id)}
      <div
        class="castle"
        class:building
        class:west={layout.statsWest[i]}
        class:now
        class:pick={canPick}
        class:dim={phase === 'CHOOSING' && !!chooser && castle.id !== chooser && !targets.has(castle.id)}
        style="left: {at(spots[i]).left}; top: {at(spots[i]).top}; width: {72 * S}px; --tone: {castleTones[castle.color].main}; --shake: {shaking[castle.id] ?? 0}; --s: {S}px; --built: {-builtAlready - i * 120}ms"
      >
        {#if now || (canPick && aim === castle.id)}
          <span class="pool" aria-hidden="true"><Sprite name="glow-ring" scale={S} color={now ? castle.color : 'sky'} tag="pulse" loop /></span>
          <span class="pool front" aria-hidden="true"><Sprite name="glow-ring" scale={S} color={now ? castle.color : 'sky'} tag="pulse" loop /></span>
        {:else if phase === 'CHOOSING' && targets.has(castle.id) && !look.rogue}
          <!-- A Castle that may be hit: a still sky-blue ring at its own foot (the one being aimed at gets the pulsing ring). -->
          <span class="pool" aria-hidden="true"><Sprite name="glow-ring" scale={S} color="sky" frame={0} /></span>
          <span class="pool front" aria-hidden="true"><Sprite name="glow-ring" scale={S} color="sky" frame={0} /></span>
        {/if}
        <svelte:element
          this={canPick ? 'button' : 'div'}
          class="art"
          class:shake={(shaking[castle.id] ?? 0) > 0}
          onclick={canPick ? () => attack(castle.id) : undefined}
          onmouseenter={() => canPick && (aim = castle.id)}
          onmouseleave={() => aim === castle.id && (aim = null)}
          onfocus={() => canPick && (aim = castle.id)}
          onblur={() => aim === castle.id && (aim = null)}
          aria-label={canPick ? `${stampedeMode ? 'Stampede' : 'Attack'} ${castle.name}` : undefined}
          role={canPick ? undefined : 'img'}
        >
          <CastleArt parts={look.parts} bricksLeft={look.bricksLeft} maxBricks={v.maxBricks} rogue={look.rogue} life={!look.rogue && !building} size={72 * S} label={castle.name} behind={gun?.castleId === castle.id ? cannonArm : undefined} />
          {#if look.rogue && busyRogues !== castle.id}
            <span class="campers" aria-hidden="true">
              {#each [0, 1, 2] as k (k)}<span class="camper" style="--k: {k}"><Sprite name="rogue" scale={S} color={castle.color} tag="idle" flip={k === 2} /></span>{/each}
            </span>
          {/if}
          {#if building}
            <!-- Scaffolding, then the castle rising brick by brick, then the flags; builders hurry about. -->
            <span class="works" aria-hidden="true">
              <span class="scaffold"><Sprite name="scaffold" scale={S} /></span>
              {#each crew as b, k (k)}
                <span class="builder" class:runs={b.run !== 0} style="left: {b.x * S}px; top: {b.y * S}px; --run: {b.run}; --ms: {b.ms}ms; --delay: {b.delay - i * 300}ms">
                  <Sprite name="builder" scale={S} color={castle.color} tag={b.tag} loop delay={-k * 130 - i * 70} flip={b.flip ?? b.run < 0} />
                </span>
              {/each}
              <span class="dust" style="left: {14 * S}px; top: {50 * S}px"><Sprite name="dust-small" scale={S} tag="dust" loop delay={-i * 400} /></span>
            </span>
          {/if}
          {#if look.shield && !look.rogue}<span class="barrier-px" aria-label="Shield up"><CastleShield scale={S} hit={flashing === castle.id} /></span>{/if}
        </svelte:element>

        {#if now && !labelOnName(i, castle.id)}
          <span class="callout" aria-hidden="true">{phase === 'CHOOSING' ? 'Aiming' : open?.steal ? 'Steal!' : 'Answering'}</span>
        {/if}
        {#if !look.rogue}
          <div class="stats">
            <span class="stat health" title="{look.bricksLeft} of {v.maxBricks} bricks left">
              <span class="icon"><Sprite name="health" scale={iconScale} /></span><strong>{look.bricksLeft}</strong>
            </span>
            <span class="stat shoes" title="{castle.streak} right in a row: {STAMPEDE_STREAK} earns a Stampede">
              {#each Array.from({ length: STAMPEDE_STREAK }, (_, k) => earning.has(castle.id) || k < castle.streak) as lit, k (k)}
                <span class="icon shoe" class:lit><Sprite name={lit ? 'horseshoe' : 'horseshoe-empty'} scale={iconScale} /></span>
              {/each}
            </span>
            {#if castle.stampedes > 0 && !earning.has(castle.id)}
              <span class="stat saved" title="A Stampede saved: 4 bricks, whenever they choose"><span class="icon badge"><Sprite name="stampede" scale={iconScale} /></span></span>
            {/if}
          </div>
        {/if}
        <div class="name" class:rogue={look.rogue}>
          <span class="order">{i + 1}</span>
          <span class="name-row">
            <strong>{castle.name}</strong>
            {#if now && labelOnName(i, castle.id)}<span class="name-tag">{phase === 'CHOOSING' ? 'Aiming' : open?.steal ? 'Steal!' : 'Answering'}</span>{/if}
            {#if look.rogue}<span class="rogues">Rogues</span>{/if}
          </span>
        </div>

        {#if phase === 'CHOOSING' && chooser === castle.id && v.noDevices && (open?.canShield || open?.canStampede)}
          <div class="choices-here">
            {#if open?.canStampede}
              <button class="chip stampede" class:on={stampedeMode} aria-pressed={stampedeMode} onclick={() => (stampedeMode = !stampedeMode)}>
                <span class="icon"><Sprite name="stampede" scale={Math.max(1, Math.floor(S / 2))} /></span> Stampede: 4 bricks
              </button>
            {/if}
            {#if open?.canShield}
              <button class="chip shield" onclick={() => host.runCastles((e) => e.chooseFor('shield'))}><Sprite name="shield-icon" scale={Math.max(1, Math.round(S * 0.75))} /> Raise Shield</button>
            {/if}
          </div>
        {/if}
      </div>
    {/each}

    <div class="fx-layer" bind:this={layer}></div>

    {#if done}
      <section class="card final">
        <h1 class="big-title">{phase === 'ENDED' ? 'The siege is over' : 'The last castle standing!'}</h1>
        <ol class="standings">
          {#each v.standings as row (row.teamId)}
            {@const castle = v.castles.find((c) => c.id === row.teamId)!}
            <li class:winner={row.rank === 1} style="--tone: {castleTones[castle.color].main}">
              <span class="rank">{row.rank}</span>
              <CastleArt parts={castle.parts} bricksLeft={row.bricksLeft} maxBricks={v.maxBricks} rogue={row.rogue} size={72} />
              <span class="who"><strong>{row.name}</strong>{#if row.members.length}<small>{row.members.join(', ')}</small>{/if}</span>
              <span class="left">{row.rogue ? 'Rogues' : `${row.bricksLeft} bricks left`}</span>
            </li>
          {/each}
        </ol>
        {#if phase === 'FINAL'}
          <button class="go" onclick={() => host.finish()}>Finish and save to History</button>
        {:else}
          <a class="go" href="/games" onclick={() => host.close()}>Back to games</a>
        {/if}
      </section>
    {:else if building}
      <section class="banner building-banner" style="--tone: var(--or); {middleStyle}">
        <div class="banner-main">
          <h2 class="turn">The castles are going up…</h2>
          <p class="how">The first question comes with the horn.</p>
        </div>
        <button class="go" onclick={() => host.runCastles((e) => e.next())}>Start now ▸</button>
      </section>
    {:else if open && phase === 'ANSWERING'}
      {@const answering = v.castles.find((c) => c.id === open.answeringTeamId)}
      <!-- A long prompt or a Picture leaves less room, so the answer row gets compact blocks. -->
      {@const crowded = open.prompt.length > 160 || JSON.stringify(open.rich?.prompt ?? []).includes('"block-image"')}
      <section
        class="card"
        class:crowded
        class:band
        data-testid="question-card"
        style="--tone: {teamTone(open.answeringTeamId)}; --card-max: {Math.min(cardMax, ((free.y1 - free.y0) * S) / ART)}px; {middleStyle}"
      >
        <header class="card-head">
          {#if answering}<span class="who-mini" aria-hidden="true"><CastleArt parts={answering.parts} bricksLeft={answering.bricksLeft} maxBricks={v.maxBricks} rogue={answering.rogue} size={72 * Math.max(1, Math.round(S / 3))} /></span>{/if}
          <div class="who">
            <h2 class="turn">{open.steal ? open.answeringName : `${open.answeringName}’s turn`}</h2>
            {#if open.steal}<span class="steal-tag">Steal! 1 brick if right</span>{/if}
          </div>
          <!-- The answer clock shows once the Countdown is over (it starts then). -->
          {#if deadline !== null && countdownUntil === null}
            <div class="clock">
              <TimerRing {deadline} totalMs={open.clockMs} size={84} />
              <MoreTime onextend={(seconds) => host.runCastles((e) => e.extendTime(seconds))} />
            </div>
          {/if}
        </header>
        {#if countdownUntil !== null}
          <div class="card-countdown"><HostCountdown until={countdownUntil} onskip={() => host.runCastles((e) => e.skipCountdown())} /></div>
        {:else if open.step === 'checking' && open.teamText}
          <div class="card-body checking">
            <h1 class="prompt"><Rich rich={open.rich?.prompt} text={open.prompt} /></h1>
            <ReviewMisses
              misses={[{ key: matchKey(open.teamText), text: open.teamText, count: 1, right: false, first: 0 }]}
              accepted={s.open ? answerText(s.open.question) : ''}
              oncontinue={(keys) => host.runCastles((e) => e.review(keys))}
            />
          </div>
        {:else}
          <div class="card-body">
            <h1 class="prompt" class:long={open.prompt.length > 160}><Rich rich={open.rich?.prompt} text={open.prompt} /></h1>
            {#if open.missedText}<p class="missed">{open.steal ? 'Missed:' : ''} <s>{open.missedText}</s></p>{/if}
          </div>
          <!-- The answer row stays pinned under the prompt, which scrolls on its own if it's long. -->
          {#if open.choices.length}
            <div class="choices" class:four={open.choices.length === 4} class:tight={crowded}>
              {#each open.choices as text, i (i)}
                <AnswerBlock
                  index={i}
                  {text}
                  rich={open.rich?.choices[i]}
                  big
                  state={open.crossedOut === i ? 'wrong' : 'idle'}
                  tag={open.crossedOut === i ? 'Crossed out' : ''}
                  onclick={v.noDevices && open.crossedOut !== i ? () => host.runCastles((e) => e.answerFor(i)) : undefined}
                />
              {/each}
            </div>
          {/if}
          <div class="controls">
            {#if v.noDevices && open.kind}
              <TeacherEntry
                kind={open.kind}
                who={open.answeringName}
                onjudge={(right) => host.runCastles((e) => e.judge(right))}
                onnumber={(text) => host.runCastles((e) => e.answerForTyped(text))}
              />
            {:else if v.noDevices}
              <p class="status">Tap the answer {open.answeringName} say{open.answeringName.endsWith('s') ? '' : 's'}, or press A–{letter(open.choices.length - 1)}.</p>
            {:else if open.step === 'voting'}
              <p class="status"><strong>{open.answeringName}</strong> is voting… {open.voted} of {open.voters}</p>
            {:else if open.step === 'typing'}
              <p class="status"><strong>{open.voted}</strong> of {open.voters} on {open.answeringName} have answered</p>
            {:else}
              <p class="status"><strong>{open.voted}</strong> of {open.voters} on {open.answeringName} have voted</p>
            {/if}
          </div>
        {/if}
        {#if host.notice}<p class="notice" role="alert">{host.notice}</p>{/if}
      </section>
    {:else if open && !(phase === 'RESULT' && animating)}
      <!-- Choosing and the result: a banner in the middle of the field, inside the ring of
           castles, hidden while an attack flies across it. -->
      {@const details = open.correct !== null || !!open.answerText || phase === 'CHOOSING' || (phase === 'RESULT' && !animating && (!!open.result?.destroyed || !!open.explanation))}
      <section class="banner" class:band style="--tone: {teamTone(open.earned?.teamId ?? open.result?.teamId ?? open.answeringTeamId)}; {middleStyle}">
        <div class="banner-head">
          <h2 class="turn">{headline}</h2>
          {#if phase === 'RESULT'}
            <button class="go" disabled={animating} onclick={() => host.runCastles((e) => e.next())}>{lastOne ? 'See the standings ▸' : 'Next turn ▸'}</button>
          {:else if phase === 'CHOOSING' && deadline !== null}
            <!-- On the headline's row, to keep the banner short enough to sit between the rows of castles. -->
            <div class="clock">
              <TimerRing {deadline} totalMs={open.clockMs} size={48} />
              <MoreTime onextend={(seconds) => host.runCastles((e) => e.extendTime(seconds))} />
            </div>
          {/if}
        </div>
        {#if details}
        <div class="banner-body">
          {#if open.answerText}
            <p class="answer">Answer: <strong>{open.answerText}</strong>{#if open.teamText}&nbsp;· {open.earned?.teamName ?? 'They'} said “{open.teamText}”{/if}</p>
          {:else if open.correct !== null && open.correct >= 0}
            <p class="answer">Answer: <strong>{letter(open.correct)}</strong> <Rich rich={open.rich?.choices[open.correct]} text={open.choices[open.correct]} /></p>
          {/if}
          {#if phase === 'CHOOSING'}
            <p class="how">
              {#if v.noDevices}
                Click a castle to {verb[weapon]} ({worth[weapon]} {worth[weapon] === 1 ? 'brick' : 'bricks'}){open.canShield || open.canStampede ? ', or choose by their castle' : ''}.
              {:else}
                {open.earned?.teamName} are choosing on their devices: <strong>{open.voted}</strong> of {open.voters} have chosen.
              {/if}
            </p>
          {:else if phase === 'RESULT' && !animating}
            {#if open.result?.destroyed && lastOne}<p class="how">{open.result.teamName} brought down {open.result.targetName}’s castle. {lastOne.name} win the siege!</p>
            {:else if open.result?.destroyed}<p class="how">{open.result.targetName} play on as Rogues: every right answer still knocks out a brick.</p>{/if}
            {#if open.explanation}<p class="how">{open.explanation}</p>{/if}
          {/if}
        </div>
        {/if}
        {#if host.notice}<p class="notice" role="alert">{host.notice}</p>{/if}
      </section>
    {/if}
  </div>

  <header class="hud">
    {#if v.noDevices}<span class="pin">No student devices</span>{:else}<span class="pin">PIN <strong>{spacedCode(v.code)}</strong></span>{/if}
    <span class="title" class:hidden={phase === 'CHOOSING' || phase === 'RESULT' || phase === 'BUILDING'}>Castles · {v.title}</span>
    <button class="tool" onclick={toggleSound} aria-label={muted ? 'Turn sound on' : 'Mute'} title={muted ? 'Turn sound on' : 'Mute'}>
      {#if muted}<VolumeX size={20} />{:else}<Volume2 size={20} />{/if}
    </button>
    <MusicButton />
    <div class="menu-wrap">
      <button class="tool" onclick={() => (menuOpen = !menuOpen)} aria-expanded={menuOpen} aria-label="Menu">⋯</button>
      {#if menuOpen}
        <div class="menu">
          <button onclick={() => { menuOpen = false; onsettings(); }}>Settings</button>
          {#if phase !== 'ENDED'}<button class="danger" onclick={() => { menuOpen = false; host.finish(); }}>End the game</button>{/if}
        </div>
      {/if}
    </div>
  </header>
</div>

<style>
  .surround,
  .beyond {
    position: absolute;
    pointer-events: none;
  }
  .beyond {
    image-rendering: pixelated;
  }
  .roads-px {
    position: absolute;
    inset: 0;
    width: 100%;
    height: 100%;
    image-rendering: pixelated;
  }
  .barrier-px {
    position: absolute;
    /* the Shield's 88×84 canvas sits 8 px left of and 5 px above the castle's 72×72 */
    left: -11.11%;
    top: -6.94%;
    pointer-events: none;
  }
  .icon :global(.sprite) {
    margin: auto;
  }
  .battlefield {
    position: fixed;
    inset: 0;
    display: grid;
    place-items: center;
    /* Past the wide scenery: its own flat sky above and flat meadow below. */
    background: linear-gradient(#6a66a8 50%, #68a045 50%);
    color: var(--paper);
    overflow: hidden;
  }
  .battlefield.embedded {
    position: absolute;
    container-type: size;
  }

  .embedded .hud {
    position: absolute;
  }
  /* A 16:9 stage, as big as the screen allows; everything on it is placed in stage percentages. */
  .stage {
    position: relative;
    container-type: inline-size;
  }
  .stage.quake {
    animation: quake 0.55s ease-out;
  }
  @keyframes quake {
    15% {
      transform: translate(calc(var(--quake) * -0.5%), calc(var(--quake) * 0.4%));
    }
    35% {
      transform: translate(calc(var(--quake) * 0.45%), calc(var(--quake) * -0.35%));
    }
    55% {
      transform: translate(calc(var(--quake) * -0.3%), calc(var(--quake) * 0.2%));
    }
    75% {
      transform: translate(calc(var(--quake) * 0.15%), 0);
    }
  }
  .field,
  .field :global(svg),
  .roads {
    position: absolute;
    inset: 0;
    width: 100%;
    height: 100%;
  }
  .field :global(svg) {
    display: block;
  }
  .castle {
    position: absolute;
    transform: translate(-50%, -50%);
    transition: opacity 0.3s, filter 0.3s;
  }
  .castle .art {
    position: relative;
    display: block;
    width: 100%;
    aspect-ratio: 1;
    border: 0;
    padding: 0;
    background: none;
    font: inherit;
    color: inherit;
  }
  .castle .art :global(.castle) {
    width: 100% !important;
    height: 100% !important;
  }
  /* The answering (or aiming) castle: a pixel glow ring of its colour round its mound (glow-ring, 120×34, centred
     on the castle's foot, row 68 of its 72 px canvas), pulsing frame by frame; the castle itself stays still. The one
     sprite is shown twice: its back half (rows 0–16) behind the castle, its front half (rows 17–33) over the mound.
     They split where the ring runs straight up and down, so the ring reads as one piece. */
  .pool {
    position: absolute;
    left: calc(var(--s) * -24);
    top: calc(var(--s) * 51);
    z-index: -1;
    pointer-events: none;
    clip-path: inset(0 0 50% 0);
  }
  .pool.front {
    z-index: 1;
    clip-path: inset(50% 0 0 0);
  }
  .callout {
    position: absolute;
    left: 50%;
    top: calc(var(--s) * -12);
    translate: -50% -100%;
    z-index: 7;
    padding: 0.25cqw 1.1cqw 0.35cqw;
    border-radius: 0.6cqw;
    background: var(--tone);
    color: var(--paper);
    font-family: var(--display);
    font-size: 2.1cqw;
    line-height: 1.1;
    white-space: nowrap;
    box-shadow:
      0 0 0 0.25cqw var(--paper),
      0 0.6cqw 1.4cqw rgb(0 0 0 / 0.45);
    animation: callout-bob 0.7s steps(1) infinite alternate;
    /* Only a label: clicks go through to the castle's buttons under it. */
    pointer-events: none;
  }
  .callout::after {
    content: '';
    position: absolute;
    left: 50%;
    top: 100%;
    translate: -50% 0.2cqw;
    border: 0.8cqw solid transparent;
    border-top-color: var(--paper);
  }
  /* A castle along the top edge has no sky above its flags: its label goes on its nameplate instead (battle.ts, labelOnName). */
  .name-row {
    display: flex;
    align-items: center;
    gap: 0.5cqw;
  }
  .name-tag {
    padding: 0.1cqw 0.5cqw 0.15cqw;
    border-radius: 0.4cqw;
    background: var(--tone);
    color: var(--paper);
    font-family: var(--display);
    font-size: 1.2cqw;
    line-height: 1.1;
    white-space: nowrap;
  }
  @keyframes callout-bob {
    from {
      margin-top: 0;
    }
    to {
      margin-top: calc(var(--s) * -1);
    }
  }

  /* ── The building intro (BUILD_MS: 5 s) ── */
  .works {
    position: absolute;
    inset: 0;
    pointer-events: none;
  }
  .works > span {
    position: absolute;
  }
  .scaffold {
    left: 0;
    top: 0;
    animation: scaffold 5s linear both;
    animation-delay: var(--built);
  }
  @keyframes scaffold {
    0% {
      clip-path: inset(100% 0 0 0);
      animation-timing-function: steps(24);
    }
    20% {
      clip-path: inset(0 0 0 0);
    }
    82% {
      clip-path: inset(0 0 0 0);
      animation-timing-function: steps(18);
    }
    96%,
    100% {
      clip-path: inset(100% 0 0 0);
    }
  }
  .castle.building .art :global(.canvas > .layer) {
    animation: build-rise 2.6s steps(52) both;
    animation-delay: calc(1.1s + var(--built));
  }
  .castle.building .art :global(.canvas > .flag) {
    animation: flag-up 0.5s steps(6) both;
    animation-delay: calc(3.8s + var(--built));
  }
  @keyframes build-rise {
    from {
      clip-path: inset(100% 0 0 0);
    }
    to {
      clip-path: inset(0 0 0 0);
    }
  }
  @keyframes flag-up {
    from {
      clip-path: inset(100% 0 0 0);
      translate: 0 calc(var(--s) * 6);
    }
    to {
      clip-path: inset(0 0 0 0);
      translate: 0 0;
    }
  }
  .builder.runs {
    animation: build-run var(--ms) steps(14) infinite;
    animation-delay: var(--delay);
  }
  @keyframes build-run {
    0%,
    100% {
      translate: 0 0;
      scale: 1 1;
    }
    49.99% {
      translate: calc(var(--run) * var(--s)) 0;
      scale: 1 1;
    }
    50% {
      translate: calc(var(--run) * var(--s)) 0;
      scale: -1 1;
    }
  }
  .building-banner {
    display: flex;
    align-items: center;
    gap: 2cqw;
  }
  .who-mini {
    flex: none;
    display: block;
    margin: -0.8cqw 0 -0.6cqw;
  }
  @media (prefers-reduced-motion: reduce) {
    .callout,
    .builder.runs {
      animation: none;
    }
  }
  .castle.pick .art {
    cursor: crosshair;
  }
  /* The castle being aimed at gets a sky-blue pixel pool (see .pool), not a glow filter. */
  .castle.pick .art:hover,
  .castle.pick .art:focus-visible {
    outline: none;
  }
  .castle.dim {
    opacity: 0.6;
    filter: saturate(0.6);
  }
  .art.shake {
    animation: hit 0.5s ease-out;
  }
  @keyframes hit {
    10% {
      transform: translate(calc(var(--shake) * -3%), calc(var(--shake) * 1.5%)) rotate(calc(var(--shake) * -1.5deg));
    }
    30% {
      transform: translate(calc(var(--shake) * 3%), calc(var(--shake) * -1%)) rotate(calc(var(--shake) * 1.5deg));
    }
    55% {
      transform: translate(calc(var(--shake) * -1.5%), 0) rotate(calc(var(--shake) * -0.6deg));
    }
    80% {
      transform: translate(calc(var(--shake) * 0.6%), 0);
    }
  }

  /* Health and power-ups, big, to the right of each castle. */
  .stats {
    position: absolute;
    z-index: 2;
    left: 92%;
    top: 34%;
    display: grid;
    gap: 0.35cqw;
    justify-items: start;
  }
  /* Castles on the left half: their stats sit on the outer (left) side, leaving the middle of the field clear. */
  .castle.west .stats {
    left: auto;
    right: 92%;
    justify-items: end;
  }
  .stat {
    display: flex;
    align-items: center;
    gap: 0.25cqw;
    padding: 0.2cqw 0.5cqw;
    border-radius: 999px;
    background: rgb(255 250 243 / 0.92);
    color: var(--ink);
    box-shadow: 0 0.2cqw 0.6cqw rgb(0 0 0 / 0.25);
  }
  .stat strong {
    font-family: var(--display);
    font-weight: 400;
    font-size: 2.1cqw;
    line-height: 1;
  }
  .icon {
    display: inline-grid;
    place-items: center;
  }
  .icon :global(svg) {
    display: block;
    width: 100%;
    height: 100%;
  }
  .shoe {
    opacity: 0.45;
  }
  .shoe.lit {
    opacity: 1;
    filter: drop-shadow(0 0 0.35cqw rgb(240 210 124 / 0.9));
  }
  .badge {
    animation: glint 2s ease-in-out infinite;
  }
  @keyframes glint {
    50% {
      filter: drop-shadow(0 0 0.6cqw rgb(255 220 120 / 0.95));
      transform: scale(1.06);
    }
  }
  .name {
    position: relative;
    z-index: 2;
    margin: -4% auto 0;
    width: max-content;
    display: grid;
    justify-items: center;
    padding: 0.3cqw 0.9cqw 0.35cqw;
    border-radius: 0.8cqw;
    background: rgb(255 250 243 / 0.94);
    color: var(--ink);
    border-bottom: 0.3cqw solid var(--tone);
    box-shadow: 0 0.3cqw 1cqw rgb(0 0 0 / 0.25);
  }
  .name strong {
    font-family: var(--display);
    font-weight: 400;
    font-size: 1.5cqw;
    line-height: 1;
    white-space: nowrap;
  }
  .order {
    position: absolute;
    left: -0.9cqw;
    top: -0.9cqw;
    width: 1.7cqw;
    height: 1.7cqw;
    display: grid;
    place-items: center;
    border-radius: 50%;
    background: var(--tone);
    color: var(--paper);
    font-family: var(--display);
    font-size: 1.1cqw;
  }
  .name.rogue {
    margin-top: 0;
  }
  .rogues {
    align-self: center;
    font-size: 0.8cqw;
    font-weight: 800;
    letter-spacing: 0.1em;
    text-transform: uppercase;
    color: var(--accent-dark);
  }
  .choices-here {
    position: absolute;
    left: 50%;
    top: -6%;
    transform: translate(-50%, -100%);
    display: flex;
    gap: 0.5cqw;
    z-index: 6;
  }
  .chip {
    display: inline-flex;
    align-items: center;
    gap: 0.35cqw;
    white-space: nowrap;
    font: inherit;
    font-weight: 800;
    font-size: 1cqw;
    padding: 0.45cqw 0.9cqw;
    border-radius: 999px;
    border: 0.15cqw solid transparent;
    cursor: pointer;
    box-shadow: 0 0.3cqw 0.8cqw rgb(0 0 0 / 0.3);
  }
  /* The badge sits inside the button, with a gap before the words (never hanging over them). */
  .chip .icon {
    flex: none;
    margin: -0.2cqw 0.15cqw -0.2cqw 0;
  }
  .chip.shield {
    background: #5aa9ff;
    color: var(--ink);
  }
  .chip.stampede {
    background: var(--paper);
    color: var(--ink);
  }
  .chip.stampede.on {
    background: var(--amber-strong);
    border-color: var(--ink);
  }

  /* Rogues wait beside their ruins, ready to run. */
  /* The Rogues wait on the ground in front of their ruins, clear of the nameplate (which drops below their feet, on one line). */
  .campers {
    position: absolute;
    left: 6%;
    right: 6%;
    bottom: 13%;
    height: 15%;
    z-index: 2;
    display: flex;
    justify-content: space-between;
    pointer-events: none;
  }
  .camper {
    animation: bob 1.4s ease-in-out infinite;
    animation-delay: calc(var(--k) * -0.4s);
  }
  .camper :global(svg) {
    display: block;
    width: 100%;
    height: 100%;
  }
  @keyframes bob {
    50% {
      transform: translateY(-8%);
    }
  }

  /* The Shield: a glowing cylinder that rises out of the ground round the castle. */
  @keyframes rise {
    from {
      transform: scaleY(0);
      opacity: 0.4;
    }
  }
  @keyframes sweep {
    to {
      left: 110%;
    }
  }
  @keyframes flash {
    20% {
      background: rgb(220 240 255 / 0.85);
      transform: scaleX(1.05);
    }
  }

  /* The cannon on its arm (30×57 art px at x 21), hidden behind the keep until it cranks up 40 px, a pixel at a time. */
  .cannon {
    position: absolute;
    left: calc(var(--s) * 21);
    top: calc(var(--s) * 42);
    transition: top 1s steps(40, end);
  }
  .cannon.up {
    top: calc(var(--s) * 2);
    animation: shudder 0.12s steps(1) 8;
  }
  .cannon.flip {
    transform: scaleX(-1);
  }
  .cannon .barrel {
    position: absolute;
  }
  .cannon .barrel.recoil {
    animation: recoil 0.4s steps(3);
  }
  @keyframes shudder {
    50% {
      margin-left: var(--s);
    }
  }
  @keyframes recoil {
    30% {
      transform: translate(var(--dx), var(--dy));
    }
  }
  @keyframes fizz {
    to {
      transform: scale(1.5);
      opacity: 0.6;
    }
  }

  .fx-layer {
    position: absolute;
    inset: 0;
    pointer-events: none;
    z-index: 5;
  }
  .fx-layer :global(.fx) {
    position: absolute;
  }
  .fx-layer :global(.flare) {
    aspect-ratio: 1;
    border-radius: 50%;
    background: radial-gradient(circle, rgb(255 255 245 / 0.95), rgb(255 220 130 / 0.7) 35%, rgb(255 200 90 / 0) 70%);
  }
  .fx-layer :global(.fx svg) {
    display: block;
    width: 100%;
    height: auto;
  }
  .fx-layer :global(.runner .leg-front),
  .fx-layer :global(.runner .legs-front) {
    animation: stride 0.16s ease-in-out infinite alternate;
  }
  .fx-layer :global(.runner .leg-back),
  .fx-layer :global(.runner .legs-back) {
    animation: stride 0.16s ease-in-out infinite alternate-reverse;
  }
  @keyframes stride {
    from {
      transform: rotate(-24deg);
    }
    to {
      transform: rotate(24deg);
    }
  }

  /* The question card, big in the middle, only while a Team answers. */
  .card {
    position: absolute;
    left: 50%;
    top: 55%;
    transform: translate(-50%, -50%);
    z-index: 4;
    width: min(46%, var(--free-w, 46%));
    max-height: var(--card-max, 90%);
    box-sizing: border-box;
    display: flex;
    flex-direction: column;
    gap: 1cqw;
    padding: 1.4cqw 1.6cqw;
    border-radius: 1.4cqw;
    background: rgb(36 28 23 / 0.93);
    border: 0.25cqw solid var(--tone);
    box-shadow: 0 1.5cqw 4cqw rgb(0 0 0 / 0.45);
    animation: card-in 0.35s ease-out;
  }
  @keyframes card-in {
    from {
      transform: translate(-50%, -46%) scale(0.96);
      opacity: 0;
    }
  }
  /* The prompt takes the room left and scrolls if a long question still doesn't fit. The head, the answer row and the controls stay put. */
  .card-body {
    flex: 0 1 auto;
    min-height: 0;
    overflow-y: auto;
    display: flex;
    flex-direction: column;
    gap: 1cqw;
  }
  .card-body .prompt {
    flex: none;
  }
  .card-body .prompt.long {
    font-size: 1.6cqw;
  }
  .card-countdown {
    display: grid;
  }
  .card-countdown :global(.n) {
    font-size: 9cqw;
  }
  .card-countdown :global(p) {
    font-size: 2cqw;
  }
  .missed {
    margin: 0;
    text-align: center;
    font-size: 1.5cqw;
    color: rgb(255 250 243 / 0.85);
  }
  .card-head {
    flex: none;
    display: flex;
    align-items: center;
    gap: 1cqw;
  }
  .turn {
    flex: 1;
    font-family: var(--display);
    font-weight: 400;
    font-size: 2.4cqw;
    line-height: 1.05;
    color: var(--paper);
    border-left: 0.6cqw solid var(--tone);
    padding-left: 0.7cqw;
  }
  /* The card's header: the castle, who's answering (and a Steal tag under it), then the clock with +5 and +30 beside it, all in one row. */
  .who {
    flex: 1;
    min-width: 0;
    display: grid;
    justify-items: start;
    gap: 0.5cqw;
    border-left: 0.6cqw solid var(--tone);
    padding-left: 0.8cqw;
  }
  .who .turn {
    border-left: none;
    padding-left: 0;
    text-wrap: balance;
  }
  .steal-tag {
    padding: 0.25cqw 0.8cqw 0.3cqw;
    border-radius: 0.5cqw;
    background: var(--tone);
    color: var(--paper);
    font-weight: 800;
    font-size: 1.3cqw;
    letter-spacing: 0.03em;
    box-shadow: 0 0 0 0.15cqw rgb(255 250 243 / 0.7);
  }
  .clock {
    display: flex;
    align-items: center;
    flex: none;
    gap: 0.6cqw;
  }
  .prompt {
    /* Pictures shrink with the field, so the answer row still fits under them. */
    --picture-max: min(22vh, calc(var(--card-max, 60vh) * 0.3));
    background: var(--paper);
    color: var(--ink);
    font-family: var(--serif);
    font-size: clamp(1.3cqw, 2.2cqw, 2.2cqw);
    padding: 1cqw 1.3cqw;
    border-radius: 1cqw;
    text-align: center;
  }
  .choices {
    flex: none;
    display: grid;
    grid-template-columns: repeat(auto-fit, minmax(12rem, 1fr));
    gap: 0.6cqw;
  }
  .choices.four {
    grid-template-columns: 1fr 1fr;
  }
  /* A long prompt is never squeezed to nothing by the pinned answer row: it keeps a third of the card. */
  .card.crowded .card-body {
    min-height: calc(var(--card-max, 60vh) * 0.33);
  }
  /* Compact blocks beside a long prompt or a Picture: the shape and the answer on one line. */
  .choices.tight :global(.block) {
    min-height: 0;
    padding: 0.5cqw 0.9cqw;
    /* never the narrow-block stack: shape, letter and answer stay on one line */
    flex-wrap: nowrap;
  }
  .choices.tight :global(.mark),
  .choices.tight :global(.text) {
    flex-basis: auto;
    justify-content: flex-start;
    text-align: left;
  }
  .choices.tight :global(.mark svg) {
    width: 2.2cqw;
    height: auto;
  }
  .card.crowded .controls {
    /* the help line keeps a padded footer inside the card */
    padding-bottom: 0.3cqw;
  }
  .choices.tight :global(.text) {
    /* Each block is its own container, so cqw would be the block's width here. */
    font-size: clamp(1rem, 1.7vw, 1.8rem);
  }
  .controls {
    flex: none;
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    justify-content: center;
    gap: 0.7cqw;
  }
  .status {
    font-size: 1.2cqw;
    color: rgb(255 250 243 / 0.85);
  }
  .status strong {
    font-family: var(--display);
    font-weight: 400;
    font-size: 1.6cqw;
  }

  /* The banner while choosing and after: in the middle of the field. The castles stand on
     an oval around it (battle.ts), so the middle is clear whatever the number of Teams. */
  .banner {
    position: absolute;
    /* The middle third of the field: every castle's stats sit on its outer side, so this band is clear top to bottom. */
    left: 50%;
    top: 52%;
    transform: translate(-50%, -50%);
    z-index: 6;
    display: grid;
    gap: 0.9cqw;
    width: min(34%, var(--free-w, 34%));
    max-height: var(--free-h, none);
    box-sizing: border-box;
    padding: 1.1cqw 1.5cqw 1.2cqw;
    border-radius: 1.2cqw;
    background: rgb(36 28 23 / 0.94);
    /* One accent, in the Team's colour, along the top. */
    border-top: 0.5cqw solid var(--tone);
    box-shadow: 0 0.8cqw 2.4cqw rgb(0 0 0 / 0.4);
    animation: drop-in 0.3s ease-out;
  }
  @keyframes drop-in {
    from {
      transform: translate(-50%, -40%);
      opacity: 0;
    }
  }
  .banner-head {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    gap: 0.8cqw 1.6cqw;
  }
  .banner-head .turn {
    flex: 1 1 16cqw;
  }
  .banner-head .go,
  .banner-head .clock {
    margin-left: auto;
  }
  .banner .turn {
    font-size: max(2cqw, 16px);
    text-wrap: balance;
    border-left: none;
    padding-left: 0;
  }
  /* In the banner the clock sits in one row: the ring, then +5 and +30. */
  .banner .clock {
    display: flex;
    align-items: center;
    gap: 0.6cqw;
  }
  .banner .go {
    font-size: max(1.3cqw, 13px);
  }
  /* The answer and what to do next, grouped in one panel under the headline. */
  .banner-body {
    display: grid;
    gap: 0.5cqw;
    padding: 0.8cqw 1cqw;
    border-radius: 0.8cqw;
    background: rgb(255 250 243 / 0.08);
  }
  .answer,
  .how {
    font-size: max(1.2cqw, 13px);
    line-height: 1.35;
    color: rgb(255 250 243 / 0.9);
  }
  .answer strong {
    font-weight: 800;
  }
  .go {
    font: inherit;
    font-weight: 800;
    font-size: 1.4cqw;
    padding: 0.6cqw 1.6cqw;
    border-radius: 0.8cqw;
    border: none;
    cursor: pointer;
    box-shadow: inset 0 -0.3cqw 0 rgb(0 0 0 / 0.2);
    text-decoration: none;
    white-space: nowrap;
  }
  .go {
    background: var(--paper);
    color: var(--ink);
  }
  .go:disabled {
    opacity: 0.4;
    cursor: default;
  }
  .notice {
    color: var(--amber-strong);
    text-align: center;
  }

  /* Six or more Teams leave a band between two rows of castles: the card lays out across it in two
     columns (who and the prompt on the left, the answers on the right), and the banner goes wide and short. */
  .card.band {
    display: grid;
    grid-template-columns: minmax(0, 1fr) minmax(0, 1.2fr);
    grid-template-rows: auto minmax(0, 1fr) auto;
    column-gap: 1.4cqw;
    row-gap: 0.6cqw;
    width: min(70%, var(--free-w));
    padding: 0.9cqw 1.2cqw;
  }
  .card.band > * {
    grid-column: 1;
  }
  .card.band > .choices,
  .card.band > .card-countdown,
  .card.band > .card-body.checking {
    grid-column: 2;
    grid-row: 1 / -1;
    align-self: center;
  }
  .card.band .who-mini {
    display: none;
  }
  .card.band .turn {
    font-size: 1.8cqw;
  }
  .card.band .prompt {
    font-size: 1.7cqw;
    padding: 0.6cqw 1cqw;
  }
  .card.band .card-countdown :global(.n) {
    font-size: 4.5cqw;
  }
  .card.band .card-countdown :global(p) {
    font-size: 1.5cqw;
  }
  .card.band .choices.four {
    grid-template-columns: 1fr 1fr;
  }
  .card.band .choices :global(.block) {
    min-height: 0;
    padding: 0.45cqw 0.9cqw;
  }
  .card.band .choices :global(.mark),
  .card.band .choices :global(.text) {
    flex-basis: auto;
    text-align: left;
  }
  .card.band .controls {
    justify-content: flex-start;
  }
  .banner.band {
    width: min(48%, var(--free-w));
    gap: 0.6cqw;
    padding: 0.8cqw 1.3cqw 0.9cqw;
  }
  .banner.band .banner-body {
    padding: 0.5cqw 0.9cqw;
  }

  .final {
    width: 50%;
    justify-items: center;
    border-color: var(--amber-strong);
  }
  .big-title {
    font-family: var(--display);
    font-weight: 400;
    font-size: 3.4cqw;
  }
  .standings {
    list-style: none;
    display: grid;
    gap: 0.4cqw;
    width: 100%;
  }
  .standings li {
    display: flex;
    align-items: center;
    gap: 1cqw;
    padding: 0.3cqw 1cqw;
    border-radius: 1cqw;
    background: rgb(255 250 243 / 0.95);
    color: var(--ink);
    border-left: 0.5cqw solid var(--tone);
  }
  .standings li.winner {
    box-shadow: 0 0 0 0.3cqw var(--amber-strong);
  }
  .rank {
    font-family: var(--display);
    font-size: 2cqw;
    min-width: 2cqw;
    text-align: center;
  }
  .who {
    flex: 1;
    display: grid;
  }
  .who strong {
    font-family: var(--display);
    font-weight: 400;
    font-size: 1.6cqw;
  }
  .who small {
    color: var(--muted);
  }
  .left {
    font-weight: 800;
  }

  .hud {
    position: fixed;
    top: 0.8rem;
    left: 1rem;
    right: 1rem;
    display: flex;
    align-items: center;
    gap: 0.6rem;
    z-index: 10;
    pointer-events: none;
  }
  .hud > * {
    pointer-events: auto;
  }
  .pin {
    background: rgb(36 28 23 / 0.75);
    padding: 0.35rem 0.9rem;
    border-radius: 999px;
  }
  .title {
    flex: 1;
    text-align: center;
    font-family: var(--serif);
    font-style: italic;
    color: rgb(255 250 243 / 0.85);
    text-shadow: 0 1px 3px rgb(0 0 0 / 0.6);
    pointer-events: none;
  }
  .title.hidden {
    visibility: hidden;
  }
  /* The music button's see-through fill is made for dark screens; over the sky it matches the other tools. */
  .hud :global(.music) {
    height: 2.6rem;
    border-color: rgb(255 250 243 / 0.3);
    background: rgb(36 28 23 / 0.7);
  }
  .tool {
    display: grid;
    place-items: center;
    width: 2.6rem;
    height: 2.6rem;
    border-radius: 10px;
    border: 1px solid rgb(255 250 243 / 0.3);
    background: rgb(36 28 23 / 0.7);
    color: var(--paper);
    font-size: 1.3rem;
    cursor: pointer;
  }
  .menu-wrap {
    position: relative;
  }
  .menu {
    position: absolute;
    right: 0;
    top: calc(100% + 0.35rem);
    display: grid;
    min-width: 12rem;
    padding: 0.35rem;
    background: var(--paper);
    border-radius: 10px;
    box-shadow: var(--shadow-dialog);
  }
  .menu button {
    text-align: left;
    background: none;
    border: none;
    padding: 0.55rem 0.75rem;
    border-radius: 6px;
    font: inherit;
    color: var(--ink);
    cursor: pointer;
  }
  .menu button:hover {
    background: var(--paper-low);
  }
  .menu .danger {
    color: var(--bad);
  }
  @media (prefers-reduced-motion: reduce) {
    .camper,
    .badge,
    .art.shake,
    .stage.quake,
    .cannon.up {
      animation: none !important;
    }
  }
</style>
