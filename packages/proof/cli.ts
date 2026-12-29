#!/usr/bin/env bun
// proof/cli.ts — the command line for the PROOF layer:
//   proof serve [dir] [--port N] [--host H]   boot the standalone board (a viewer of last resort; a BATCH
//                                  host like PANTRY mounts createProofRoutes instead)
//   proof check [dir]              lint the plans folder (CI-able; exits nonzero on an error)
//   proof verify [dir] [--base R]  hold the plans against what actually changed (CI-able)
//   proof init  [dir]             scaffold PROOF into a project (plans/ + contract + hooks)
// `dir` defaults to ./plans (serve/check) or . (init), relative to the caller's cwd. Assets
// resolve relative to this module, so the tool runs from any project via `bunx proof`.
import { isAbsolute, join } from "node:path";
import { serveProof } from "./serve.ts";
import { runCheck, formatReport } from "./check.ts";
import { runVerify, formatVerifyReport } from "./verify.ts";
import { runInit } from "./init.ts";

const abs = (dir: string) => (isAbsolute(dir) ? dir : join(process.cwd(), dir));

interface Args { cmd: string; dir: string | null; port: number; host: string | undefined; force: boolean; base: string | null }

const USAGE = "usage: proof <serve|check|verify|init> [dir] [--port N] [--host H] [--base REF] [--force]";

function fail(message: string): never {
  console.error(`proof: ${message}\n${USAGE}`);
  process.exit(1);
}

// 0 is valid: the OS picks a free port.
function parsePort(raw: string | undefined): number {
  const port = Number(raw);
  if (!raw || !/^\d+$/.test(raw) || port > 65535) fail(`--port needs a whole number from 0 to 65535, got "${raw ?? ""}"`);
  return port;
}

function parseArgs(argv: string[]): Args {
  const [cmd = "serve", ...rest] = argv;
  let dir: string | null = null;
  let port = 4321;
  let host: string | undefined;
  let force = false;
  let base: string | null = null;
  for (let i = 0; i < rest.length; i++) {
    const a = rest[i];
    if (a === "--port" || a === "-p") { port = parsePort(rest[++i]); continue; }
    if (a.startsWith("--port=")) { port = parsePort(a.slice("--port=".length)); continue; }
    if (a === "--host") { host = rest[++i] || fail("--host needs an address"); continue; }
    if (a.startsWith("--host=")) { host = a.slice("--host=".length) || fail("--host needs an address"); continue; }
    if (a === "--base" || a === "-b") { base = rest[++i] ?? null; continue; }
    if (a.startsWith("--base=")) { base = a.slice("--base=".length); continue; }
    if (a === "--force" || a === "-f") { force = true; continue; }
    if (a.startsWith("-")) fail(`unknown flag "${a}"`);
    dir = a;
  }
  return { cmd, dir, port, host, force, base };
}

async function main() {
  const { cmd, dir, port, host, force, base } = parseArgs(Bun.argv.slice(2));

  if (cmd === "serve") {
    const plansDir = abs(dir ?? "plans");
    const { server } = serveProof({ plansDir, port, host });
    console.log(`PROOF board on ${server.url} — reading plans from ${plansDir}`);
    console.log("The files are the source of truth; this board is a window. Ctrl-C to stop.");
    return;
  }

  if (cmd === "check") {
    const plansDir = abs(dir ?? "plans");
    const report = await runCheck(plansDir);
    console.log(formatReport(report));
    process.exit(report.ok ? 0 : 1);   // nonzero on an error → fails CI
  }

  if (cmd === "verify") {
    const plansDir = abs(dir ?? "plans");
    const report = await runVerify(plansDir, base ? { base } : {});
    console.log(formatVerifyReport(report));
    process.exit(report.ok ? 0 : 1);   // nonzero on an error → fails CI, same contract as check
  }

  if (cmd === "init") {
    const targetDir = abs(dir ?? ".");
    const result = await runInit(targetDir, { force });
    for (const f of result.created) console.log(`  created  ${f}`);
    for (const f of result.skipped) console.log(`  skipped  ${f} (exists; --force to overwrite)`);
    console.log(`\n${result.instructions}`);
    return;
  }

  fail(`unknown command "${cmd}"`);
}

void main();
