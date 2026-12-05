// grain/components/organisms/diagram/diagram-route.test.ts: right-angle routes and fanned ports.
import { test, expect, describe } from "bun:test";
import { routeEdges, type RouteIn } from "./diagram-route.ts";
import type { Box, Point } from "./diagram.ts";

const box = (id: string, x: number, y: number, w = 120, h = 48): Box => ({ id, x, y, w, h });
const route = (items: RouteIn[]) => routeEdges(items);
const axisAligned = (pts: Point[]) => pts.every((p, i) => i === 0 || p[0] === pts[i - 1]![0] || p[1] === pts[i - 1]![1]);
const onBoundary = (b: Box, [x, y]: Point) =>
  (Math.abs(x - b.x) < 0.01 || Math.abs(x - (b.x + b.w)) < 0.01) && y >= b.y - 0.01 && y <= b.y + b.h + 0.01
  || (Math.abs(y - b.y) < 0.01 || Math.abs(y - (b.y + b.h)) < 0.01) && x >= b.x - 0.01 && x <= b.x + b.w + 0.01;

describe("routes", () => {
  test("two boxes one above the other, overlapping in x, are joined by one straight vertical line", () => {
    const r = route([{ id: "e", from: box("a", 0, 0), to: box("b", 20, 120) }]).get("e")!;
    expect(r.points).toHaveLength(2);
    expect(r.points[0]![0]).toBe(r.points[1]![0]);
    expect(r.fromSide).toBe("bottom");
    expect(r.toSide).toBe("top");
  });

  test("two boxes side by side, overlapping in y, are joined by one straight horizontal line", () => {
    const r = route([{ id: "e", from: box("a", 0, 0), to: box("b", 240, 10) }]).get("e")!;
    expect(r.points).toHaveLength(2);
    expect(r.points[0]![1]).toBe(r.points[1]![1]);
    expect(r.fromSide).toBe("right");
    expect(r.toSide).toBe("left");
  });

  test("boxes that share no row and no column are joined by right angles, from one boundary to the other", () => {
    const a = box("a", 0, 0), b = box("b", 400, 300);
    const r = route([{ id: "e", from: a, to: b }]).get("e")!;
    expect(r.points.length).toBeGreaterThan(2);
    expect(axisAligned(r.points)).toBe(true);
    expect(onBoundary(a, r.points[0]!)).toBe(true);
    expect(onBoundary(b, r.points[r.points.length - 1]!)).toBe(true);
  });

  test("an edge that runs upward leaves the top and enters the bottom", () => {
    const r = route([{ id: "e", from: box("a", 0, 300), to: box("b", 10, 0) }]).get("e")!;
    expect(r.fromSide).toBe("top");
    expect(r.toSide).toBe("bottom");
  });
});

describe("ports", () => {
  test("three edges leaving one side take three separate points at least 12px apart", () => {
    const a = box("a", 200, 0, 240);
    const items: RouteIn[] = [
      { id: "e1", from: a, to: box("x", 0, 200) },
      { id: "e2", from: a, to: box("y", 200, 200) },
      { id: "e3", from: a, to: box("z", 400, 200) },
    ];
    const out = route(items);
    const xs = items.map((i) => out.get(i.id)!.points[0]![0]).sort((p, q) => p - q);
    expect(xs[1]! - xs[0]!).toBeGreaterThanOrEqual(12);
    expect(xs[2]! - xs[1]!).toBeGreaterThanOrEqual(12);
    for (const i of items) expect(axisAligned(out.get(i.id)!.points)).toBe(true);
  });

  test("two flows between the same pair do not share a point on either box", () => {
    const a = box("a", 0, 0), b = box("b", 300, 0);
    const out = route([{ id: "e1", from: a, to: b }, { id: "e2", from: b, to: a }]);
    const [p, q] = [out.get("e1")!.points, out.get("e2")!.points];
    expect(Math.abs(p[0]![1] - q[q.length - 1]![1])).toBeGreaterThanOrEqual(12);
    expect(Math.abs(p[p.length - 1]![1] - q[0]![1])).toBeGreaterThanOrEqual(12);
  });

  test("an edge into a diamond lands on its vertex, the middle of the side", () => {
    const d = box("d", 100, 200, 140, 76);
    const r = route([{ id: "e", from: box("a", 100, 0, 140), to: d, toDiamond: true }]).get("e")!;
    const end = r.points[r.points.length - 1]!;
    expect(end[0]).toBe(d.x + d.w / 2);
    expect(end[1]).toBe(d.y);
  });

  test("an edge from a box to itself does not throw and still has two points", () => {
    const a = box("a", 0, 0);
    expect(route([{ id: "e", from: a, to: a }]).get("e")!.points.length).toBeGreaterThanOrEqual(2);
  });
});
