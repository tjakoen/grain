// grain/scripts/desk-stage-scene.js: the Desk Stage scene, loaded on the first Desk view click.
//
// The room is CSS 3D with a fixed draw order. Every surface is a plane that carries the camera
// transform itself and is appended back to front, so the browser never has to sort planes by
// depth. That sort is what dropped pieces of the wall when the camera turned: with a few hundred
// planes in one 3D context Chrome splits them against each other and loses fragments. The orbit
// is shallow, so one back to front order is right for every angle the camera can reach.
//
// World units: one unit is one pixel of the painted reference at the desk's front edge. x runs
// right along the desk and is 0 at the desk's front right corner, y runs down and is 0 at eye
// level, z runs out of the back wall toward the room and is 0 at the desk's front.
//
// The camera was fitted to the reference: a long lens (focal length 2660 units for a frame 2000
// wide), the room turned 11 degrees so its right end is nearer, eye level 650 above the floor.

const FRAME = { w: 2000, h: 1493, cy: 780, focal: 2660, maxW: 3100, shiftX: 40 };
const REST = { yaw: -11, x: 870 };                 // the world origin sits 870 units right of the lens axis
const FLOOR = 650, WALL = -620, LEFT = -1881, RIGHT = 1700, CEIL = -1500;
const DESK = { x0: -1392, x1: 10, top: 218, slab: 40, back: -440, front: 12 };   // its left end stops where the bookshelf stands
const SCREEN = { x: -754, y: -96, z: -288, w: 480, h: 300 };   // the monitor's glass: one fixed shape
const CHAIR = { x: -990, z: -30, yaw: -25 };
// the chair back's outline, read off the reference: 250 by 352
const CHAIR_BACK = [[28,15],[60,6],[118,2],[170,4],[204,16],[226,40],[238,84],[245,154],[246,244],[242,294],[230,326],[200,343],[138,348],[78,345],[40,332],[20,300],[10,244],[5,144],[6,74],[14,38]];
const LIGHT = norm([0.55, -0.62, 0.56]);            // from the window: right, above, in front
const ART = ["oak", "oak-v", "oak-side", "oak-side-v", "oak-dark", "oak-lit", "oak-lit-v", "desk-top", "floor", "doors", "monitor", "neck",
  "rug", "slab-front", "slab-side", "drawer-front", "drawer-side", "picture", "plant", "books", "fabric"];
function norm(v) { const l = Math.hypot(...v); return v.map((n) => n / l); }
const vadd = (a, b, k = 1) => [a[0] + b[0] * k, a[1] + b[1] * k, a[2] + b[2] * k];
const vdot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const vcross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
// toward the resting camera, which stands a little above what it looks at
const EYE = norm([Math.sin((-REST.yaw * Math.PI) / 180), -0.1, Math.cos((-REST.yaw * Math.PI) / 180)]);
const INK = "rgb(86 66 52)", INK_W = 2.4;            // the drawn line round a modelled piece, and its weight

// ---- building blocks -------------------------------------------------------------------------
const px = (n) => Math.round(n * 100) / 100 + "px";
function el(tag, attrs = {}, css = "") {
  const n = document.createElement(tag);
  for (const [k, v] of Object.entries(attrs)) n.setAttribute(k, v);
  if (css) n.style.cssText = css;
  return n;
}
const T = (x, y, z) => `translate3d(${px(x)},${px(y)},${px(z)})`;
const facing = {
  front: (x, y, z) => T(x, y, z),                               // faces the room, grows right and down
  right: (x, y, zFront) => `${T(x, y, zFront)} rotateY(90deg)`,   // faces right, grows back from zFront
  left: (x, y, zBack) => `${T(x, y, zBack)} rotateY(-90deg)`,     // faces left, grows forward from zBack
  top: (x, y, zBack) => `${T(x, y, zBack)} rotateX(90deg)`,       // faces up, grows right and forward
  under: (x, y, zFront) => `${T(x, y, zFront)} rotateX(-90deg)`,  // faces down, grows right and back
  camera: (x, y, z) => `${T(x, y, z)} rotateY(${turn}deg)`,       // a card turned to the resting camera
};

// The scene is a flat list of planes. `scope` adds a transform in front of every plane built
// inside it (the chair's own turn, a slab lying flat) and marks them, since there are no groups.
let planes = [], prefix = "", marks = {}, turn = -REST.yaw, eye = EYE, sun = LIGHT;   // turn: what faces a card to the camera in the scope being built

// Every plane is painted smaller than it is placed, then scaled back up. A plane is its own layer,
// and the browser keeps each layer at the full resolution of its CSS size, though the camera shows
// the room at about half that. The surplus added up to more layer memory than a visible Chrome
// window would hold: it threw painted tiles away and repainted them, a blank frame each time.
// CSS zoom shrinks everything a plane is drawn with at once (borders, gradients, type). Chrome
// zooms the lengths inside a transform as well, so those are divided back; a browser that does not
// behave that way is left at full size.
let Z = 1;
function probeZoom(scale) {
  const d = el("div", {}, "position:fixed;left:100px;top:0;width:10px;height:10px;zoom:0.5;transform:translate3d(100px,0,0);visibility:hidden");
  document.body.append(d);
  const left = d.getBoundingClientRect().left;
  d.remove();
  Z = Math.abs(left - 100) < 1 ? Math.round(Math.min(1, Math.max(0.4, scale * 1.1)) * 100) / 100 : 1;
}
const unzoom = (transform) => (Z === 1 ? transform : transform.replace(/(-?[\d.]+)px/g, (_, v) => px(v / Z)));
function scope(at, attrs, build) {
  const was = [prefix, marks];
  prefix += at + " "; marks = { ...marks, ...attrs };
  build();
  [prefix, marks] = was;
}
// a plane: w by h, its top left corner carried by `at`. Returned so a caller can add children,
// which paint inside the plane and so can never fight it for depth.
function plane(m, w, h, at, css = "", attrs = {}) {
  const { "data-ink": ink, ...rest } = attrs;
  const n = el("i", { ...(m ? { "data-m": m } : {}), ...marks, ...rest }, `width:${px(w)};height:${px(h)};zoom:${Z};${css}`);
  n.at = unzoom(prefix + at) + ` scale(${1 / Z})`;      // where it stands in the world; the camera is written in front of this
  planes.push(n);
  // an outline is a plane of its own over the surface, so a textured surface stays a single image
  if (ink !== undefined) plane("", w, h, at, css.includes("border-radius") ? css : "").setAttribute("data-ink", ink);
  return n;
}
// a plane painted at 1/q of its size and scaled back up: for soft surfaces, where the saving in
// layer memory is large and the loss in sharpness cannot be seen
const soft = (q, m, w, h, at, css, attrs) => plane(m, w / q, h / q, `${at} scale(${q})`, css, attrs);
const child = (parent, m, css, attrs = {}) => parent.appendChild(el("b", { ...(m ? { "data-m": m } : {}), ...attrs }, css));

// a box from its back top left corner. `faces` maps a face letter to [material, css, attrs].
function box(x, y, z, w, h, d, faces) {
  const add = (key, w2, h2, at) => { if (faces[key]) { const [m, css, a] = [].concat(faces[key]); plane(m, w2, h2, at, css, a); } };
  add("l", d, h, facing.left(x, y, z));
  add("t", w, d, facing.top(x, y, z));
  add("r", d, h, facing.right(x + w, y, z + d));
  add("f", w, h, facing.front(x, y, z + d));
}

const rgb = (c, light = 1) => `rgb(${c.map((v) => Math.round(Math.min(255, v * light))).join(" ")})`;
const lit = (n) => 0.62 + 0.44 * Math.max(0, n[0] * LIGHT[0] + n[1] * LIGHT[1] + n[2] * LIGHT[2]);

// A round thing standing on (x, yBase, z): one card turned to the camera, shaded across its width.
// A cylinder looks the same from every side, so under a shallow orbit the card is the cylinder,
// with no facets to see. A disc closes the top where the camera looks down on it.
function tube(x, yBase, z, o) {
  const { rt, rb, h } = o, wide = Math.max(rt, rb), top = ((1 - rt / wide) / 2) * 100, bottom = ((1 - rb / wide) / 2) * 100, [dark, mid, light] = o.tones, g = INK_W * 0.8;
  const shape = rt === rb ? `border-radius:0 0 50% 50% / 0 0 ${px(rb * 0.14)} ${px(rb * 0.14)};` : `clip-path:polygon(${top}% 0,${100 - top}% 0,${100 - bottom}% 100%,${bottom}% 100%);`;
  // the drawn line down each side is part of the card's own paint, so a round piece stays one plane
  plane(o.m || "", (wide + g) * 2, h, `${facing.camera(x, yBase - h, z)} translateX(${px(-wide - g)})`,
    `background:${o.over || ""}linear-gradient(90deg,${INK} 0,${INK} ${px(g)},${dark} ${px(g)},${mid} 22%,${light} 62%,${mid} 86%,${dark} calc(100% - ${px(g)}),${INK} calc(100% - ${px(g)}));` + shape + (o.css || ""), o.attrs);
  if (o.cap) plane(o.cap, rt * 2, rt * 2, facing.top(x - rt, yBase - h, z - rt), "border-radius:50%", o.attrs);
}

// A round body with real depth, standing on (x, yBase, z): N facets around the axis, each a strip
// leaning to the cone's slope and shaded from one of its edges to the other, so the facets read
// as one curved surface. Unlike a card, it turns: a line down each facet slides round with the camera.
function cone(x, yBase, z, o) {
  const { rt, rb, h, N, tone } = o, wb = 2 * rb * Math.tan(Math.PI / N) * 1.03, slant = Math.hypot(h, rb - rt);
  const tilt = (Math.atan2(rb - rt, h) * 180) / Math.PI, inset = ((1 - rt / rb) / 2) * 100;
  const shade = (deg) => { const r = (deg * Math.PI) / 180; return tone(lit([Math.sin(r), -0.2, Math.cos(r)])); };
  for (let i = 0; i < N; i++) {
    const a = (i * 360) / N, half = 180 / N;
    if (Math.cos(((a + REST.yaw) * Math.PI) / 180) < -0.3) continue;      // the far side: no camera angle reaches it
    plane(o.m || "", wb, slant, `${T(x, yBase, z)} rotateY(${a}deg) translateZ(${px(rb)}) rotateX(${tilt}deg) translate(${px(-wb / 2)},${px(-slant)})`,
      `clip-path:polygon(${inset}% 0,${100 - inset}% 0,100% ${o.hem ? 96 : 100}%,50% 100%,0 ${o.hem ? 96 : 100}%);background:${o.over || ""}linear-gradient(90deg,${shade(a - half)},${shade(a + half)})`, o.attrs);
  }
}

// The rim of an outline pushed back by `depth`: one strip per edge, shaded from one corner's
// light to the next, so a curve built from short edges reads as one smooth surface.
function rim(points, depth, colorOf, css = "") {
  const N = points.length, edge = (i) => { const p = points[i], q = points[(i + 1) % N], dx = q[0] - p[0], dy = q[1] - p[1], l = Math.hypot(dx, dy); return [dy / l, -dx / l, l, Math.atan2(dy, dx)]; };
  const corner = (i) => { const a = edge((i + N - 1) % N), b = edge(i); return norm([a[0] + b[0], a[1] + b[1]]); };
  points.forEach((p, i) => {
    const [, , len, angle] = edge(i);
    plane("", len + 0.9, depth, `${T(p[0], p[1], -depth)} rotateZ(${angle}rad) rotateX(90deg)`, `background:linear-gradient(90deg,${colorOf(corner(i))},${colorOf(corner((i + 1) % N))});${css}`);
  });
}
const polygon = (points, x0, y0) => `polygon(${points.map(([x, y]) => `${px(x - x0)} ${px(y - y0)}`).join(",")})`;
const bounds = (points) => { const xs = points.map((p) => p[0]), ys = points.map((p) => p[1]), x = Math.min(...xs), y = Math.min(...ys); return { x, y, w: Math.max(...xs) - x, h: Math.max(...ys) - y }; };
function roundRect(w, h, r, seg = 6) {
  const pts = [], corner = (cx, cy, a0) => { for (let i = 0; i <= seg; i++) { const a = a0 + (i / seg) * Math.PI / 2; pts.push([cx + Math.cos(a) * r, cy + Math.sin(a) * r]); } };
  corner(w / 2 - r, -h / 2 + r, -Math.PI / 2); corner(w / 2 - r, h / 2 - r, 0);
  corner(-w / 2 + r, h / 2 - r, Math.PI / 2); corner(-w / 2 + r, -h / 2 + r, Math.PI);
  return pts;
}
// a closed outline passed through its points as a smooth curve (Catmull-Rom), `per` steps a side
function smooth(points, per = 3) {
  const N = points.length, out = [];
  for (let i = 0; i < N; i++) {
    const [p0, p1, p2, p3] = [points[(i + N - 1) % N], points[i], points[(i + 1) % N], points[(i + 2) % N]];
    for (let s = 0; s < per; s++) {
      const t = s / per, f = (a, b, c, d) => 0.5 * (2 * b + (c - a) * t + (2 * a - 5 * b + 4 * c - d) * t * t + (3 * b - a - 3 * c + d) * t * t * t);
      out.push([f(p0[0], p1[0], p2[0], p3[0]), f(p0[1], p1[1], p2[1], p3[1])]);
    }
  }
  return out;
}

// an open path passed through its points as a smooth curve, `per` steps between each pair
function curve(points, per = 3) {
  const out = [], at = (i) => points[Math.max(0, Math.min(points.length - 1, i))];
  for (let i = 0; i < points.length - 1; i++) for (let s = 0; s < per; s++) {
    const t = s / per, f = (a, b, c, d) => 0.5 * (2 * b + (c - a) * t + (2 * a - 5 * b + 4 * c - d) * t * t + (3 * b - a - 3 * c + d) * t * t * t);
    out.push([0, 1, 2].map((k) => f(at(i - 1)[k], at(i)[k], at(i + 1)[k], at(i + 2)[k])));
  }
  return [...out, points[points.length - 1]];
}

// a path without the points a straight run does not need: one is dropped when it lies within `tol` of the line past it
function slim(path, tol = 0.7) {
  const sub = (a, b) => a.map((v, k) => v - b[k]), off = (p, a, b) => { const d = sub(b, a), l = Math.hypot(...d) || 1, w = sub(p, a), t = w.reduce((s2, v, k) => s2 + v * d[k], 0) / l; return Math.sqrt(Math.max(0, w.reduce((s2, v) => s2 + v * v, 0) - t * t)); };
  const out = [path[0]];
  for (let i = 1; i < path.length - 1; i++) if (off(path[i], out[out.length - 1], path[i + 1]) > tol) out.push(path[i]);
  return [...out, path[path.length - 1]];
}

// A plane from its top left corner and the two unit vectors it grows along. Its face is u × v.
const quad = (m, w, h, o, u, v, css, attrs) => plane(m, w, h, `${T(...o)} matrix3d(${[...u, 0, ...v, 0, ...vcross(u, v), 0, 0, 0, 0, 1].map((n) => Math.round(n * 1e5) / 1e5).join(",")})`, css, attrs);

// A plane laid onto any flat four-sided shape: its corners go to the four points, which are given
// clockwise from the top left in the flat frame with origin o and axes u and v. A trapezoid is drawn
// this way and not as a rectangle cut by a clip-path, because a clip-path that is not a rectangle
// gives the plane a mask layer and a surface of its own to be drawn through: the chair's strips
// alone were sixty of those, and they were two thirds of what the room cost the GPU each frame. The
// bottom row of the matrix is the perspective that narrows one end. Chrome divides it by the
// plane's zoom, as it multiplies a length, so it is multiplied here first.
function warp(m, w, h, o, u, v, [p0, p1, p2, p3], css, attrs) {
  const [x1, y1, x2, y2, x3, y3] = [p1, p2, p3].flatMap((p) => [p[0] - p0[0], p[1] - p0[1]]);
  const sx = x2 - x1 - x3, sy = y2 - y1 - y3, dx1 = x1 - x2, dx2 = x3 - x2, dy1 = y1 - y2, dy2 = y3 - y2, det = dx1 * dy2 - dy1 * dx2;
  const g = (sx * dy2 - dx2 * sy) / det, k = (dx1 * sy - sx * dy1) / det;
  const column = (fx, fy, fw, size) => [...u.map((n, i) => (n * fx + v[i] * fy) / size), (fw * Z) / size];
  const M = [...column(x1 + g * x1, y1 + g * y1, g, w), ...column(x3 + k * x3, y3 + k * y3, k, h), ...vcross(u, v), 0, 0, 0, 0, 1];
  return plane(m, w, h, `${T(...vadd(vadd(o, u, p0[0]), v, p0[1]))} matrix3d(${M.map((n) => Number(n.toPrecision(7))).join(",")})`, css, attrs);
}

// A tube along a path: one capsule for each stretch, turned about its own axis to face the camera
// and shaded across its width, so a bend is a run of capsules that overlap into one curve. The ink
// is the same capsules drawn first and a little fatter. `flat` shades it as a bar with a lit top.
// `unseen` names the stretches no camera angle shows, which are not built.
function pipe(way, r, [dark, mid, light], o = {}) {
  const path = slim(way), unseen = o.unseen || [];
  const lay = (grow, paint) => path.slice(1).forEach((q, i) => {
    const p = path[i], along = vadd(q, p, -1), len = Math.hypot(...along), a = norm(along), across = vcross(eye, a);
    if (len < 0.5 || Math.hypot(...across) < 0.08 || unseen.includes(i)) return;
    const v = norm(across), R = r + grow;
    quad("", len + R * 2, R * 2, vadd(vadd(p, a, -R), v, -R), a, v, `border-radius:${px(R)};background:${paint(v)}`, o.attrs);
  });
  // The light sits where the tube's side turns toward the sun, so it slides round a bend from one
  // capsule to the next and no joint shows a jump in tone.
  const shade = (v) => { const at = Math.round(50 + 38 * vdot(v, sun)), soft2 = o.flat ? 8 : 24;
    return `linear-gradient(180deg,${at > soft2 + 6 ? `${dark} 0,${mid} ${Math.max(0, at - soft2 - 22)}%,` : ""}${light} ${Math.max(0, at - soft2 / 2)}%,${light} ${Math.min(100, at + soft2 / 2)}%${at < 94 - soft2 ? `,${mid} ${Math.min(100, at + soft2 + 22)}%,${dark} 100%` : ""})`; };
  lay(INK_W, () => INK);
  lay(0, shade);
}
const fabricTones = (c) => [rgb(c, 0.66), rgb(c, 0.9), rgb(c, 1.08)];

// A padded solid: an outline, centred on the frame's origin, lofted through rings that are each a
// scale and a height along the frame's third axis. Each band between two rings is a strip per edge,
// shaded from one corner's light to the next, so short edges read as one turned surface; strips that
// face away from every camera angle are not built. The last ring is closed by the cap, a textured
// face with its light as a plane of its own. The ink is the outline a little larger, drawn first at
// both ends of the solid and along the strips that stand on its silhouette, and again under the cap
// as a seam. `unseen` names, by the outline's edge, the ink strips and each band's strips that stand
// behind another piece from every angle the camera reaches; those are not built.
function solid(frame, outline, rings, tone, o = {}) {
  const { at, e1, e2, e3 } = frame, N = outline.length, reach = outline.reduce((s, p) => s + Math.hypot(...p), 0) / N;
  const pt = ([x, y], [s, h]) => vadd(vadd(vadd(at, e1, x * s), e2, y * s), e3, h);
  const band = (A, B) => outline.map((p, i) => {
    const q = outline[(i + 1) % N], c = [pt(p, A), pt(q, A), pt(q, B), pt(p, B)], mid = [(p[0] + q[0]) / 2, (p[1] + q[1]) / 2], far = Math.hypot(...mid);
    const dh = B[1] - A[1], ds = (B[0] - A[0]) * far, out = vadd(vadd([0, 0, 0], e1, mid[0] / far), e2, mid[1] / far);
    return { c, n: norm(vadd(vadd([0, 0, 0], out, dh), e3, -ds).map((v) => v * Math.sign(dh || 1))) };
  });
  const strip = (s, paint) => {
    let u = norm(vadd(s.c[1], s.c[0], -1)), flip = false;
    const down = vadd(s.c[3], s.c[0], -1), v = norm(vadd(down, u, -vdot(down, u)));
    if (vdot(vcross(u, v), s.n) < 0) { u = u.map((k) => -k); flip = true; }
    const flatPts = s.c.map((p) => { const d = vadd(p, s.c[0], -1); return [vdot(d, u), vdot(d, v)]; }), b = bounds(flatPts), g = 0.7;
    const cx = b.x + b.w / 2, cy = b.y + b.h / 2, grown = flatPts.map(([x, y]) => [x + Math.sign(x - cx) * g, y + Math.sign(y - cy) * g]);
    warp("", b.w + g * 2, b.h + g * 2, s.c[0], u, v, flip ? [grown[1], grown[0], grown[3], grown[2]] : grown, `background:${paint(flip)}`, o.attrs);
  };
  const face = (m, [s, h], css) => {
    const up = vdot(vcross(e1, e2), eye) > 0, u = up ? e1 : e1.map((k) => -k), pts = outline.map(([x, y]) => [(up ? x : -x) * s, y * s]), b = bounds(pts);
    quad(m, b.w, b.h, vadd(vadd(vadd(at, u, b.x), e2, b.y), e3, h), u, e2, `clip-path:${polygon(pts, b.x, b.y)};${css || ""}`, o.attrs);
  };
  const wide = Math.max(...rings.map((r) => r[0])), fat = INK_W / reach, first = rings[0], last = rings[rings.length - 1], unseen = o.unseen || {};
  face("", [first[0] + fat, first[1]], `background:${INK}`);
  face("", [last[0] + fat, last[1]], `background:${INK}`);
  band([wide + fat, first[1]], [wide + fat, last[1]]).forEach((s, i) => { if (Math.abs(vdot(s.n, eye)) < 0.26 && !unseen.ink?.includes(i)) strip(s, () => INK); });
  rings.slice(1).forEach((B, k) => {
    const strips = band(rings[k], B), corner = (i) => tone(norm(vadd(strips[(i + N - 1) % N].n, strips[i].n)));
    strips.forEach((s, i) => { if (vdot(s.n, eye) > -0.14 && !unseen.bands?.[k]?.includes(i)) strip(s, (flip) => `linear-gradient(90deg,${corner(flip ? (i + 1) % N : i)},${corner(flip ? i : (i + 1) % N)})`); });
  });
  if (!o.cap) return;
  face("", [last[0] + fat * 0.7, last[1]], `background:${INK}`);
  face(o.cap, last);
  if (o.light) face(o.light, last);
}

// small seeded random, so a rebuilt scene is the same scene
function seeded(seed) { return () => (seed = (seed * 16807) % 2147483647) / 2147483647; }
const svg = (w, h, body) => `url("data:image/svg+xml;utf8,${encodeURIComponent(`<svg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 ${w} ${h}'>${body}</svg>`)}")`;

// a spray of leaves: each one a leaf shape with a midrib side lit, close enough to read as leaves
function foliage(seed, w, h, count) {
  const r = seeded(seed), tones = ["#5f7f50", "#6f9160", "#82a36c", "#9ab682", "#b3c996", "#557348"];
  let body = `<filter id='b'><feGaussianBlur stdDeviation='0.7'/></filter><g filter='url(#b)' stroke='#3f5236' stroke-opacity='.35' stroke-width='.8'>`;
  for (let i = 0; i < count; i++) {
    const a = r() * 6.28, d = Math.pow(r(), 0.62), x = w / 2 + Math.cos(a) * d * w * 0.4, y = h / 2 + Math.sin(a) * d * h * 0.38, l = 20 + r() * 20, t = l * (0.32 + r() * 0.12);
    body += `<path d='M0 0Q${(l / 2).toFixed(1)} ${(-t).toFixed(1)} ${l.toFixed(1)} 0Q${(l / 2).toFixed(1)} ${t.toFixed(1)} 0 0Z' transform='translate(${x.toFixed(1)} ${y.toFixed(1)}) rotate(${(r() * 360).toFixed(0)})' fill='${tones[(r() * tones.length) | 0]}'/>`;
  }
  return svg(w, h, body + "</g>");
}
// the tree outside: a trunk at the right of the view and limbs reaching across it
const TREE = svg(1700, 1500, `<filter id='b'><feGaussianBlur stdDeviation='1.6'/></filter><g filter='url(#b)' fill='none' stroke='#6b5341' stroke-linecap='round'><path d='M1300 1500C1280 1150 1250 930 1190 650' stroke-width='56'/><path d='M1248 960C1120 880 980 800 850 730' stroke-width='26'/><path d='M1210 770C1110 640 1000 520 890 440' stroke-width='22'/><path d='M1190 650C1230 520 1290 400 1330 290' stroke-width='24'/><path d='M1226 850C1330 760 1420 690 1510 620' stroke-width='20'/><path d='M1000 815C930 720 800 640 700 580' stroke-width='14'/><path d='M1270 470C1340 440 1400 440 1450 450' stroke-width='12'/></g>`);
const SPRAYS = [[850, 700], [900, 430], [1330, 290], [1510, 600], [1080, 560], [1190, 850], [700, 560], [1420, 440], [1010, 320], [1250, 620]];
// the night sky's stars: a seeded scatter, thinner toward the horizon, a few of them larger
function stars() {
  const r = seeded(411);
  let dots = "";
  for (let i = 0; i < 190; i++) {
    const x = r() * 1700, y = r() * r() * 1150, big = r() > 0.82;
    dots += `<circle cx='${x.toFixed(0)}' cy='${y.toFixed(0)}' r='${(big ? 6.5 + r() * 3 : 3.2 + r() * 2.4).toFixed(1)}' fill='#fff' fill-opacity='${(big ? 1 : 0.5 + r() * 0.45).toFixed(2)}'/>`;
  }
  return svg(1700, 1500, dots);
}
// the string of lights along the wall, unlit by day: a wire in four swags and a bulb every hand's width
function lights() {
  const pegs = [[6, 150], [10, 34], [330, 16], [720, 6], [1080, 24], [1394, 10]];
  let wire = `M${pegs[0][0]} ${pegs[0][1]}`, bulbs = "", lit = "";
  for (let i = 0; i < pegs.length - 1; i++) {
    const [x0, y0] = pegs[i], [x1, y1] = pegs[i + 1], sag = i === 0 ? 0 : 92, cx = (x0 + x1) / 2 + (i === 0 ? 14 : 0), cy = (y0 + y1) / 2 + sag * 2;
    wire += `Q${cx} ${cy} ${x1} ${y1}`;
    for (let t = i === 0 ? 0.3 : 0.12; t < 0.95; t += i === 0 ? 0.36 : 0.19) {
      const x = (1 - t) * (1 - t) * x0 + 2 * (1 - t) * t * cx + t * t * x1, y = (1 - t) * (1 - t) * y0 + 2 * (1 - t) * t * cy + t * t * y1;
      bulbs += `<rect x='${(x - 2.6).toFixed(1)}' y='${(y + 1).toFixed(1)}' width='5.2' height='5' rx='1' fill='#8a7f72'/><ellipse cx='${x.toFixed(1)}' cy='${(y + 13).toFixed(1)}' rx='5.6' ry='7.6' fill='#f3ead9' stroke='#4a3222' stroke-opacity='.55' stroke-width='1.1'/><path d='M${(x - 2).toFixed(1)} ${(y + 10).toFixed(1)}q-1.6 3 0 6' fill='none' stroke='#fff' stroke-opacity='.8' stroke-width='1'/>`;
      lit += `<circle cx='${x.toFixed(1)}' cy='${(y + 13).toFixed(1)}' r='27' fill='url(#g)'/><ellipse cx='${x.toFixed(1)}' cy='${(y + 13).toFixed(1)}' rx='5.2' ry='7.2' fill='#fff3cc' stroke='#ffb24a' stroke-width='1.5'/>`;
    }
  }
  // unlit, as the day room shows it, and lit: a warm core on each bulb and a small halo round it
  return [svg(1400, 240, `<path d='${wire}' fill='none' stroke='#6a5c50' stroke-opacity='.85' stroke-width='2.2' stroke-linecap='round'/>${pegs.slice(1).map(([x, y]) => `<circle cx='${x}' cy='${y}' r='3.2' fill='#6a5c50'/>`).join("")}${bulbs}`),
    svg(1400, 240, `<radialGradient id='g'><stop offset='0' stop-color='#ffd088' stop-opacity='.75'/><stop offset='.4' stop-color='#ffb860' stop-opacity='.26'/><stop offset='1' stop-color='#ffb860' stop-opacity='0'/></radialGradient>${lit}`)];
}

// a piece only night shows, and a piece only day shows (see the night section, below)
const NIGHT = { "data-night": "" }, DAY = { "data-day": "" };
let catAt = "";                                     // where the cat's card stands, for its eyes at night

// ---- the room ------------------------------------------------------------------------------
const WIN = { x0: -215, x1: 455, y0: -660, y1: 124, deep: 34 };

function buildRoom(config) {
  const W = RIGHT - LEFT, H = FLOOR - CEIL, hw = WIN.x1 - WIN.x0, hh = WIN.y1 - WIN.y0;
  // outside: sky and a far hedge, then a tree whose sprays sway. It sits far behind the wall, so
  // it slides across the panes as the camera turns.
  const vx = WIN.x0 - 420, vy = WIN.y0 - 330, vz = WALL - 760;
  soft(3, "view", 1700, 1500, facing.front(vx, vy, vz));
  // the same view at night, over the day one and behind the tree: a deep sky, and the stars as one child
  child(soft(3, "view-night", 1700, 1500, facing.front(vx, vy, vz), "", NIGHT), "", `inset:0;background:${stars()} 0 0/100% 100%`);
  // clouds, far off and slow
  [[420, 300, 520, 180, 80], [860, 210, 600, 200, 110], [640, 600, 460, 150, 95]].forEach(([cx, cy, w, h, secs], i) => {
    child(soft(3, "", w, h, facing.front(vx + cx, vy + cy, vz), "", DAY), "cloud", `inset:0;animation-duration:${secs * 2}s`);
  });
  soft(2, "", 1700, 1500, facing.front(vx, vy, vz), `background-image:${TREE}`);
  // every spray of leaves is a plane of its own with one moving layer inside it, so it rustles apart from the rest
  SPRAYS.forEach(([cx, cy], i) => {
    const w = 430, h = 340, spray = plane("", w, h, facing.front(vx + cx - w / 2, vy + cy - h / 2, vz));
    child(spray, "", `inset:0;background:${foliage(21 + i, w, h, 150)} 0 0/100% 100%;animation-duration:${(4.2 + (i % 4) * 0.9) * 2}s;animation-delay:${(i * 0.37).toFixed(2)}s`, { class: "desk-stage__spray" });
  });
  soft(6, "view-dusk", 1700, 1500, facing.front(vx, vy, vz + 2), "", NIGHT);      // night over the tree, so it stands as a dark shape against the sky
  // The walls and the floor are soft surfaces, so they are painted small and scaled up. At full
  // size these four planes alone outran the browser's layer memory, and it kept throwing their
  // tiles away and repainting them mid-drag: that was the flashing. What lies on them (the rug,
  // the picture, a shadow) is its own plane drawn straight after, so it keeps its detail and,
  // with a fixed draw order, can never fight the surface for depth.
  soft(4, "wall", W, H, facing.front(LEFT, CEIL, WALL), `clip-path:path(evenodd,"M0 0H${W / 4}V${H / 4}H0Z M${(WIN.x0 - LEFT) / 4} ${(WIN.y0 - CEIL) / 4}h${hw / 4}v${hh / 4}h${-hw / 4}Z")`);
  plane("skirt", W, 40, facing.front(LEFT, FLOOR - 40, WALL));
  // the desk shades the wall behind it: deepest up under the slab, thinning toward the floor and at both ends
  soft(4, "desk-wall", DESK.x1 - DESK.x0 + 120, FLOOR - DESK.top + 40, facing.front(DESK.x0 - 60, DESK.top - 40, WALL));
  soft(4, "pool-soft", 520, 900, facing.front(-1930, -230, WALL));
  plane("", 1400, 240, facing.front(-1836, -640, WALL), `background-image:${lights()[0]}`);
  soft(4, "mon-cast", SCREEN.w + 240, SCREEN.h + 250, facing.front(SCREEN.x - SCREEN.w / 2 - 210, SCREEN.y - SCREEN.h / 2 - 70, WALL), "", DAY);
  soft(4, "pic-shadow", 190, 230, facing.front(-1392, -306, WALL));
  if (config.picture) {      // the consumer's own image, in a frame built to match
    plane("pic-frame", 139, 188, facing.front(-1356, -299, WALL));
    plane("pic-image", 121, 170, facing.front(-1347, -290, WALL), `background-image:url("${config.picture}")`);
  } else plane("picture", 139, 188, facing.front(-1356, -299, WALL));
  soft(4, "wall-side", 1520, H, facing.right(LEFT, CEIL, 900));
  plane("skirt", 1520, 40, facing.right(LEFT, FLOOR - 40, 900));
  soft(4, "floor", W, 1520, facing.top(LEFT, FLOOR, WALL));
  soft(4, "under-desk", DESK.x1 - DESK.x0 + 160, 760, facing.top(DESK.x0 - 80, FLOOR, WALL));
  // The rug lies from under the desk to a little in front of the chair, and its front edge stops
  // inside the frame. It ran off the bottom of the window, which cut it straight.
  soft(6, "rug-shadow", 1500, 780, facing.top(-1852, FLOOR, -380));
  soft(2, "rug", 1447, 900, facing.top(-1866, FLOOR, -440));
  soft(2, "rug", 1447, 900, facing.top(-1866, FLOOR - 9, -440));
  soft(4, "under-desk-rug", 1000, 420, facing.top(DESK.x0 - 60, FLOOR - 9.5, -360));     // the same shade, where it lies on the rug's pile
  soft(4, "pool", 560, 380, facing.top(CHAIR.x - 290, FLOOR - 10, CHAIR.z - 190));
  // the window: reveals, a recessed frame, the sill, the curtain and its rod
  plane("reveal", WIN.deep, hh, facing.left(WIN.x1, WIN.y0, WALL - WIN.deep));
  plane("reveal-top", hw, WIN.deep, facing.under(WIN.x0, WIN.y0, WALL));
  // the frame, in the same oak as the desk: four rails and three bars, each its own piece of wood
  const fz = WALL - WIN.deep, rail = 30, bar = 22;
  plane("glass", hw, hh, facing.front(WIN.x0, WIN.y0, fz));
  for (const [m, fx, fy, fw, fh] of [["oak-lit-v", WIN.x0 + hw / 2 - bar / 2, WIN.y0, bar, hh], ["oak-lit", WIN.x0, WIN.y0 + hh * 0.36 - bar / 2, hw, bar], ["oak-lit", WIN.x0, WIN.y0 + hh * 0.68 - bar / 2, hw, bar],
    ["oak-lit", WIN.x0, WIN.y0, hw, rail], ["oak-lit", WIN.x0, WIN.y1 - rail, hw, rail], ["oak-lit-v", WIN.x0, WIN.y0, rail, hh], ["oak-lit-v", WIN.x1 - rail, WIN.y0, rail, hh]]) plane(m, fw, fh, facing.front(fx, fy, fz), "", { "data-ink": "soft" });
  box(WIN.x0 - 22, WIN.y1, WALL - WIN.deep, hw + 44, 22, WIN.deep + 30, { t: ["oak-lit", "", { "data-ink": "soft" }], f: ["oak-lit", "", { "data-ink": "" }] });
  sprig(WIN.x0 + 360, WIN.y1, WALL - 16, 0.9);
  soft(5, "bloom", hw + 420, hh + 420, facing.front(WIN.x0 - 210, WIN.y0 - 210, WALL + 6), "", DAY);     // daylight spilling past the frame
  plane("curtain", 178, 1010, facing.front(-400, -702, WALL + 20));
  plane("curtain", 178, 1010, facing.front(462, -702, WALL + 20));      // its pair, which only a wide window shows
  plane("rod", 1076, 14, facing.front(-412, -712, WALL + 22));
  // the wall cabinet: the desk's own oak, two doors and their pulls
  soft(4, "shade-under", 720, 320, facing.right(LEFT, -330, 935));             // what it shades on the wall beneath it: wider than the cabinet, so it can thin out at both ends
  plane("oak-side", 140, 550, facing.under(LEFT, -330, 850), "", { "data-ink": "" });
  soft(2, "doors", 550, 970, facing.right(LEFT + 140, -1300, 850));
  plane("oak-side-v", 140, 970, facing.front(LEFT, -1300, 850), "", { "data-ink": "" });
}

// a small plant with real depth: a round pot and three leaf cards crossed on one stem
function sprig(x, yBase, z, scale) {
  const s = scale;
  [0, 62, 124].forEach((turn) => plane("sprig", 110 * s, 130 * s, `${T(x, yBase - 160 * s, z)} rotateY(${turn + 12}deg) translateX(${px(-55 * s)})`, "backface-visibility:visible"));
  tube(x, yBase, z, { rt: 26 * s, rb: 19 * s, h: 38 * s, tones: ["#a9714d", "#c98d62", "#dfa878"], cap: "soil" });
}

function buildShelf(config) {
  // beside the desk's left end, not behind it: a little out from the corner, its front level with the middle of the desk
  const x = -1740, w = 333, top = -190, h = FLOOR - top, z = -250, depth = 260, side = 24, set = 30, board = 18, inner = w - side * 2;
  const paint = ["#7b8a6f", "#c98a5a", "#d9cfb8", "#5f6b7c", "#c9a24f", "#8d6249", "#a9b08c", "#e3d9c3", "#6e7f73", "#b5714c", "#77806a", "#a18474"];
  const r = seeded(97), shelves = [0, 213, 404, 604, 805], rows = [];
  // Back to front for a camera that always stands to the right of it: the back and the inside of
  // the left panel, each shelf and its books, then the outer right panel over all of those, since
  // from the right the back panel reaches past the front's edge and would be drawn across the side.
  plane("oak", w, depth, facing.top(x, top, z - depth), "", { "data-ink": "soft" });
  soft(3, "shelf-back", inner, h, facing.front(x + side, top, z - depth + 14));
  plane("oak-dark", depth - 14, h, facing.right(x + side, top, z));               // the left panel's inner face
  // each shelf: its lit top, then the books standing on it, a little back from the front edge
  for (let row = 0; row < shelves.length - 1; row++) {
    const floor = top + shelves[row + 1], room = shelves[row + 1] - shelves[row] - board;
    plane("oak-lit", inner, depth - 14, facing.top(x + side, floor, z - depth + 14));
    rows.push([plane("", inner, room, facing.front(x + side, floor - room, z - set)), room]);
  }
  // Every book on the shelf is a title from the reading list, so the shelf is filled when the list
  // arrives (usually before the room shows) and never holds the room up. A shelf of books is one
  // plane with the books as its children: they share a depth, so they share a layer.
  config.books.then((list) => {
    const titles = list.length ? list : Array.from({ length: 14 }, () => ""), per = Math.ceil(titles.length / rows.length);
    rows.forEach(([shelf, room], row) => {
      const mine = titles.slice(row * per, (row + 1) * per), bw = Math.max(26, Math.min(44, Math.floor((inner - 22) / Math.max(mine.length, 1)) - 2));
      // how much of a book's top the camera sees: none on the row above eye level, more on each row below it
      const seen = row ? 2 + row * 2 : 0, pick = () => paint[(r() * paint.length) | 0];
      let bx = 5 + r() * 6;
      mine.forEach((title, i) => {
        const w2 = Math.round(bw * (0.72 + r() * 0.28)), bh = Math.round(room * (0.66 + r() * 0.3) - seen), color = paint[(row * per + i * 5 + ((r() * 3) | 0)) % paint.length], pale = parseInt(color.slice(1, 3), 16) > 170;
        // on every other row the last book leans on the one before it
        const lean = i === mine.length - 1 && i > 1 && row % 2 === 1 && bx + w2 + bh * 0.2 < inner - 4;
        if (lean) bx += bh * 0.17;
        const book = child(shelf, "book", `left:${px(bx)};bottom:0;width:${w2}px;height:${bh}px;--c:${color};--t:${seen}px${lean ? ";transform:rotate(-9deg);transform-origin:0 100%" : ""}`,
          { ...(seen ? { "data-top": "" } : {}), ...(r() < 0.6 ? { "data-band": r() < 0.5 ? "a" : "b" } : {}) });
        if (title) book.appendChild(el("b", { class: "desk-stage__title" }, `left:${(w2 - 14) / 2}px;top:${w2 < 26 ? 12 : 8}px;width:14px;height:${bh - 22}px;color:${pale ? "rgb(58 38 26/.82)" : "rgb(250 244 232/.9)"}`)).textContent = title;
        bx += w2 + 1.5 + (lean ? 3 : 0);
      });
      // A row the reading list leaves short is not left as dark shelf: two or three books lie flat
      // in what is over. They carry no title, since every title on the shelf is the list's.
      const over = inner - bx - 8;
      if (over > 46) {
        let up = 0;
        for (let k = 0, n = 2 + ((r() * 2) | 0); k < n; k++) {
          const lw = Math.min(over, 104) - k * 7 - r() * 8, lh = 13 + r() * 6;
          child(shelf, "book", `left:${px(bx + 4 + k * 3)};bottom:${px(up)};width:${px(lw)};height:${px(lh)};--c:${pick()}`, { "data-flat": "" });
          up += lh;
        }
      }
    });
  });
  // the right panel's outer face, in the window's light above the desk and in the desk's shade below it
  plane("oak-lit-v", depth, h, facing.right(x + w, top, z), "", { "data-ink": "" });
  soft(3, "shelf-shade", depth, h, facing.right(x + w, top, z));
  // the frame, over the books: shelf edges and the two side panels
  for (const y of shelves) plane("oak", inner, board, facing.front(x + side, top + y, z), "", { "data-ink": "soft" });
  plane("oak-v", side, h, facing.front(x, top, z), "", { "data-ink": "soft" });
  plane("oak-v", side, h, facing.front(x + w - side, top, z), "", { "data-ink": "soft" });
  plane("plant", 313, 753, facing.front(x - 177, top - 164, z + 1.5));
  // the cat, asleep on the shelf: the body breathes, the tail swings off the edge and z's float up from it
  const cat = plane("", 280, 190, (catAt = facing.front(x + 60, top - 146, z - 80)), "", { "data-part": "cat" });
  child(cat, "cat-tail", "");
  child(cat, "cat-body", "");
  child(child(cat, "cat-head", ""), "cat-shut", "");      // its shut eyes are a part of the head; the open ones are a night piece (buildNight)
  // it is asleep: three z's leave its head one after another, grow as they rise, and fade
  for (let i = 0; i < 3; i++) child(cat, "cat-z", `animation-delay:${(i * 1.5).toFixed(1)}s`).textContent = "z";
}

function buildDesk() {
  const w = DESK.x1 - DESK.x0, d = DESK.front - DESK.back, under = DESK.top + DESK.slab, legH = FLOOR - under;
  const leg = (z) => box(DESK.x0 + 10, under, z, 60, legH, 60, { r: ["oak-side-v", "", { "data-ink": "" }], f: ["oak-v", "", { "data-ink": "" }] });
  leg(DESK.back);
  soft(3, "panel", w - 590, 200, facing.front(DESK.x0 + 70, under, DESK.back + 20));
  plane("oak-dark", 430, legH, facing.left(-510, under, -430), "", { "data-ink": "" });   // the case's inner side, which a turn reveals
  leg(-60);
  soft(2, "desk-top", w, d, facing.top(DESK.x0, DESK.top, DESK.back), "", { "data-ink": "soft" });
  plane("slab-side", d, DESK.slab, facing.right(DESK.x1, DESK.top, DESK.front), "", { "data-ink": "" });
  plane("drawer-side", 430, legH, facing.right(0, under, 0));
  plane("drawer-front", 510, legH, facing.front(-510, under, 0));
  plane("slab-front", w, DESK.slab, facing.front(DESK.x0, DESK.top, DESK.front), "", { "data-ink": "" });
}

// the monitor: the housing as the reference paints it, with the glass cut out of the paint and a
// real rim behind it, on the painted neck
function buildMonitor() {
  const sx = SCREEN.w / 391, sy = SCREEN.h / 243, w = 439 * sx, h = 326 * sy, d = 24;
  const x = SCREEN.x - SCREEN.w / 2 - 19 * sx, y = SCREEN.y - SCREEN.h / 2 - 18 * sy, zFront = SCREEN.z;
  box(SCREEN.x - 112, DESK.top - 8, zFront - 98, 224, 8, 126, { t: ["case-top", "border-radius:9px"], r: ["case-side"], f: ["neck-css", "border-radius:3px"] });
  box(SCREEN.x - 60, y + h - 14, zFront - 42, 120, DESK.top - 8 - (y + h - 14), 14, { r: ["case-side"] });
  plane("neck", 124, DESK.top - 6 - (y + h - 14), facing.front(SCREEN.x - 62, y + h - 14, zFront - 28));
  scope(T(x + w / 2 - 2, y + h / 2 - 3, zFront), {}, () => rim(roundRect(w - 16, h - 14, 18), d, (n) => rgb([196, 191, 184], lit([n[0], n[1], 0]) * 1.02)));
  plane("screen-back", SCREEN.w + 4, SCREEN.h + 4, facing.front(SCREEN.x - SCREEN.w / 2 - 2, SCREEN.y - SCREEN.h / 2 - 2, zFront - 2));
  plane("monitor", w, h, facing.front(x, y, zFront));
}

function buildDeskTop() {
  const y = DESK.top;
  buildMonitor();
  // the books under the window, as the reference paints them, and the lamp beside them
  // It is a flat painting and stays one. What seats it on the desk is where it stands, a little in
  // from the back edge, and the shade it casts on the desk top, away from the window: left and forward.
  soft(3, "stack-shade", 340, 150, facing.top(-470, y - 0.7, -286));
  plane("books", 202, 108, `${T(-352, y - 108, -240)} rotateY(${-REST.yaw}deg)`);
  buildLamp();
  sprig(-1250, y, -400, 0.8);
  // the mug and its steam
  const clay = ["#806754", "#a38a73", "#c4ad95"], right = [Math.cos((REST.yaw * Math.PI) / 180), 0, Math.sin((REST.yaw * Math.PI) / 180)];
  pipe(curve([[22, -56], [46, -54], [56, -36], [48, -18], [22, -14]].map(([dx, dy]) => vadd([-420, y + dy, -170], right, dx)), 2), 5.5, clay);
  tube(-420, y, -170, { rt: 30, rb: 27, h: 68, tones: clay, cap: "coffee" });
  // steam: three wisps that leave the coffee's surface and thin out above it
  for (let i = 0; i < 3; i++) plane("", 56, 150, `${facing.camera(-420, y - 64 - 150, -170)} translateX(-28px)`, "", { class: "desk-stage__steam" }).appendChild(el("b", {}, `animation-delay:${i * 1.5}s;--drift:${(i - 1) * 7}px`));
  // keyboard, mouse, and a notepad with its pen at the left end
  box(-976, y - 10, -140, 385, 10, 100, { t: ["keys"], r: ["white", "border-radius:3px"], f: ["white", "border-radius:3px"] });
  // the mouse: a low dome on a card turned to the camera, as the round pieces are, so it is the same
  // rounded shape from every angle the camera reaches, over the shade it lays on the desk
  plane("mouse-shade", 76, 84, facing.top(-594, y - 0.6, -104), "border-radius:50%");
  plane("mouse", 56, 20, `${facing.camera(-554, y - 20, -61)} translateX(-28px)`);
  box(-1330, y - 9, -200, 150, 9, 190, { t: ["notepad"], r: ["pages"], f: ["pages"] });
  plane("pen", 130, 9, `${T(-1158, y - 10, -90)} rotateX(90deg) rotateZ(-24deg)`);
}

// the shade lamp. It flips the color scheme, so every part of it takes the pointer. A turned base,
// a jointed stem, a pleated shade with a trimmed head and a scalloped hem, and a pull chain.
function buildLamp() {
  const x = -85, z = -300, y = DESK.top, part = { "data-part": "lamp" }, brass = ["#8c6a40", "#c4a074", "#ecd3aa"];
  tube(x, y, z, { rt: 50, rb: 56, h: 9, tones: brass, cap: "brass-top", attrs: part });
  tube(x, y - 9, z, { rt: 30, rb: 46, h: 14, tones: brass, cap: "brass-top", attrs: part });
  tube(x, y - 23, z, { rt: 12, rb: 22, h: 16, tones: brass, attrs: part });
  tube(x, y - 39, z, { rt: 6, rb: 6, h: 62, tones: brass, attrs: part });
  tube(x, y - 99, z, { rt: 11, rb: 11, h: 12, tones: brass, attrs: part });
  tube(x, y - 111, z, { rt: 6, rb: 6, h: 44, tones: brass, attrs: part });
  tube(x, y - 153, z, { rt: 13, rb: 16, h: 22, tones: ["#6f5a44", "#a08a70", "#cbb89e"], attrs: part });
  plane("chain", 3, 46, `${facing.camera(x, y - 166, z)} translateX(26px)`, "", part);
  // the shade: a real cone of thirty pleats, each with its own fold line and a dip at the hem,
  // closed by a dark ring where the camera looks down into it
  const rt = 58, rb = 98, h = 120, lid = { ...part, "data-lit": "" };
  plane("shade-in", rb * 2, rb * 2, facing.top(x - rb, y - 168, z - rb), "border-radius:50%", lid);
  cone(x, y - 168, z, { rt, rb, h, N: 30, hem: true, m: "pleat", over: "var(--ds-fold),", tone: (l) => rgb([252, 240, 214], 0.62 + 0.42 * l), attrs: lid });
  plane("shade-top", rt * 2, rt * 2, facing.top(x - rt, y - 168 - h, z - rt), "border-radius:50%", lid);
}

// The chair, modelled from the reference's silhouette: a tall rounded back and a deep seat, both
// padded solids with turned edges; an arm each side that is one bent tube under a pad, sweeping
// down from the pad's front and back under the seat; a bar that carries the back; a gas lift; and
// five spokes sloping to hooded casters. It is turned on its own axis, as the reference's is.
// The strips and the one stretch of tube that another piece of the chair covers at rest, at every
// corner of the orbit and all the way through the move, found by hiding each plane in turn and
// comparing the pictures. They go with the chair's shape and place: a change to CHAIR, CHAIR_BACK,
// the seat's outline or the orbit means finding them again.
const CHAIR_UNSEEN = { seat: { ink: [2], bands: [[15], [15]] }, back: { ink: [23, 24], bands: [[23, 24], [29, 30, 31, 32]] }, bar: [7] };
function buildChair() {
  const yaw = (CHAIR.yaw * Math.PI) / 180, cos = Math.cos(yaw), sin = Math.sin(yaw);
  const world = ([x, y, z]) => [x * cos + z * sin, y, -x * sin + z * cos], local = ([x, y, z]) => [x * cos - z * sin, y, x * sin + z * cos];
  const cloth = [170, 150, 126], metal = ["#6f6156", "#978a7b", "#c2b5a4"], dim = ["#5d5147", "#827567", "#a99c8c"];
  const fabric = (n, k = 1) => rgb(cloth, k * (0.6 + 0.5 * Math.max(0, vdot(world(n), LIGHT)) + 0.1 * Math.max(0, -n[1])));
  const pad = fabricTones([192, 172, 148]), part = { "data-part": "chair" }, was = [turn, eye, sun];
  scope(`${T(CHAIR.x, FLOOR, CHAIR.z)} rotateY(${CHAIR.yaw}deg)`, part, () => {
    turn = -REST.yaw - CHAIR.yaw; eye = norm(local(EYE)); sun = local(LIGHT);
    const depth = (a) => vdot([Math.cos(a) * 218, 0, -Math.sin(a) * 218], eye);
    soft(4, "chair-shade", 600, 460, facing.top(-290, -1.5, -230));
    // the base, far side first: a spoke sloping from the hub to its caster, a wheel under a hood
    for (const a of [14, 86, 158, 230, 302].map((d) => (d * Math.PI) / 180).sort((p, q) => depth(p) - depth(q))) {
      const out = [Math.cos(a), 0, -Math.sin(a)], tip = vadd([0, -50, 0], out, 214);
      plane("caster", 46, 46, `${facing.camera(tip[0], -46, tip[2])} translateX(-23px)`);
      plane("caster-hood", 44, 22, `${facing.camera(tip[0], -54, tip[2])} translateX(-24px)`);
      pipe([vadd([0, -86, 0], out, 16), vadd(tip, [0, -6, 0])], 12, metal, { flat: true });
    }
    // the hub and the gas lift: a collar, the cylinder, and the thin piston that carries the seat
    tube(0, -52, 0, { rt: 27, rb: 31, h: 50, tones: metal });
    tube(0, -100, 0, { rt: 19, rb: 21, h: 86, tones: metal });
    tube(0, -184, 0, { rt: 12, rb: 12, h: 80, tones: metal });
    // under the seat: the mechanism's plate and the height lever
    tube(0, -258, 0, { rt: 78, rb: 46, h: 22, tones: dim });
    pipe([[40, -262, -30], [176, -250, -58]], 5, dim);
    // the far arm: only the end of its pad shows past the back
    pipe([[-196, -470, 124], [-196, -470, -140]], 15, pad, { flat: true });
    // the seat: a deep cushion, turned under at the bottom and over at the top
    solid({ at: [0, -272, -34], e1: [1, 0, 0], e2: [0, 0, 1], e3: [0, -1, 0] }, roundRect(332, 314, 104, 5), [[0.94, 0], [1, 40], [0.93, 62]], fabric, { cap: "fabric", light: "seat-light", unseen: CHAIR_UNSEEN.seat });
    // the near arm: from behind the back, along under the pad, down in a curve and back under the seat
    const ax = 186;
    pipe(curve([[ax - 26, -452, 176], [ax - 4, -452, 96], [ax, -452, -20], [ax, -452, -150], [ax, -440, -186], [ax, -404, -204], [ax, -340, -204], [ax - 4, -292, -190], [ax - 22, -264, -150], [ax - 70, -256, -70], [60, -254, 40], [16, -254, 96]], 3), 8, metal);
    pipe([[ax + 2, -470, 70], [ax + 2, -470, -170]], 15, pad, { flat: true });
    // the bar that carries the back, from under the seat up behind it
    pipe(curve([[0, -254, 40], [0, -256, 130], [0, -276, 190], [0, -330, 214], [0, -400, 212]], 2), 10, dim, { unseen: CHAIR_UNSEEN.bar });
    // the back, leaning a little: its side, the edge turning over, and the rear face inside a seam
    const lean = (7 * Math.PI) / 180, outline = slim(smooth(CHAIR_BACK.map(([x, y]) => [(x - 125) * 1.2, (y - 176) * 1.06]), 3), 0.8);
    solid({ at: [0, -507, 150], e1: [1, 0, 0], e2: [0, Math.cos(lean), -Math.sin(lean)], e3: [0, Math.sin(lean), Math.cos(lean)] }, outline, [[1, 0], [1, 18], [0.955, 32]], (n) => fabric(n, 0.86), { cap: "fabric", light: "back-light", unseen: CHAIR_UNSEEN.back });
  });
  [turn, eye, sun] = was;
}

// The dachshund, in its bed on the floor to the right of the desk, under the window: black with
// white legs, working at a yellow rubber bone held in its mouth and under its front paws. It is one card turned to the
// camera, like every round thing here, over one soft shadow. The bed's back, the dog's body, the
// bed's front rim, and the paws and head over it are children of that card, painted in that order,
// so the dog lies inside the bed with no plane of its own to sort. It stands behind the line of the
// desk's front, so it is built before the desk: the desk's right end is drawn over whatever of the
// bed the camera's turn carries behind it. The page covers it on the way in, as it does the desk.
const DOG = { x: 235, z: -240, w: 400, h: 200 };
function buildDog() {
  soft(4, "dog-shade", DOG.w + 70, 210, facing.top(DOG.x - DOG.w / 2 - 35, FLOOR, DOG.z - 130));
  const dog = plane("", DOG.w, DOG.h, `${facing.camera(DOG.x, FLOOR - DOG.h, DOG.z)} translateX(${-DOG.w / 2}px)`, "", { "data-part": "dog" });
  for (const m of ["dog-bed", "dog-tail", "dog-body", "dog-rim", "dog-paws", "dog-bone-down"]) child(dog, m, "");      // the last is the bone at night, set down before the bed
  const head = child(dog, "dog-head", "");      // the head nods as one piece; the jaw works inside it
  child(head, "dog-jaw", "");
  child(head, "dog-bone", "");                  // across the open mouth: over the jaw, under the lip
  child(head, "dog-skull", "");
}

// ---- night -----------------------------------------------------------------------------------
// Night is the day room under a light map: one large soft plane, drawn last in the back layer, that
// multiplies what lies under it. It is dusk blue where nothing is lit and near white where the lamp
// shines, so every surface keeps its day paint and no plane carries a filter. Whatever gives off
// light is drawn after the map, so the map cannot dim it. A piece marked data-night is clear by
// day and a piece marked data-day is clear by night; the script writes both (see shade, below).
// The chair is not under the map, because it is drawn over the page: it carries its own night colours.
function buildNight() {
  soft(8, "night", RIGHT - LEFT + 3200, FLOOR - CEIL + 2400, facing.front(LEFT - 1600, CEIL - 800, -300), "", NIGHT);
  plane("", 1400, 240, facing.front(-1836, -640, WALL + 2), `background-image:${lights()[1]}`, NIGHT);      // the string, lit
  soft(5, "glow", 700, 700, facing.camera(-85 - 350, DESK.top - 570, -296), "", NIGHT);
  // Two parts of the animals are not children of their cards, because under the map they would be
  // dim. The cat's open eyes glow: they stand exactly over its head, which does not nod at night,
  // with a lid in the coat's night grey that blinks over them. The dog's z's are pale against the wall.
  const eyes = plane("", 280, 190, catAt, "", NIGHT);
  for (const m of ["cat-eyes", "cat-lids"]) child(eyes, m, "");
  const breath = plane("", 60, 60, `${facing.camera(DOG.x, FLOOR - DOG.h - 26, DOG.z + 2)} translateX(${-DOG.w / 2 + 96}px)`, "", NIGHT);
  for (let i = 0; i < 3; i++) child(breath, "dog-z", `animation-delay:${(i * 1.5).toFixed(1)}s`).textContent = "z";      // the lamp's own light, round its shade
}

function buildScene(config) {
  planes = []; prefix = ""; marks = {};
  buildRoom(config); buildShelf(config); buildDog(); buildDesk(); buildDeskTop(); buildNight();
  const back = planes;
  planes = [];
  buildChair();
  for (const n of planes) n.setAttribute("data-layer", "front");   // drawn over the page: the chair stands in front of the screen
  return [...back, ...planes];
}

// the titles a consumer's reading list page carries, fetched only now and kept for the next entry
let shelved;
async function readBooks(root) {
  const src = root.getAttribute("data-desk-stage-books");
  if (!src) return [];
  if (shelved) return shelved;
  try {
    const doc = new DOMParser().parseFromString(await (await fetch(src)).text(), "text/html");
    return (shelved = Array.from(doc.querySelectorAll(root.getAttribute("data-desk-stage-books-selector") || ".book__title"), (n) => n.textContent.trim()).filter(Boolean));
  } catch { return []; }
}

// ---- lifecycle -------------------------------------------------------------------------------
// The fourth argument is the time of the click. Nothing reads it now; it keeps its place so a cached
// bootstrap from an earlier release still hands onDispose over in the fifth.
export async function prepare(root, media, entry, _requested, onDispose) {
  const VIEW = { flat: "flat", in: "in", out: "out" };
  // There is no deadline on readiness. A first load on a slow connection takes as long as it takes,
  // the bootstrap marks the toggle busy for that wait, and the camera then makes the same move it
  // makes on a fast one. An entry that arrived late used to crossfade straight to the room, which
  // read as a lag followed by a jump.
  const MS = { zoom: 1600 };
  // orbit limits, in degrees, around the resting angle. Shallow on purpose: enough to see the
  // sides of the furniture and to move the chair across the screen, and small enough that one
  // draw order holds for every angle.
  const ORBIT = { yaw: 6.5, pitch: 2.6, drift: 1.3 };   // toward the pointer, and the slow idle swing on top of it

  const html = document.documentElement;
  const motion = matchMedia("(prefers-reduced-motion: reduce)");
  const reduced = () => motion.matches;
  const nextFrame = () => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r)));

  const page = root.querySelector(".desk-stage__page");
  if (!page || !media.matches) return;

  // the stylesheet and the paint arrive together, and the flat page stays up until they have
  const css = el("link", { rel: "stylesheet", href: new URL("desk-stage.css", entry) });
  const styleReady = new Promise((resolve, reject) => { css.onload = resolve; css.onerror = reject; });
  document.head.append(css);
  const artBase = new URL("../assets/desk-stage/day/", entry);
  // decoded here so the first frame of the room is whole; the stylesheet names the same files
  const config = { picture: root.getAttribute("data-desk-stage-picture") || "", books: readBooks(root) };
  let art = ART.filter((name) => !(config.picture && name === "picture")).map((name) => { const img = new Image(); img.src = new URL(name + ".webp", artBase); return img; });
  const painted = art.map((img) => img.decode());
  // A consumer's own picture is decoded with the rest but never waited for: it is theirs, of any
  // size, and the room does not stand still for it.
  if (config.picture) { const own = new Image(); own.src = config.picture; own.decode().catch(() => {}); art.push(own); }
  // The planes need no paint to be made, so they are made now, while the stylesheet and the paint
  // are still on their way, and the wait for the network hides the work. They join the document
  // only when the entry starts.
  probeZoom(Math.max(innerHeight / FRAME.h, innerWidth / FRAME.maxW));
  let scene = buildScene(config);
  try {
    await Promise.all([styleReady, ...painted]);
  } catch (error) {
    css.remove();
    throw error;
  }
  if (!media.matches) { css.remove(); return; }

  let busy = false;
  const listeners = new AbortController();

  // ---- day and night ---------------------------------------------------------------------------
  // The room follows the scheme the page is really in: the explicit attribute where there is one,
  // the system's setting where there is not. dusk.v is how far into night it is, 0 by day and 1 at
  // night, and shade writes it: the night pieces' opacity, the day pieces' the other way, and one
  // attribute on the stage that every night rule in the stylesheet is keyed to.
  const system = matchMedia("(prefers-color-scheme: dark)");
  const dark = () => { const set = html.getAttribute("data-color-scheme"); return set ? set === "dark" : system.matches; };
  const nightOnly = scene.filter((n) => n.hasAttribute("data-night")), dayOnly = scene.filter((n) => n.hasAttribute("data-day"));
  // The chair stands over the page, where the map cannot reach it, so there are two chairs: the day
  // one, and a copy with every colour the script gave it taken toward the map's dusk. A turn of the
  // lamp fades one over the other by opacity alone. Repainting the one chair in steps was tried
  // first, and every step blanked its pieces for a frame: that was a flash on each step.
  // The chair the room opens with is in the scene. The other joins the document only for a turn and
  // the one it replaced leaves when the turn ends, so the room holds two chairs for half a second
  // and one at every other time. Held at rest, clear, the second chair's 202 layers took the room
  // past what the browser keeps painted, and it dropped other planes for a frame.
  const DUSK = [0.4, 0.39, 0.62];
  const tint = (paint) => paint.replace(/(rgba?\()(\d+), (\d+), (\d+)/g, (_, open, ...c) => open + c.slice(0, 3).map((n, i) => Math.round(n * DUSK[i])).join(", "));
  const chairs = { day: scene.filter((n) => n.getAttribute("data-layer") === "front") };
  chairs.night = chairs.day.map((n) => { const copy = n.cloneNode(true); copy.at = n.at; copy.setAttribute("data-chair", "night"); if (copy.style.background) copy.style.background = tint(copy.style.background); return copy; });
  const opensAtNight = dark(), second = { kind: opensAtNight ? "day" : "night", joined: false };
  if (opensAtNight) scene = [...scene.filter((n) => !chairs.day.includes(n)), ...chairs.night];
  for (const n of chairs[second.kind]) { n.second = true; n.style.opacity = 0; }
  function joinSecond() {
    if (second.joined || !scene || root.getAttribute("data-view") === "flat") return;
    second.joined = true;
    for (const n of chairs[second.kind]) n.front = true;
    root.append(...chairs[second.kind]);
    scene.push(...chairs[second.kind]);
  }
  // when a turn has ended: the chair that no longer shows leaves, and waits to be the second next time
  function settle() {
    if (!second.joined) return;
    const s = second.kind === "night" ? dusk.v : 1 - dusk.v;
    if (s !== 0 && s !== 1) return;
    const gone = s === 0 ? second.kind : second.kind === "night" ? "day" : "night", leaving = new Set(chairs[gone]);
    for (const n of leaving) { n.remove(); n.second = true; n.style.opacity = 0; }
    scene = scene.filter((n) => !leaving.has(n));
    for (const n of scene) n.second = false;
    second.kind = gone; second.joined = false;
  }
  const dusk = { v: -1 };
  function shade(v) {
    if (v === dusk.v) return;
    dusk.v = v;
    // data-on puts the map's blend on. It is never taken off again while the room is up: taken off
    // on the last frame of a fade to day, the browser rebuilt the room's layers and dropped other
    // planes for that frame.
    for (const n of nightOnly) { n.style.opacity = v; if (v > 0) n.setAttribute("data-on", ""); }
    for (const n of dayOnly) n.style.opacity = 1 - v;
    if (posed) aim();                              // the chairs' opacity is written with the camera
    root.toggleAttribute("data-night", v >= 0.5);
    html.toggleAttribute("data-desk-stage-night", v >= 0.5);
  }
  // A change of scheme while the room is at rest is a crossfade of half a second, which the camera
  // loop writes a frame at a time (see wander). Anywhere else, and under reduced motion, it is one step.
  const TURN = 500;
  let posed = false;                               // the planes have had their first pose
  const turn = () => {
    dusk.to = dark() ? 1 : 0;
    joinSecond();
    if (view() !== VIEW.out || busy || cam.u < 1 || reduced()) { shade(dusk.to); settle(); if (posed) aim(); } else { dusk.from = dusk.v; dusk.t0 = performance.now(); }
  };
  shade((dusk.to = dark() ? 1 : 0));
  const watching = new MutationObserver(turn);
  watching.observe(html, { attributes: true, attributeFilter: ["data-color-scheme"] });
  system.addEventListener("change", turn, { signal: listeners.signal });

  // The room keeps the reference's proportions and is cropped from its centre. It is scaled to the
  // viewport's height, so a wider window sees more wall and never a stretched room. The monitor
  // keeps one shape too: on the way out the page reflows from the viewport's shape to the glass's.
  //
  // The camera is written straight onto each plane and the page as a transform, never through a
  // custom property on the stage. A custom property is inherited, so changing one restyles and
  // repaints every plane and the whole page under it, and in a visible Chrome window a plane that
  // is not repainted in time is blank for that frame. That was the flashing. A transform alone
  // moves a layer without repainting it.
  const VARS = ["--ds-ox", "--ds-oy", "--ds-zx", "--ds-zy"];
  const cam = { rx: 0, ry: 0, u: 0 };
  // when the chair's planes follow the camera, in performance.now() time. CLEAR is a little under
  // the delay before the chair fades in, so its pose is live before the first frame it can be seen
  // in, and a little over the time it takes to fade out.
  // t0 is when the move began, and it is Infinity until one has: the fade is counted from it, so a
  // chair that is painted at rest behind the page before the move stays clear. Counted from zero it
  // was whole for those frames, and stood on the page at its resting pose until the camera started.
  const front = { from: 0, until: Infinity, t0: Infinity, o: 0 }, CLEAR = { out: 440, in: 320 }, FADE = { wait: 500, out: 450, in: 280 };
  for (const n of scene) if ((n.front = n.getAttribute("data-layer") === "front")) n.style.opacity = 0;
  let sized = "", skipped = 0;
  function syncGeometry() {
    const vw = innerWidth, vh = innerHeight;
    const s = Math.max(vh / FRAME.h, vw / FRAME.maxW);
    // whole pixels, so the page can be put back exactly where the flat page was
    const ox = Math.round(vw / 2 - FRAME.shiftX * s), oy = Math.round(vh / 2 + (FRAME.cy - FRAME.h / 2) * s);
    // world units per page pixel. The side of the page that is longest for the glass keeps its
    // length, so the other side only ever grows on the way out and the scale never changes.
    const k = Math.min(SCREEN.w / vw, SCREEN.h / vh);
    const P = FRAME.focal * s, a = (REST.yaw * Math.PI) / 180;
    // where the screen's centre rests in camera space. The room turns about that point, so the
    // monitor holds still while everything else swings around it.
    const rest = [REST.x + SCREEN.x * Math.cos(a) + SCREEN.z * Math.sin(a), SCREEN.y, -SCREEN.x * Math.sin(a) + SCREEN.z * Math.cos(a)];
    const set = (name, value) => root.style.setProperty(name, value);
    set("--ds-ox", px(ox)); set("--ds-oy", px(oy));
    set("--ds-zx", px(ox / Z)); set("--ds-zy", px(oy / Z));      // the same point for a zoomed plane
    Object.assign(cam, { s, k, P, ox, oy, fx: SCREEN.w / k / vw, fy: SCREEN.h / k / vh,      // how much the page must grow to fill the glass
      out: rest.map((v) => v * s),
      // IN: push the camera until the screen plane is magnified to exactly one page pixel per pixel
      in: [(vw / 2 - ox) * s * k, (vh / 2 - oy) * s * k, P * (1 - s * k)] });
    // Not while flat: a plane's first transform decides the scale its layer is painted at, and it
    // must be the resting one. The entry sets that first, behind the page.
    if (root.getAttribute("data-view") !== VIEW.flat) aim();
  }
  // cam.u is how far the camera has pulled back: 0 on the screen, 1 at rest. Every position of the
  // camera, the zoom included, is written by this one function a frame at a time, and no plane's
  // transform has a CSS transition. Under a transition Chrome paints each layer for the largest
  // scale the move passes through, which is the magnified start, and the textured planes arrived
  // a quarter of a second late, in the middle of the zoom.
  function aim() {
    const u = root.hasAttribute("data-warm") ? 1 : cam.u, mix = (a, b, v = cam.u) => a + (b - a) * v;
    const lens = (v, rx, ry) => `translate3d(${px(mix(cam.in[0], cam.out[0], v))},${px(mix(cam.in[1], cam.out[1], v))},${px(mix(cam.in[2], cam.out[2], v))}) scale3d(${cam.s},${cam.s},${cam.s}) rotateX(${rx * v}deg) rotateY(${(REST.yaw + ry) * v}deg)`;
    // Safari drops parent perspective when the night light map blends with the room.
    const perspective = `perspective(${px(cam.P)})`;
    const world = unzoom(`${perspective} ${lens(u, cam.rx, cam.ry)} ${T(-SCREEN.x, -SCREEN.y, -SCREEN.z)} `);
    // The chair is clear while the camera is on the screen (desk-stage.css fades it in half a second
    // into the way out, and out in the first quarter second of the way in). While it cannot be seen
    // its planes are not written: they keep the resting pose they were painted in. Carried through
    // the magnified start of the move they are half the planes in the room, each restyled and
    // painted again at a new size every frame, and that was the cost of a cold entry.
    const now = performance.now(), chair = u === 1 || (now >= front.from && now <= front.until);
    // how much of the second chair shows. It lies over the first, which stays whole under it until
    // the second is whole, so the page is never seen through a chair that is half way. A chair that
    // is clear is not written, as a chair the camera cannot see is not.
    const s = second.joined ? (second.kind === "night" ? dusk.v : 1 - dusk.v) : 0;
    for (const n of scene) if (!n.front || (chair && (n.second ? s > 0 : s < 1))) n.style.transform = world + n.at;
    // The chair's fade is written here too, in the frame that already restyles its planes. As a
    // CSS transition it was 215 animations for the browser to keep in step with those writes.
    const o = cam.u === 1 ? 1 : front.until === Infinity ? Math.min(1, Math.max(0, (now - front.t0 - FADE.wait) / FADE.out)) : Math.max(0, 1 - (now - front.t0) / FADE.in);
    if (o !== front.o || s !== front.s) { front.o = o; front.s = s; for (const n of scene) if (n.front) n.style.opacity = o * (n.second ? s : s < 1 ? 1 : 0); }
    // The page is the glass: it takes the same camera as the monitor around it, turn included, so
    // it stays in the bezel. Its size is the viewport's on the screen and the glass's at rest, and
    // it is resized for real along the way, in the same frame as the camera, so there is no second
    // step at either end of the move.
    // It grows exactly as fast as the camera uncovers it: its edge stays on the window's edge until
    // it has reached the glass's full size, so the glass is never seen with a gap beside the page.
    const shown = cam.s * cam.k * cam.P / (cam.P - mix(cam.in[2], cam.out[2]));     // screen pixels per page pixel
    const grow = (full, view) => Math.round(Math.min(full, Math.max(view, (view / shown) * 1.02)) * 2) / 2;
    const w = cam.u === 0 ? innerWidth : grow(innerWidth * cam.fx, innerWidth), h = cam.u === 0 ? innerHeight : grow(innerHeight * cam.fy, innerHeight);
    // a new layout is the dear part of a frame, so mid-move the page takes its size every other
    // frame; the last frame of a move always does
    const size = w + "x" + h, settled = cam.u === 0 || cam.u === 1;
    if (size !== sized && (settled || ++skipped % 2 === 0)) { page.style.width = w + "px"; page.style.height = h + "px"; sized = size; }
    // On the screen the page is put back where the flat page was with a plain shift, no lens. The
    // lens lands it there too, but only to a fraction of a pixel, and that fraction resamples every
    // glyph: the page visibly sharpened or softened on the first and last frame of the move.
    page.style.transform = cam.u === 0 ? `translate(${-cam.ox}px,${-cam.oy}px)` : `${perspective} ${lens(cam.u, cam.rx, cam.ry)} scale(${cam.k}) translate(-50%,-50%)`;
  }
  // the zoom's easing, cubic-bezier(0.62, 0.04, 0.2, 1), solved for x by bisection
  function ease(x) {
    const bez = (t, p1, p2) => 3 * (1 - t) * (1 - t) * t * p1 + 3 * (1 - t) * t * t * p2 + t * t * t;
    let lo = 0, hi = 1;
    for (let i = 0; i < 22; i++) { const mid = (lo + hi) / 2; if (bez(mid, 0.62, 0.2) < x) lo = mid; else hi = mid; }
    return bez((lo + hi) / 2, 0.04, 1);
  }
  let travel;
  function move(to, ms) {
    cancelAnimationFrame(travel);
    return new Promise((resolve) => {
      const from = cam.u, t0 = performance.now();
      const step = (now) => {
        if (listeners.signal.aborted) return resolve(false);
        const t = ms > 0 ? Math.min(1, (now - t0) / ms) : 1;
        cam.u = t < 1 ? from + (to - from) * ease(t) : to;
        aim();
        if (t < 1) travel = requestAnimationFrame(step); else resolve(true);
      };
      if (ms > 0) travel = requestAnimationFrame(step); else step(t0);
    });
  }
  syncGeometry();
  window.addEventListener("resize", syncGeometry, { signal: listeners.signal });

  // The ambient motion is a courtesy. It stops for a hidden tab, reduced motion, Save-Data and a
  // small memory hint, and it stops for good if the first seconds at rest cannot hold a frame rate.
  let struggling = false;
  function syncMotion() {
    const still = struggling || document.hidden || motion.matches || navigator.connection?.saveData || navigator.deviceMemory < 4;
    root.toggleAttribute("data-still", Boolean(still));
  }
  function watchFrames() {
    let frames = 0, late = 0, last = 0;
    const tick = (now) => {
      if (listeners.signal.aborted || root.getAttribute("data-view") !== VIEW.out) return;
      if (last && now - last > 45) late++;
      last = now;
      if (++frames < 150) requestAnimationFrame(tick);
      else if (late > 75) { struggling = true; syncMotion(); }      // under about 22 frames a second for half the sample
    };
    setTimeout(() => requestAnimationFrame(tick), 1500);
  }

  // ---- the three views -----------------------------------------------------------------------
  const setView = (v) => root.setAttribute("data-view", v);
  const view = () => root.getAttribute("data-view") || VIEW.flat;

  // WebKit drops a nested scroll pane back to its top when the pane's ancestor stops being
  // display: contents and becomes the stage's box: the page is laid out again inside a new
  // containing block and the pane comes back at zero. Chrome and Firefox keep the offset. So the
  // panes that are scrolled are read before the box is made and written back once it exists.
  const scrolledPanes = () => {
    const panes = [];
    for (const el of [page, ...page.querySelectorAll("*")]) if (el.scrollTop || el.scrollLeft) panes.push([el, el.scrollTop, el.scrollLeft]);
    return panes;
  };
  const restorePanes = (panes) => {
    // scrollTo, not the scrollTop setter: WebKit drops a scrollTop written in the same frame the
    // pane is laid out again, and keeps the one scrollTo asks for.
    for (const [el, top, left] of panes) el.scrollTo({ top, left, behavior: "instant" });
  };

  async function zoomOut() {
    if (busy || view() !== VIEW.flat || !media.matches) return false;
    busy = true;
    const y = window.scrollY, panes = scrolledPanes();
    root.setAttribute("data-snap", "");           // land on the in view without animating
    html.setAttribute("data-desk-stage-lock", "");
    setView(VIEW.in);
    // The planes arrive after the view has changed, so they are styled and laid out once, as the
    // staged room. Added while the page was flat they were laid out twice, once as part of the page.
    root.append(...scene);
    page.inert = true;
    // Before anything moves, the room is laid out at rest behind the page, which still fills the
    // window, and given a moment to be painted. Its planes are pinned layers, so they keep that
    // paint for the whole move. Painting them while the camera was already pulling back is what
    // showed a half-built room, and a blank screen, in the middle of the zoom.
    // Before anything moves, the room is laid out at rest behind the page, which still fills the
    // window, and given a moment to be painted. Planes painted for the first time while the camera
    // is already pulling back arrive late, and the room is seen half built.
    const still = reduced();
    cam.u = 0;
    front.t0 = front.from = front.until = Infinity;   // the chair is painted at rest, clear, and held there
    root.setAttribute("data-warm", "");
    aim(); posed = true;
    // The window's scroll becomes the page's own. Reading or writing a scroll position makes the
    // browser style and lay out everything at once, so it comes after the planes have their first
    // pose: set before it, every plane was styled twice, once bare and once posed.
    page.scrollTop = y;
    restorePanes(panes);
    // The 160 ms is not only for the eye. Recorded in a visible window the room is whole however
    // short this wait is, down to none. But below about 130 ms the planes are not all painted at
    // their resting size before the camera goes to the screen, they are painted on the way instead,
    // and every frame at rest afterwards costs a tenth to a fifth more, on the main thread and on
    // the GPU alike. Nothing the page can read says when that paint is done, so it is a fixed time.
    if (still) await Promise.resolve(); else { await nextFrame(); await new Promise((r) => setTimeout(r, 160)); }
    if (listeners.signal.aborted) return false;
    root.removeAttribute("data-warm"); aim(); if (!still) await nextFrame();
    if (listeners.signal.aborted) return false;
    root.removeAttribute("data-snap");
    setView(VIEW.out);
    front.t0 = performance.now(); front.from = front.t0 + CLEAR.out; front.until = Infinity;
    root.dispatchEvent(new CustomEvent("grain:desk-stage", { bubbles: true, detail: { view: VIEW.out } }));
    await move(1, still ? 0 : MS.zoom);
    if (listeners.signal.aborted) return false;
    busy = false;
    look.t0 = performance.now();                  // the drift and the lean begin here, from the resting pose
    root.setAttribute("data-idle", "");
    root.setAttribute("data-live", "");           // the room's small motions begin, each from its own rest
    syncMotion();
    watchFrames();
    return true;
  }

  async function zoomIn() {
    if (view() !== VIEW.out) return false;
    busy = true;
    shade(dusk.to); settle();                     // a turn of the lamp that was still fading lands at once
    root.removeAttribute("data-idle");
    // The orbit is left where it is and eases out as the camera goes in, since the lens scales it by
    // how far out the camera is. Set to zero here, the room swung back to its resting angle in one
    // frame before the move began. The small motions hold their pose for the way in (desk-stage.css).
    setView(VIEW.in);
    front.t0 = performance.now(); front.from = 0; front.until = front.t0 + CLEAR.in;
    await move(0, reduced() ? 0 : MS.zoom);
    if (!listeners.signal.aborted) dispose();
    return true;
  }

  // Everything the scene added goes: the planes, the stylesheet, the listeners, the timers and the
  // decoded paint. The page never moved in the tree, so there is nothing to put back.
  function dispose() {
    const y = page.scrollTop, panes = scrolledPanes();
    cancelAnimationFrame(travel);
    listeners.abort();
    watching.disconnect(); posed = false;
    for (const n of scene) n.remove();
    scene = art = null;
    for (const prop of ["transform", "width", "height"]) page.style.removeProperty(prop);
    for (const attr of ["data-snap", "data-warm", "data-still", "data-idle", "data-live", "data-night"]) root.removeAttribute(attr);
    html.removeAttribute("data-desk-stage-night");
    for (const name of VARS) root.style.removeProperty(name);
    setView(VIEW.flat);
    html.removeAttribute("data-desk-stage-lock");
    page.inert = false;
    window.scrollTo(0, y);
    restorePanes(panes);
    css.remove();
    onDispose();
    root.dispatchEvent(new CustomEvent("grain:desk-stage", { bubbles: true, detail: { view: VIEW.flat } }));
  }

  // ---- the lamp: the one control inside the scene ---------------------------------------------
  function flipLamp() {
    const t = window.grain && window.grain.theme;
    if (t && t.toggleScheme) { t.toggleScheme(); return; }
    html.setAttribute("data-color-scheme", dark() ? "light" : "dark");
  }

  // ---- the camera at rest: it leans toward the pointer and drifts slowly on its own -------------
  // Nothing is held down. One loop eases the camera toward where it wants to be and writes it only
  // when it has moved, so a still pointer and a still room cost nothing beyond the slow drift.
  const look = { x: 0, y: 0, t0: performance.now(), moved: 0, wrote: 0 };
  function onMove(e) {
    look.moved = performance.now();
    look.x = Math.max(-1, Math.min(1, (e.clientX / innerWidth - 0.5) * 2));
    look.y = Math.max(-1, Math.min(1, (e.clientY / innerHeight - 0.5) * 2));
  }
  function wander(now) {
    if (listeners.signal.aborted) return;
    requestAnimationFrame(wander);
    if (view() !== VIEW.out || busy || cam.u < 1) return;
    if (dusk.v !== dusk.to) { const k = Math.min(1, (now - dusk.t0) / TURN); shade(dusk.from + (dusk.to - dusk.from) * k * k * (3 - 2 * k)); }
    // the chair that no longer shows leaves a moment after the fade, in a frame of its own
    else if (second.joined && now - dusk.t0 > TURN + 300) { settle(); aim(); }
    // t counts from the moment the move ended, so the drift starts at the resting pose, and both
    // the drift and the lean are let in over the first second and a half. Without that the camera
    // set off toward the pointer at full speed on the frame the move ended.
    const quiet = root.hasAttribute("data-still"), t = Math.max(0, (now - look.t0) / 1000), g = Math.min(1, t / 1.5), gain = g * g * (3 - 2 * g);
    const ry = quiet ? 0 : (look.x * ORBIT.yaw + Math.sin(t / 5.2) * ORBIT.drift) * gain, rx = quiet ? 0 : (-look.y * ORBIT.pitch + Math.sin(t / 7.9) * ORBIT.drift * 0.3) * gain;
    // only the drift is moving the camera: the pointer is still and the camera has caught up with it.
    // Then it is written every other frame. While it still has a way to go it is written every frame,
    // or the way there is a run of steps.
    const calm = now - look.moved > 700 && Math.abs(ry - cam.ry) < 0.08 && Math.abs(rx - cam.rx) < 0.08;
    if (calm && now - look.wrote < 32) return;
    const ease = calm ? 0.11 : 0.055, dy = (ry - cam.ry) * ease, dx = (rx - cam.rx) * ease;
    if (Math.abs(dy) < 0.0006 && Math.abs(dx) < 0.0006) return;
    cam.ry += dy; cam.rx += dx; look.wrote = now;
    aim();
  }
  requestAnimationFrame(wander);
  function onClick(e) {
    if (view() !== VIEW.out || busy) return;
    // the lamp flips the scheme, the screen zooms back in. Both are matched by their projected
    // rectangles, because a 3D hit test is not dependable across engines.
    const contains = (r) => e.clientX >= r.left && e.clientX <= r.right && e.clientY >= r.top && e.clientY <= r.bottom;
    if (scene.some((n) => n.getAttribute("data-part") === "lamp" && contains(n.getBoundingClientRect()))) { flipLamp(); return; }
    if (contains(page.getBoundingClientRect())) zoomIn();
  }
  // a scroll, either way, goes back to the page
  function onWheel(e) {
    e.preventDefault();
    if (Math.abs(e.deltaY) + Math.abs(e.deltaX) > 3) zoomIn();
  }

  const options = { signal: listeners.signal };
  root.addEventListener("pointermove", onMove, options);
  root.addEventListener("pointerleave", () => { look.x = look.y = 0; }, options);
  root.addEventListener("click", onClick, options);
  root.addEventListener("wheel", onWheel, { signal: listeners.signal, passive: false });
  document.addEventListener("keydown", (event) => { if (event.key === "Escape") zoomIn(); }, options);
  media.addEventListener("change", () => { if (!media.matches) dispose(); }, options);
  document.addEventListener("visibilitychange", syncMotion, options);
  motion.addEventListener("change", syncMotion, options);
  navigator.connection?.addEventListener("change", syncMotion, options);
  syncMotion();
  return { out: zoomOut, in: zoomIn };
}
