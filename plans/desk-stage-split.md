---
id: desk-stage-split
status: todo
track: grain
depends: []
touches: [packages/grain/scripts/desk-stage-scene.js]
owner: ai
---

# Split the desk stage scene into geometry, materials and lifecycle

desk-stage-scene.js is over a thousand lines and builds the whole scene. The 2026-12-29 audit asked
for a split. It is a redesign of a file whose draw order and paint behaviour were tuned by eye, so it
waits for the owner's go-ahead and a browser check, not a mechanical cut.

## Proposed shape

- geometry: the vector helpers, outlines, box, tube, cone, warp, pipe and solid
- the room: the build functions for room, shelf, desk, monitor, lamp, chair, dog and night
- lifecycle: prepare, camera, views, motion and disposal

## Verification

- [ ] desk-stage tests pass unchanged
- [ ] day, night, zoom and drag checked in a visible Chrome window, before and after
