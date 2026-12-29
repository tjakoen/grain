// grain/scripts/ai-dispatch.test.ts — ai-dispatch.js is a browser-native IIFE (DOM globals,
// EventSource, crypto.randomUUID at load time) that can't be imported into a bun test — see its
// own file header, "the ONE accepted bit of client JS". What CAN be verified without a browser:
// that its two intentional, self-contained COPIES of grain rules (the navigate href guard, the
// settle-time markdown renderer) stay byte-identical to their canonical, unit-tested sources.
//
// DRIFT GUARD, same technique as ai/vocab-reference.test.ts's RENDER_OP_KINDS check: read both
// files as text and compare the regex LITERALS verbatim. CLAUDE.md lesson #5 — a contract that can
// silently drift needs a test that catches it, not just a patched instance.
import { test, expect } from "bun:test";
import { renderMarkdown } from "../ai/markdown.ts";

const read = (rel: string) => Bun.file(new URL(rel, import.meta.url)).text();

test("ai-dispatch.js registers a case for every RenderOpKind contract.ts declares", async () => {
  const [dispatch, contract] = await Promise.all([read("./ai-dispatch.js"), read("../ai/contract.ts")]);
  const m = contract.match(/export type RenderOpKind\s*=\s*([^;]+);/);
  expect(m).not.toBeNull();
  const kinds = [...m![1].matchAll(/"([a-z]+)"/g)].map((x) => x[1]);
  expect(kinds).toContain("navigate");   // sanity: this test would be vacuous if contract.ts regressed
  for (const kind of kinds) expect(dispatch).toContain(`case "${kind}":`);
});

test("the client takes a server-issued session id before falling back to the per-tab UUID", async () => {
  const dispatch = await read("./ai-dispatch.js");
  expect(dispatch).toContain("dataset.deskSession");
  expect(dispatch).toContain("__DESK_SESSION__");
  expect(dispatch.indexOf("dataset.deskSession")).toBeLessThan(dispatch.indexOf("crypto.randomUUID"));
  expect(dispatch).toContain("provided.length <= 128");
});

test("SAFE_NAV_HREF in ai-dispatch.js matches contract.ts's isSafeNavigateHref regex verbatim", async () => {
  const [dispatch, contract] = await Promise.all([read("./ai-dispatch.js"), read("../ai/contract.ts")]);
  const dispatchRe = dispatch.match(/const SAFE_NAV_HREF = (\/.*\/);/)?.[1];
  const contractRe = contract.match(/const SAFE_NAV_HREF = (\/.*\/);/)?.[1];
  expect(dispatchRe).toBeTruthy();
  expect(contractRe).toBeTruthy();
  expect(dispatchRe).toBe(contractRe);
});

test("ai-dispatch.js's markdown regex rules match ai/markdown.ts's verbatim", async () => {
  const [dispatch, markdown] = await Promise.all([read("./ai-dispatch.js"), read("../ai/markdown.ts")]);
  const rules = ["CODE_RE", "LINK_RE", "STRONG_RE", "EM_RE", "LIST_ITEM_RE", "BLOCK_SPLIT_RE"];
  for (const name of rules) {
    const dRe = dispatch.match(new RegExp(`const MD_${name} = (\\/.*\\/[a-z]*);`))?.[1];
    const mRe = markdown.match(new RegExp(`const ${name} = (\\/.*\\/[a-z]*);`))?.[1];
    expect(dRe, `MD_${name} missing or reformatted in ai-dispatch.js`).toBeTruthy();
    expect(mRe, `${name} missing or reformatted in markdown.ts`).toBeTruthy();
    expect(dRe).toBe(mRe);
  }
});

test("the fill value guard in ai-dispatch.js matches contract.ts's isSafeFieldValue verbatim (cap + regex)", async () => {
  const [dispatch, contract] = await Promise.all([read("./ai-dispatch.js"), read("../ai/contract.ts")]);
  const dispatchCap = dispatch.match(/const FIELD_VALUE_CAP = (\d+);/)?.[1];
  const contractCap = contract.match(/const FIELD_VALUE_CAP = (\d+);/)?.[1];
  expect(dispatchCap).toBeTruthy();
  expect(contractCap).toBeTruthy();
  expect(dispatchCap).toBe(contractCap);
  const dispatchRe = dispatch.match(/const FIELD_VALUE_BAD_CHARS = (\/.*\/);/)?.[1];
  const contractRe = contract.match(/const FIELD_VALUE_BAD_CHARS = (\/.*\/);/)?.[1];
  expect(dispatchRe).toBeTruthy();
  expect(contractRe).toBeTruthy();
  expect(dispatchRe).toBe(contractRe);
});

test("fill sets .value + a grain grade and dispatches a bubbling input event; a trusted input settles the grade", async () => {
  // The IIFE can't be imported (file header) — assert the fill case's contract-critical moves as
  // source text, the same bar the other guards here hold: value assignment (not innerHTML), the
  // grain grade, the bubbling input event, and the isTrusted-only settle listener.
  const dispatch = await read("./ai-dispatch.js");
  const fillCase = dispatch.match(/case "fill":([\s\S]*?)return;/)?.[1] ?? "";
  expect(fillCase).toContain('"value" in el');                      // inert on a non-field element
  expect(fillCase).toContain("SAFE_FIELD_VALUE(op.text)");          // last-line-of-defense re-check
  expect(fillCase).toContain("el.value = op.text");                 // state, not markup
  expect(fillCase).toContain('el.setAttribute("data-grade", "grain")');
  expect(fillCase).toContain('new Event("input", { bubbles: true })');
  expect(dispatch).toContain("ev.isTrusted");                       // human touch settles AI ink…
  expect(dispatch).toMatch(/isTrusted\)\s*return/);                 // …synthetic events never do
});

test("the tick state guard in ai-dispatch.js matches contract.ts's isCheckedState verbatim", async () => {
  const [dispatch, contract] = await Promise.all([read("./ai-dispatch.js"), read("../ai/contract.ts")]);
  expect(dispatch).toContain('const CHECKED_STATE = (v) => typeof v === "boolean";');
  expect(contract).toContain('export const isCheckedState = (v: unknown): v is boolean => typeof v === "boolean";');
});

test("tick sets .checked on a checkbox or radio ONLY, grades it grain, and fires input + change", async () => {
  // Source-text assertions, the same bar the fill case is held to above (the IIFE can't be
  // imported — file header). The element guard is the one that matters: EVERY input carries a
  // `checked` property, so `"checked" in el` would let a tick land on a text field, assign a
  // property nothing renders, and report a success nobody can see.
  const dispatch = await read("./ai-dispatch.js");
  const tickCase = dispatch.match(/case "tick":([\s\S]*?)\n        return;/)?.[1] ?? "";
  expect(tickCase).toContain("TICKABLE_TYPES.has(el.type)");        // the type decides, not the property
  expect(tickCase).not.toContain('"checked" in el');                // the guard that would silently lie
  expect(tickCase).toContain("CHECKED_STATE(op.checked)");          // last-line-of-defense re-check
  expect(tickCase).toContain("el.checked = op.checked");            // state, not value, not markup
  expect(tickCase).toContain('el.setAttribute("data-grade", "grain")');
  expect(tickCase).toContain('new Event("input", { bubbles: true })');
  expect(tickCase).toContain('new Event("change", { bubbles: true })');
  expect(dispatch).toContain('const TICKABLE_TYPES = new Set(["checkbox", "radio"]);');
});

test("tick refuses to CLEAR a radio, out loud — no click can reach an all-clear group", async () => {
  const dispatch = await read("./ai-dispatch.js");
  const tickCase = dispatch.match(/case "tick":([\s\S]*?)\n        return;/)?.[1] ?? "";
  expect(tickCase).toMatch(/el\.type === "radio" && op\.checked === false/);
  expect(tickCase).toContain("console.error");                      // refused audibly, like an unsafe navigate
  // and the refusal returns BEFORE the assignment, rather than logging and carrying on
  expect(tickCase.indexOf("console.error")).toBeLessThan(tickCase.indexOf("el.checked = op.checked"));
});

test("a navigate op with an unsafe href is never assigned to location — asserted on the shared regex", async () => {
  const contract = await read("../ai/contract.ts");
  const src = contract.match(/const SAFE_NAV_HREF = (\/.*\/);/)?.[1];
  expect(src).toBeTruthy();
  // eslint-disable-next-line no-eval -- reconstructing the SAME literal ai-dispatch.js guards with
  const re = new Function(`return ${src};`)() as RegExp;
  expect(re.test("/notes")).toBe(true);
  expect(re.test("/")).toBe(true);
  expect(re.test("javascript:alert(1)")).toBe(false);
  expect(re.test("https://evil.example")).toBe(false);
  expect(re.test("//evil.example")).toBe(false);
  expect(re.test("/\\evil.example")).toBe(false);
});

// The block ops' own drift guard. ai-dispatch.js ships to the browser with no imports, so the
// contract's closed span list has to be re-stated there; this is what keeps the copy honest, the
// same way the FIELD_VALUE_CAP and CHECKED_STATE guards above do for their verbs.
test("the dispatcher's BLOCK_SPANS matches contract.ts's, word for word", async () => {
  const dispatch = await Bun.file(new URL("./ai-dispatch.js", import.meta.url)).text();
  const contract = await Bun.file(new URL("../ai/contract.ts", import.meta.url)).text();
  const inDispatch = dispatch.match(/const BLOCK_SPANS = new Set\(\[([^\]]+)\]\)/)?.[1];
  const inContract = contract.match(/export const BLOCK_SPANS = \[([^\]]+)\] as const/)?.[1];
  expect(inDispatch).toBeTruthy();
  expect(inContract).toBeTruthy();
  const words = (s: string) => s.split(",").map((w) => w.trim().replace(/["']/g, "")).filter(Boolean);
  expect(words(inDispatch!)).toEqual(words(inContract!));
});

// A block op that mutated the DOM and told nobody would look exactly like it worked and be undone
// by the next repaint, because the page holds the composition and the dispatcher holds the element.
// The bubbling `change` is the handshake, and it is the whole reason these are ops rather than a
// back channel into the page's own module.
test("both block ops fire a bubbling change so the page can derive its state back", async () => {
  const dispatch = await Bun.file(new URL("./ai-dispatch.js", import.meta.url)).text();
  for (const kind of ["span", "move"]) {
    const body = dispatch.split(`case "${kind}":`)[1]?.split("return;")[0] ?? "";
    expect(body, `${kind} must announce itself`).toContain('new Event("change", { bubbles: true })');
    expect(body, `${kind} must wear AI ink`).toContain('setAttribute("data-grade", "grain")');
  }
});

// Clamped, never wrapped: the first block's "up" is a no-op, matching the arrows a human presses.
test("move refuses to wrap: no sibling means no move", async () => {
  const dispatch = await Bun.file(new URL("./ai-dispatch.js", import.meta.url)).text();
  const body = dispatch.split('case "move":')[1]?.split("return;")[0] ?? "";
  expect(body).toContain("previousElementSibling");
  expect(body).toContain("nextElementSibling");
  expect(body).toContain("if (sib)");
});

// The regex guards above catch a changed literal; this catches a changed rule around them. Both
// renderers run over the same fixtures and must produce the same HTML, href guard included.
test("ai-dispatch.js's renderMarkdown renders like ai/markdown.ts's", async () => {
  const dispatch = await read("./ai-dispatch.js");
  const href = dispatch.match(/const SAFE_NAV_HREF = \/.*\/;/)?.[0];
  const block = dispatch.slice(dispatch.indexOf("// ---- settle-time sanitizing markdown"), dispatch.indexOf("return out.join(\"\");", dispatch.indexOf("function renderMarkdown")));
  const copy = new Function(`${href}\n${block}return out.join("");\n}\nreturn renderMarkdown;`)() as (t: string) => string;
  const fixtures = [
    `a **b** *c* _d_ \`e *f*\``,
    `<img src=x onerror=alert(1)> & "quotes"`,
    "[ok](/a) [no](javascript:alert(1)) [no](//evil.example) [no](https://evil.example) [no](/a\\b)",
    "- one\n- two\n\nnext\nline",
  ];
  for (const text of fixtures) expect(copy(text)).toBe(renderMarkdown(text));
});
