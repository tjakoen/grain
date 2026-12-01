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
  expect(scene).not.toMatch(/page\.cloneNode|outerHTML|innerHTML|insertBefore\(page|append\([^)]*\bpage\b/);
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

test("Safari keeps the lens and a nested pane's scroll through the stage", () => {
  // WebKit drops a parent's perspective when the night light map blends with the room, so the
  // stage carries no perspective rule and every plane and the page write the lens themselves.
  const staged = css.match(/\.desk-stage:not\(\[data-view="flat"\]\) \{([\s\S]*?)\n\}/);
  expect(staged).not.toBeNull();
  expect(staged![1]).not.toMatch(/perspective:/);
  expect(scene).toMatch(/const perspective = `perspective\(\$\{px\(cam\.P\)\}\)`/);
  expect(scene).toMatch(/`\$\{perspective\} \$\{lens\(u, cam\.rx, cam\.ry\)\}/);
  expect(scene).toMatch(/`\$\{perspective\} \$\{lens\(cam\.u, cam\.rx, cam\.ry\)\}/);

  // WebKit also resets a pane when the page stops being display: contents and becomes the
  // stage's box. The scrolled panes are read before the box is made and put back once it exists,
  // on the way out and on the way back; scrollTo, because WebKit drops a scrollTop written in
  // that relayout frame.
  expect(scene).toMatch(/panes = scrolledPanes\(\)/);
  expect(scene.match(/restorePanes\(panes\)/g) ?? []).toHaveLength(2);
  expect(scene).toMatch(/scrollTop \|\| el\.scrollLeft/);
  expect(scene).toMatch(/scrollTo\(\{ top, left, behavior: "instant" \}\)/);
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
  expect(scene).toMatch(/for \(const n of scene\) if \(!n\.front \|\| \(chair && \(n\.second \? s > 0 : s < 1\)\)\) n\.style\.transform = world \+ n\.at;/);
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
  expect(scene).toMatch(/const painted = art\.map\(\(img\) => img\.decode\(\)\);/);
  expect(scene).toMatch(/await Promise\.all\(\[styleReady, \.\.\.painted\]\)/);
  // a consumer's own picture replaces the painted one in both lists, travels with the rest, and is
  // decoded but never waited for
  expect(js).toMatch(/PAINT\.filter\(\(name\) => !\(own && name === "picture"\)\)/);
  expect(js).toMatch(/hint\("image", new URL\(own, location\.href\), "low"\)/);
  expect(scene).toMatch(/ART\.filter\(\(name\) => !\(config\.picture && name === "picture"\)\)/);
  expect(scene.indexOf("art.push(own)")).toBeGreaterThan(scene.indexOf("const painted ="));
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
  expect(scene).toMatch(/if \(!n\.front \|\| \(chair && \(n\.second \? s > 0 : s < 1\)\)\) n\.style\.transform = world \+ n\.at/);
  // at rest the whole room is written and the chair is solid
  expect(scene).toMatch(/chair = u === 1 \|\|/);
  expect(scene).toMatch(/const o = cam\.u === 1 \? 1 :/);
});

test("the planes are built during the wait and join the document once, as the staged room", () => {
  expect(scene.indexOf("let scene = buildScene(config);")).toBeLessThan(scene.indexOf("await Promise.all([styleReady"));
  expect(scene).toMatch(/setView\(VIEW\.in\);[\s\S]{0,260}root\.append\(\.\.\.scene\);\s*page\.inert = true;/);
  // the scroll hand-over forces a style pass, so it waits for the planes' first pose: one pass, not two
  expect(scene).toMatch(/root\.setAttribute\("data-warm", ""\);\s*aim\(\);[\s\S]{0,400}page\.scrollTop = y;/);
  expect(scene.indexOf("page.scrollTop = y;")).toBeGreaterThan(scene.indexOf('root.setAttribute("data-warm", "");'));
  expect(scene.match(/root\.append\(\.\.\.scene\)/g)).toHaveLength(1);
});


test("the chair is clear until its fade begins: the fade is counted from the start of the move", () => {
  // Before the move the room is painted at rest behind the page with data-warm set, and the chair
  // is drawn over the page. Its fade was counted from a start time of zero, so for those frames it
  // was whole, and it stood on the flat page at its resting pose until the camera's first step.
  expect(scene).toMatch(/const front = \{ from: 0, until: Infinity, t0: Infinity, o: 0 \}/);
  expect(scene).toMatch(/front\.t0 = front\.from = front\.until = Infinity;[^\n]*\n\s*root\.setAttribute\("data-warm", ""\);\s*aim\(\);/);
  // the move sets the start, and only after the view is out
  expect(scene.indexOf("setView(VIEW.out);\n    front.t0 = performance.now();")).toBeGreaterThan(scene.indexOf('root.setAttribute("data-warm", "")'));
  // the same arithmetic the scene does, before a move has begun: nothing to show
  const FADE = { wait: 500, out: 450 }, o = (now: number, t0: number) => Math.min(1, Math.max(0, (now - t0 - FADE.wait) / FADE.out));
  expect(o(123456, Infinity)).toBe(0);
  expect(o(123456, 0)).toBe(1);      // what it was
});

test("the ivy grows out of its pot: the mound is drawn before the pot and the vines after it", () => {
  const tool = readFileSync(join(import.meta.dir, "..", "..", "..", "tools/desk-stage-art.mjs"), "utf8");
  const ivy = tool.slice(tool.indexOf("function ivy()"), tool.indexOf("const jobs = ["));
  const out = ivy.slice(ivy.indexOf("return `<svg"));
  const pot = out.indexOf("M228 96L296 96");
  expect(pot).toBeGreaterThan(out.indexOf("${mound.map("));     // the pot's lip stands in front of the mound
  expect(out.indexOf("${vines}")).toBeGreaterThan(pot);          // and the vines pass over the rim
  expect(ivy).toMatch(/sy = 92/);                                 // every vine starts inside the rim, which spans 88 to 102
  expect(ivy).toMatch(/const sx = 240 \+ r\(\) \* 40/);          // and between its sides, 228 to 296
});

test("the room's small motions begin from rest, and nothing jumps where a move begins or ends", () => {
  // every loop starts and ends at the pose its piece is painted in, so starting one moves nothing
  expect(css).toMatch(/@keyframes desk-cloud \{ 0%, 100% \{ transform: translateX\(0\); \}/);
  expect(css).toMatch(/@keyframes desk-rustle \{ 0%, 100% \{ transform: rotate\(0deg\) translate\(0, 0\); \}/);
  expect(css).toMatch(/@keyframes desk-tail \{\s*0%, 100% \{ transform: rotate\(0deg\); \}/);
  expect(css).not.toMatch(/animation[^;{}]*alternate/);
  // and none is started part way through: a negative delay is a jump on the frame the camera rests
  expect(scene).not.toMatch(/animation-delay:\$\{-/);
  // they run once the camera has come to rest, and hold their pose on the way back in
  expect(scene).toMatch(/root\.setAttribute\("data-idle", ""\);\s*root\.setAttribute\("data-live", ""\);/);
  expect(css).toMatch(/\.desk-stage\[data-live\]:not\(\[data-idle\]\) > i b \{ animation-play-state: paused; \}/);
  expect(css).not.toMatch(/\[data-view="out"\]\[data-idle\]:not\(\[data-still\]\)/);
  expect(scene).toMatch(/"data-idle", "data-live", "data-night"\]/);
  // the camera: the drift and the lean are let in from the resting pose, counted from the end of the move
  expect(scene).toMatch(/look\.t0 = performance\.now\(\);[^\n]*\n\s*root\.setAttribute\("data-idle", ""\)/);
  expect(scene).toMatch(/gain = g \* g \* \(3 - 2 \* g\)/);
  expect(scene).toMatch(/Math\.sin\(t \/ 5\.2\) \* ORBIT\.drift\) \* gain/);
  // and the way in leaves the orbit to ease out with the lens, where it was once set to zero in one frame
  const zoomIn = scene.slice(scene.indexOf("async function zoomIn()"), scene.indexOf("function dispose()"));
  expect(zoomIn).not.toMatch(/cam\.rx = cam\.ry = 0/);
  expect(scene).toMatch(/rotateX\(\$\{rx \* v\}deg\) rotateY\(\$\{\(REST\.yaw \+ ry\) \* v\}deg\)/);
});

test("the desk's small things: a round mouse, a stack that casts a shade, soft shade under the desk", () => {
  // the mouse is a dome on a card turned to the camera, not a box
  expect(scene).toMatch(/plane\("mouse", 56, 20, `\$\{facing\.camera\(/);
  expect(scene).not.toMatch(/"white-top", "border-radius:21px"/);
  expect(css).toMatch(/\[data-m="mouse"\] \{ border-radius: 50% 50% 42% 42% \/ 92% 92% 8% 8%;/);
  // the painted stack stays one flat plane, standing in from the back edge, with its shade drawn before it
  expect(scene.match(/plane\("books",/g)).toHaveLength(1);
  expect(scene.indexOf('soft(3, "stack-shade"')).toBeLessThan(scene.indexOf('plane("books",'));
  expect(scene.indexOf('soft(3, "stack-shade"')).toBeGreaterThan(scene.indexOf("buildMonitor();\n"));
  // the shade under the desk is soft surfaces with thinned ends, on the wall, the floor and the rug
  for (const m of ["desk-wall", "under-desk", "under-desk-rug"]) {
    expect(scene).toMatch(new RegExp(`soft\\(4, "${m}",`));
    expect(css).toMatch(new RegExp(`\\[data-m="${m}"\\] \\{ background: linear-gradient\\(180deg,[^}]*mask-image: linear-gradient\\(90deg, transparent,`));
  }
  expect(scene.indexOf('soft(4, "under-desk-rug"')).toBeGreaterThan(scene.indexOf('soft(2, "rug", 1447, 900, facing.top(-1866, FLOOR - 9'));
});

test("the shelf's books read as books and every title is still the reading list's", () => {
  expect(scene).toMatch(/"data-band": r\(\) < 0\.5 \? "a" : "b"/);
  expect(scene).toMatch(/const seen = row \? 2 \+ row \* 2 : 0/);      // no top on the row above eye level
  expect(scene).toMatch(/transform:rotate\(-9deg\);transform-origin:0 100%/);
  expect(css).toMatch(/\[data-m="book"\]\[data-top\]::before \{/);
  expect(css).toMatch(/\[data-m="book"\]\[data-flat\] \{/);
  // the books that fill a short row carry no title
  const fill = scene.slice(scene.indexOf("const over = inner - bx - 8;"), scene.indexOf("// the right panel's outer face"));
  expect(fill).toMatch(/\{ "data-flat": "" \}/);
  expect(fill).not.toMatch(/desk-stage__title|textContent/);
  expect(scene.match(/\.textContent = title/g)).toHaveLength(1);
});

test("the sleeping cat breathes z's, which begin from nothing once the room is at rest", () => {
  expect(scene).toMatch(/child\(cat, "cat-z", `animation-delay:\$\{\(i \* 1\.5\)\.toFixed\(1\)\}s`\)\.textContent = "z"/);
  expect(css).toMatch(/\[data-m="cat-z"\] \{[^}]*opacity: 0;/);
  expect(css).toMatch(/\.desk-stage\[data-live\]:not\(\[data-still\]\):not\(\[data-night\]\) \[data-m="cat-z"\] \{ animation: desk-zzz 4\.5s ease-out infinite; \}/);
  expect(css).toMatch(/@keyframes desk-zzz \{\s*0% \{ opacity: 0;/);
});

test("a solid's strips are laid on by a matrix and not cut by a clip-path, and the strips nothing shows are not built", () => {
  // A clip-path that is not a rectangle is a mask layer and a surface of its own for every plane
  // that carries one. The strips of the seat and the back were sixty of them.
  const solid = scene.slice(scene.indexOf("function solid("), scene.indexOf("// small seeded random"));
  expect(solid).toContain("warp(");
  expect(solid.slice(solid.indexOf("const strip ="), solid.indexOf("const face ="))).not.toContain("clip-path");
  expect(scene).toMatch(/function warp\([^)]*\)\s*\{[\s\S]*?\(fw \* Z\) \/ size[\s\S]*?matrix3d\(/);
  // found by hiding each plane in turn; they are named by edge, and the chair's builders take them
  expect(scene).toContain("const CHAIR_UNSEEN =");
  expect(scene.match(/unseen: CHAIR_UNSEEN\.(seat|back|bar)/g)?.length).toBe(3);
});

test("the room keeps its 160 ms behind the page before the camera moves", () => {
  // Measured: a hold of 120 ms or less shows no blank plane, yet leaves every frame at rest a tenth
  // to a fifth dearer, because the planes were not all painted at their resting size. 140 and up do not.
  const entry = scene.slice(scene.indexOf("async function zoomOut()"), scene.indexOf("async function zoomIn()"));
  expect(entry).toMatch(/await nextFrame\(\); await new Promise\(\(r\) => setTimeout\(r, 160\)\);/);
});

test("the dachshund is one card in the back layer, and it moves only while the room is at rest", () => {
  // built in the back layer after the room and before the desk: the floor is under it, and the
  // desk's right end, which stands nearer the camera, is drawn over it
  expect(scene).toMatch(/buildRoom\(config\); buildShelf\(config\); buildDog\(\); buildDesk\(\); buildDeskTop\(\); buildNight\(\);\s*const back = planes;/);
  // one soft shadow and one card; the bed, the dog's parts and the rim are children of the card
  const build = scene.slice(scene.indexOf("function buildDog()"), scene.indexOf("// ---- night"));
  expect(build.match(/\b(?:plane|soft)\(/g)).toHaveLength(2);
  expect(build).toMatch(/soft\(4, "dog-shade"/);
  expect(build).toMatch(/"data-part": "dog"/);
  // painted in this order: the body lies behind the rim, the paws and the head hang over it, and
  // the bone lies between the jaw and the skull, which is what puts it in the mouth
  expect(build).toMatch(/\["dog-bed", "dog-tail", "dog-body", "dog-rim", "dog-paws", "dog-bone-down"\]/);
  expect(build).toMatch(/const head = child\(dog, "dog-head", ""\);[\s\S]*child\(head, "dog-jaw", ""\);\s*child\(head, "dog-bone", ""\);[^\n]*\s*child\(head, "dog-skull", ""\);/);
  // every moving part runs only at rest and stops with the watchdog, as the cat's do
  for (const [part, frames] of [["dog-body", "desk-breathe"], ["dog-head", "desk-gnaw"], ["dog-jaw", "desk-chew"], ["dog-tail", "desk-wag"]]) {
    expect(css).toContain(`.desk-stage[data-live]:not([data-still]):not([data-night]) [data-m="${part}"] { animation: ${frames} `);
    // one rule by day; the body alone has a second, for its slower breath asleep at night
    expect(css.match(new RegExp(`\\[data-m="${part}"\\][^{]*\\{[^}]*animation`, "g"))).toHaveLength(part === "dog-body" ? 2 : 1);
  }
  // each of the dog's own loops starts and ends on the drawn pose, so it never jumps coming round
  for (const frames of ["desk-chew", "desk-gnaw", "desk-wag"]) {
    const body = css.slice(css.indexOf(`@keyframes ${frames} {`)).split("\n}")[0];
    expect(body).toMatch(/\b0%,[^{]*\b100% \{ transform: rotate\(0deg\); \}/);
  }
  // reduced motion stops every child of every plane, the jaw inside the head included
  expect(css).toMatch(/\.desk-stage > i b \{ animation: none !important; \}/);
});

test("night is the day room under one light map, and no plane carries a filter", () => {
  // the provisional block dimmed every plane with a filter and only answered an explicit attribute
  expect(css).not.toMatch(/provisional/);
  expect(css).not.toMatch(/[;{]\s*filter\s*:/);
  expect(css).not.toMatch(/:root\[data-color-scheme/);
  // every night rule is keyed to the mark the script puts on the stage, or to the document's backdrop
  for (const line of css.split("\n").filter((l) => /^[^/*\s][^{]*\[data-night\]/.test(l))) expect(line).toMatch(/^\.desk-stage\[data-(?:night|live)\]/);
  expect(scene).toMatch(/const dark = \(\) => \{ const set = html\.getAttribute\("data-color-scheme"\); return set \? set === "dark" : system\.matches; \};/);
  // the map blends only once night has shown, is the first piece of the night section, and that section
  // is the last of the back layer, so the map lies over everything the page does not cover
  expect(css).toMatch(/\[data-m="night"\]\[data-on\] \{ mix-blend-mode: multiply; \}/);
  expect(css.match(/mix-blend-mode/g)).toHaveLength(1);
  expect(scene).toMatch(/buildDeskTop\(\); buildNight\(\);\s*const back = planes;/);
  const night = scene.slice(scene.indexOf("function buildNight()"), scene.indexOf("function buildScene("));
  const order = ['soft(8, "night"', "lights()[1]", 'soft(5, "glow"', '"cat-eyes"', '"dog-z"'].map((piece) => night.indexOf(piece));
  expect(order.every((at, i) => at >= 0 && (i === 0 || at > order[i - 1]))).toBe(true);
  expect(night.match(/\b(?:plane|soft)\(/g)).toHaveLength(5);
  // the pieces only one scheme shows are written by the script, with no transition of their own
  expect(css).not.toMatch(/transition:\s*opacity/);
  // the blend is put on the first time night shows and is never taken off while the room is up:
  // taking it off at the end of a fade to day dropped other planes for a frame
  expect(scene).toMatch(/for \(const n of nightOnly\) \{ n\.style\.opacity = v; if \(v > 0\) n\.setAttribute\("data-on", ""\); \}/);
  expect(scene).not.toMatch(/toggleAttribute\("data-on"/);
  expect(scene).toMatch(/for \(const n of dayOnly\) n\.style\.opacity = 1 - v;/);
});

test("the lamp turns the room in a crossfade the camera loop writes, and in one step anywhere else", () => {
  expect(scene).toMatch(/if \(view\(\) !== VIEW\.out \|\| busy \|\| cam\.u < 1 \|\| reduced\(\)\) \{ shade\(dusk\.to\); settle\(\); if \(posed\) aim\(\); \}/);
  expect(scene).toMatch(/if \(dusk\.v !== dusk\.to\) \{ const k = Math\.min\(1, \(now - dusk\.t0\) \/ TURN\);/);
  // The map cannot lie over the page, so the chair has a night copy that fades over it by opacity.
  // Nothing of the chair is repainted in a turn: repainting it in steps blanked it on every step.
  expect(scene).toMatch(/chairs\.night = chairs\.day\.map\(\(n\) => \{ const copy = n\.cloneNode\(true\);/);
  expect(scene).not.toMatch(/STEPS/);
  expect(scene).toMatch(/n\.style\.opacity = o \* \(n\.second \? s : s < 1 \? 1 : 0\);/);
  expect(css).not.toMatch(/\.desk-stage\[data-night\] > \[data-m="(?:seat-light|back-light|caster|caster-hood)"\]/);
  // the second chair is in the document only for the turn, and the one it replaced leaves in a
  // frame of its own after the fade; with both held, or leaving on the fade's last frame, the
  // browser dropped other planes for a frame
  expect(scene).not.toMatch(/setTimeout\(joinSecond/);
  expect(scene).toMatch(/else if \(second\.joined && now - dusk\.t0 > TURN \+ 300\) \{ settle\(\); aim\(\); \}/);
  // the window has a curtain at each side, under one rod
  expect(scene.match(/plane\("curtain", 178, 1010,/g)).toHaveLength(2);
  expect(scene).toMatch(/watching\.observe\(html, \{ attributes: true, attributeFilter: \["data-color-scheme"\] \}\);/);
  expect(scene).toMatch(/watching\.disconnect\(\);/);
});

test("at night the cat is awake and blinks, and the dog sleeps under pale z's", () => {
  // the cat's open eyes glow on a plane of their own after the map, exactly over its head, and the
  // lid rests clear, so a still cat is awake
  expect(scene).toMatch(/const eyes = plane\("", 280, 190, catAt, "", NIGHT\);\s*for \(const m of \["cat-eyes", "cat-lids"\]\) child\(eyes, m, ""\);/);
  expect(css).toMatch(/\[data-m="cat-lids"\] \{ transform-origin: [^;]+; transform: scaleY\(0\);/);
  expect(css).toMatch(/\.desk-stage\[data-night\] \[data-m="cat-z"\] \{ visibility: hidden; \}/);
  expect(css).toMatch(/@keyframes desk-blink \{ 0%,[^{]*100% \{ transform: scaleY\(0\); \}/);
  // each night loop runs only at rest, at night, and stops with the watchdog
  for (const [part, frames] of [["cat-lids", "desk-blink"], ["dog-body", "desk-breathe"], ["dog-z", "desk-zzz"]]) expect(css).toContain(`.desk-stage[data-live][data-night]:not([data-still]) [data-m="${part}"] { animation: ${frames} `);
  // the dog's z's are children of a plane of their own, drawn after the map, and clear until they run
  expect(scene).toMatch(/child\(breath, "dog-z", `animation-delay:/);
  expect(css).toMatch(/\[data-m="dog-z"\] \{[^}]*opacity: 0;/);
  expect(css).toMatch(/\.desk-stage\[data-still\] \[data-m="dog-z"\]:last-child \{ opacity: 0\.6;/);
  expect(css).toMatch(/\.desk-stage\[data-night\] \[data-m="dog-bone"\] \{ opacity: 0; \}/);
});
