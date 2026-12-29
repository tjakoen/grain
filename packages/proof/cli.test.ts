import { test, expect } from "bun:test";
import { fileURLToPath } from "node:url";
import { serveProof } from "./serve.ts";

const CLI = fileURLToPath(new URL("./cli.ts", import.meta.url));

// A loop, not test.each: a short row would get bun's done callback as its missing argument.
for (const flags of [["--port", "abc"], ["--port=70000"], ["--port"], ["--prot", "1"], ["--host"]]) {
  test(`serve rejects ${flags.join(" ")}`, async () => {
    const proc = Bun.spawn(["bun", CLI, "serve", ...flags], { stdout: "ignore", stderr: "pipe", timeout: 20_000 });
    expect(await proc.exited).toBe(1);
    expect(await new Response(proc.stderr).text()).toContain("usage: proof");
  }, 30_000);
}

test("the board listens on loopback unless a host is given", async () => {
  const local = serveProof({ plansDir: "./plans", port: 0 });
  const open = serveProof({ plansDir: "./plans", port: 0, host: "0.0.0.0" });
  try {
    expect(local.server.hostname).toBe("127.0.0.1");
    expect(open.server.hostname).toBe("0.0.0.0");
  } finally {
    await local.stop();
    await open.stop();
  }
});
