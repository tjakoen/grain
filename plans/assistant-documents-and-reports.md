---
id: assistant-documents-and-reports
status: done
track: grain
depends: []
touches:
  - packages/grain/ai/
  - packages/grain/components/
  - packages/grain/package.json
  - packages/grain/PLAN.md
owner: ai
---

# Let GRAIN assistants answer from documents and compose reports

Keep the assistant's Siri-style routing. Known commands and prepared answers keep their current
path. Add document questions and report requests as separate, opt-in paths. Prove both with
synthetic data in GRAIN before wiring them into the signed-in Avero Desk.

## Start from what ships

GRAIN's client door accepts a consumer-supplied reasoner. Trace the portfolio's `desk-door.ts`
composition and its deterministic router before choosing where to plug in. Avero's public Ask
panel uses lexical search over public pages; it is a separate consumer. GRAIN already ships the
Markdown corpus builder in `ai/knowledge.ts` and lexical ranking in `ai/retrieval.ts`. Reuse
those for the first document fixtures. Neither is an access-controlled document index.

## Answer from documents

Define an optional retrieval interface that returns a bounded set of passages with stable source
references and locators, such as a section or page. Return excerpts and citations without a
model, or let an app supply an answer generator through a separate seam. An answer can cite only
the passages supplied for that turn. If there is no useful evidence, say so. Keep document text
separate from instructions and give the answer generator no action tools.

The host extracts and indexes documents, scopes retrieval to the signed-in reader before
ranking, and authorizes source links when opened. Scope includes client or project permissions
within a workspace. Updates, deletion and access revocation must also apply to indexed passages.
Start with lexical search; embeddings are an optional host choice if retrieval evaluations show
a need. Avero's document storage belongs to its records work in plan 018. Its private data stays
outside public site exports and the prototype uses fixtures only.

## Compose reports

Use OpenUI's constrained composition pattern: a small typed catalog of blocks the assistant may
arrange. Start with stat tiles, trends and tables. GRAIN validates the proposed layout and renders
the existing components. The host chooses which metrics, filters and periods are available and
computes the numbers under the reader's permissions. Blocks reference those results; the model
does not supply SQL, figures or HTML. Show the source, period and comparison baseline with the
report. Verify the first slice with a fixture-backed weekly trend and its values table before
considering an OpenUI adapter or a new action or surface kind.

## Current implementation

The portfolio's `desk-door.ts` injects `makeDeskReasoner` into GRAIN's client door. Keep that
composition boundary. The host can call `answerFromDocuments` from `ai/document-answer.ts`
after routing a turn to document questions, then render the returned answer or excerpts as text
and resolve citation links from the returned document IDs. The generator returns `text` and a
list of passage IDs in `citations`; an invalid draft falls back to excerpts. Citation validation
confirms the source was supplied for the turn. It does not verify that the source supports every
claim.

`resolveReportLayout` in `ai/report-layout.ts` takes an ordered list of `kind` and `metricId`
pairs plus the host's computed metrics. It resolves every reference before returning anything
for rendering. `withAssistantEvidence` wraps the host's reasoner and uses its explicit routing
callback to select these paths. Return no route for known commands and prepared answers so the
existing reasoner handles them. The wrapper sends the response through the normal chat log.
Load GRAIN's trend chart, content table and stat tile styles on hosts that enable reports.

## Verification

The chat-door fixture in `ai/assistant-evidence.test.ts` checks fallback routing, escaped
document evidence, and a weekly trend and values table. The synthetic report rendered at
390 px and 1280 px without page overflow, and GRAIN's rendered lint found zero findings.
The package typecheck and all 522 package tests passed.

## Avero adoption

The signed-in Desk still needs its host-specific routing, metric queries, document ingestion,
and authorized source links. Verify workspace and client isolation, including revoked access
and deleted documents, before using private data.

## Acceptance

- [x] An unrouted turn delegates to the existing reasoner and preserves its prepared answer.
- [x] Document fixtures cover relevant citations, no-match handling, unknown citations and escaped evidence on the chat path.
- [x] Report fixtures cover unknown metrics, invalid blocks and matching host-computed chart and table values.
- [x] The contract documents host obligations before adoption.
- [x] The rendered fixture passes GRAIN lint and is checked at phone and desktop widths.

## Resume card

- Stopped: Added and tested the document answer and report layout contracts; package typecheck passed.
- Next: Build a fixture that routes through the assistant and renders a weekly trend and matching table using existing GRAIN components.
- Waiting on: Nothing.
- Ended: handoff
- Left: 2026-12-06T05:08:59.196Z by a session on Tjakoens-MacBook-Air.local

## What we learned

- Topic: GRAIN assistant
- Changed: Added opt-in document and report responses through the chat door.
- Why: Preserves host-owned deterministic routing and authorization.
- Dropped: nothing
- Remember: Avero adoption is separate and needs permission checks before private data.
- Closed: 2026-12-06T19:08:24.643Z by a session on Tjakoens-MacBook-Air.local
