// grain/components/organisms/diagram/diagram-check.ts: a checker for a drawn diagram.
//
// It reads the SVG string a renderer returns and reports what a reader would see as a defect: an
// edge that runs on a slant, two edges that meet on one point of a box, a label sitting on a box,
// two boxes on top of each other, a figure with more in it than a reader can hold, and more than one
// emphasised flow. The rules and
// the budget come from drawio-design by Mitchell Stares, a port of diagram-design by Cathryn
// Lavery (both MIT), which fails the same defects in draw.io files before it ships them.
//
// A fail is a defect. A warn is advice. The checker never throws on a figure it cannot read: a
// curve, a diamond or a shape it does not know is skipped, and the rest is still checked.

import { overlaps, type Box, type Point } from "./diagram.ts";

export type CheckRule = "diagonal" | "shared-port" | "label-over-box" | "node-overlap" | "budget" | "focal";
export interface Finding { rule: CheckRule; severity: "fail" | "warn"; message: string }

/** The most a reader holds in one figure before it should be split. */
export const DIAGRAM_BUDGET = { nodes: 9, edges: 12 } as const;

const TOLERANCE = 0.5;
const PORT_DISTANCE = 1;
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

interface Edge { id: string; pts: Point[] }

function readEdges(svg: string): Edge[] {
  const re = new RegExp(`data-edge="([^"]+)"[^>]*>(?:<title>[^<]*</title>)?<path class="dg-line[^"]*" d="([^"]+)"`, "g");
  const out: Edge[] = [];
  for (const m of svg.matchAll(re)) {
    const pts = pathPoints(m[2]);
    if (pts && pts.length >= 2) out.push({ id: m[1], pts });
  }
  return out;
}

function readBoxes(svg: string): Box[] {
  const re = new RegExp(`class="dg-node[^"]*"[^>]*?data-node="([^"]+)"[^>]*>(?:<title>[^<]*</title>)?<rect[^>]*?\\bx="(${num})" y="(${num})" width="(${num})" height="(${num})"`, "g");
  return [...svg.matchAll(re)].map((m) => ({ id: m[1], x: +m[2], y: +m[3], w: +m[4], h: +m[5] }));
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

  for (let i = 0; i < edges.length; i++) {
    for (let j = i + 1; j < edges.length; j++) {
      const a = edges[i], b = edges[j];
      const endsOf = (e: Edge) => [e.pts[0], e.pts[e.pts.length - 1]];
      const shared = endsOf(a).find((p) => endsOf(b).some((q) => near(p, q)));
      if (shared) findings.push({ rule: "shared-port", severity: "fail", message: `Edges ${a.id} and ${b.id} meet on the same point, ${shared[0]},${shared[1]}. Give each its own port along the box edge.` });
    }
  }

  for (let i = 0; i < boxes.length; i++) {
    for (let j = i + 1; j < boxes.length; j++) {
      if (overlaps(boxes[i], boxes[j])) findings.push({ rule: "node-overlap", severity: "fail", message: `Boxes ${boxes[i].id} and ${boxes[j].id} overlap.` });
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
