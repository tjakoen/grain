// grain/ai/retrieval.test.ts — the lexical retriever: tokenizer, scoring, top-k, floor and fallback.
import { test, expect, describe } from "bun:test";
import { tokenize, score, retrieve, type Chunk, type Knowledge } from "./retrieval.ts";

const FACTS = "facts";

function build(chunks: Chunk[]): Knowledge {
  const df: Record<string, number> = {};
  for (const c of chunks) {
    const seen = new Set(tokenize(c.text + " " + c.heading + " " + c.title));
    for (const t of seen) df[t] = (df[t] ?? 0) + 1;
  }
  return { builtAt: "test", chunks, df, n: chunks.length };
}

const chunk = (id: string, route: string, text: string, heading = "", title = "T"): Chunk =>
  ({ id, route, title, heading, text });

describe("tokenize", () => {
  test("lowercases, splits, drops stopwords + short noise", () => {
    expect(tokenize("The BREAD stack is a UI")).toEqual(["bread", "stack", "ui"]);
  });
  test("stems common suffixes so forms collide", () => {
    expect(tokenize("building builds")).toEqual(["build", "build"]);
  });
  test("empty / pure-stopword input yields no tokens", () => {
    expect(tokenize("the is of a")).toEqual([]);
    expect(tokenize("")).toEqual([]);
  });
});

describe("score", () => {
  const k = build([
    chunk("a", "/notes/x", "grain is the AI interaction design system"),
    chunk("b", "/notes/y", "batch is the substrate that runs the server"),
    chunk("c", FACTS, "TJ builds teaching tools"),
  ]);
  test("a matching term scores above zero; a non-matching query scores zero", () => {
    expect(score(tokenize("grain design"), k.chunks[0]!, k.df, k.n)).toBeGreaterThan(0);
    expect(score(tokenize("kangaroo"), k.chunks[0]!, k.df, k.n)).toBe(0);
  });
  test("an empty query scores zero", () => {
    expect(score([], k.chunks[0]!, k.df, k.n)).toBe(0);
  });
  test("a rarer term outweighs a common one (idf)", () => {
    const q = tokenize("substrate server");
    expect(score(q, k.chunks[1]!, k.df, k.n)).toBeGreaterThan(score(q, k.chunks[0]!, k.df, k.n));
  });
});

describe("retrieve", () => {
  const k = build([
    chunk("a", "/notes/x", "grain is the AI interaction design system with spotlight"),
    chunk("b", "/notes/y", "batch is the substrate that runs the server over SSE"),
    chunk("c", "/notes/z", "mill renders markdown content into grain pages"),
    chunk("facts1", FACTS, "TJ is a teacher who builds software"),
    chunk("facts2", FACTS, "BREAD is a five-layer personal stack"),
  ]);

  test("returns the most relevant chunk first, capped at k", () => {
    const hits = retrieve("what is grain", k, 2);
    expect(hits.length).toBe(2);
    expect(hits[0]!.id).toBe("a");
  });

  test("a query with no lexical overlap falls back to the named route's chunks", () => {
    const hits = retrieve("kangaroo helicopter velvet", k, 3, { fallbackRoute: FACTS });
    expect(hits.every((c) => c.route === FACTS)).toBe(true);
    expect(hits.length).toBe(2);
  });

  test("with no fallback route named, a query that does not land returns nothing", () => {
    expect(retrieve("kangaroo helicopter velvet", k, 3)).toEqual([]);
  });

  test("a fallback route with no chunks returns nothing", () => {
    const noFacts = build(k.chunks.filter((c) => c.route !== FACTS));
    expect(retrieve("kangaroo", noFacts, 2, { fallbackRoute: FACTS })).toEqual([]);
  });

  test("a real match ignores the fallback route", () => {
    const hits = retrieve("what is grain", k, 2, { fallbackRoute: FACTS });
    expect(hits[0]!.id).toBe("a");
  });

  test("k of zero or less returns nothing", () => {
    expect(retrieve("grain", k, 0)).toEqual([]);
  });
});
