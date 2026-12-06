---
id: knowledge-retrieval
status: todo
track: grain
depends: []
touches:
  - packages/grain/ai
  - packages/mill/core
  - packages/grain/package.json
  - packages/mill/package.json
owner: ai
---

# Share the portfolio's site-knowledge search

The portfolio's assistant answers questions from the site's own pages with no model: a build-time
corpus of heading-sized chunks, and a small browser-side search over it. Avero's site wants the same
thing for an Ask and Sketch modal, so this is the second consumer, and the pieces should move into
GRAIN and Mill once instead of being copied into a second repository.

This plan specifies the move. It changes no source in the run that opens it.

## What moves

Both files live in the portfolio repository (`tjakoen.github.io`), under `src/ai/`.

- **`retrieval.ts`, 125 lines, to `packages/grain/ai/`.** Dependency-free lexical search: tf·idf over
  the build-time corpus, top-k, and a relevance floor. It runs in the browser and under `bun test`
  with no DOM. Its tests, `retrieval.test.ts` and `retrieval-evals.test.ts`, move with it.
- **`knowledge.ts`, 123 lines, to `packages/mill/core/`.** The build-time corpus builder. It turns each
  content source's markdown into heading-sized chunks of about 1,000 characters and precomputes the
  document-frequency table. It imports Mill's own `slugifyHeading`, and Mill already depends on GRAIN,
  so it cannot live in GRAIN without a cycle. Its test, `knowledge.test.ts`, moves with it.

## What stays in the portfolio

`desk-deterministic.ts` is full of the portfolio's own themes, tours, notes and mail actions, and the
WebLLM loader and the desk reasoner serve its local model. Neither is general. The portfolio keeps
them and imports the moved modules.

## One change to the code as it moves

`retrieval.ts` exports `FACTS_ROUTE = "facts"` and falls back to the hand-authored facts chunks when a
query scores under the floor. That fallback is the portfolio's own design. It becomes an option the
caller passes, `fallbackRoute`, with no default, so a consumer with no facts file gets an empty result
instead of a chunk it never wrote.

## How consumers use it

A site writes a content source list, the builder emits `/knowledge.json` at export, and the page loads
that file and calls `retrieve`. The reasoner that answers is the site's own, composed with GRAIN's
client door, in the same way `desk-door.ts` composes it today. GRAIN needs no new component for this.

## Order

1. Move `retrieval.ts` and its tests into GRAIN's `ai/`, add the `fallbackRoute` option, and cover the
   no-fallback case with a test.
2. Move `knowledge.ts` and its test into Mill's `core/` and export it.
3. Run GRAIN's and Mill's own suites, then GRAIN's lint, and release both packages.
4. Switch the portfolio to import the released modules and delete its two copies, so one version
   exists. Its desk tests and retrieval evals must pass unchanged.
5. Avero then consumes the same releases for its assist modal.

## Boundaries

- Releasing to npm is the owner's call and is never done by a session without approval.
- The portfolio switch is a change in another repository and goes through that repository's own
  review.
- No model code moves. A later classifier reasoner for Avero would be its own plan.

## Tasks

- [ ] move `retrieval.ts`, `retrieval.test.ts` and `retrieval-evals.test.ts` into `packages/grain/ai/`
- [ ] replace `FACTS_ROUTE` with a caller-supplied `fallbackRoute` option and test the case without one
- [ ] move `knowledge.ts` and `knowledge.test.ts` into `packages/mill/core/` and export it
- [ ] run the GRAIN and Mill suites and GRAIN's lint
- [ ] ask the owner to approve releasing GRAIN and Mill
- [ ] switch the portfolio to the released modules and remove its copies
- [ ] record the shared search in GRAIN's docs, with the content-source shape a consumer writes
