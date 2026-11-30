// grain/scripts/desk-stage.test.ts — DRIFT GUARD for the desk stage island.
//
// Scope, stated honestly, as in drawer.test.ts: this package has no DOM in test, so these are
// grep-style contract guards. They catch a load-bearing rule being DELETED, which is the realistic
// regression. The behavior itself (the in view matches flat, state survives the round trip, the lamp
// flips the scheme, phones refuse) was driven in a real browser against a harness page; see the
// run report. A grep cannot prove an image looks right, and this does not claim to.
import { test, expect } from "bun:test";
import { readFileSync } from "node:fs";
import { join } from "node:path";

const js = readFileSync(join(import.meta.dir, "desk-stage.js"), "utf8");
const scene = readFileSync(join(import.meta.dir, "desk-stage-scene.js"), "utf8");
const css = readFileSync(join(import.meta.dir, "desk-stage.css"), "utf8");
const vars = readFileSync(join(import.meta.dir, "..", "styles/variables.css"), "utf8");

test("idempotent, like every grain island", () => {
  expect(js).toMatch(/if \(window\.grain && window\.grain\.deskStage\) return/);
});

test("the page is one live node: never cloned, and never moved in the tree either", () => {
  // The rig is appended beside the page. The page keeps its parent on entry and on exit, so an
  // iframe, a running animation and every inner scroll position survive.
  expect(scene).toMatch(/root\.append\(\.\.\.scene\)/);
  expect(scene).not.toMatch(/cloneNode|outerHTML|innerHTML|insertBefore\(page|append\([^)]*\bpage\b/);
});

test("the resting view costs the page nothing: every scene rule is scoped away from flat, and the rig is gone", () => {
  // The scene stylesheet is only present while staged. Its layout rules must still never match
  // the flat page, because the sheet outlives the last frame of the zoom by a moment.
  expect(css).toMatch(/\.desk-stage:not\(\[data-view="flat"\]\) \.desk-stage__page/);
  expect(css).not.toMatch(/^\.desk-stage__page\s*\{/m);
  expect(scene).toMatch(/for \(const n of scene\) n\.remove\(\)/);
});

test("the in view maps the screen plane onto the viewport (the seamless-swap identity)", () => {
  // the camera is pushed until the screen is magnified to one page pixel per pixel, then centred
  expect(scene).toMatch(/in: \[\(vw \/ 2 - ox\) \* s \* k, \(vh \/ 2 - oy\) \* s \* k, P \* \(1 - s \* k\)\]/);
  // cam.u is 0 on the screen: no turn, and the in translation alone
  expect(scene).toMatch(/rotateX\(\$\{rx \* v\}deg\) rotateY\(\$\{\(REST\.yaw \+ ry\) \* v\}deg\)/);
});

test("the page is inert while staged and its scroll position is carried both ways", () => {
  expect(scene).toMatch(/page\.inert = true/);
  expect(scene).toMatch(/page\.inert = false/);
  expect(scene).toMatch(/page\.scrollTop = y/);
  expect(scene).toMatch(/window\.scrollTo\(0, y\)/);
  expect(css).toMatch(/overflow-anchor: none/);   // else the browser nudges scrollTop and the round trip drifts
});

test("phones refuse: gated on the --bp-phone token, toggles hidden, a staged page is returned to flat", () => {
  expect(js).toMatch(/--bp-phone/);
  expect(js).toMatch(/data-desk-stage-support", supported\(\) \? "on" : "off"/);
  expect(css).toMatch(/html:not\(\[data-desk-stage-support="on"\]\) \[data-desk-stage-toggle\] \{ display: none; \}/);   // no dead button if the script never ran
});

test("the support flag on <html> does not collide with the stage's own opt-in attribute", () => {
  // init() finds the stage with [data-desk-stage]; an attribute of the same name on <html> would
  // be matched first and the stage would silently never build (found on the real portfolio).
  expect(js).toMatch(/document\.querySelector\("\.desk-stage\[data-desk-stage\]"\)/);
  expect(js).not.toMatch(/setAttribute\("data-desk-stage", /);
});

test("reduced motion keeps the feature and drops the animation", () => {
  const block = css.match(/@media \(prefers-reduced-motion: reduce\)\s*\{([\s\S]*?)\n\}/);
  expect(block).not.toBeNull();
  expect(block![1]).toMatch(/transition: none !important/);
  expect(block![1]).toMatch(/animation: none/);
});

test("the camera leans toward the pointer and drifts on its own, within a shallow limit", () => {
  expect(scene).toMatch(/const ORBIT = \{ yaw: 6\.5, pitch: 2\.6, drift: 1\.3 \}/);
  expect(scene).toMatch(/function wander\(now\)/);
  // quiet for reduced motion, a hidden tab, Save-Data and a struggling machine
  expect(scene).toMatch(/const quiet = root\.hasAttribute\("data-still"\)/);
  // a scroll goes back to the page
  expect(scene).toMatch(/root\.addEventListener\("wheel", onWheel, \{ signal: listeners\.signal, passive: false \}\)/);
});

test("the lamp is the only in-scene control and reuses grain's theme door when present", () => {
  expect(scene).toMatch(/t\.toggleScheme\(\)/);
});

test("the camera is written onto each plane, and the draw order is fixed", () => {
  // A custom property on the stage is inherited, so changing one repaints every plane and the whole
  // page. The camera is a transform on each plane instead, which moves a layer without repainting it.
  expect(scene).toMatch(/for \(const n of scene\) if \(chair \|\| !n\.front\) n\.style\.transform = world \+ n\.at;/);
  expect(scene).not.toMatch(/setProperty\("--ds-r[xy]"/);
  expect(css).not.toMatch(/--ds-cam|preserve-3d;/);
  // order is the append order, with the chair and the bezel's lip over the page
  expect(css).toMatch(/\.desk-stage > i\[data-layer="front"\] \{ z-index: 3; \}/);
  expect((vars.match(/--stage-cast:/g) ?? []).length).toBeGreaterThanOrEqual(3);
});

test("no plane mixes an image with CSS paint, and none reaches a texture through a custom property", () => {
  // Either of those makes Chrome repaint the plane as the camera turns, and the plane blanks while
  // the repaint waits. This is the guard for the flashing.
  expect(css).not.toMatch(/var\(--ds-art/);
  for (const rule of css.match(/\[data-m="[a-z-]+"\][^{]*\{[^}]*assets\/desk-stage[^}]*\}/g) ?? []) {
    expect(rule).not.toMatch(/gradient|box-shadow|border:|, var\(/);
  }
  expect(scene).toMatch(/if \(ink !== undefined\) plane\(/);     // an outline is its own plane
  // the page turns with the monitor, pinned at rest so the turn does not repaint it
  expect(scene).toMatch(/lens\(cam\.u, cam\.rx, cam\.ry\)\} scale\(\$\{cam\.k\}\) translate\(-50%,-50%\)/);
  expect(css).toMatch(/\.desk-stage\[data-idle\] \.desk-stage__page \{ will-change: transform; \}/);
  // the zoom is written a frame at a time too, and layers are pinned only at rest
  expect(css).not.toMatch(/transition:[^;]*transform/);
  expect(css).toMatch(/\.desk-stage\[data-idle\] > i \{ will-change: transform; \}/);
});

test("the monitor keeps one shape and the page reflows into it", () => {
  expect(scene).toMatch(/const k = Math\.min\(SCREEN\.w \/ vw, SCREEN\.h \/ vh\)/);
  // resized for real in the same frame as the camera, as fast as the camera uncovers it, so there
  // is no second step at either end of the move and never a gap beside the page
  expect(scene).toMatch(/const grow = \(full, view\) =>/);
  expect(css).not.toMatch(/transition:[^;]*\b(width|height)\b/);
  // on the screen the page is put back with a plain shift, so no glyph is resampled
  expect(scene).toMatch(/cam\.u === 0 \? `translate\(\$\{-cam\.ox\}px,\$\{-cam\.oy\}px\)`/);
});

test("the room is CSS 3D with real faces, and no renderer", () => {
  expect(scene).not.toMatch(/getContext|canvas|WebGL/i);
  expect(scene).toMatch(/function rim\(/);            // the monitor has a shaded rim
  expect(scene).toMatch(/function solid\(/);          // the chair's cushions are lofted solids with turned edges
  expect(scene).toMatch(/function pipe\(/);           // and its arms are bent tubes, not painted cut-outs
  expect(scene).not.toMatch(/"chair-(back|seat|arm|base)"/);
  // the shelf's outer side is drawn after its books, or the back panel is painted across it
  expect(scene.indexOf('"oak-lit-v", depth, h, facing.right')).toBeGreaterThan(scene.indexOf('child(shelf, "book"'));
  expect(scene).toMatch(/child\(shelf, "book"/);       // the bookshelf holds real books, a shelf of them to a layer
  expect(scene).toMatch(/function cone\(/);           // the lamp's shade has real depth
  expect(scene).toMatch(/function tube\(/);           // round things are smooth cards, never facets
  expect(scene).toMatch(/"drawer-side"/);             // the drawer case has a side the camera can find
  expect(scene).toMatch(/if \(\(n\.front = n\.getAttribute\("data-layer"\) === "front"\)\) n\.style\.opacity = 0;/);
});

test("weak or old browsers never see the button", () => {
  expect(js).toMatch(/CSS\.supports\("transform-style", "preserve-3d"\)/);
  expect(js).toMatch(/navigator\.deviceMemory <= 2/);
  expect(js).toMatch(/navigator\.hardwareConcurrency <= 2/);
});

test("the bootstrap only imports the scene on entry and never constructs the rig", () => {
  expect(js).toMatch(/const out = \(\) => \{[\s\S]*?import\(/);
  expect(js).not.toMatch(/buildRig|pointermove/);
  // the stylesheet and the paint are named in one place, the hints, and those are made only inside
  // out(), after the click is marked busy: nothing of the scene is asked for before the click
  expect(js.match(/fetchAhead\(\)/g)).toHaveLength(1);
  expect(js).toMatch(/busy\(true\);\s*const hints = fetchAhead\(\);\s*pending = import\(/);
  expect(js.match(/desk-stage\.css|assets\/desk-stage/g)).toHaveLength(2);
  expect(js).toMatch(/for \(const link of hints\) link\.remove\(\)/);
  // the hints name exactly the paint the scene decodes
  const list = (src: string, name: string) => JSON.parse(src.match(new RegExp(`const ${name} = (\\[[^\\]]*\\])`))![1]);
  expect(list(js, "PAINT")).toEqual(list(scene, "ART"));
  expect(scene).toMatch(/await Promise\.all\(\[styleReady, \.\.\.art\.map\(\(img\) => img\.decode\(\)\)\]\)/);
  expect(scene).toMatch(/listeners\.abort\(\)/);
  expect(scene).toMatch(/css\.remove\(\)/);
  expect(scene).toMatch(/art = null/);
});

test("the md documents what the stage cannot do", () => {
  const md = readFileSync(join(import.meta.dir, "..", "components/organisms/desk-stage/desk-stage.md"), "utf8");
  expect(md).toMatch(/## Limits/);
  expect(md).toMatch(/## Where it is off/);
  expect(md).toMatch(/Not in the vocabulary yet/);
});

test("a first click is answered at once and a late entry still moves the camera", () => {
  // busy is set before the import, in the same task as the click, and cleared on the first out event
  expect(js).toMatch(/busy\(true\);[\s\S]{0,60}pending = import\(/);
  expect(js).toMatch(/setAttribute\("aria-busy", "true"\)/);
  expect(js).toMatch(/addEventListener\("grain:desk-stage", \(\) => busy\(false\)\)/);
  expect(js).toMatch(/finally\(\(\) => \{ pending = undefined; busy\(false\);/);
  // no readiness deadline and no crossfade: the only way to the room is the camera move
  expect(scene).not.toMatch(/budget|data-fade|startViewTransition/);
  expect(css).not.toMatch(/data-fade|desk-reveal/);
  expect(scene).toMatch(/await move\(1, still \? 0 : MS\.zoom\)/);
});

test("the chair's planes are held at rest while the chair is clear, and its fade is written with the camera", () => {
  // The fade is the camera loop's, not a CSS transition: 215 transitions running beside a
  // transform written every frame were the late frames of the entry.
  expect(css).not.toMatch(/data-part="chair"\][^{]*\{[^}]*transition/);
  expect(scene).toMatch(/FADE = \{ wait: 500, out: 450, in: 280 \}/);
  expect(scene).toMatch(/CLEAR = \{ out: 440, in: 320 \}/);
  expect(scene).toMatch(/if \(n\.front\) n\.style\.opacity = o/);
  expect(scene).toMatch(/if \(chair \|\| !n\.front\) n\.style\.transform = world \+ n\.at/);
  // at rest the whole room is written and the chair is solid
  expect(scene).toMatch(/chair = u === 1 \|\|/);
  expect(scene).toMatch(/const o = cam\.u === 1 \? 1 :/);
});

test("the planes are built during the wait and join the document once, as the staged room", () => {
  expect(scene.indexOf("let scene = buildScene(config);")).toBeLessThan(scene.indexOf("await Promise.all([styleReady"));
  expect(scene).toMatch(/setView\(VIEW\.in\);[\s\S]{0,260}root\.append\(\.\.\.scene\);\s*page\.inert = true;\s*page\.scrollTop = y;/);
  expect(scene.match(/root\.append\(\.\.\.scene\)/g)).toHaveLength(1);
});


test("the dachshund is one card in the back layer, and it moves only while the room is at rest", () => {
  // built in the back layer after the room and before the desk: the floor is under it, and the
  // desk's right end, which stands nearer the camera, is drawn over it
  expect(scene).toMatch(/buildRoom\(config\); buildShelf\(config\); buildDog\(\); buildDesk\(\); buildDeskTop\(\);\s*const back = planes;/);
  // one soft shadow and one card; the bed, the dog's parts and the rim are children of the card
  const build = scene.slice(scene.indexOf("function buildDog()"), scene.indexOf("function buildScene("));
  expect(build.match(/\b(?:plane|soft)\(/g)).toHaveLength(2);
  expect(build).toMatch(/soft\(4, "dog-shade"/);
  expect(build).toMatch(/"data-part": "dog"/);
  // painted in this order: the body lies behind the rim, the paws and the head hang over it, and
  // the bone lies between the jaw and the skull, which is what puts it in the mouth
  expect(build).toMatch(/\["dog-bed", "dog-tail", "dog-body", "dog-rim", "dog-paws"\]/);
  expect(build).toMatch(/const head = child\(dog, "dog-head", ""\);[\s\S]*child\(head, "dog-jaw", ""\);\s*child\(head, "dog-bone", ""\);[^\n]*\s*child\(head, "dog-skull", ""\);/);
  // every moving part runs only at rest and stops with the watchdog, as the cat's do
  for (const [part, frames] of [["dog-body", "desk-breathe"], ["dog-head", "desk-gnaw"], ["dog-jaw", "desk-chew"], ["dog-tail", "desk-wag"]]) {
    expect(css).toContain(`.desk-stage[data-view="out"][data-idle]:not([data-still]) [data-m="${part}"] { animation: ${frames} `);
    expect(css.match(new RegExp(`\\[data-m="${part}"\\][^{]*\\{[^}]*animation`, "g"))).toHaveLength(1);
  }
  // each of the dog's own loops starts and ends on the drawn pose, so it never jumps coming round
  for (const frames of ["desk-chew", "desk-gnaw", "desk-wag"]) {
    const body = css.slice(css.indexOf(`@keyframes ${frames} {`)).split("\n}")[0];
    expect(body).toMatch(/\b0%,[^{]*\b100% \{ transform: rotate\(0deg\); \}/);
  }
  // reduced motion stops every child of every plane, the jaw inside the head included
  expect(css).toMatch(/\.desk-stage > i b \{ animation: none !important; \}/);
});
