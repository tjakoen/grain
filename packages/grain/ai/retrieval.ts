// grain/ai/retrieval.ts — CLIENT-SAFE, dependency-free lexical retrieval over a build-time
// knowledge corpus. No npm, no DOM: pure functions so it runs identically in the browser (a site's
// reasoner) and in `bun test`. tf·idf top-k with a relevance floor. When a query lands below the
// floor the caller may name a fallback route, and retrieve() answers with that route's
// hand-authored chunks instead of low-signal noise; with no fallback it answers with nothing, so
// a site can say "no close answer" honestly.
//
// Extracted from the portfolio's desk (portfolio/src/ai/retrieval.ts) so a second site can share
// it. The corpus builder that produces the Knowledge shape below lives in MILL (core/knowledge.ts).

/** One retrievable unit of a site: a heading-sized slice of a page or doc, or a hand-authored block. */
export interface Chunk {
  id: string;            // stable id, e.g. "notes/the-browser-grew-up#2"
  route: string;         // where it lives on the site ("/notes/the-browser-grew-up"), or a synthetic
                         // route for hand-authored blocks that have no page (the caller's fallbackRoute)
  title: string;         // the page title
  heading: string;       // the "##" heading this slice sits under ("" for the lead)
  text: string;          // the prose (frontmatter stripped, ≤ ~1000 chars)
  anchor?: string;       // the rendered heading's DOM id on the chunk's page, for deep-link answers;
                         // absent for the lead section (no heading to anchor to) and for sources
                         // with no rendered page at all
}

/** The build-time corpus: chunks + a precomputed document-frequency table (per token). */
export interface Knowledge {
  builtAt: string;
  chunks: Chunk[];
  df: Record<string, number>;   // how many chunks each token appears in
  n: number;                    // chunk count (== chunks.length; carried so idf needs no recompute)
}

/** Options for {@link retrieve}. */
export interface RetrieveOptions {
  /** The route of hand-authored chunks to answer with when nothing scores above the relevance
   *  floor. Omit it and a query that does not land returns an empty list. */
  fallbackRoute?: string;
}

// A small, deliberately crude English stopword set — enough to stop "the"/"is"/"of" from
// dominating tf·idf without pulling in a dependency. Domain words stay. English only.
const STOPWORDS = new Set<string>([
  "a", "an", "and", "are", "as", "at", "be", "been", "but", "by", "can", "do", "does", "for",
  "from", "had", "has", "have", "how", "i", "if", "in", "into", "is", "it", "its", "of", "on",
  "or", "our", "so", "than", "that", "the", "their", "them", "then", "there", "these", "they",
  "this", "to", "up", "was", "we", "were", "what", "when", "where", "which", "who", "why", "will",
  "with", "you", "your",
]);

/** Crude, deterministic stemming: fold a few common English suffixes so "builds"/"building"/
 *  "built"-ish forms collide. Not linguistically correct — just enough to widen recall without
 *  a stemmer dependency. Order matters (longest suffix first). */
function stem(word: string): string {
  for (const suffix of ["ing", "ed", "es", "s"]) {
    if (word.length > suffix.length + 2 && word.endsWith(suffix)) return word.slice(0, -suffix.length);
  }
  return word;
}

/** Lowercase, split on non-alphanumerics, drop stopwords + 1-char noise, stem the rest. */
export function tokenize(text: string): string[] {
  const out: string[] = [];
  for (const raw of text.toLowerCase().split(/[^a-z0-9]+/)) {
    if (raw.length < 2 || STOPWORDS.has(raw)) continue;
    out.push(stem(raw));
  }
  return out;
}

/** Inverse document frequency for a token, smoothed so an unseen token doesn't divide by zero. */
function idf(token: string, df: Record<string, number>, n: number): number {
  return Math.log((n + 1) / ((df[token] ?? 0) + 1)) + 1;
}

/** Term counts for a chunk, computed once per chunk rather than on every query. A corpus chunk is
 *  immutable for the life of the page, so the counts are too, and a WeakMap lets a rebuilt corpus
 *  drop its old entries without a sweep. */
const countCache = new WeakMap<Chunk, Map<string, number>>();
function countsOf(chunk: Chunk): Map<string, number> {
  const cached = countCache.get(chunk);
  if (cached) return cached;
  const counts = new Map<string, number>();
  for (const t of tokenize(chunk.text + " " + chunk.heading + " " + chunk.title))
    counts.set(t, (counts.get(t) ?? 0) + 1);
  countCache.set(chunk, counts);
  return counts;
}

/** Score one chunk against a tokenized query: Σ over query terms of tf(term, chunk) · idf(term).
 *  tf is the raw count in the chunk (short chunks, so no length normalization needed). */
export function score(queryTokens: string[], chunk: Chunk, df: Record<string, number>, n: number): number {
  if (queryTokens.length === 0) return 0;
  const counts = countsOf(chunk);
  let total = 0;
  for (const q of new Set(queryTokens)) {
    const tf = counts.get(q) ?? 0;
    if (tf > 0) total += tf * idf(q, df, n);
  }
  return total;
}

// The relevance floor: a single query term matching once in an average-idf chunk clears ~1.7, so a
// floor of 1 keeps genuine single-word hits and rejects pure-stopword / no-overlap queries.
const FLOOR = 1;

/** Top-k chunks for a query, best first. Below the relevance floor (no meaningful lexical overlap)
 *  the result is the first k chunks of `options.fallbackRoute`, or an empty list when none is named
 *  or the route has no chunks. k defaults to 3. */
export function retrieve(query: string, knowledge: Knowledge, k = 3, options: RetrieveOptions = {}): Chunk[] {
  if (k <= 0) return [];
  const q = tokenize(query);
  const { chunks, df, n } = knowledge;
  // Keep only the best k while scanning, rather than sorting the whole corpus for three entries.
  type Scored = { c: Chunk; s: number };
  const above: Scored[] = [];
  for (const c of chunks) {
    const s = score(q, c, df, n);
    if (s < FLOOR) continue;
    if (above.length === k && s <= above[k - 1]!.s) continue;
    let at = above.findIndex((x) => s > x.s);
    if (at < 0) at = above.length;
    above.splice(at, 0, { c, s });
    if (above.length > k) above.length = k;
  }
  if (above.length > 0) return above.map((x) => x.c);
  const { fallbackRoute } = options;
  if (fallbackRoute === undefined) return [];
  return chunks.filter((c) => c.route === fallbackRoute).slice(0, k);
}
