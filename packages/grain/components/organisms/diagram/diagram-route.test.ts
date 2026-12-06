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

describe("a decision's exits", () => {
  const d = box("d", 200, 0, 140, 76);
  const left = box("l", 0, 200), right = box("r", 400, 200), below = box("b", 190, 200, 160);

  test("two exits to boxes either side leave by the left and right vertices, in one right angle each", () => {
    const out = route([
      { id: "yes", from: d, to: left, fromDiamond: true },
      { id: "no", from: d, to: right, fromDiamond: true },
    ]);
    expect(out.get("yes")!.fromSide).toBe("left");
    expect(out.get("no")!.fromSide).toBe("right");
    expect(out.get("yes")!.points[0]).toEqual([200, 38]);
    expect(out.get("no")!.points[0]).toEqual([340, 38]);
    for (const id of ["yes", "no"]) {
      expect(out.get(id)!.points).toHaveLength(3);
      expect(axisAligned(out.get(id)!.points)).toBe(true);
    }
  });

  test("three exits use the left vertex, the bottom vertex and the right vertex", () => {
    const out = route([
      { id: "a", from: d, to: left, fromDiamond: true },
      { id: "b", from: d, to: below, fromDiamond: true },
      { id: "c", from: d, to: right, fromDiamond: true },
    ]);
    expect([out.get("a")!.fromSide, out.get("b")!.fromSide, out.get("c")!.fromSide]).toEqual(["left", "bottom", "right"]);
  });

  test("two exits to boxes in one column below share no vertex: the farther loops out of the right one", () => {
    const near = box("x", 190, 200, 160), far = box("y", 190, 400, 160);
    const out = routeEdges([
      { id: "a", from: d, to: near, fromDiamond: true },
      { id: "b", from: d, to: far, fromDiamond: true },
    ], [d, near, far]);
    expect(out.get("a")!.fromSide).toBe("bottom");
    expect(out.get("b")!.fromSide).toBe("right");
    expect(axisAligned(out.get("b")!.points)).toBe(true);
    expect(out.get("b")!.points.some(([x, y]) => x > near.x && x < near.x + near.w && y > near.y && y < near.y + near.h)).toBe(false);
  });
});

describe("a box in the way", () => {
  const inside = (b: Box, [x, y]: Point) => x > b.x && x < b.x + b.w && y > b.y && y < b.y + b.h;
  const crosses = (pts: Point[], b: Box) => pts.some((p, i) => {
    if (i === 0) return false;
    const q = pts[i - 1]!;
    const n = 20;
    return Array.from({ length: n + 1 }, (_, k) => [q[0] + (p[0] - q[0]) * k / n, q[1] + (p[1] - q[1]) * k / n] as Point).some((m) => inside(b, m));
  });

  test("an edge that skips a row goes around the box between, not through it", () => {
    const a = box("a", 100, 0), mid = box("m", 100, 150), z = box("z", 100, 300);
    const r = routeEdges([{ id: "skip", from: a, to: z }], [a, mid, z]).get("skip")!;
    expect(crosses(r.points, mid)).toBe(false);
    expect(axisAligned(r.points)).toBe(true);
    expect(r.points[0]![1]).toBe(a.y + a.h);
    expect(r.points[r.points.length - 1]![1]).toBe(z.y);
  });

  test("an edge with a clear run is left as it was", () => {
    const a = box("a", 100, 0), z = box("z", 100, 300);
    const r = routeEdges([{ id: "e", from: a, to: z }], [a, z]).get("e")!;
    expect(r.points).toHaveLength(2);
  });
});
