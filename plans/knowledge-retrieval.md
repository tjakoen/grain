---
id: knowledge-retrieval
status: doing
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
  with no DOM. Its unit test, `retrieval.test.ts`, moves with it. `retrieval-evals.test.ts` stays in
  the portfolio: it asks real visitor questions of the portfolio's own corpus, so it tests that site's
  content and not the retriever.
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

This also drops the old last resort, which returned the top-k chunks by score when a query landed
below the floor and no facts existed. A site that wants an answer there names a fallback route. The
portfolio passes `fallbackRoute: "facts"`, and its test for the old last resort changes to expect an
empty list.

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
   exists. It passes `fallbackRoute: "facts"`. Its desk tests and retrieval evals must pass, apart from
   the one test of the removed last resort.
5. Update every other consumer of GRAIN to the new release. A consumer that does not use the search
   only bumps its pin. The ones known today are the portfolio, Avero, PANTRY, CRUMB, MILL and PROOF;
   each repository's own lockfile names the others. Avero also starts using the search for its assist
   modal.

## Boundaries

- Releasing to npm is the owner's call and is never done by a session without approval.
- The portfolio switch is a change in another repository and goes through that repository's own
  review.
- No model code moves. A later classifier reasoner for Avero would be its own plan.

## Tasks

- [x] move `retrieval.ts` and `retrieval.test.ts` into `packages/grain/ai/` (the evals file stays in the portfolio)
- [x] replace `FACTS_ROUTE` with a caller-supplied `fallbackRoute` option and test the case without one
- [ ] move `knowledge.ts` and `knowledge.test.ts` into `packages/mill/core/` and export it
- [ ] run the GRAIN and Mill suites and GRAIN's lint
- [ ] ask the owner to approve releasing GRAIN and Mill
- [ ] switch the portfolio to the released modules, pass `fallbackRoute: "facts"`, remove its copies and adjust its one last-resort test
- [ ] update every other GRAIN consumer to the new release: PANTRY, CRUMB, MILL, PROOF and Avero bump their pins, and check each repository's lockfile for any consumer not named here
- [ ] record the shared search in GRAIN's docs, with the content-source shape a consumer writes

## Resume card

- Stopped: retrieval.ts and its unit test are in packages/grain/ai with the fallbackRoute option; GRAIN's ai tests (255), typecheck and lint pass.
- Next: Move the corpus builder knowledge.ts and its test into packages/mill/core, run the Mill suite, then ask the owner to approve releasing GRAIN and Mill.
- Waiting on: Nothing for the next task; the npm release needs the owner's approval later.
- Ended: handoff
- Left: 2026-12-06T03:41:23.258Z by claude on Tjakoens-MacBook-Air.local
