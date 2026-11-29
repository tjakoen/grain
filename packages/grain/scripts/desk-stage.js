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
  const out = () => {
    if (!supported()) return Promise.resolve(false);
    if (scene) return scene.out();
    if (pending) return pending;
    const requested = performance.now();
    pending = import(new URL("desk-stage-scene.js", entry)).then(async ({ prepare }) => {
      scene = await prepare(root, media, entry, requested, () => { scene = undefined; });
      return scene ? await scene.out() : false;
    }).catch((error) => {
      console.error("Desk view could not open", error);
      return false;
    }).finally(() => { pending = undefined; });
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
