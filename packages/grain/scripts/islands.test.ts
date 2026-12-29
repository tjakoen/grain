// grain/scripts/islands.test.ts: the small browser islands, run in a real page. The scripts are
// served from this folder under a fake origin, so localStorage and ES module imports behave as
// they do in an app.
import { test, expect, beforeAll, afterAll } from "bun:test";
import { chromium, type Browser, type Page } from "playwright";

const ORIGIN = "http://grain.test";
const html = (body: string) => ({ contentType: "text/html", body: `<!doctype html>${body}` });

const PAGES: Record<string, string> = {
  "/theme": `<html data-themes="base dark2"><head><script src="/scripts/theme-boot.js"></script></head>
    <body><button data-cycle-theme>t</button><button data-set-scheme="dark">d</button><b data-theme-name></b>
    <script src="/scripts/theme.js"></script></body></html>`,
  "/notepad": `<div class="notepad" data-mode="rendered"><button class="notepad__toggle">s</button>
    <div class="notepad__body"><div class="notepad__entry" data-md="first note">first note</div></div>
    <textarea class="notepad__source"></textarea><button class="notepad__commit">c</button></div>
    <script type="module" src="/scripts/notepad.js"></script>`,
  "/demo": `<div data-demo="once"><b id="t"></b><i id="r"></i>
    <script type="application/json" class="demo-box__steps">
    [{"type":"#t","value":"typed","speed":1},{"attr":"#r","name":"data-grade","value":"grain"},{"text":"#r","value":"done"}]
    </script></div><script type="module" src="/scripts/demo-box.js"></script>`,
};

let browser: Browser;
let page: Page;
beforeAll(async () => {
  browser = await chromium.launch();
  page = await (await browser.newContext()).newPage();
  await page.route(`${ORIGIN}/**`, async (route) => {
    const path = new URL(route.request().url()).pathname;
    if (PAGES[path]) return route.fulfill(html(PAGES[path]));
    const file = Bun.file(new URL(`.${path.replace(/^\/scripts/, "")}`, import.meta.url));
    if (!(await file.exists())) return route.fulfill({ status: 404 });
    return route.fulfill({ contentType: "text/javascript", body: await file.text() });
  });
}, 60_000); // a cold Chromium start outlasts the 5 s default
afterAll(async () => { await browser?.close(); }, 60_000);

const rootAttr = (name: string) => page.locator("html").getAttribute(name);

test("theme and color scheme survive a reload", async () => {
  await page.goto(`${ORIGIN}/theme`);
  await page.click("[data-cycle-theme]");
  await page.click("[data-set-scheme]");
  await page.reload();
  expect(await rootAttr("data-theme")).toBe("dark2");
  expect(await rootAttr("data-color-scheme")).toBe("dark");
  expect(await page.textContent("[data-theme-name]")).toBe("dark2");
  await page.click("[data-cycle-theme]"); // back to the default, which is stored as nothing
  expect(await page.evaluate(() => localStorage.getItem("grain-theme"))).toBeNull();
}, 30_000);

test("notepad saves the committed source and keeps an uncommitted draft across a reload", async () => {
  const stored = (key: string) => page.evaluate((k) => localStorage.getItem(k), key);
  await page.goto(`${ORIGIN}/notepad`);
  await page.waitForFunction(() => localStorage.getItem("grain.notepad") === "first note");
  await page.click(".notepad__toggle");
  await page.fill(".notepad__source", "half written");
  await page.reload();
  await page.click(".notepad__toggle");
  expect(await page.inputValue(".notepad__source")).toBe("half written");
  await page.click(".notepad__commit");
  expect(await stored("grain.notepad.draft")).toBeNull();
}, 30_000);

test("a demo box runs its steps, typing through type-effect.js", async () => {
  await page.goto(`${ORIGIN}/demo`);
  await page.waitForFunction(() => document.querySelector("#r")?.textContent === "done");
  expect(await page.textContent("#t")).toBe("typed");
  expect(await page.getAttribute("#r", "data-grade")).toBe("grain");
}, 30_000);
