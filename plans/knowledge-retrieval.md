---
id: knowledge-retrieval
status: todo
track: grain
depends: []
touches:
  - packages/grain/ai
  - packages/grain/package.json
owner: ai
---

# Share the portfolio's site-knowledge search

The portfolio's assistant answers questions from the site's own pages with no model: a build-time
corpus of heading-sized chunks, and a small browser-side search over it. Avero's site wants the same
thing for an Ask and Sketch modal, so this is the second consumer, and the pieces should move into
GRAIN once instead of being copied into a second repository.

The plan opened as a specification. Its first runs have since moved both modules.

## What moves

Both files live in the portfolio repository (`tjakoen.github.io`), under `src/ai/`.

- **`retrieval.ts`, 125 lines, to `packages/grain/ai/`.** Dependency-free lexical search: tf·idf over
  the build-time corpus, top-k, and a relevance floor. It runs in the browser and under `bun test`
  with no DOM. Its unit test, `retrieval.test.ts`, moves with it. `retrieval-evals.test.ts` stays in
  the portfolio: it asks real visitor questions of the portfolio's own corpus, so it tests that site's
  content and not the retriever.
- **`knowledge.ts`, 123 lines, to `packages/grain/ai/` as well.** The build-time corpus builder. It
  turns each content source's markdown into heading-sized chunks of about 1,000 characters and
  precomputes the document-frequency table. Its test, `knowledge.test.ts`, moves with it. The first
  version of this plan put it in Mill because it imported Mill's `slugifyHeading`. Mill's grain adapter
  says it imports nothing from GRAIN, and that decoupling is worth keeping, so the builder takes the
  slug function as an option instead: `buildKnowledge(sources, { slugify })`. A site passes Mill's
  `slugifyHeading`, so the anchor and the rendered heading id still come from one algorithm. Mill is
  unchanged and needs no release.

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
2. Move `knowledge.ts` and its test into GRAIN's `ai/`, with `slugify` as an option and a clear error
   when an anchored source arrives without one.
3. Run GRAIN's suite, typecheck and lint, and release GRAIN.
4. Switch the portfolio to import the released modules and delete its two copies, so one version
   exists. It passes `fallbackRoute: "facts"` and Mill's `slugifyHeading`. Its desk tests and retrieval evals must pass, apart from
   the one test of the removed last resort.
5. Update every other consumer of GRAIN to the new release. A consumer that does not use the search
   only bumps its pin. The ones known today are the portfolio, Avero, PANTRY, CRUMB, MILL and PROOF;
   each repository's own lockfile names the others. Avero also starts using the search for its assist
   modal.

## Release state, 2026-12-06

GRAIN 0.1.47 was published by the workflow (run 47605264651, with signed provenance) and the registry
lists it as `latest`, but its tarball returned 404 for more than fifteen minutes while 0.1.46's
downloaded, so it cannot be installed. A new version number cannot be republished. The owner expects
the next GRAIN release to supersede it. Until a release installs cleanly, the portfolio switch and the
consumer bumps below wait, and a fresh install of GRAIN with no lockfile resolves to the broken
`latest`. Check `curl -s -o /dev/null -w "%{http_code}" https://registry.npmjs.org/@tjakoen/grain/-/grain-0.1.47.tgz`
first; a 200 means it came right on its own.

## Boundaries

- Releasing to npm is the owner's call and is never done by a session without approval.
- The portfolio switch is a change in another repository and goes through that repository's own
  review.
- No model code moves. A later classifier reasoner for Avero would be its own plan.

## Tasks

- [x] move `retrieval.ts` and `retrieval.test.ts` into `packages/grain/ai/` (the evals file stays in the portfolio)
- [x] replace `FACTS_ROUTE` with a caller-supplied `fallbackRoute` option and test the case without one
- [x] move `knowledge.ts` and `knowledge.test.ts` into `packages/grain/ai/`, taking `slugify` as an option
- [x] run GRAIN's ai tests, typecheck and lint
- [x] run GRAIN's whole suite before the release: 519 pass. The one earlier failure was the token test, which now lists `--pwa-visual-height` as host-set, with the SKILL.md line as its receipt
- [ ] ask the owner to approve releasing GRAIN
- [ ] switch the portfolio to the released modules, pass `fallbackRoute: "facts"`, remove its copies and adjust its one last-resort test
- [ ] update every other GRAIN consumer to the new release: PANTRY, CRUMB, MILL, PROOF and Avero bump their pins, and check each repository's lockfile for any consumer not named here
- [ ] record the shared search in GRAIN's docs, with the content-source shape a consumer writes

## Resume card

- Stopped: Both modules are in packages/grain/ai, and GRAIN's whole suite passes (519) after the token test was fixed.
- Next: Ask the owner to approve releasing GRAIN to npm, then switch the portfolio to the released modules and bump the other consumers.
- Waiting on: The owner's approval to release GRAIN to npm.
- Ended: handoff
- Left: 2026-12-06T03:47:01.782Z by claude on Tjakoens-MacBook-Air.local
