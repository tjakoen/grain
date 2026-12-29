// The family is one workspace. A sibling that resolves from the registry means this package is
// built and tested against an old copy, which is how proof and crumb ran on mill 0.2.2 while the
// workspace was on 0.4.4.
import { test, expect } from "bun:test";

test("no sibling package resolves from the registry inside the workspace", async () => {
  const lock = await Bun.file(new URL("../../bun.lock", import.meta.url)).text();
  expect(lock.match(/"@tjakoen\/(?:grain|mill|proof|crumb)@\d[^"]*"/g)).toBeNull();
});
