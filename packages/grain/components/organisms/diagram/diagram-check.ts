// grain/components/organisms/diagram/diagram-check.ts: a checker for a drawn diagram.
//
// It reads the SVG string a renderer returns and reports what a reader would see as a defect: an
// edge that runs on a slant, two edges that meet on one point of a box, a label sitting on a box,
// two boxes on top of each other, a figure with more in it than a reader can hold, an edge running through a
// box it does not touch, and more than one emphasised flow. The rules and
// the budget come from drawio-design by Mitchell Stares, a port of diagram-design by Cathryn
// Lavery (both MIT), which fails the same defects in draw.io files before it ships them.
//
// A fail is a defect. A warn is advice. The checker never throws on a figure it cannot read: a
// curve, a diamond or a shape it does not know is skipped, and the rest is still checked.

import { overlaps, type Box, type Point } from "./diagram.ts";

export type CheckRule = "diagonal" | "shared-port" | "label-over-box" | "node-overlap" | "budget" | "focal" | "edge-through-box" | "parallel-close";
export interface Finding { rule: CheckRule; severity: "fail" | "warn"; message: string }

/** The most a reader holds in one figure before it should be split. */
export const DIAGRAM_BUDGET = { nodes: 9, edges: 12 } as const;

const TOLERANCE = 0.5;
const PORT_DISTANCE = 1;
/** Two parallel runs closer than this read as one thick line. */
const RUN_GAP = 8;
const num = "-?\\d+(?:\\.\\d+)?";

/** The corner points of a path made of M, L, H and V commands, or null for anything curved. */
function pathPoints(d: string): Point[] | null {
  if (/[CcQqSsTtAa]/.test(d)) return null;
  const pts: Point[] = [];
  let x = 0, y = 0;
  for (const m of d.matchAll(/([MLHVmlhv])([^MLHVZmlhvz]*)/g)) {
    const rel = m[1] === m[1].toLowerCase();
    const n = (m[2].match(new RegExp(num, "g")) ?? []).map(Number);
    const cmd = m[1].toUpperCase();
    if (cmd === "H") { for (const v of n) { x = rel ? x + v : v; pts.push([x, y]); } }
    else if (cmd === "V") { for (const v of n) { y = rel ? y + v : v; pts.push([x, y]); } }
    else for (let i = 0; i + 1 < n.length; i += 2) {
      x = rel ? x + n[i] : n[i]; y = rel ? y + n[i + 1] : n[i + 1];
      pts.push([x, y]);
    }
  }
  return pts;
}

interface Edge { id: string; pts: Point[]; ends: string[] }

function readEdges(svg: string): Edge[] {
  const re = new RegExp(`data-edge="([^"]+)"([^>]*)>(?:<title>[^<]*</title>)?<path class="dg-line[^"]*" d="([^"]+)"`, "g");
  const out: Edge[] = [];
  for (const m of svg.matchAll(re)) {
    const pts = pathPoints(m[3]);
    const ends = (m[2].match(/data-ends="([^"]*)"/)?.[1] ?? "").split(" ").filter(Boolean);
    if (pts && pts.length >= 2) out.push({ id: m[1], pts, ends });
  }
  return out;
}

/** Each node's outline box: its first rectangle, or the extent of its outline when it is drawn as a path. */
function readBoxes(svg: string): Box[] {
  const out: Box[] = [];
  for (const m of svg.matchAll(/class="dg-node[^"]*"[^>]*?data-node="([^"]+)"[^>]*>([\s\S]*?)<\/(?:g|a)>/g)) {
    const rect = m[2].match(new RegExp(`<rect[^>]*?\\bx="(${num})" y="(${num})" width="(${num})" height="(${num})"`));
    if (rect) { out.push({ id: m[1], x: +rect[1], y: +rect[2], w: +rect[3], h: +rect[4] }); continue; }
    const d = m[2].match(/<path class="dg-box[^"]*" d="([^"]+)"/)?.[1];
    const pairs = d ? [...d.matchAll(new RegExp(`(${num}),(${num})`, "g"))].map((q) => [+q[1], +q[2]] as Point) : [];
    if (pairs.length >= 3) {
      const xs = pairs.map((q) => q[0]), ys = pairs.map((q) => q[1]);
      out.push({ id: m[1], x: Math.min(...xs), y: Math.min(...ys), w: Math.max(...xs) - Math.min(...xs), h: Math.max(...ys) - Math.min(...ys) });
    }
  }
  return out;
}

function readLabels(svg: string): (Box & { text: string })[] {
  const re = new RegExp(`<g class="dg-elabel"><rect x="(${num})" y="(${num})" width="(${num})" height="(${num})"[^>]*/><text[^>]*>([^<]*)</text>`, "g");
  return [...svg.matchAll(re)].map((m, i) => ({ id: `label-${i}`, x: +m[1], y: +m[2], w: +m[3], h: +m[4], text: m[5] }));
}

const near = (a: Point, b: Point) => Math.abs(a[0] - b[0]) <= PORT_DISTANCE && Math.abs(a[1] - b[1]) <= PORT_DISTANCE;

/** Check one rendered diagram. An empty list means nothing was found. */
export function checkDiagram(svg: string): Finding[] {
  const findings: Finding[] = [];
  const edges = readEdges(svg);
  const boxes = readBoxes(svg);

  for (const e of edges) {
    for (let i = 1; i < e.pts.length; i++) {
      const [x1, y1] = e.pts[i - 1], [x2, y2] = e.pts[i];
      if (Math.abs(x1 - x2) > TOLERANCE && Math.abs(y1 - y2) > TOLERANCE) {
        findings.push({ rule: "diagonal", severity: "fail", message: `Edge ${e.id} runs on a slant from ${x1},${y1} to ${x2},${y2}. Route it with right-angle bends.` });
        break;
      }
    }
  }

  // Two edges on one point: a merge (both end there) is how a decision takes several arrows in, and a
  // fork (both start there) is how it sends several out, so those pass or warn. An edge coming in on a
  // point another leaves from is the defect.
  for (let i = 0; i < edges.length; i++) {
    for (let j = i + 1; j < edges.length; j++) {
      const a = edges[i]!, b = edges[j]!;
      const first = (e: Edge) => e.pts[0]!, last = (e: Edge) => e.pts[e.pts.length - 1]!;
      const startStart = near(first(a), first(b)), endEnd = near(last(a), last(b));
      const mixed = near(first(a), last(b)) || near(last(a), first(b));
      const at = startStart ? first(a) : endEnd ? last(a) : near(first(a), last(b)) ? first(a) : last(a);
      if (mixed) findings.push({ rule: "shared-port", severity: "fail", message: `Edges ${a.id} and ${b.id} meet on the same point, ${at[0]},${at[1]}, one coming in and one going out. Give each its own port along the box edge.` });
      else if (startStart) findings.push({ rule: "shared-port", severity: "warn", message: `Edges ${a.id} and ${b.id} leave from the same point, ${at[0]},${at[1]}. That reads as a fork on a decision and as a mistake on a box.` });
    }
  }

  // Two runs of different edges side by side, closer than a reader can tell apart. Only the middle of
  // an edge counts: the first and last segments sit on a box and may meet there.
  const runs = (e: Edge) => e.pts.slice(1, -2).map((p, k) => [p, e.pts[k + 2]!] as [Point, Point]);
  for (let i = 0; i < edges.length; i++) {
    for (let j = i + 1; j < edges.length; j++) {
      const hit = runs(edges[i]!).some(([a, b]) => runs(edges[j]!).some(([c, d]) => {
        const v = Math.abs(a[0] - b[0]) < TOLERANCE && Math.abs(c[0] - d[0]) < TOLERANCE;
        const h = Math.abs(a[1] - b[1]) < TOLERANCE && Math.abs(c[1] - d[1]) < TOLERANCE;
        if (!v && !h) return false;
        const k = v ? 0 : 1, m = v ? 1 : 0;
        const gap = Math.abs(a[k] - c[k]);
        const span = Math.min(Math.max(a[m], b[m]), Math.max(c[m], d[m])) - Math.max(Math.min(a[m], b[m]), Math.min(c[m], d[m]));
        return gap < RUN_GAP && span > 1;
      }));
      if (hit) findings.push({ rule: "parallel-close", severity: "fail", message: `Edges ${edges[i]!.id} and ${edges[j]!.id} run side by side closer than ${RUN_GAP}px. Space the runs apart.` });
    }
  }

  for (let i = 0; i < boxes.length; i++) {
    for (let j = i + 1; j < boxes.length; j++) {
      if (overlaps(boxes[i], boxes[j])) findings.push({ rule: "node-overlap", severity: "fail", message: `Boxes ${boxes[i].id} and ${boxes[j].id} overlap.` });
    }
  }

  for (const e of edges) {
    for (const b of boxes) {
      if (e.ends.includes(b.id)) continue;
      const hit = e.pts.some((p, i) => {
        if (i === 0) return false;
        const q = e.pts[i - 1]!;
        return Math.min(p[0], q[0]) < b.x + b.w - 1 && Math.max(p[0], q[0]) > b.x + 1 && Math.min(p[1], q[1]) < b.y + b.h - 1 && Math.max(p[1], q[1]) > b.y + 1;
      });
      if (hit) findings.push({ rule: "edge-through-box", severity: "fail", message: `Edge ${e.id} runs through box ${b.id}. Route it around.` });
    }
  }

  for (const l of readLabels(svg)) {
    const hit = boxes.find((b) => overlaps(b, l));
    if (hit) findings.push({ rule: "label-over-box", severity: "fail", message: `The label "${l.text}" sits on box ${hit.id}.` });
  }

  const nodeCount = (svg.match(/class="dg-node[ "]/g) ?? []).length;
  const edgeCount = (svg.match(/data-edge="/g) ?? []).length;
  if (nodeCount > DIAGRAM_BUDGET.nodes) findings.push({ rule: "budget", severity: "warn", message: `${nodeCount} nodes; more than ${DIAGRAM_BUDGET.nodes} is hard to hold. Consider splitting the figure.` });
  if (edgeCount > DIAGRAM_BUDGET.edges) findings.push({ rule: "budget", severity: "warn", message: `${edgeCount} edges; more than ${DIAGRAM_BUDGET.edges} is hard to follow. Consider splitting the figure.` });

  const focal = (svg.match(/class="dg-edge[^"]*\bdg-emphasis\b/g) ?? []).length;
  if (focal > 1) findings.push({ rule: "focal", severity: "warn", message: `${focal} flows are emphasised. FIGURES allows one payoff, because if two are the point, neither is.` });

  return findings;
}
