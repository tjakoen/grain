// tools/desk-stage-art.mjs: bakes the Desk Stage day textures from the painted reference.
//
// Each face of the 3D room takes its paint from the patch of the reference that shows it. A patch
// is a quad in reference pixels, rectified to the face's own rectangle, so the face reads as the
// painting when the camera rests and still holds up when it turns. Cut-outs (plant, cat, chair
// back) are keyed against the wall or masked by an outline. The rug is painted here, stroke by
// stroke, because the reference only shows part of it.
//
// Usage: bun tools/desk-stage-art.mjs [reference.jpg] [outDir]
// The canvas work runs in headless Chromium through Playwright, which the portfolio already installs.
import { readFileSync, writeFileSync, mkdirSync } from "node:fs";
import { join, dirname } from "node:path";
import { fileURLToPath } from "node:url";

const here = dirname(fileURLToPath(import.meta.url));
const ref = process.argv[2] || join(here, "..", "artifacts", "desk-day", "reference-day.jpg");
const out = process.argv[3] || join(here, "..", "packages", "grain", "assets", "desk-stage", "day");
const pw = process.env.PLAYWRIGHT || join(here, "..", "..", "desk-day-portfolio", "node_modules", "playwright", "index.mjs");
const { chromium } = await import(pw);
mkdirSync(out, { recursive: true });

// the chair back's outline, in reference pixels. The scene script carries the same outline in world
// units for the extruded rim, so the paint and the geometry share one silhouette.
const CHAIR_BACK = [[690,771],[722,762],[780,758],[832,760],[866,772],[888,796],[900,840],[907,910],[908,1000],[904,1050],[892,1082],[862,1099],[800,1104],[740,1101],[702,1088],[682,1056],[672,1000],[667,900],[668,830],[676,794]];

// The ivy on the bookshelf, drawn here and baked to a bitmap, since a vector this size is drawn again
// each time the camera moves. The pot stands on the shelf's top (164 down, 177 across in this
// picture) and the plant grows out of its mouth: short stems and a mound of leaves rise from inside
// the rim and are drawn before the pot, so its front lip stands in front of them; the vines start in
// that mound, arch up over the rim's left side and hang down the shelf's side; and a few leaves lie
// over the top of the rim last, where the vines leave it. The pot's front stays clear below the rim.
// Every leaf is a heart with a drawn edge and a midrib. Nothing is cut from the reference, so no
// wall or shelf comes along behind the leaves.
function ivy() {
  let seed = 41; const r = () => (seed = (seed * 16807) % 2147483647) / 2147483647, tones = ["#6b8a4c", "#7d9a59", "#587640", "#8fa866", "#4f6c3b", "#768f52"], f = (n) => n.toFixed(1), leaves = [];
  const leaf = (x, y, turn, size) => `<g transform='translate(${f(x)} ${f(y)}) rotate(${f(turn)}) scale(${size.toFixed(2)})'><path d='M0 0C-13 -11 -27 2 -20 21C-14 34 -4 39 0 48C4 39 14 34 20 21C27 2 13 -11 0 0Z' fill='${tones[(r() * tones.length) | 0]}'/><path d='M0 4Q-2 24 0 42' fill='none' stroke='#b9cc94' stroke-opacity='.6' stroke-width='1.4'/></g>`;
  let vines = "", stems = "";
  //            where it lands, how far out it swings
  for (const [ex, ey, sway] of [[204, 372, 30], [150, 468, -26], [96, 640, 22], [58, 520, -18], [176, 250, -14], [122, 316, 20], [34, 404, 12], [226, 214, 10], [78, 258, -10]]) {
    // from inside the mouth, up, then over the left of the rim: the arch stands higher the further the vine reaches
    const sx = 240 + r() * 40, sy = 92, reach = (sx - ex) / 250, cx = sx - 30 - reach * 70 - r() * 14, cy = 58 - reach * 62 - r() * 14, at = (t, a, b, c) => (1 - t) * (1 - t) * a + 2 * (1 - t) * t * b + t * t * c;
    const pts = [];
    for (let i = 0; i <= 8; i++) pts.push([at(i / 8, sx, cx, ex), at(i / 8, sy, cy, Math.min(ey, 190))]);
    const drop = Math.max(0, ey - 190), steps = Math.ceil(drop / 30);
    for (let i = 1; i <= steps; i++) { const t = i / steps; pts.push([ex + Math.sin(t * 3.1 + sway) * sway * 0.5 * t, 190 + drop * t]); }
    vines += `<path d='M${pts.map(([x, y]) => `${f(x)} ${f(y)}`).join("L")}'/>`;
    pts.forEach(([x, y], i) => {
      if (i < 2 || r() > 0.7) return;
      const side = i % 2 ? 1 : -1, size = (0.66 + r() * 0.4) * (1 - 0.2 * (i / pts.length));
      leaves.push([y, leaf(x + side * (5 + r() * 7), y - 4, side * (16 + r() * 34), size)]);
    });
  }
  leaves.sort((p, q) => p[0] - q[0]);
  // the mound: leaves on short stems standing in the mouth, fanned up and out, drawn behind the pot's lip
  const mound = [], over = [];
  for (let i = 0; i < 15; i++) {
    const t = i / 14, bx = 238 + t * 48 + (r() - 0.5) * 6, lean = (t - 0.5) * 2, tall = 22 + r() * 30 * (1 - Math.abs(lean) * 0.5), tx = bx + lean * 22 + (r() - 0.5) * 8, ty = 94 - tall;
    stems += `<path d='M${f(bx)} 96Q${f(bx + lean * 4)} ${f(94 - tall * 0.6)} ${f(tx)} ${f(ty)}'/>`;
    mound.push([ty, leaf(tx, ty, lean * 62 + (r() - 0.5) * 50 + 180 * (r() > 0.45 ? 1 : 0), 0.52 + r() * 0.3)]);
  }
  mound.sort((p, q) => p[0] - q[0]);
  // and the ones that lie over the rim's top, hiding where the vines leave the mouth
  for (const [x, y, turn, size] of [[236, 78, 34, 0.58], [252, 74, -12, 0.62], [270, 76, 14, 0.56], [287, 79, -30, 0.54], [226, 86, 58, 0.6]]) over.push(leaf(x + (r() - 0.5) * 4, y, turn + (r() - 0.5) * 10, size));
  const ink = `stroke='#3a4a28' stroke-opacity='.8' stroke-width='1.7' stroke-linejoin='round'`, stem = `fill='none' stroke='#4d6a38' stroke-opacity='.85' stroke-width='2.2' stroke-linecap='round' stroke-linejoin='round'`;
  return `<svg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 313 753'><filter id='s'><feGaussianBlur stdDeviation='0.45'/></filter>` +
    `<g filter='url(#s)'><g ${stem}>${stems}</g><g ${ink}>${mound.map((l) => l[1]).join("")}</g></g>` +
    `<path d='M228 96L296 96L286 160Q262 168 238 160Z' fill='#d9c3a3' stroke='#564234' stroke-opacity='.8' stroke-width='2' stroke-linejoin='round'/><path d='M224 88L300 88L298 102L226 102Z' fill='#e6d3b5' stroke='#564234' stroke-opacity='.8' stroke-width='2' stroke-linejoin='round'/>` +
    `<g filter='url(#s)'><g ${stem}>${vines}</g><g ${ink}>${leaves.map((l) => l[1]).join("")}${over.join("")}</g></g></svg>`;
}

const jobs = [
  { name: "plant", w: 407, h: 979, svg: ivy(), q: 0.86 },
  { name: "drawer-front", w: 510, h: 392, quad: [[1376,1036],[1871,1046],[1871,1470],[1376,1432]], repeat: [124, 254], q: 0.8 },
  { name: "drawer-side", w: 215, h: 392, quad: [[1873,1046],[1950,1014],[1948,1368],[1873,1470]], q: 0.7 },
  { name: "slab-front", w: 835, h: 40, quad: [[1110,985],[1873,1001],[1873,1040],[1110,1023]], q: 0.75 },
  { name: "slab-side", w: 120, h: 40, quad: [[1878,1000],[1959,964],[1958,1008],[1878,1040]], q: 0.7 },
  { name: "oak", w: 380, h: 240, mirror: [1400, 1300, 190, 120], q: 0.72 },
  // Every plane in the room is one image or pure CSS, never both: a plane that mixes them has to be
  // repainted as the camera turns, the repaint waits on the image, and the plane blanks. So the
  // surfaces that need wood under shading are baked whole here.
  { name: "oak-v", w: 120, h: 190, baked: true, q: 0.72 },
  { name: "oak-side", w: 190, h: 120, baked: true, q: 0.72 },
  { name: "oak-side-v", w: 120, h: 190, baked: true, q: 0.72 },
  { name: "oak-dark", w: 190, h: 120, baked: true, q: 0.72 },
  { name: "oak-lit", w: 190, h: 120, baked: true, q: 0.72 },
  { name: "desk-top", w: 701, h: 226, baked: true, q: 0.8 },
  { name: "floor", w: 896, h: 380, baked: true, q: 0.78 },
  { name: "doors", w: 275, h: 485, baked: true, q: 0.8 },
  { name: "picture", w: 104, h: 142, quad: [[742,556],[846,556],[846,698],[742,698]], q: 0.8 },
  // the monitor as the reference paints it: the housing with the glass cut out, and the stand's neck
  { name: "monitor", w: 439, h: 326, glass: { quad: [[964.1,600.5],[1359.5,590.5],[1360.5,834.5],[964.1,833.2]], at: [19, 18, 391, 243] }, monitor: true, q: 0.88 },
  { name: "neck", w: 104, h: 62, quad: [[1121,891],[1223,891],[1223,950],[1121,950]], q: 0.85 },
  // The chair is the room's focal point, so it is the reference's own painting, cut into the layers
  // it is made of (base, seat, arm, back) so they can stand at their own depths. Each is cut out
  // by a shape drawn in reference pixels: lines with a width, discs, and outlines.
  { name: "chair-base", w: 440, h: 276, quad: [[684,1158],[1124,1158],[1124,1434],[684,1434]], q: 0.86, cut: { at: [684, 1158],
    lines: [[28, [893,1170],[893,1300]], [48, [893,1228],[893,1300]], [72, [893,1300],[893,1326]], [27, [872,1300],[730,1316]], [29, [878,1322],[752,1364]], [29, [912,1322],[976,1378]], [27, [916,1300],[1082,1322]]],
    discs: [[722,1352,24],[736,1394,26],[969,1400,26],[1080,1357,24],[905,1338,16]] } },
  { name: "chair-seat", w: 410, h: 130, quad: [[712,1064],[1122,1064],[1122,1194],[712,1194]], q: 0.86, cut: { at: [712, 1064],
    shapes: [[[722,1100],[905,1100],[906,1084],[1000,1077],[1086,1074],[1106,1088],[1111,1118],[1096,1142],[1040,1156],[1000,1160],[958,1178],[842,1178],[800,1164],[762,1162],[728,1140]]],
    lines: [[9, [950,1168],[1008,1186]]] } },
  { name: "chair-arm", w: 236, h: 212, quad: [[886,960],[1122,960],[1122,1172],[886,1172]], q: 0.86, cut: { at: [886, 960],
    shapes: [[[962,986],[980,977],[1090,973],[1108,981],[1110,996],[1096,1008],[975,1010],[962,1002]]],
    lines: [[20, [900,1004],[968,1000]], [22, [1072,1006],[1078,1040],[1066,1100],[1052,1140],[1030,1156],[1004,1160]]] } },
  { name: "chair-back", w: 250, h: 352, quad: [[662,756],[912,756],[912,1108],[662,1108]], poly: CHAIR_BACK.map(([x, y]) => [125 + (x - 787) * 0.975, 176 + (y - 932) * 0.98]), q: 0.86 },
  // the books under the window, as painted
  { name: "books", w: 180, h: 96, quad: [[1620,878],[1800,878],[1800,974],[1620,974]], q: 0.86, cut: { at: [1620, 878],
    shapes: [[[1636,884],[1774,884],[1776,914],[1784,914],[1786,944],[1792,944],[1792,970],[1628,970],[1628,942],[1640,940],[1640,914],[1636,912]]] } },
  { name: "oak-lit-v", w: 120, h: 190, baked: true, q: 0.72 },
  { name: "fabric", w: 280, h: 380, mirror: [700, 850, 140, 190], q: 0.78 },
  { name: "rug", w: 740, h: 420, rug: true, q: 0.66 },
];

const browser = await chromium.launch();
const page = await browser.newPage();
await page.setContent(`<canvas id="c"></canvas>`);
const b64 = readFileSync(ref).toString("base64");
const results = await page.evaluate(async ({ b64, jobs }) => {
  const img = new Image();
  img.src = "data:image/jpeg;base64," + b64;
  await img.decode();
  const src = Object.assign(document.createElement("canvas"), { width: img.width, height: img.height });
  const sg = src.getContext("2d", { willReadFrequently: true });
  sg.drawImage(img, 0, 0);
  const S = sg.getImageData(0, 0, src.width, src.height);
  const px = (x, y) => {      // bilinear sample of the reference
    x = Math.max(0, Math.min(S.width - 1.001, x)); y = Math.max(0, Math.min(S.height - 1.001, y));
    const x0 = x | 0, y0 = y | 0, fx = x - x0, fy = y - y0, i = (y0 * S.width + x0) * 4, j = i + S.width * 4, d = S.data, o = [0, 0, 0];
    for (let c = 0; c < 3; c++) o[c] = (d[i + c] * (1 - fx) + d[i + 4 + c] * fx) * (1 - fy) + (d[j + c] * (1 - fx) + d[j + 4 + c] * fx) * fy;
    return o;
  };
  // homography taking the unit square to a quad (TL, TR, BR, BL)
  const homography = ([[x0, y0], [x1, y1], [x2, y2], [x3, y3]]) => {
    const dx1 = x1 - x2, dx2 = x3 - x2, dx3 = x0 - x1 + x2 - x3, dy1 = y1 - y2, dy2 = y3 - y2, dy3 = y0 - y1 + y2 - y3;
    const den = dx1 * dy2 - dx2 * dy1, g = (dx3 * dy2 - dx2 * dy3) / den, h = (dx1 * dy3 - dx3 * dy1) / den;
    const a = x1 - x0 + g * x1, b = x3 - x0 + h * x3, d = y1 - y0 + g * y1, e = y3 - y0 + h * y3;
    return (u, v) => { const w = g * u + h * v + 1; return [(a * u + b * v + x0) / w, (d * u + e * v + y0) / w]; };
  };
  const rectify = (quad, w, h) => {
    const im = new ImageData(w, h), H = homography(quad);
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
      const [sx, sy] = H((x + 0.5) / w, (y + 0.5) / h), c = px(sx, sy), i = (y * w + x) * 4;
      im.data[i] = c[0]; im.data[i + 1] = c[1]; im.data[i + 2] = c[2]; im.data[i + 3] = 255;
    }
    return im;
  };
  // key the wall out: the wall under a patch is close to a blend of the patch's four corners, and
  // only pixels connected to the border may go, so a pale interior (the cat's face) stays.
  const key = (im, { tol }) => {
    const { width: w, height: h, data: d } = im, at = (x, y) => (y * w + x) * 4;
    const corner = [[1, 1], [w - 2, 1], [w - 2, h - 2], [1, h - 2]].map(([x, y]) => [d[at(x, y)], d[at(x, y) + 1], d[at(x, y) + 2]]);
    // A pixel that is the wall, only darker, is a cast shadow. It is kept as a soft dark veil, so
    // the plant and the cat still weigh on the wall without carrying a patch of its paint.
    const dist = new Float32Array(w * h), veil = new Float32Array(w * h);
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
      const u = x / w, v = y / h, i = at(x, y); let s = 0, lo = 9, hi = 0, sum = 0;
      for (let c = 0; c < 3; c++) {
        const bg = (corner[0][c] * (1 - u) + corner[1][c] * u) * (1 - v) + (corner[3][c] * (1 - u) + corner[2][c] * u) * v;
        const r = d[i + c] / bg; lo = Math.min(lo, r); hi = Math.max(hi, r); sum += r;
        s += (d[i + c] - bg) ** 2;
      }
      dist[y * w + x] = Math.sqrt(s);
      veil[y * w + x] = hi - lo < 0.1 && sum / 3 > 0.6 ? Math.max(0.001, 1 - sum / 3) : 0;
    }
    const seen = new Uint8Array(w * h), stack = [];
    for (let x = 0; x < w; x++) stack.push(x, (h - 1) * w + x);
    for (let y = 0; y < h; y++) stack.push(y * w, y * w + w - 1);
    while (stack.length) {
      const p = stack.pop();
      if (seen[p] || (dist[p] > tol * 1.6 && !veil[p])) continue;
      seen[p] = 1;
      const x = p % w, y = (p / w) | 0;
      if (x > 0) stack.push(p - 1); if (x < w - 1) stack.push(p + 1); if (y > 0) stack.push(p - w); if (y < h - 1) stack.push(p + w);
    }
    for (let p = 0; p < w * h; p++) {
      if (!seen[p]) continue;
      if (veil[p]) { d[p * 4] = 70; d[p * 4 + 1] = 46; d[p * 4 + 2] = 28; d[p * 4 + 3] = Math.round(255 * Math.min(0.5, veil[p] * 1.1)); }
      else d[p * 4 + 3] = Math.round(255 * Math.max(0, Math.min(1, (dist[p] - tol * 0.55) / (tol * 0.9))));
    }
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {     // no hard edge where the patch ends
      const e = Math.min(x, y, w - 1 - x, h - 1 - y);
      if (e < 14 && d[at(x, y) + 3] < 250) d[at(x, y) + 3] *= e / 14;
    }
    return im;
  };
  const canvasOf = (im) => { const c = Object.assign(document.createElement("canvas"), { width: im.width, height: im.height }); c.getContext("2d").putImageData(im, 0, 0); return c; };
  let seed = 7; const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;

  const outs = {};
  for (const job of jobs) {
    let c;
    if (job.svg) {      // a piece drawn as a vector, rasterised once here
      const art = new Image(); art.src = "data:image/svg+xml;utf8," + encodeURIComponent(job.svg); await art.decode();
      c = Object.assign(document.createElement("canvas"), { width: job.w, height: job.h }); c.getContext("2d").drawImage(art, 0, 0, job.w, job.h);
    } else if (job.glass) {
      // The reference draws the monitor a little turned. The patch is rectified by its glass, not by
      // its outline: the glass's four corners go to the rectangle the live page will fill, and the
      // housing around it is carried by the same projection.
      const H = homography(job.glass.quad), [gx, gy, gw, gh] = job.glass.at, im = new ImageData(job.w, job.h);
      for (let y = 0; y < job.h; y++) for (let x = 0; x < job.w; x++) {
        const [sx, sy] = H((x + 0.5 - gx) / gw, (y + 0.5 - gy) / gh), col = px(sx, sy), i = (y * job.w + x) * 4;
        im.data[i] = col[0]; im.data[i + 1] = col[1]; im.data[i + 2] = col[2]; im.data[i + 3] = 255;
      }
      c = canvasOf(im);
      const g = c.getContext("2d"), w = job.w, h = job.h;
      g.globalCompositeOperation = "destination-in"; g.filter = "blur(0.5px)"; g.beginPath(); g.roundRect(4, 3, w - 12, h - 9, 15); g.fill();
      g.filter = "none"; g.globalCompositeOperation = "destination-out"; g.fillRect(gx + 0.5, gy + 0.5, gw - 1, gh - 1); g.globalCompositeOperation = "source-over";
    } else if (job.quad) {
      let im = rectify(job.quad, job.w, job.h);
      if (job.key) im = key(im, job.key);
      c = canvasOf(im);
      const g = c.getContext("2d");
      if (job.hole) g.clearRect(...job.hole);
      // The reference draws no front on the bottom drawer, only its pull. The band holding the drawer above it is laid again below.
      if (job.repeat) { const [y0, y1] = job.repeat; g.drawImage(c, 0, y0, job.w, y1 - y0, 0, y1, job.w, y1 - y0); }
      if (job.leaves) {      // where the ivy hangs in front of the bookshelf there is no wall to key against, so the leaves are kept by their green
        for (const [lx, ly, lw, lh] of job.leaves) {      // also beside the desk's end, which the reference paints across the ivy
          const im2 = g.getImageData(lx, ly, lw, lh), d = im2.data;
          for (let i = 0; i < d.length; i += 4) { const green = d[i + 1] - Math.max(d[i] * 0.94, d[i + 2] * 1.12); d[i + 3] = Math.min(d[i + 3], Math.round(255 * Math.max(0, Math.min(1, (green - 2) / 12)))); }
          g.putImageData(im2, lx, ly);
        }
      }
      if (job.cut) {         // keep only what the drawn shapes cover, with a soft edge
        const m = Object.assign(document.createElement("canvas"), { width: job.w, height: job.h }), mg = m.getContext("2d"), [ox, oy] = job.cut.at, kx = job.w / (job.quad[1][0] - job.quad[0][0]), ky = job.h / (job.quad[3][1] - job.quad[0][1]);
        mg.setTransform(kx, 0, 0, ky, -ox * kx, -oy * ky); mg.lineCap = mg.lineJoin = "round"; mg.fillStyle = mg.strokeStyle = "#000";
        for (const shape of job.cut.shapes || []) { mg.beginPath(); shape.forEach(([x, y], i) => (i ? mg.lineTo(x, y) : mg.moveTo(x, y))); mg.closePath(); mg.fill(); }
        for (const [width, ...pts] of job.cut.lines || []) { mg.lineWidth = width; mg.beginPath(); pts.forEach(([x, y], i) => (i ? mg.lineTo(x, y) : mg.moveTo(x, y))); mg.stroke(); }
        for (const [x, y, r] of job.cut.discs || []) { mg.beginPath(); mg.arc(x, y, r, 0, 7); mg.fill(); }
        g.globalCompositeOperation = "destination-in"; g.filter = "blur(0.7px)"; g.drawImage(m, 0, 0); g.filter = "none"; g.globalCompositeOperation = "source-over";
      }
      if (job.poly) {
        g.globalCompositeOperation = "destination-in"; g.filter = "blur(0.6px)";
        g.beginPath(); job.poly.forEach(([x, y], i) => (i ? g.lineTo(x, y) : g.moveTo(x, y))); g.closePath(); g.fill();
      }
    } else if (job.mirror) {
      const [x, y, w, h] = job.mirror; c = Object.assign(document.createElement("canvas"), { width: job.w, height: job.h });
      const g = c.getContext("2d");
      for (const [fx, fy] of [[1, 1], [-1, 1], [1, -1], [-1, -1]]) {
        g.save(); g.translate(fx < 0 ? job.w : 0, fy < 0 ? job.h : 0); g.scale(fx, fy); g.drawImage(src, x, y, w, h, 0, 0, w, h); g.restore();
      }
    } else if (job.baked) {
      c = Object.assign(document.createElement("canvas"), { width: job.w, height: job.h });
      const g = c.getContext("2d"), W = job.w, H = job.h;
      const wood = (x, y, w, h, tw, th) => { for (let yy = y; yy < y + h; yy += th) for (let xx = x; xx < x + w; xx += tw) { const fx = ((xx - x) / tw) % 2 | 0, fy = ((yy - y) / th) % 2 | 0; g.save(); g.translate(xx + (fx ? tw : 0), yy + (fy ? th : 0)); g.scale(fx ? -1 : 1, fy ? -1 : 1); g.drawImage(src, 1400, 1300, 190, 120, 0, 0, tw, th); g.restore(); } };
      const wash = (color) => { g.fillStyle = color; g.fillRect(0, 0, W, H); };
      const pool = (x, y, rx, ry, a) => { const r = g.createRadialGradient(0, 0, 0, 0, 0, 1); r.addColorStop(0, `rgba(70,44,26,${a})`); r.addColorStop(1, "rgba(70,44,26,0)"); g.save(); g.translate(x, y); g.scale(rx, ry); g.fillStyle = r; g.beginPath(); g.arc(0, 0, 1, 0, 7); g.fill(); g.restore(); };
      const fade = (x0, y0, x1, y1, from, to) => { const l = g.createLinearGradient(x0, y0, x1, y1); l.addColorStop(0, from); l.addColorStop(1, to); g.fillStyle = l; g.fillRect(0, 0, W, H); };
      const upright = job.name.endsWith("-v");
      if (upright) { g.save(); g.translate(W, 0); g.rotate(Math.PI / 2); g.drawImage(src, 1400, 1300, 190, 120, 0, 0, H, W); g.restore(); }
      if (job.name.startsWith("oak-") && !upright) g.drawImage(src, 1400, 1300, 190, 120, 0, 0, W, H);
      if (job.name.startsWith("oak-side")) wash("rgba(70,42,22,.3)");
      if (job.name === "oak-dark") wash("rgba(52,30,16,.6)");
      if (job.name.startsWith("oak-lit")) wash("rgba(255,232,190,.42)");
      if (job.name === "desk-top") {             // half scale: the desk top is 1402 by 452 units
        wood(0, 0, W, H, 280, 150); wash("rgba(255,226,172,.66)");
        fade(0, 0, 0, H * 0.3, "rgba(70,44,26,.26)", "rgba(70,44,26,0)");
        const light = g.createRadialGradient(0, 0, 0, 0, 0, 1); light.addColorStop(0, "rgba(255,244,214,.6)"); light.addColorStop(1, "rgba(255,244,214,0)");
        g.save(); g.translate(W * 0.8, H * 0.6); g.scale(W * 0.3, H * 0.85); g.fillStyle = light; g.beginPath(); g.arc(0, 0, 1, 0, 7); g.fill(); g.restore();
        // what stands on the desk shades it: monitor foot, keyboard, mug, books, lamp, notepad, the small plant
        for (const [x, y, rx, ry, a] of [[319, 75, 80, 24, 0.42], [306, 175, 130, 30, 0.28], [486, 135, 30, 23, 0.36], [571, 55, 65, 40, 0.36], [653, 70, 42, 30, 0.34], [68, 172, 55, 60, 0.26], [131, 26, 26, 18, 0.3]]) pool(x, y, rx, ry, a);
      }
      if (job.name === "floor") {                // quarter scale: the floor is 3581 by 1520 units, boards run front to back
        g.save(); g.translate(W, 0); g.rotate(Math.PI / 2); for (let y = 0; y < W; y += 60) for (let x = 0; x < H; x += 190) g.drawImage(src, 1400, 1300, 190, 120, x, y, 190, 60); g.restore();
        wash("rgba(236,206,160,.36)");
        for (let x = 0; x < W; x += 30) { g.fillStyle = "rgba(74,50,34,.22)"; g.fillRect(x - 0.7, 0, 1.4, H); g.fillStyle = "rgba(74,50,34,.34)"; g.fillRect(x - 0.3, 0, 0.6, H); }
        fade(0, 0, 0, H * 0.34, "rgba(74,44,24,.34)", "rgba(74,44,24,0)");
        const sun = g.createRadialGradient(0, 0, 0, 0, 0, 1); sun.addColorStop(0, "rgba(255,244,220,.8)"); sun.addColorStop(1, "rgba(255,244,220,0)");
        g.save(); g.translate(W * 0.8, H * 0.62); g.scale(W * 0.18, H * 0.4); g.fillStyle = sun; g.beginPath(); g.arc(0, 0, 1, 0, 7); g.fill(); g.restore();
      }
      if (job.name === "doors") {                // half scale: the cabinet front is 550 by 970 units. Drawn as the drawer fronts are.
        wood(0, 0, W, H, 190, 120); fade(0, 0, 0, H * 0.08, "rgba(58,36,22,.22)", "rgba(58,36,22,0)");
        const ink = (a, lw) => { g.strokeStyle = `rgba(66,42,26,${a})`; g.lineWidth = lw; g.lineJoin = "round"; };
        ink(0.7, 1.6); g.strokeRect(1, 1, W - 2, H - 2);
        for (const x of [9, W / 2 + 5]) { ink(0.62, 1.4); g.beginPath(); g.roundRect(x, 12, W / 2 - 14, H - 24, 3); g.stroke(); }
        for (const x of [W / 2 - 24, W / 2 + 12]) { ink(0.7, 1.3); g.fillStyle = "rgba(190,150,104,.9)"; g.beginPath(); g.roundRect(x, H * 0.82, 12, 5.5, 2.6); g.fill(); g.stroke(); }
      }
    } else if (job.shelf) {
      // the bookshelf front. The reference shows it in two pieces, above the desk and through the
      // desk's legs, so the band the desk hides and the strip the leg hides are rebuilt from the
      // shelf's own side panel and its dark interior.
      c = Object.assign(document.createElement("canvas"), { width: job.w, height: job.h });
      const g = c.getContext("2d"), upper = canvasOf(rectify([[375,634],[620,631],[620,948],[375,950]], 333, 415));
      const lower = canvasOf(rectify([[433,1010],[620,1010],[620,1262],[433,1262]], 254, 332));
      g.fillStyle = "#4b3122"; g.fillRect(0, 0, job.w, job.h);
      g.drawImage(upper, 0, 0);
      for (let y = 415; y < job.h; y += 150) {                 // the two side panels, carried to the floor
        g.drawImage(upper, 303, 120, 30, 150, 303, y, 30, 150);
        g.save(); g.translate(30, 0); g.scale(-1, 1); g.drawImage(upper, 303, 120, 30, 150, 0, y, 30, 150); g.restore();
      }
      g.drawImage(lower, 79, 497);
      g.drawImage(upper, 40, 398, 263, 17, 30, 415, 273, 17);  // the shelf board the desk hides
      g.drawImage(upper, 40, 398, 263, 17, 30, 823, 273, 17);  // the base board
    } else if (job.rug) {
      // The rug is the reference's own pile. A clear patch of it, pulled out to the depth it covers
      // on the floor, is laid across an oval and the edge is combed out into tufts of the same paint.
      c = Object.assign(document.createElement("canvas"), { width: job.w, height: job.h });
      const g = c.getContext("2d"), cx = job.w / 2, cy = job.h / 2, rx = cx - 34, ry = cy - 66;
      // The outline, as a share of the slab's radius at each angle. Along the back and the front it
      // rolls in and out by a good deal more than at the ends: the camera sees those two edges at a
      // low angle, pressed to a seventh of their depth, and a gentle wobble there reads as a ruled
      // line. The pile and its tufts stop well short of the picture's edge, which used to cut the
      // longest tufts off straight.
      const sq = (v) => Math.sign(v) * Math.pow(Math.abs(v), 0.66);
      const edge = (a) => 0.86 + 0.035 * Math.sin(a * 7 + 1) + 0.028 * Math.sin(a * 13 + 2) + 0.02 * Math.sin(a * 23) + 0.012 * Math.sin(a * 41) + Math.pow(Math.abs(Math.sin(a)), 1.5) * (0.075 * Math.sin(a * 5 + 0.6) + 0.05 * Math.sin(a * 9 + 2.1) + 0.03 * Math.sin(a * 15 + 4));
      // Three clear stretches of the reference's pile. Each is seen at a low angle there, so on the
      // floor it is pulled out along the depth by the factor the camera will press it back by, and
      // the strands stand up again. They are laid like bricks with only their edges feathered, so
      // every strand stays as crisp as it is painted.
      // only one stretch of the reference's rug is clear of the chair, the desk and their shadows, so
      // the stamps are different windows onto that one stretch
      const SW = 150, SH = 290, stamps = [], patches = [];
      for (let n = 0; n < 6; n++) { const w = 190 + rnd() * 50, h = 96 + rnd() * 16; patches.push([442 + rnd() * (246 - w), 1370 + rnd() * (120 - h), w, h]); }
      for (const [x, y, w, h] of patches) for (const flip of [1, -1]) {
        const st = Object.assign(document.createElement("canvas"), { width: SW, height: SH }), sg = st.getContext("2d");
        sg.save(); if (flip < 0) { sg.translate(SW, 0); sg.scale(-1, 1); } sg.drawImage(src, x, y, w, h, 0, 0, SW, SH); sg.restore();
        sg.globalCompositeOperation = "destination-in";
        const fx = sg.createLinearGradient(0, 0, SW, 0); fx.addColorStop(0, "rgba(0,0,0,0)"); fx.addColorStop(0.16, "#000"); fx.addColorStop(0.84, "#000"); fx.addColorStop(1, "rgba(0,0,0,0)"); sg.fillStyle = fx; sg.fillRect(0, 0, SW, SH);
        const fy = sg.createLinearGradient(0, 0, 0, SH); fy.addColorStop(0, "rgba(0,0,0,0)"); fy.addColorStop(0.14, "#000"); fy.addColorStop(0.86, "#000"); fy.addColorStop(1, "rgba(0,0,0,0)"); sg.fillStyle = fy; sg.fillRect(0, 0, SW, SH);
        stamps.push(st);
      }
      g.fillStyle = "#d9c6a2"; g.fillRect(0, 0, job.w, job.h);
      for (let pass = 0; pass < 2; pass++) for (let row = -1; row * 200 < job.h; row++) for (let col = -1; col * 104 < job.w; col++)
        g.drawImage(stamps[(rnd() * stamps.length) | 0], col * 104 + (row % 2 ? 52 : 0) + (pass ? 52 : 0) + (rnd() - 0.5) * 16, row * 200 + (pass ? 100 : 0) + (rnd() - 0.5) * 24);
      const paint = g.getImageData(0, 0, job.w, job.h);
      g.globalCompositeOperation = "destination-in"; g.filter = "blur(0.7px)"; g.beginPath();
      // a rounded slab rather than an oval, like the reference's
      for (let i = 0; i <= 360; i++) { const a = (i / 360) * Math.PI * 2, wob = edge(a); g.lineTo(cx + sq(Math.cos(a)) * rx * wob, cy + sq(Math.sin(a)) * ry * wob); }
      g.fill(); g.filter = "none"; g.globalCompositeOperation = "source-over"; g.lineCap = "round";
      for (let n = 0; n < 3400; n++) {                    // tufts along the edge, in colours taken from the pile itself
        const a = rnd() * Math.PI * 2, r = edge(a) * (0.9 + rnd() * 0.14), x = cx + sq(Math.cos(a)) * rx * r, y = cy + sq(Math.sin(a)) * ry * r, i = ((y | 0) * job.w + (x | 0)) * 4;
        const dir = Math.atan2(Math.sin(a) * rx * 2.4, Math.cos(a) * ry) + (rnd() - 0.5) * 0.9, len = (8 + rnd() * 15) * (1 + 1.3 * Math.abs(Math.sin(dir)));
        g.strokeStyle = `rgba(${paint.data[i]},${paint.data[i + 1]},${paint.data[i + 2]},${0.55 + rnd() * 0.4})`; g.lineWidth = 1.6 + rnd() * 2.2;
        g.beginPath(); g.moveTo(x, y); g.quadraticCurveTo(x + Math.cos(dir + 0.35) * len * 0.5, y + Math.sin(dir + 0.35) * len * 0.5, x + Math.cos(dir) * len, y + Math.sin(dir) * len); g.stroke();
      }
      // and whatever still reaches the picture's edge thins out before it
      g.globalCompositeOperation = "destination-in"; const fy = g.createLinearGradient(0, 0, 0, job.h); fy.addColorStop(0, "rgba(0,0,0,0)"); fy.addColorStop(0.04, "#000"); fy.addColorStop(0.96, "#000"); fy.addColorStop(1, "rgba(0,0,0,0)"); g.fillStyle = fy; g.fillRect(0, 0, job.w, job.h); g.globalCompositeOperation = "source-over";
    }
    outs[job.name] = c.toDataURL("image/webp", job.q);
  }
  return outs;
}, { b64, jobs });
await browser.close();

let total = 0;
for (const [name, url] of Object.entries(results)) {
  const buf = Buffer.from(url.split(",")[1], "base64");
  writeFileSync(join(out, name + ".webp"), buf);
  total += buf.length;
  console.log(name.padEnd(14), buf.length);
}
console.log("total".padEnd(14), total);
