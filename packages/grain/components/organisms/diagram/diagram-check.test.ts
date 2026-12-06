// grain/components/organisms/diagram/diagram-check.test.ts: the checker's rules, each on a tiny
// hand-built figure, then the shipped renderers measured against it.
import { test, expect, describe } from "bun:test";
import { checkDiagram, DIAGRAM_BUDGET } from "./diagram-check.ts";
import { dfdDiagram, layeredDiagram, erdDiagram } from "./diagram.ts";

const node = (id: string, x: number, y: number, w = 100, h = 40) =>
  `<g class="dg-node" data-node="${id}"><title>${id}</title><rect class="dg-box" x="${x}" y="${y}" width="${w}" height="${h}"/></g>`;
const edge = (id: string, d: string) =>
  `<g class="dg-edge" data-edge="${id}" data-ends="a b"><title>${id}</title><path class="dg-line" d="${d}"/><path class="dg-hit" d="${d}"/></g>`;
const label = (x: number, y: number, w = 60) =>
  `<g class="dg-elabel"><rect x="${x}" y="${y}" width="${w}" height="18" rx="3"/><text x="${x}" y="${y + 13}">x</text></g>`;
const svg = (inner: string) => `<svg class="diagram__svg">${inner}</svg>`;
const rules = (s: string) => checkDiagram(s).map((f) => f.rule);

describe("the checker's rules", () => {
  test("a clean figure has no findings", () => {
    const s = svg(edge("e1", "M100,20 L200,20") + node("a", 0, 0) + node("b", 200, 0));
    expect(checkDiagram(s)).toEqual([]);
  });

  test("a diagonal segment fails", () => {
    const s = svg(edge("e1", "M100,20 L200,60") + node("a", 0, 0) + node("b", 200, 40));
    const f = checkDiagram(s).find((x) => x.rule === "diagonal");
    expect(f?.severity).toBe("fail");
    expect(f?.message).toContain("e1");
  });

  test("horizontal, vertical and bent routes are not diagonal", () => {
    const s = svg(edge("e1", "M100,20 H150 V80 H200") + edge("e2", "M10,10 L10,90"));
    expect(rules(s)).not.toContain("diagonal");
  });

  test("an edge coming in on a point another leaves from fails", () => {
    const s = svg(edge("e1", "M100,20 L200,20") + edge("e2", "M200,20 L300,20"));
    const f = checkDiagram(s).find((x) => x.rule === "shared-port");
    expect(f?.severity).toBe("fail");
    expect(f?.message).toContain("e1");
    expect(f?.message).toContain("e2");
  });

  test("two edges that merge into one point pass, and two that fork from one point warn", () => {
    const merge = checkDiagram(svg(edge("e1", "M100,20 L200,20") + edge("e2", "M300,20 L200,20")));
    expect(merge.filter((x) => x.rule === "shared-port")).toEqual([]);
    const fork = checkDiagram(svg(edge("e1", "M200,20 L100,20") + edge("e2", "M200,20 L300,20")));
    expect(fork.find((x) => x.rule === "shared-port")?.severity).toBe("warn");
  });

  test("two edges whose middle runs lie within a few pixels of each other fail", () => {
    const close = svg(edge("e1", "M0,0 L0,10 L100,10 L100,200 L50,200 L50,210") + edge("e2", "M300,0 L300,10 L104,10 L104,200 L150,200 L150,210"));
    expect(checkDiagram(close).find((x) => x.rule === "parallel-close")?.severity).toBe("fail");
    const apart = svg(edge("e1", "M0,0 L0,10 L100,10 L100,200 L50,200 L50,210") + edge("e2", "M300,0 L300,10 L130,10 L130,200 L150,200 L150,210"));
    expect(rules(apart)).not.toContain("parallel-close");
  });

  test("ports a few pixels apart are not shared", () => {
    const s = svg(edge("e1", "M100,20 L200,20") + edge("e2", "M300,40 L200,40"));
    expect(rules(s)).not.toContain("shared-port");
  });

  test("a label that covers a box fails", () => {
    const s = svg(node("a", 0, 0) + label(20, 10));
    expect(checkDiagram(s).find((x) => x.rule === "label-over-box")?.severity).toBe("fail");
  });

  test("a label beside a box passes", () => {
    const s = svg(node("a", 0, 0) + label(120, 10));
    expect(rules(s)).not.toContain("label-over-box");
  });

  test("two boxes that overlap fail", () => {
    const s = svg(node("a", 0, 0) + node("b", 60, 10));
    expect(checkDiagram(s).find((x) => x.rule === "node-overlap")?.severity).toBe("fail");
  });

  test("a boundary around its members is not an overlap", () => {
    const boundary = `<g class="dg-boundary" data-node="grp"><title>g</title><rect x="-10" y="-10" width="300" height="80" rx="14"/></g>`;
    expect(rules(svg(boundary + node("a", 0, 0)))).not.toContain("node-overlap");
  });

  test("an edge that runs through a box it does not touch fails", () => {
    const through = `<g class="dg-edge" data-edge="e" data-ends="a c"><title>e</title><path class="dg-line" d="M50,40 L50,300"/></g>`;
    const s = svg(through + node("a", 0, 0) + node("b", 0, 120) + node("c", 0, 260));
    const f = checkDiagram(s).find((x) => x.rule === "edge-through-box");
    expect(f?.severity).toBe("fail");
    expect(f?.message).toContain("b");
  });

  test("an edge that ends at a box, or goes around one, does not fail", () => {
    const around = `<g class="dg-edge" data-edge="e" data-ends="a c"><title>e</title><path class="dg-line" d="M50,40 L50,60 L150,60 L150,280 L50,280 L50,260"/></g>`;
    const s = svg(around + node("a", 0, 0) + node("b", 0, 120) + node("c", 0, 260));
    expect(rules(s)).not.toContain("edge-through-box");
  });

  test("a diamond in the way is found from its outline", () => {
    const d = `<g class="dg-node dg-k-decision" data-node="d"><title>d</title><path class="dg-box" d="M70,100 L140,138 L70,176 L0,138 z"/></g>`;
    const through = `<g class="dg-edge" data-edge="e" data-ends="a c"><title>e</title><path class="dg-line" d="M70,40 L70,300"/></g>`;
    expect(rules(svg(through + d + node("a", 20, 0) + node("c", 20, 260)))).toContain("edge-through-box");
  });

  test("more nodes or edges than the budget warns, and never fails", () => {
    const nodes = Array.from({ length: DIAGRAM_BUDGET.nodes + 1 }, (_, i) => node(`n${i}`, i * 120, 0)).join("");
    const edges = Array.from({ length: DIAGRAM_BUDGET.edges + 1 }, (_, i) => edge(`e${i}`, `M${i * 40},100 L${i * 40 + 20},100`)).join("");
    const found = checkDiagram(svg(nodes + edges)).filter((x) => x.rule === "budget");
    expect(found).toHaveLength(2);
    expect(found.every((x) => x.severity === "warn")).toBe(true);
  });
});

describe("the focal rule", () => {
  const flowEdge = (id: string, cls: string) =>
    `<g class="dg-edge${cls}" data-edge="${id}" data-ends="a b"><title>${id}</title><path class="dg-line" d="M0,${id.length * 40} L50,${id.length * 40}"/></g>`;

  test("one emphasised flow is the payoff and passes", () => {
    expect(rules(svg(flowEdge("e1", " dg-emphasis") + flowEdge("e22", "")))).not.toContain("focal");
  });

  test("two emphasised flows warn, because if two are the point then neither is", () => {
    const found = checkDiagram(svg(flowEdge("e1", " dg-emphasis") + flowEdge("e22", " dg-emphasis"))).find((x) => x.rule === "focal");
    expect(found?.severity).toBe("warn");
    expect(found?.message).toContain("2");
  });
});

describe("the shipped renderers, measured", () => {
  const flow = layeredDiagram({
    kind: "flowchart", label: "A short flow",
    nodes: [
      { id: "a", kind: "start", label: "Open" },
      { id: "b", kind: "action", label: "Read" },
      { id: "c", kind: "end", label: "Done" },
    ],
    edges: [{ from: "a", to: "b" }, { from: "b", to: "c" }],
  });

  test("a straight chain has no diagonal, no overlap and no label problem", () => {
    expect(checkDiagram(flow).filter((f) => f.severity === "fail")).toEqual([]);
  });

  // The Avero case from diagram.test.ts. Its flows were straight lines from box centre to box edge, and
  // four of the five ran on a slant. They are routed with right angles now, so the ceiling is zero and
  // any slanted flow is a regression.
  const avero = {
    nodes: [
      { id: "visitor", kind: "external", label: "Website visitor" },
      { id: "staff", kind: "external", label: "Staff" },
      { id: "client", kind: "external", label: "Client member" },
      { id: "book", kind: "process", label: "Book function", boundary: "supabase" },
      { id: "portal", kind: "process", label: "Client page", boundary: "browser" },
      { id: "bookings", kind: "store", label: "Bookings table", boundary: "supabase" },
      { id: "clients", kind: "store", label: "Client tables", boundary: "supabase" },
    ],
    boundaries: [{ id: "browser", label: "The user's browser" }, { id: "supabase", label: "Supabase project" }],
    flows: [
      { id: "f1", from: "visitor", to: "book", label: "Visitor sends a request" },
      { id: "f2", from: "book", to: "bookings" },
      { id: "f3", from: "clients", to: "portal" },
      { id: "f4", from: "staff", to: "clients" },
      { id: "f5", from: "client", to: "portal" },
    ],
  } as Parameters<typeof dfdDiagram>[0];
  const DIAGONAL_CEILING = 0;

  test("the Avero DFD has no slanted flow and no other defect", () => {
    const found = checkDiagram(dfdDiagram(avero));
    expect(found.filter((f) => f.rule === "diagonal").length).toBeLessThanOrEqual(DIAGONAL_CEILING);
    expect(found).toEqual([]);
  });

  test("a layered fan-out through a decision has no slanted edge and no shared port on a rectangle", () => {
    const svg = layeredDiagram({
      kind: "flowchart", label: "A branch",
      nodes: [
        { id: "s", kind: "start", label: "Open the link" },
        { id: "d", kind: "decision", label: "Signed in?" },
        { id: "a", kind: "action", label: "Show the page" },
        { id: "b", kind: "action", label: "Ask for a sign in" },
        { id: "c", kind: "action", label: "Show an error" },
        { id: "e", kind: "end", label: "Done" },
      ],
      edges: [
        { from: "s", to: "d" }, { from: "d", to: "a", label: "yes" }, { from: "d", to: "b", label: "no" },
        { from: "d", to: "c", label: "broken" }, { from: "a", to: "e" }, { from: "b", to: "e" }, { from: "c", to: "e" },
      ],
    });
    const found = checkDiagram(svg);
    expect(found.filter((f) => f.rule === "diagonal")).toEqual([]);
    expect(found.filter((f) => f.rule === "node-overlap" || f.rule === "label-over-box")).toEqual([]);
  });

  test("a DFD with two emphasised flows gets the focal warning, and with one it does not", () => {
    const two = { ...avero, flows: avero.flows.map((f, i) => (i < 2 ? { ...f, emphasis: true } : f)) } as typeof avero;
    const one = { ...avero, flows: avero.flows.map((f, i) => (i < 1 ? { ...f, emphasis: true } : f)) } as typeof avero;
    expect(checkDiagram(dfdDiagram(two)).map((f) => f.rule)).toContain("focal");
    expect(checkDiagram(dfdDiagram(one)).map((f) => f.rule)).not.toContain("focal");
  });

  test("the ERD renders without an overlap or a label over a box", () => {
    const erd = erdDiagram({
      entities: [
        { id: "child", columns: [{ name: "id", pk: true }, { name: "parent_id", fk: true }] },
        { id: "parent", columns: [{ name: "id", pk: true }] },
      ],
      relations: [{ id: "r1", from: "child", to: "parent", fromColumn: "parent_id", toColumn: "id" }],
    });
    expect(checkDiagram(erd).filter((f) => f.rule === "node-overlap" || f.rule === "label-over-box")).toEqual([]);
  });
});
