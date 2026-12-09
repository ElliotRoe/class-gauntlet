/**
 * The battlefield's geometry. The field is a 1600×900 stage (scaled to fit the
 * screen); Castles stand round an ellipse with a road between every pair, and
 * shots fly along arcs between them.
 */

export const STAGE = { width: 1600, height: 900 } as const;

export type Point = { x: number; y: number };

/** How big (in stage units) each Castle stands, by how many there are. */
export const castleSize = (count: number): number => (count <= 3 ? 250 : count <= 4 ? 230 : count <= 6 ? 200 : 170);

/**
 * Where each Castle stands (the centre of its picture), in turn order round
 * an ellipse. Two face each other across the field; more spread evenly from
 * the top (or, with an even number, from just off the top so none hides
 * behind the question card).
 */
export function castlePositions(count: number): Point[] {
  const centre = { x: 800, y: 470 };
  const radius = { x: 565, y: 285 };
  const start = count === 2 ? 0 : -90 + (count % 2 === 0 ? 180 / count : 0);
  return Array.from({ length: count }, (_, i) => {
    const angle = ((start + (360 * i) / count) * Math.PI) / 180;
    return { x: Math.round(centre.x + radius.x * Math.cos(angle)), y: Math.round(centre.y + radius.y * Math.sin(angle)) };
  });
}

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
  for (let a = 0; a < n; a++)
    for (let b = a + 1; b < n; b++) {
      const from = feet[a];
      const to = feet[b];
      const neighbours = b - a === 1 || (a === 0 && b === n - 1);
      const length = Math.hypot(to.x - from.x, to.y - from.y);
      const bend = neighbours ? 0.05 : 0.14 * ((a + b) % 2 ? 1 : -1);
      const control = { x: (from.x + to.x) / 2 - ((to.y - from.y) / length) * length * bend, y: (from.y + to.y) / 2 + ((to.x - from.x) / length) * length * bend };
      list.push({ a, b, from, control, to, d: `M ${from.x} ${from.y} Q ${control.x} ${control.y} ${to.x} ${to.y}` });
    }
  return list;
}

/** Where a runner is on the road from Castle `from` to Castle `to`, `t` of the way along. */
export function alongRoad(all: Road[], from: number, to: number, t: number): Point & { angle: number } {
  const road = all.find((r) => (r.a === from && r.b === to) || (r.a === to && r.b === from))!;
  return road.a === from ? quadAt(road.from, road.control, road.to, t) : quadAt(road.to, road.control, road.from, t);
}
