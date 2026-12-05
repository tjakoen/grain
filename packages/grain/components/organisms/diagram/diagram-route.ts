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

const round = (n: number) => Math.round(n * 10) / 10;
const vertical = (s: Side) => s === "top" || s === "bottom";
const span = (b: Box, s: Side): [number, number] => vertical(s) ? [b.x, b.x + b.w] : [b.y, b.y + b.h];
const mid = (b: Box, s: Side) => { const [lo, hi] = span(b, s); return (lo + hi) / 2; };
const centreOnAxis = (b: Box, s: Side) => vertical(s) ? b.x + b.w / 2 : b.y + b.h / 2;
const edgeAt = (b: Box, s: Side) => s === "top" ? b.y : s === "bottom" ? b.y + b.h : s === "left" ? b.x : b.x + b.w;

/** The side of each box an edge leaves and enters: the axis along which the boxes are further apart. */
function chooseSides(a: Box, b: Box): [Side, Side] {
  const xOver = Math.min(a.x + a.w, b.x + b.w) - Math.max(a.x, b.x);
  const yOver = Math.min(a.y + a.h, b.y + b.h) - Math.max(a.y, b.y);
  const dx = b.x + b.w / 2 - (a.x + a.w / 2), dy = b.y + b.h / 2 - (a.y + a.h / 2);
  const down = xOver > 0 && yOver <= 0 ? true : yOver > 0 && xOver <= 0 ? false : Math.abs(dy) >= Math.abs(dx);
  if (down) return dy >= 0 ? ["bottom", "top"] : ["top", "bottom"];
  return dx >= 0 ? ["right", "left"] : ["left", "right"];
}

interface End { edge: number; end: "from" | "to"; self: Box; other: Box; side: Side; diamond: boolean; pos: number }

/** Route every edge, fanning the ports that land on one side of one box. */
export function routeEdges(items: RouteIn[]): Map<string, Routed> {
  const out = new Map<string, Routed>();
  const ends: End[] = [];
  const sides: ([Side, Side] | null)[] = items.map((it, i) => {
    if (it.from === it.to || it.from.id === it.to.id && it.from.x === it.to.x && it.from.y === it.to.y) return null;
    const [sf, st] = chooseSides(it.from, it.to);
    ends.push({ edge: i, end: "from", self: it.from, other: it.to, side: sf, diamond: !!it.fromDiamond, pos: 0 });
    ends.push({ edge: i, end: "to", self: it.to, other: it.from, side: st, diamond: !!it.toDiamond, pos: 0 });
    return [sf, st];
  });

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
  const at = (edge: number, end: "from" | "to") => ends.find((e) => e.edge === edge && e.end === end)!;

  // Join the two ports. When they do not line up, the run between them sits in a lane of its own.
  const lanes = new Map<string, number>();
  items.forEach((it, i) => {
    const s = sides[i];
    if (!s) {
      const a = it.from, y = a.y + a.h / 2;
      const x = a.x + a.w;
      out.set(it.id, { id: it.id, fromSide: "right", toSide: "right", points: [[round(x), round(y - 8)], [round(x + 24), round(y - 8)], [round(x + 24), round(y + 8)], [round(x), round(y + 8)]] });
      return;
    }
    const f = at(i, "from"), t = at(i, "to");
    const vert = vertical(s[0]);
    const p1: Point = vert ? [f.pos, edgeAt(it.from, s[0])] : [edgeAt(it.from, s[0]), f.pos];
    const p2: Point = vert ? [t.pos, edgeAt(it.to, s[1])] : [edgeAt(it.to, s[1]), t.pos];
    const cross = vert ? p2[0] - p1[0] : p2[1] - p1[1];
    let points: Point[];
    if (Math.abs(cross) < 0.01) {
      points = [p1, p2];
    } else {
      const key = `${vert ? "v" : "h"}:${Math.round(vert ? p1[1] : p1[0])}:${Math.round(vert ? p2[1] : p2[0])}`;
      const k = lanes.get(key) ?? 0; lanes.set(key, k + 1);
      points = vert
        ? [p1, [p1[0], (p1[1] + p2[1]) / 2 + k * LANE], [p2[0], (p1[1] + p2[1]) / 2 + k * LANE], p2]
        : [p1, [(p1[0] + p2[0]) / 2 + k * LANE, p1[1]], [(p1[0] + p2[0]) / 2 + k * LANE, p2[1]], p2];
    }
    out.set(it.id, { id: it.id, fromSide: s[0], toSide: s[1], points: points.map(([x, y]) => [round(x), round(y)] as Point) });
  });
  return out;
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
