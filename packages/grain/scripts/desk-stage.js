// Only the support flag and entry control run on the flat page.
(() => {
  if (window.grain && window.grain.deskStage) return;
  const html = document.documentElement;
  const phone = parseFloat(getComputedStyle(html).getPropertyValue("--bp-phone")) || 640;
  const media = matchMedia(`(min-width: ${phone + 1}px)`);
  // Off where it cannot work or would not be worth it: no 3D transforms or path clipping, or a
  // device that reports two cores or two gigabytes or less. A browser that reports neither is let in.
  const able = CSS.supports("transform-style", "preserve-3d") && CSS.supports("clip-path", 'path("M0 0H1V1Z")') &&
    !(navigator.deviceMemory <= 2) && !(navigator.hardwareConcurrency <= 2);
  const supported = () => able && media.matches;
  const sync = () => html.setAttribute("data-desk-stage-support", supported() ? "on" : "off");
  const root = document.querySelector(".desk-stage[data-desk-stage]");
  if (!root) return;
  sync();
  media.addEventListener("change", sync);

  const entry = new URL(document.currentScript.src);
  let scene;
  let pending;
  // The click is answered in the same frame. The scene, its stylesheet and its paint are fetched
  // only now, which on a first load can take a second or more, so the toggles and the document are
  // marked busy for that wait and a consumer can show a pressed control. The mark goes when the
  // camera starts to move, or when the entry fails.
  const busy = (on) => {
    html.toggleAttribute("data-desk-stage-loading", on);
    for (const b of document.querySelectorAll("[data-desk-stage-toggle]")) { if (on) b.setAttribute("aria-busy", "true"); else b.removeAttribute("aria-busy"); }
  };
  root.addEventListener("grain:desk-stage", () => busy(false));
  // What the scene will ask for, asked for here, on the click and not before it. The scene script
  // names its own stylesheet and paint, but only once it has arrived, which put a second round trip
  // behind the first. Preloaded beside the import, all of it travels at once, and the scene's own
  // requests are answered from these. The list is the scene's ART; a guard keeps the two the same.
  const PAINT = ["oak", "oak-v", "oak-side", "oak-side-v", "oak-dark", "oak-lit", "oak-lit-v", "desk-top", "floor", "doors", "monitor", "neck",
    "rug", "slab-front", "slab-side", "drawer-front", "drawer-side", "picture", "plant", "books", "fabric"];
  const fetchAhead = () => {
    const hint = (as, href, priority) => { const link = document.createElement("link"); link.rel = "preload"; link.as = as; link.href = new URL(href, entry); if (priority) link.fetchPriority = priority; document.head.append(link); return link; };
    // A consumer's own picture for the wall travels with the rest, and the painted one it replaces is
    // not asked for. Left to the plane that shows it, it was only requested once the room had been
    // built, and on a slow connection it arrived after the camera had already uncovered the wall.
    // It is marked low, so a server that orders its replies sends it behind the paint the room waits for.
    const own = root.getAttribute("data-desk-stage-picture");
    return [hint("style", "desk-stage.css"), ...PAINT.filter((name) => !(own && name === "picture")).map((name) => hint("image", `../assets/desk-stage/day/${name}.webp`)),
      ...(own ? [hint("image", new URL(own, location.href), "low")] : [])];
  };
  const out = () => {
    if (!supported()) return Promise.resolve(false);
    if (scene) return scene.out();
    if (pending) return pending;
    busy(true);
    const hints = fetchAhead();
    pending = import(new URL("desk-stage-scene.js", entry)).then(async ({ prepare }) => {
      scene = await prepare(root, media, entry, performance.now(), () => { scene = undefined; });
      return scene ? await scene.out() : false;
    }).catch((error) => {
      console.error("Desk view could not open", error);
      return false;
    }).finally(() => { pending = undefined; busy(false); for (const link of hints) link.remove(); });
    return pending;
  };
  const view = () => root.dataset.view || "flat";
  const enter = () => scene?.in() ?? false;
  const toggle = () => view() === "flat" ? out() : enter();
  document.addEventListener("click", (event) => {
    if (event.target instanceof Element && event.target.closest("[data-desk-stage-toggle]")) {
      event.preventDefault();
      void toggle();
    }
  });
  window.grain ??= {};
  window.grain.deskStage = { out, in: enter, toggle, view, supported };
})();
