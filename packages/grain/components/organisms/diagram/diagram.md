# Diagram

Planning diagrams drawn as inline SVG on the server, each in its method's own notation:
crow's-foot for an entity relationship diagram, Gane and Sarson for a data flow diagram with
trust boundaries, C4 for context and container views, and a flowchart for a user flow. Every
node and edge can be a link, and the frame gives pan, zoom and hover tracing with no library. A plain wheel scrolls the page past it; zooming takes Ctrl (or Cmd) and the wheel, a pinch, or the buttons.

The palette is closed. Colour comes from the semantic tokens, so state is shown by line weight,
dashes and words: a heavy outline marks the system in scope or a flow's end, a dashed outline
marks something outside the scope, and an emphasised flow says why in its title.

diagram.ts has three layers, and a consumer can stop at any of them. The geometry (textWidth,
edgePoint, layers, orderByConnection, routeEdges, LabelPlacer) places things. The notation shapes (crowsFoot,
ganeSarson, c4, flowchart, boundary, arrow) each return one symbol. The renderers (erdDiagram,
dfdDiagram, layeredDiagram) take plain data and return a whole diagram inside diagramFrame. A page
that shows a diagram includes DIAGRAM_SCRIPT once.

The DFD keeps each trust boundary contiguous, then orders the boundaries so that no flow passes
through a boundary it does not touch, puts each external entity on the outer edge nearer to what
it talks to, and orders every column by connection.

## The checker

diagram-check.ts reads the SVG a renderer returns and reports what a reader would call a defect. A fail
is a slanted edge, an edge that comes in where another leaves, a label on a box, an edge that runs
through a box it does not touch, two runs side by side, or two boxes on top of each other. A warn is a figure with more than nine nodes or twelve edges, which is hard to hold and worth splitting,
or one with more than one emphasised flow, because the FIGURES standard allows a single payoff.
Call checkDiagram on the string and read the findings; an empty list means nothing was found. It skips
curves and shapes it cannot read, so it can miss a defect but should not invent one.

The rules and the budget come from drawio-design by Mitchell Stares, a port of diagram-design by
Cathryn Lavery. Both are MIT licensed.

The DFD and the layered flows route their edges through diagram-route.ts. Each edge picks a side of its
two boxes, takes a port of its own along that side, and runs in right angles between them. Boxes that
overlap on an axis get one straight line. Two edges that would land on one point are spread along the
side, and two parallel runs keep 12 pixels apart.

A decision diamond takes edges on its four vertices:
an edge in enters the top, exits leave by the left and right vertices first and the bottom after, and an
exit never shares a vertex with an arrow coming in. Several arrows merging into one vertex pass, and
several exits forking from one vertex warn. An edge that would cross a box in its way goes around it
when the flow runs down the page. The ERD still draws each relation as one line and has only been
checked on a small fixture. Two middle runs closer than 8 pixels fail the checker, and the router pushes them a lane apart. Edges that cross are allowed, and a crossing can still read badly.

The tests pin the Avero DFD at no slanted flow and no other defect, so a regression shows up as a number.

## A small flow
```html
<figure class="diagram" data-diagram="flow">
  <svg class="diagram__svg" viewBox="0 0 260 150" role="img" aria-label="A two-step flow">
    <g class="dg-edges"><g class="dg-edge" data-edge="a-b" data-ends="a b"><path class="dg-line" d="M130,58 L130,92"></path></g></g>
    <g class="dg-nodes">
      <g class="dg-node" data-node="a"><rect class="dg-box" x="40" y="10" width="180" height="48" rx="24"></rect><text class="dg-title" x="130" y="39" text-anchor="middle">Open the link</text></g>
      <g class="dg-node" data-node="b"><rect class="dg-box dg-heavy" x="40" y="92" width="180" height="48" rx="24"></rect><text class="dg-title" x="130" y="121" text-anchor="middle">See the page</text></g>
    </g>
  </svg>
</figure>
```
