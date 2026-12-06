// grain/ai/knowledge.ts — the BUILD-TIME corpus builder for grain/ai/retrieval.ts. Pure over its
// input (the IO and frontmatter stripping stay with the caller), so it unit-tests without a
// filesystem. Turns each source's markdown into heading-sized, ≤~1000-char chunks and precomputes
// the per-token document-frequency table the browser-side retriever scores against. A site serves
// the result frozen, for example as /knowledge.json, so the browser never touches the repo.
//
// Extracted from the portfolio's desk (portfolio/src/ai/knowledge.ts). It deliberately imports
// nothing from MILL: a source whose page has real heading ids passes MILL's slugifyHeading in as
// `options.slugify`, so the anchor and the rendered id come from one algorithm without GRAIN and
// MILL importing each other.

import { tokenize, type Chunk, type Knowledge } from "./retrieval.ts";

/** A content source to fold into the corpus: where it lives, its title, and its markdown BODY
 *  (frontmatter already stripped by the caller). */
export interface KnowledgeSource {
  route: string;
  title: string;
  markdown: string;
  // does this source have a REAL rendered page whose ## / ### headings carry ids? When true, a
  // section's chunks get `anchor` set to the SAME slug the rendered heading got, from the
  // `slugify` the caller passes in, so the two can never drift (deep-link answers). Hand-authored
  // blocks and any source with no rendered page leave this unset, and its chunks carry no anchor.
  anchored?: boolean;
}

/** Options for {@link buildKnowledge}. */
export interface BuildOptions {
  /** The same heading-to-id function the page renderer used. Required when any source is anchored. */
  slugify?: (heading: string) => string;
  /** Stamped on the corpus as `builtAt`. Defaults to now; tests pass a fixed value. */
  builtAt?: string;
}

const MAX_CHUNK_CHARS = 1000;

/** Reduce markdown to plain prose for retrieval: drop code fences, images, and list/emphasis
 *  syntax; keep link TEXT (not URLs); collapse whitespace. Lexical scoring wants words, not syntax. */
function toPlainText(md: string): string {
  return md
    .replace(/```[\s\S]*?```/g, " ")            // fenced code blocks
    .replace(/`([^`]*)`/g, "$1")                // inline code
    .replace(/!\[[^\]]*\]\([^)]*\)/g, " ")      // images
    .replace(/\[([^\]]*)\]\([^)]*\)/g, "$1")    // links → their text
    .replace(/^[>\-*+]\s+/gm, "")               // blockquote / list markers
    .replace(/[*_#]+/g, "")                     // emphasis + stray heading marks
    .replace(/\s+/g, " ")
    .trim();
}

/** Split a markdown body into sections at `##`/`###` headings. The prose before the first heading
 *  is the lead (heading ""). Returns [{ heading, body }] with markdown still inside body.
 *  Fence-aware: a `## …` line INSIDE a ``` fence is code being quoted, not a section — MILL renders
 *  it as code (no heading, no anchor), so splitting there would emit chunks whose anchor matches no
 *  rendered id (caught by slug-roundtrip.test.ts against the real corpus). */
function splitSections(md: string): Array<{ heading: string; body: string }> {
  const lines = md.split("\n");
  const sections: Array<{ heading: string; body: string[] }> = [{ heading: "", body: [] }];
  let inFence = false;
  for (const line of lines) {
    if (/^\s*```/.test(line)) inFence = !inFence;
    const m = inFence ? null : /^#{2,3}\s+(.*)$/.exec(line);
    if (m) sections.push({ heading: m[1]!.trim(), body: [] });
    else sections[sections.length - 1]!.body.push(line);
  }
  return sections.map((s) => ({ heading: s.heading, body: s.body.join("\n") }));
}

/** Pack a section's plain text into ≤ MAX_CHUNK_CHARS pieces on paragraph boundaries; a single
 *  over-long paragraph is hard-split on sentence ends so no chunk exceeds the bound by much. */
function packChunks(text: string): string[] {
  if (!text) return [];
  const paras = text.split(/\n\s*\n/).map((p) => p.replace(/\s+/g, " ").trim()).filter(Boolean);
  const out: string[] = [];
  let buf = "";
  const flush = () => { if (buf.trim()) out.push(buf.trim()); buf = ""; };
  for (const para of paras) {
    if (para.length > MAX_CHUNK_CHARS) {
      flush();
      // break on sentence ends; a single run-on "sentence" with no punctuation still has to fit, so
      // fall through to word-greedy packing (never emit a piece longer than the bound).
      let piece = "";
      const push = () => { if (piece.trim()) out.push(piece.trim()); piece = ""; };
      for (const sentence of para.split(/(?<=[.!?])\s+/)) {
        if (sentence.length > MAX_CHUNK_CHARS) {
          if (piece) push();
          for (const word of sentence.split(/\s+/)) {
            if (piece.length + word.length + 1 > MAX_CHUNK_CHARS && piece) push();
            piece += (piece ? " " : "") + word;
          }
          continue;
        }
        if (piece.length + sentence.length > MAX_CHUNK_CHARS && piece) push();
        piece += (piece ? " " : "") + sentence;
      }
      push();
      continue;
    }
    if (buf.length + para.length > MAX_CHUNK_CHARS && buf) flush();
    buf += (buf ? " " : "") + para;
  }
  flush();
  return out;
}

/** Build the corpus: every source → sections → packed chunks, with a precomputed df table. */
export function buildKnowledge(sources: KnowledgeSource[], options: BuildOptions = {}): Knowledge {
  const { slugify } = options;
  if (!slugify && sources.some((s) => s.anchored)) {
    throw new Error("buildKnowledge: an anchored source needs options.slugify, the page renderer's heading-to-id function");
  }
  const chunks: Chunk[] = [];
  for (const src of sources) {
    let seq = 0;
    for (const section of splitSections(src.markdown)) {
      const plainHeading = toPlainText(section.heading);
      // anchor only when the source is a real rendered page AND there's a heading to point at —
      // the lead section (plainHeading === "") sits above the page's first heading, so it has
      // nothing to anchor to.
      const anchor = src.anchored && plainHeading ? slugify!(plainHeading) : undefined;
      for (const text of packChunks(toPlainText(section.body))) {
        chunks.push({
          id: `${src.route.replace(/^\//, "")}#${seq++}`,
          route: src.route,
          title: src.title,
          heading: plainHeading,
          text,
          ...(anchor ? { anchor } : {}),
        });
      }
    }
  }
  const df: Record<string, number> = {};
  for (const c of chunks) {
    for (const t of new Set(tokenize(c.text + " " + c.heading + " " + c.title))) df[t] = (df[t] ?? 0) + 1;
  }
  return { builtAt: options.builtAt ?? new Date().toISOString(), chunks, df, n: chunks.length };
}
