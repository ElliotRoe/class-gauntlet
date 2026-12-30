/**
 * The battlefield's geometry. The field is a 1600×900 stage (scaled to fit the
 * screen); Castles stand round an ellipse with a road between every pair, and
 * shots fly along arcs between them.
 */

export const STAGE = { width: 1600, height: 900 } as const;

export type Point = { x: number; y: number };

/**
 * How much of the stage one Castle takes, round its centre (stage units): its
 * flags rise 165 above, its nameplate ends 155 below, and its stats reach 245
 * to one side (measured from the 72-art-px picture at the stage's scale).
 */
export const FOOTPRINT = { above: 165, below: 155, half: 120, stats: 245 } as const;
/** The HUD runs along the top of the stage: nothing of a Castle goes above this. */
export const HUD_BOTTOM = 62;

export type Rect = { x0: number; y0: number; x1: number; y1: number };
export type CastleLayout = {
  /** Where each Castle stands (the centre of its picture), in turn order round the field. */
  spots: Point[];
  /** Which side each Castle's stats go: its outer side, or (in the crowded rows) all to the right. */
  statsWest: boolean[];
  /** The middle of the field that no Castle, name, flag or stat reaches: the question card and banner go here. */
  free: Rect;
};

/** Rows of Castles along the top and bottom (6 to 8 Teams), all stats to the right, a band left clear between. */
function rows(top: number[], bottom: number[]): CastleLayout {
  const yTop = HUD_BOTTOM + FOOTPRINT.above + 1;
  const yBottom = STAGE.height - 2 - FOOTPRINT.below;
  // Turn order goes round: along the top left to right, then back along the bottom.
  const spots = [...top.map((x) => ({ x, y: yTop })), ...[...bottom].reverse().map((x) => ({ x, y: yBottom }))];
  return { spots, statsWest: spots.map(() => false), free: { x0: 120, y0: yTop + FOOTPRINT.below + 6, x1: 1480, y1: yBottom - FOOTPRINT.above - 6 } };
}

/**
 * Where the Castles stand. The middle of the field is kept clear first, for
 * the question card and the banner; the Castles stand round it, none above
 * another's name, each with its stats on its outer side. Up to five, the clear
 * middle is a tall column; with six or more, two rows leave a band between.
 */
export function castleLayout(count: number): CastleLayout {
  const top = HUD_BOTTOM + FOOTPRINT.above + 1;
  const low = 700;
  const sides = (spots: Point[], free: Rect): CastleLayout => ({ spots, statsWest: spots.map((p) => p.x < STAGE.width / 2 - 40), free });
  switch (count) {
    case 1:
    case 2:
      return sides([{ x: 1320, y: 480 }, { x: 280, y: 480 }].slice(0, Math.max(1, count)), { x0: 410, y0: HUD_BOTTOM + 8, x1: 1190, y1: 892 });
    case 3:
      return sides([{ x: 800, y: top }, { x: 1300, y: low }, { x: 300, y: low }], { x0: 430, y0: top + FOOTPRINT.below + 6, x1: 1170, y1: 892 });
    case 4:
      return sides([{ x: 1300, y: top }, { x: 1300, y: low }, { x: 300, y: low }, { x: 300, y: top }], { x0: 430, y0: HUD_BOTTOM + 8, x1: 1170, y1: 892 });
    case 5:
      return sides([{ x: 800, y: top }, { x: 1330, y: 300 }, { x: 1330, y: 720 }, { x: 270, y: 720 }, { x: 270, y: 300 }], { x0: 400, y0: top + FOOTPRINT.below + 6, x1: 1200, y1: 892 });
    case 6:
      return rows([300, 800, 1300], [300, 800, 1300]);
    case 7:
      return rows([200, 580, 960, 1340], [300, 800, 1300]);
    default:
      return rows([200, 580, 960, 1340], [200, 580, 960, 1340]);
  }
}

/** Where each Castle stands (the centre of its picture), in turn order. */
export const castlePositions = (count: number): Point[] => castleLayout(count).spots;

/** The arc's control point: above the middle of the line, but never so high the arc leaves the top of the field. */
function controlPoint(from: Point, to: Point, height: number): Point {
  return { x: (from.x + to.x) / 2, y: Math.max(Math.min(from.y, to.y) - height, -Math.min(from.y, to.y) + 80) };
}

/** The point a quadratic arc from `from` to `to`, rising `height` above the straight line, reaches at `t` (0–1), and its heading in degrees. */
export function arcAt(from: Point, to: Point, height: number, t: number): Point & { angle: number } {
  const control = controlPoint(from, to, height);
  const u = 1 - t;
  const x = u * u * from.x + 2 * u * t * control.x + t * t * to.x;
  const y = u * u * from.y + 2 * u * t * control.y + t * t * to.y;
  const dx = 2 * u * (control.x - from.x) + 2 * t * (to.x - control.x);
  const dy = 2 * u * (control.y - from.y) + 2 * t * (to.y - control.y);
  return { x, y, angle: (Math.atan2(dy, dx) * 180) / Math.PI };
}

/** The SVG path of that arc, for the aiming line. */
export function arcPath(from: Point, to: Point, height: number): string {
  const control = controlPoint(from, to, height);
  return `M ${from.x} ${from.y} Q ${control.x} ${control.y} ${to.x} ${to.y}`;
}

/** How high each kind of shot flies: a cannonball lobs high, an arrow flies flat. */
export const ARC_HEIGHT = { cannon: 260, arrow: 90 } as const;

/** A stage point as CSS percentages, for placing things on the scaled stage. */
export const pct = (p: Point) => ({ left: `${(p.x / STAGE.width) * 100}%`, top: `${(p.y / STAGE.height) * 100}%` });

/** A point (and heading) on a quadratic curve. */
export function quadAt(from: Point, control: Point, to: Point, t: number): Point & { angle: number } {
  const u = 1 - t;
  const dx = 2 * u * (control.x - from.x) + 2 * t * (to.x - control.x);
  const dy = 2 * u * (control.y - from.y) + 2 * t * (to.y - control.y);
  return {
    x: u * u * from.x + 2 * u * t * control.x + t * t * to.x,
    y: u * u * from.y + 2 * u * t * control.y + t * t * to.y,
    angle: (Math.atan2(dy, dx) * 180) / Math.PI,
  };
}

export type Road = { a: number; b: number; from: Point; control: Point; to: Point; d: string };

/**
 * The roads between every pair of Castles, from the foot of one to the foot
 * of the other. Roads round the outside run nearly straight between
 * neighbours; roads across the middle bow gently, alternating sides, so the
 * network looks worn in rather than ruled.
 */
export function roads(feet: Point[]): Road[] {
  const n = feet.length;
  const list: Road[] = [];
  const [left, right] = [Math.min(...feet.map((f) => f.x)), Math.max(...feet.map((f) => f.x))];
  const [top, bottom] = [Math.min(...feet.map((f) => f.y)), Math.max(...feet.map((f) => f.y))];
  for (let a = 0; a < n; a++)
    for (let b = a + 1; b < n; b++) {
      const from = feet[a];
      const to = feet[b];
      const neighbours = b - a === 1 || (a === 0 && b === n - 1);
      const length = Math.hypot(to.x - from.x, to.y - from.y);
      let bend = neighbours ? 0.05 : 0.14 * ((a + b) % 2 ? 1 : -1);
      const controlFor = (k: number) => ({ x: (from.x + to.x) / 2 - ((to.y - from.y) / length) * length * k, y: (from.y + to.y) / 2 + ((to.x - from.x) / length) * length * k });
      // A road bowing out past the ring of Castles would leave the field (and be cut off at its
      // edge), so it bows the other way, inward.
      const mid = (c: Point) => ({ x: (from.x + 2 * c.x + to.x) / 4, y: (from.y + 2 * c.y + to.y) / 4 });
      const m = mid(controlFor(bend));
      if (m.x < left || m.x > right || m.y < top || m.y > bottom) bend = -bend;
      const control = controlFor(bend);
      list.push({ a, b, from, control, to, d: `M ${from.x} ${from.y} Q ${control.x} ${control.y} ${to.x} ${to.y}` });
    }
  return list;
}

/** Where a runner is on the road from Castle `from` to Castle `to`, `t` of the way along. */
export function alongRoad(all: Road[], from: number, to: number, t: number): Point & { angle: number } {
  const road = all.find((r) => (r.a === from && r.b === to) || (r.a === to && r.b === from))!;
  return road.a === from ? quadAt(road.from, road.control, road.to, t) : quadAt(road.to, road.control, road.from, t);
}
