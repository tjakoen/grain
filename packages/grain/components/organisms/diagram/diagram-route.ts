// grain/components/organisms/diagram/diagram-route.ts: right-angle routes for the diagram renderers.
//
// An edge used to be one straight line from the edge of one box toward the centre of the other, so
// most of them ran on a slant and two edges to one box met on the same point. This module picks a
// side of each box, fans the ports along that side so no two edges share one, and joins the two ports
// with horizontal and vertical segments only. The approach follows drawio-design by Mitchell Stares,
// a port of diagram-design by Cathryn Lavery (both MIT): explicit bends, fanned ports, no diagonals.
//
// It is pure: boxes in, points out. The renderers draw the points and place labels on them.

import type { Box, Point } from "./diagram.ts";

export type Side = "top" | "right" | "bottom" | "left";
export interface RouteIn { id: string; from: Box; to: Box; fromDiamond?: boolean; toDiamond?: boolean }
export interface Routed { id: string; points: Point[]; fromSide: Side; toSide: Side }

/** How far apart two parallel runs sit. */
const LANE = 12;
/** How far a detour keeps from the box it goes around, and how far two targets must differ to part. */
const CLEAR = 16;
const APART = 20;

const round = (n: number) => Math.round(n * 10) / 10;
const vertical = (s: Side) => s === "top" || s === "bottom";
const span = (b: Box, s: Side): [number, number] => vertical(s) ? [b.x, b.x + b.w] : [b.y, b.y + b.h];
const centreOnAxis = (b: Box, s: Side) => vertical(s) ? b.x + b.w / 2 : b.y + b.h / 2;
const edgeAt = (b: Box, s: Side) => s === "top" ? b.y : s === "bottom" ? b.y + b.h : s === "left" ? b.x : b.x + b.w;

const same = (a: Box, b: Box) => a.id === b.id && a.x === b.x && a.y === b.y;
const cx = (b: Box) => b.x + b.w / 2;
const cy = (b: Box) => b.y + b.h / 2;

/** True when an axis-aligned run passes through the inside of a box, a pixel in from its outline. */
function blocks(points: Point[], o: Box): boolean {
  const x0 = o.x + 1, x1 = o.x + o.w - 1, y0 = o.y + 1, y1 = o.y + o.h - 1;
  for (let i = 1; i < points.length; i++) {
    const [ax, ay] = points[i - 1]!, [bx, by] = points[i]!;
    const lox = Math.min(ax, bx), hix = Math.max(ax, bx), loy = Math.min(ay, by), hiy = Math.max(ay, by);
    if (lox < x1 && hix > x0 && loy < y1 && hiy > y0) return true;
  }
  return false;
}

/** The way between a decision's left or right vertex and a box above or below: one right angle, or a U. */
function sideExit(side: "left" | "right", p1: Point, p2: Point): Point[] {
  const out = side === "left" ? -1 : 1;
  if ((p2[0] - p1[0]) * out >= 8) return [p1, [p2[0], p1[1]], p2];
  const x0 = p1[0] + out * CLEAR, ym = p2[1] + (p2[1] >= p1[1] ? -CLEAR : CLEAR);
  return [p1, [x0, p1[1]], [x0, ym], [p2[0], ym], p2];
}

/** A run that goes around the boxes in its way, on whichever side is nearer, one lane further out each time. */
function detour(p1: Point, p2: Point, blocking: Box[], used: Map<string, number>): Point[] {
  const left = Math.min(...blocking.map((o) => o.x)) - CLEAR, right = Math.max(...blocking.map((o) => o.x + o.w)) + CLEAR;
  const goLeft = Math.abs(left - p1[0]) + Math.abs(left - p2[0]) <= Math.abs(right - p1[0]) + Math.abs(right - p2[0]);
  const key = `${goLeft ? "l" : "r"}:${Math.round(left)}:${Math.round(right)}`;
  const k = used.get(key) ?? 0; used.set(key, k + 1);
  const x = goLeft ? left - k * LANE : right + k * LANE;
  const s = p2[1] >= p1[1] ? CLEAR : -CLEAR;
  return [p1, [p1[0], p1[1] + s], [x, p1[1] + s], [x, p2[1] - s], [p2[0], p2[1] - s], p2];
}

/** The route an edge would take if every port sat at the middle of its side, used to test a choice of sides. */
function provisional(a: Box, b: Box, sf: Side, st: Side): Point[] {
  if (vertical(sf) && vertical(st)) {
    const lo = Math.max(a.x, b.x), hi = Math.min(a.x + a.w, b.x + b.w);
    const ax = hi > lo ? (lo + hi) / 2 : cx(a), bx = hi > lo ? (lo + hi) / 2 : cx(b);
    const p1: Point = [ax, edgeAt(a, sf)], p2: Point = [bx, edgeAt(b, st)];
    if (ax === bx) return [p1, p2];
    const m = (p1[1] + p2[1]) / 2;
    return [p1, [ax, m], [bx, m], p2];
  }
  if (!vertical(sf) && !vertical(st)) {
    const lo = Math.max(a.y, b.y), hi = Math.min(a.y + a.h, b.y + b.h);
    const ay = hi > lo ? (lo + hi) / 2 : cy(a), by = hi > lo ? (lo + hi) / 2 : cy(b);
    const p1: Point = [edgeAt(a, sf), ay], p2: Point = [edgeAt(b, st), by];
    if (ay === by) return [p1, p2];
    const m = (p1[0] + p2[0]) / 2;
    return [p1, [m, ay], [m, by], p2];
  }
  if (!vertical(sf)) return sideExit(sf as "left" | "right", [edgeAt(a, sf), cy(a)], [cx(b), edgeAt(b, st)]);
  return sideExit(st as "left" | "right", [edgeAt(b, st), cy(b)], [cx(a), edgeAt(a, sf)]).reverse();
}

/**
 * The side of each box an edge leaves and enters: the axis along which the boxes are further apart, or
 * the other axis when a box sits in the way of the first.
 */
function chooseSides(a: Box, b: Box, free: (sf: Side, st: Side) => boolean): [Side, Side] {
  const xOver = Math.min(a.x + a.w, b.x + b.w) - Math.max(a.x, b.x);
  const yOver = Math.min(a.y + a.h, b.y + b.h) - Math.max(a.y, b.y);
  const dx = cx(b) - cx(a), dy = cy(b) - cy(a);
  const down = xOver > 0 && yOver <= 0 ? true : yOver > 0 && xOver <= 0 ? false : Math.abs(dy) >= Math.abs(dx);
  const pair = (v: boolean): [Side, Side] => v ? (dy >= 0 ? ["bottom", "top"] : ["top", "bottom"]) : (dx >= 0 ? ["right", "left"] : ["left", "right"]);
  const first = pair(down);
  if (free(first[0], first[1])) return first;
  const other = pair(!down);
  return free(other[0], other[1]) ? other : first;
}

interface End { edge: number; end: "from" | "to"; self: Box; other: Box; side: Side; diamond: boolean; pos: number }

/**
 * Route every edge, fanning the ports that land on one side of one box. The optional obstacles are
 * every box on the figure: sides are chosen so a run keeps clear of them, and a downward run that
 * would still pass through one goes around it.
 */
export function routeEdges(items: RouteIn[], obstacles: Box[] = []): Map<string, Routed> {
  const out = new Map<string, Routed>();
  const ends: End[] = [];
  const clear = (it: RouteIn, sf: Side, st: Side) =>
    !obstacles.some((o) => !same(o, it.from) && !same(o, it.to) && blocks(provisional(it.from, it.to, sf, st), o));
  const sides: ([Side, Side] | null)[] = items.map((it, i) => {
    if (same(it.from, it.to)) return null;
    const [sf, st] = chooseSides(it.from, it.to, (a, b) => clear(it, a, b));
    ends.push({ edge: i, end: "from", self: it.from, other: it.to, side: sf, diamond: !!it.fromDiamond, pos: 0 });
    ends.push({ edge: i, end: "to", self: it.to, other: it.from, side: st, diamond: !!it.toDiamond, pos: 0 });
    return [sf, st];
  });
  const endOf = (edge: number, end: "from" | "to") => ends.find((e) => e.edge === edge && e.end === end)!;
  const setSide = (edge: number, end: "from" | "to", side: Side) => {
    const s = sides[edge]!;
    sides[edge] = end === "from" ? [side, s[1]] : [s[0], side];
    endOf(edge, end).side = side;
  };

  // A decision whose target sits wholly above or below it enters that target by its top or bottom, so a
  // branch out of a side vertex reads as one turn down, not a sideways step into the target's flank.
  items.forEach((it, i) => {
    const s = sides[i];
    if (!s || !it.fromDiamond || vertical(s[0])) return;
    const below = it.to.y >= it.from.y + it.from.h, above = it.to.y + it.to.h <= it.from.y;
    if (!below && !above) return;
    const t: Side = below ? "top" : "bottom";
    if (clear(it, s[0], t)) setSide(i, "to", t);
  });

  // A decision has one vertex a side, so edges that would share one spill onto the side vertices: the
  // one coming from or going furthest left takes the left vertex, the furthest right takes the right.
  const crowd = new Map<string, End[]>();
  for (const e of ends) {
    if (!e.diamond || !vertical(e.side)) continue;
    const k = `${e.self.id}:${e.self.x}:${e.self.y}:${e.side}`;
    (crowd.get(k) ?? crowd.set(k, []).get(k)!).push(e);
  }
  // Exits are placed first, so an incoming edge only takes a side vertex an exit has left free.
  const crowds = [...crowd.values()].sort((p, q) => Number(q.some((e) => e.end === "from")) - Number(p.some((e) => e.end === "from")));
  for (const g of crowds) {
    if (g.length < 2) continue;
    const sorted = [...g].sort((p, q) => cx(p.other) - cx(q.other) || p.edge - q.edge);
    const first = sorted[0]!, last = sorted[sorted.length - 1]!;
    const give = (e: End, side: Side) => {
      const s = sides[e.edge]!;
      const next: [Side, Side] = e.end === "from" ? [side, s[1]] : [s[0], side];
      if (ends.some((o) => o !== e && same(o.self, e.self) && o.side === side)) return;
      if (clear(items[e.edge]!, next[0], next[1])) setSide(e.edge, e.end, side);
    };
    if (cx(last.other) - cx(first.other) < APART) {
      // Every other end sits in one column, so the vertex cannot be shared by sorting left from right.
      // The edge that runs furthest takes the right vertex and loops round, and the nearer keeps this one.
      const far = [...g].sort((p, q) => Math.abs(cy(q.other) - cy(q.self)) - Math.abs(cy(p.other) - cy(p.self)))[0]!;
      give(far, "right");
      continue;
    }
    if (cx(first.other) < cx(first.self) - APART) give(first, "left");
    if (cx(last.other) > cx(last.self) + APART) give(last, "right");
  }

  // Group the ends by the box side they land on, then give each end its own point along that side.
  const groups = new Map<string, End[]>();
  for (const e of ends) {
    const k = `${e.self.id}:${e.self.x}:${e.self.y}:${e.side}`;
    (groups.get(k) ?? groups.set(k, []).get(k)!).push(e);
  }
  for (const g of groups.values()) {
    g.sort((p, q) => centreOnAxis(p.other, p.side) - centreOnAxis(q.other, q.side) || p.edge - q.edge);
    const n = g.length;
    g.forEach((e, k) => {
      const [lo, hi] = span(e.self, e.side);
      if (e.diamond) { e.pos = (lo + hi) / 2; return; }
      if (n > 1) { e.pos = lo + (hi - lo) * (k + 1) / (n + 1); return; }
      const [olo, ohi] = span(e.other, e.side);
      const a = Math.max(lo, olo), b = Math.min(hi, ohi);
      // A lone port aims at the middle of what the two boxes share, so aligned boxes get a straight line.
      e.pos = b > a ? (a + b) / 2 : (lo + hi) / 2;
    });
  }

  // Join the two ports. When they do not line up, the run between them sits in a lane of its own.
  const lanes = new Map<string, number>();
  const detours = new Map<string, number>();
  items.forEach((it, i) => {
    const s = sides[i];
    if (!s) {
      const a = it.from, y = a.y + a.h / 2;
      const x = a.x + a.w;
      out.set(it.id, { id: it.id, fromSide: "right", toSide: "right", points: [[round(x), round(y - 8)], [round(x + 24), round(y - 8)], [round(x + 24), round(y + 8)], [round(x), round(y + 8)]] });
      return;
    }
    const f = endOf(i, "from"), t = endOf(i, "to");
    const p1: Point = vertical(s[0]) ? [f.pos, edgeAt(it.from, s[0])] : [edgeAt(it.from, s[0]), f.pos];
    const p2: Point = vertical(s[1]) ? [t.pos, edgeAt(it.to, s[1])] : [edgeAt(it.to, s[1]), t.pos];
    let points: Point[];
    if (!vertical(s[0]) && vertical(s[1])) {
      points = sideExit(s[0] as "left" | "right", p1, p2);
    } else if (vertical(s[0]) && !vertical(s[1])) {
      points = sideExit(s[1] as "left" | "right", p2, p1).reverse();
    } else {
      const vert = vertical(s[0]);
      const cross = vert ? p2[0] - p1[0] : p2[1] - p1[1];
      if (Math.abs(cross) < 0.01) {
        points = [p1, p2];
      } else {
        const key = `${vert ? "v" : "h"}:${Math.round(vert ? p1[1] : p1[0])}:${Math.round(vert ? p2[1] : p2[0])}`;
        const k = lanes.get(key) ?? 0; lanes.set(key, k + 1);
        points = vert
          ? [p1, [p1[0], (p1[1] + p2[1]) / 2 + k * LANE], [p2[0], (p1[1] + p2[1]) / 2 + k * LANE], p2]
          : [p1, [(p1[0] + p2[0]) / 2 + k * LANE, p1[1]], [(p1[0] + p2[0]) / 2 + k * LANE, p2[1]], p2];
      }
      if (vert) {
        const blocking = obstacles.filter((o) => !same(o, it.from) && !same(o, it.to) && blocks(points, o));
        if (blocking.length) points = detour(p1, p2, blocking, detours);
      }
    }
    out.set(it.id, { id: it.id, fromSide: s[0], toSide: s[1], points: points.map(([x, y]) => [round(x), round(y)] as Point) });
  });
  spreadRuns([...out.values()]);
  return out;
}

/**
 * Pull apart two middle runs of different edges that lie side by side closer than a lane. Only the
 * runs between the first and last segments move, so ports stay on their boxes; the later edge gives way.
 */
function spreadRuns(routes: Routed[]): void {
  for (let pass = 0; pass < 4; pass++) {
    let moved = false;
    for (let i = 0; i < routes.length; i++) for (let j = i + 1; j < routes.length; j++) {
      const a = routes[i]!.points, b = routes[j]!.points;
      for (let p = 1; p + 2 < a.length; p++) for (let q = 1; q + 2 < b.length; q++) {
        const v = a[p]![0] === a[p + 1]![0] && b[q]![0] === b[q + 1]![0];
        const h = a[p]![1] === a[p + 1]![1] && b[q]![1] === b[q + 1]![1];
        if (!v && !h) continue;
        const k = v ? 0 : 1, m = v ? 1 : 0;
        const gap = b[q]![k] - a[p]![k];
        const span = Math.min(Math.max(a[p]![m], a[p + 1]![m]), Math.max(b[q]![m], b[q + 1]![m])) - Math.max(Math.min(a[p]![m], a[p + 1]![m]), Math.min(b[q]![m], b[q + 1]![m]));
        if (Math.abs(gap) >= LANE || span <= 1) continue;
        const to = round(a[p]![k] + (gap < 0 ? -LANE : LANE));
        b[q]![k] = to; b[q + 1]![k] = to;
        moved = true;
      }
    }
    if (!moved) break;
  }
}

/** The middle of the longest segment of a route, where a label reads best. */
export function routeMidpoint(points: Point[]): Point {
  let best: [Point, Point] = [points[0]!, points[points.length - 1]!], len = -1;
  for (let i = 1; i < points.length; i++) {
    const a = points[i - 1]!, b = points[i]!, l = Math.abs(a[0] - b[0]) + Math.abs(a[1] - b[1]);
    if (l > len) { len = l; best = [a, b]; }
  }
  return [(best[0][0] + best[1][0]) / 2, (best[0][1] + best[1][1]) / 2];
}
