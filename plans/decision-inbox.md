---
id: decision-inbox
status: done
track: grain
depends: []
owner: ai
touches: [packages/grain/components/organisms/decision-inbox]
---

# Add a decision inbox to GRAIN and PANTRY

Build the reusable decision card as a CSS organism and documented HTML contract in GRAIN. PANTRY renders that contract on its Decisions index and supplies the answer behavior. The owner approved this direction in chat.

## Sources

- [GRAIN rules](../packages/grain/CLAUDE.md)
- [PANTRY rendering](https://github.com/tjakoen/pantry/blob/main/decisions-page.ts)
- [PANTRY answer client](https://github.com/tjakoen/pantry/blob/main/pantry-decisions.js)
- [PANTRY answer contract](https://github.com/tjakoen/pantry/blob/main/answers.ts)
- [GRAIN package exports](../packages/grain/package.json)

## Implementation

Use a decision-inbox root with article cards, heading detail links, native option buttons, and a live status message. Each card has a stable data-surface. GRAIN owns token-based responsive CSS and documentation with examples and accessibility guidance. PANTRY owns data attributes and event handling. Show every listed option for open decisions and keep resolved cards as detail links. Requests with no options use the detail form.

Reuse POST /answers and the pantry-base meta prefix. Send the complete question, file, options, recommendation and unblocks along with the selected choice. Disable the card while pending. On success replace its choices with a saved confirmation, without marking the source Markdown resolved. On failure preserve choices, show the error, and allow retry. Keep context and notes available through the detail link. Persisted answers must be reconciled on index reload using the existing answer log, so a saved choice remains visible. Do not change the detailed form or its paste flow.

PANTRY resolves GRAIN through its installed package. Verify the new component with a temporary local package install for development and restore dependency metadata afterwards. Record any release dependency explicitly.

## Verification

- [x] Rendering tests cover escaped titles and options, open and resolved cards, empty options, and saved answers.
- [x] Browser checks cover saving, failure and retry, reload, keyboard navigation and a narrow viewport.
- [x] Run GRAIN and PANTRY typechecks and tests, inspect the rendered page, and run grain-lint.
- [x] Save screenshots and a run report, then close the plans.

## Review clarifications

Match saved answers by source decision, ref, file, question, and identical options; the newest matching answer wins, including acknowledged answers. Changed requests expose choices again. A failed or malformed log disables quick answers and links to the detail form. After saving, retain the buttons disabled and move focus to the stable detail link while announcing the chosen answer. Existing append-only retry semantics apply, including possible duplicate submissions after an ambiguous network failure. Publishing GRAIN and updating PANTRY is a release follow-up that must be named in the handoff.

## What we learned

- Topic: Decision inbox
- Changed: Added the GRAIN decision inbox and wired PANTRY inline choices to its durable answer log.
- Why: Questions can be answered in place with context still reachable.
- Dropped: nothing
- Remember: Installed consumers require a GRAIN release and dependency update. Screen-reader announcement needs human verification.
- Closed: 2026-11-21T05:38:54.775Z by codex on Tjakoens-MacBook-Air.local
