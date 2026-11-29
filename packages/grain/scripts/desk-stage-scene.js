import { mountDesk } from "./desk-stage-webgl.js";

export async function prepare(root, media, entry, requested, onDispose) {
  const VIEW = { flat: "flat", in: "in", out: "out" };
  const MS = { zoom: 1750, flush: 60 };
  // orbit limits, in degrees, around the resting angle. Small on purpose: the view stays frontal.
  const ORBIT = { yaw: 3, pitchUp: -2, pitchDown: 2, yawPerScreen: 16, pitchPerScreen: 12 };
  const CLICK_SLOP = 6;   // px of movement that still counts as a click rather than a drag

  const html = document.documentElement;
  const reduced = () => matchMedia("(prefers-reduced-motion: reduce)").matches;
  const nextFrame = () => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r)));

  const page = root.querySelector(".desk-stage__page");
  if (!page || !media.matches) return;
  const css = document.createElement("link");
  css.rel = "stylesheet";
  css.href = new URL("desk-stage.css", entry);
  const styleReady = new Promise((resolve, reject) => {
    css.onload = resolve;
    css.onerror = reject;
  });
  document.head.append(css);
  const canvas = document.createElement("canvas");
  canvas.className = "desk-stage__rig";
  canvas.setAttribute("aria-hidden", "true");
  let renderer;
  try {
    await styleReady;
    if (!media.matches) {
      css.remove();
      return;
    }
    renderer = mountDesk(canvas);
  } catch (error) {
    css.remove();
    throw error;
  }

  let busy = false;
  let transitionTimer;
  const listeners = new AbortController();
  const motion = matchMedia("(prefers-reduced-motion: reduce)");
  function syncMotion() {
    const still = document.hidden || motion.matches || navigator.connection?.saveData || navigator.deviceMemory < 4;
    root.toggleAttribute("data-still", still);
    redraw();
  }

  const el = (tag, cls, attrs = {}) => {
    const n = document.createElement(tag);
    if (cls) n.className = cls;
    for (const [k, v] of Object.entries(attrs)) n.setAttribute(k, v);
    return n;
  };
  function buildRig() {
    const controls = el("div", "desk-stage__controls");
    const lamp = el("button", "desk-stage__lamp", {
      type: "button", "data-part": "lamp", "aria-label": "Toggle color scheme",
    });
    const shade = el("span", "", { "data-part": "shade" });
    shade.append(el("span", "desk-stage__facet"));
    lamp.append(shade);
    controls.append(lamp);
    for (let i = 0; i < 3; i++) controls.append(el("i", "desk-stage__steam", {"aria-hidden": "true"}));
    return controls;
  }

  const world = el("div", "desk-stage__world");
  root.insertBefore(canvas, page);
  root.insertBefore(world, page);
  world.append(buildRig(), page);
  let unit, frame, lastFrame, lateFrames = 0, deadline = 0;
  function draw(now) {
    frame = undefined;
    const transform = getComputedStyle(world).transform;
    const matrix = new DOMMatrixReadOnly(transform === "none" ? "" : transform);
    const animate = root.dataset.view === "out" && root.hasAttribute("data-idle") && !root.hasAttribute("data-still");
    if (animate && lastFrame !== undefined && now - lastFrame > 29) lateFrames++;
    lastFrame = animate ? now : undefined;
    const moving = animate && !renderer.software && lateFrames < 6;
    renderer.draw(matrix.toFloat32Array(), innerWidth, innerHeight, unit,
      html.getAttribute("data-color-scheme") === "dark" ? .69 : 1, 1900, moving ? now / 1000 : 0);
    if ((now < deadline || moving) && !document.hidden) frame = requestAnimationFrame(draw);
  }
  function redraw(duration = 0) {
    deadline = Math.max(deadline, performance.now() + duration);
    frame ??= requestAnimationFrame(draw);
  }
  function syncGeometry() {
    unit = Math.max(innerWidth, innerHeight * 4 / 3) / 1200;
    root.style.setProperty("--ds-unit", unit);
    root.style.setProperty("--ds-k", Math.min(250 * unit / innerWidth, 156 * unit / innerHeight));
    redraw();
  }
  syncGeometry();
  window.addEventListener("resize", syncGeometry, { signal: listeners.signal });
  const appearance = new MutationObserver(() => redraw());
  appearance.observe(html, { attributeFilter: ["data-color-scheme"] });

  // ---- the three views -----------------------------------------------------------------------
  const setView = (v) => root.setAttribute("data-view", v);
  const view = () => (root ? root.getAttribute("data-view") : VIEW.flat);

  async function zoomOut() {
    if (busy || view() !== VIEW.flat || !media.matches) return false;
    busy = true;
    const y = window.scrollY;
    const slow = (renderer.software || performance.now() - requested > 240) && !reduced();
    root.toggleAttribute("data-fade", slow);
    root.setAttribute("data-snap", "");           // land on the in view without animating
    html.setAttribute("data-desk-stage-lock", "");
    setView(VIEW.in);
    page.inert = true;
    page.scrollTop = y;                           // the window's scroll becomes the page's own
    if (reduced()) await Promise.resolve();
    else await nextFrame();
    if (listeners.signal.aborted) return false;
    root.removeAttribute("data-snap");
    if (reduced()) await Promise.resolve();
    else await nextFrame();
    if (listeners.signal.aborted) return false;
    const reveal = () => {
      if (listeners.signal.aborted) return;
      setView(VIEW.out);
      redraw(slow || reduced() ? 32 : MS.zoom);
      root.dispatchEvent(new CustomEvent("grain:desk-stage", { bubbles: true, detail: { view: VIEW.out } }));
    };
    if (slow && document.startViewTransition) {
      root.setAttribute("data-native-fade", "");
      await document.startViewTransition(reveal).finished.catch(() => {});
      root.removeAttribute("data-native-fade");
    } else {
      reveal();
    }
    if (listeners.signal.aborted) return false;
    transitionTimer = setTimeout(() => {
      busy = false;
      root.removeAttribute("data-fade");
      root.setAttribute("data-idle", "");
      syncMotion();
    }, slow || reduced() ? MS.flush : MS.zoom);
    return true;
  }

  function zoomIn() {
    if (view() !== VIEW.out) return false;
    busy = true;
    root.style.setProperty("--ds-rx", "0deg");
    root.style.setProperty("--ds-ry", "0deg");
    setView(VIEW.in);
    redraw(reduced() ? MS.flush : MS.zoom);
    clearTimeout(transitionTimer);
    root.removeAttribute("data-fade");
    root.removeAttribute("data-idle");
    root.removeAttribute("data-settling");
    transitionTimer = setTimeout(dispose, reduced() ? MS.flush : MS.zoom);
    return true;
  }

  function dispose() {
    const y = page.scrollTop;
    clearTimeout(transitionTimer);
    listeners.abort();
    appearance.disconnect();
    cancelAnimationFrame(frame);
    renderer.dispose();
    canvas.remove();
    root.style.removeProperty("--ds-unit");
    root.style.removeProperty("--ds-k");
    root.insertBefore(page, world);
    world.remove();
    for (const attr of ["data-snap", "data-fade", "data-native-fade", "data-still", "data-idle", "data-dragging", "data-settling"]) {
      root.removeAttribute(attr);
    }
    root.style.removeProperty("--ds-rx");
    root.style.removeProperty("--ds-ry");
    setView(VIEW.flat);
    html.removeAttribute("data-desk-stage-lock");
    page.inert = false;
    window.scrollTo(0, y);
    css.remove();
    onDispose();
    root.dispatchEvent(new CustomEvent("grain:desk-stage", { bubbles: true, detail: { view: VIEW.flat } }));
  }

  // ---- the lamp: the one control inside the scene ---------------------------------------------
  function flipLamp() {
    const t = window.grain && window.grain.theme;
    if (t && t.toggleScheme) { t.toggleScheme(); return; }
    const dark = html.getAttribute("data-color-scheme") === "dark" ||
      (!html.hasAttribute("data-color-scheme") && matchMedia("(prefers-color-scheme: dark)").matches);
    html.setAttribute("data-color-scheme", dark ? "light" : "dark");
  }

  // ---- a limited orbit around the resting angle, springing back on release ---------------------
  let drag = null;
  function onDown(e) {
    if (view() !== VIEW.out || busy || e.button !== 0 || !e.isPrimary) return;
    drag = { x: e.clientX, y: e.clientY, moved: 0, pointerId: e.pointerId };
    root.setAttribute("data-dragging", "");
    root.removeAttribute("data-settling");
    root.setPointerCapture(e.pointerId);
  }
  function onMove(e) {
    if (drag?.pointerId !== e.pointerId) return;
    drag.moved = Math.max(drag.moved, Math.hypot(e.clientX - drag.x, e.clientY - drag.y));
    const dx = (e.clientX - drag.x) / innerWidth, dy = (e.clientY - drag.y) / innerHeight;
    const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v));
    root.style.setProperty("--ds-ry", clamp(dx * ORBIT.yawPerScreen, -ORBIT.yaw, ORBIT.yaw) + "deg");
    root.style.setProperty("--ds-rx", clamp(-dy * ORBIT.pitchPerScreen, ORBIT.pitchUp, ORBIT.pitchDown) + "deg");
    redraw(110);
  }
  function onUp(e) {
    if (drag?.pointerId !== e.pointerId) return;
    const wasClick = drag.moved < CLICK_SLOP && e.type === "pointerup";
    drag = null;
    root.removeAttribute("data-dragging");
    root.setAttribute("data-settling", "");
    root.style.setProperty("--ds-ry", "0deg");
    root.style.setProperty("--ds-rx", "0deg");
    redraw(950);
    if (!wasClick) return;
    // a click: the lamp flips the scheme, the screen zooms back in. The 3D hit test misses the
    // glare layer in some engines, so the screen is matched by its projected rectangle instead.
    const contains = (r) => e.clientX >= r.left && e.clientX <= r.right &&
      e.clientY >= r.top && e.clientY <= r.bottom;
    const lampFaces = root.querySelectorAll('[data-part="lamp"] .desk-stage__facet');
    if (Array.from(lampFaces).some((face) => contains(face.getBoundingClientRect()))) {
      flipLamp();
      return;
    }
    if (contains(page.getBoundingClientRect())) zoomIn();
  }

  const options = { signal: listeners.signal };
  canvas.addEventListener("webglcontextlost", dispose, options);
  root.addEventListener("pointerdown", onDown, options);
  root.addEventListener("pointermove", onMove, options);
  root.addEventListener("pointerup", onUp, options);
  root.addEventListener("pointercancel", onUp, options);
  root.addEventListener("click", (event) => {
    if (event.detail === 0 && event.target.closest('[data-part="lamp"]')) flipLamp();
  }, options);
  document.addEventListener("keydown", (event) => {
    if (event.key === "Escape") zoomIn();
  }, options);
  media.addEventListener("change", () => { if (!media.matches) dispose(); }, options);
  document.addEventListener("visibilitychange", () => { syncMotion(); if (!document.hidden) redraw(); }, options);
  motion.addEventListener("change", syncMotion, options);
  navigator.connection?.addEventListener("change", syncMotion, options);
  syncMotion();
  return { out: zoomOut, in: zoomIn };
}
