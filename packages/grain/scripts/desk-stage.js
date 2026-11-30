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
  const out = () => {
    if (!supported()) return Promise.resolve(false);
    if (scene) return scene.out();
    if (pending) return pending;
    busy(true);
    pending = import(new URL("desk-stage-scene.js", entry)).then(async ({ prepare }) => {
      scene = await prepare(root, media, entry, performance.now(), () => { scene = undefined; });
      return scene ? await scene.out() : false;
    }).catch((error) => {
      console.error("Desk view could not open", error);
      return false;
    }).finally(() => { pending = undefined; busy(false); });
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
