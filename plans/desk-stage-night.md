---
id: desk-stage-night
status: todo
track: desk-stage
depends: []
touches:
  - packages/grain/scripts/desk-stage-scene.js
  - packages/grain/scripts/desk-stage.css
  - packages/grain/scripts/desk-stage.js
  - packages/grain/scripts/desk-stage.test.ts
  - packages/grain/components/organisms/desk-stage/desk-stage.md
  - artifacts/runs/2026-11-29-desk-day.md
owner: ai
---

# Paint the Desk View's night room

The day room is finished and released as 0.1.44. Night does not exist yet. The stylesheet ends with
a block marked provisional that puts a CSS filter on every one of the 436 planes whenever the page
carries an explicit dark scheme, and the eighteen passes of the run report measured that a filter on
a plane is among the dearest things the scene can do. This plan replaces that block with a night
room built against the owner's two night paintings, and nothing is built until he agrees to it.

No earlier night plan exists. The run report and the component doc both say only that night is
future work, so this plan starts from the report's measurements and its seven flashing rules.

## What was found before planning

Three facts shape every choice below.

The night painting is not the day painting relit. It has a wider frame, the lamp and the book stack
stand elsewhere, the wall cabinet has glass doors with lights inside, and the cat sits in a
different place. The art tool bakes each texture by lifting a patch of the day painting at fixed
coordinates, so none of those coordinates carry over. The night painting can guide colour and
light. It cannot be the source of a second set of textures without drawing every patch again.

The site is in its dark scheme whenever the room is at night, because the lamp flips the site's
scheme and the monitor's glass is the live page. The night painting shows a bright cream screen.
The real screen at night is the dark theme, so it is dark.

The provisional block only answers an explicit dark attribute. A visitor whose system is dark and
who never touched the toggle gets the day room over a dark page. Night has to follow the scheme the
page is really in, whoever set it.

## How night is painted

Three ways were weighed.

| Way | Bytes on the click | Planes and layers | Frame rate | Work |
| --- | --- | --- | --- | --- |
| A second baked set under assets/desk-stage/night | About 150 KB more in 21 files, the first time night is needed | None added | The same as day at rest. The switch repaints every textured plane in one frame | Every patch drawn again, about sixty CSS surfaces given a night colour, every script-shaded piece shaded twice |
| The day paint under one light map | None | One plane, and the back layer becomes one blended group | Not measured yet. The cost is on the GPU, one pass the size of the window | Small. One map, a handful of lit pieces, the chair shaded twice |
| The light map, with night bakes only where it reads wrong | A few KB for each surface that needs it | As above | As above | As above, plus the bakes |

The recommendation is the light map, with the third row as its fallback surface by surface.

The light map is one large soft plane, pure CSS, built through the soft surface helper and appended
last in the back layer. It carries a multiply blend. Night is then the day room's own colours
multiplied by the light that falls on them: dusk blue where nothing is lit, near white and warm
where the lamp shines. A cream wall under dusk blue lands close to the painting's violet grey, the
oak goes to the painting's dark brown, the rug to its lilac grey and the ivy to its dark olive, with
no new paint for any of them. No plane carries a filter. Every plane is still one stretched image or
pure CSS, the draw order is still the append order, and nothing reaches a plane through a custom
property.

The map cannot cover the chair, because the chair is drawn over the page and a map over the page
would darken the screen. The chair's 202 planes are coloured by the script from a light direction,
so the script works out a night colour for each beside the day one when it builds the chair, and
keeps both. The two textured faces keep the fabric image and their wash planes take night paint.

Anything that gives off light is drawn after the map, so the map cannot dim it: the lit bulbs, the
lamp's glow, the monitor's glow and the dog's z's.

Both schemes share one build. The same planes are built in the same order whichever scheme the room
opens in. The few night pieces are present by day at an opacity of zero, which the compositor
skips, and the few day pieces that night has no use for, the daylight bloom and the monitor's cast
shadow, are cleared the same way at night. The script marks the stage with one attribute for night
and the stylesheet keys every night rule off that attribute. The attribute follows the scheme the
page is in: the explicit attribute where there is one and the system setting where there is not,
watched for change, so the site's own toggle and the system both turn the room as the lamp does.

What is not known is what the blend costs. A multiply blend has never been in this scene. The first
slice builds only the map, in one flat dusk colour, and measures it in both schemes before anything
else is drawn. If it flashes in a visible window or takes any of the four measures under 50 frames a
second, the map becomes a plain translucent dusk plane with no blend, and the six largest surfaces
(the floor, the rug, the desk top, the drawer fronts, the cabinet doors and the ivy) get night bakes
made by the art tool from the day bakes, fetched only when night is first needed. That fallback is
duller and costs bytes, which is why it is second.

## The light

The room's ambient is the map's base colour, a dusk blue violet read off the painting's wall, deeper
toward the ceiling and toward the left wall.

The lamp is a warm pool in the map, near white at the shade and falling off across the desk top, up
the wall and over the curtain behind it. The shade keeps its day cream through that pool and takes a
warm wash from the glow plane the scene already has, which moves to after the map. The mug stands
inside the pool, so its steam stays pale.

The string lights get one new plane, the size and place of the string, drawn after the map: a warm
core on each bulb and a small halo round it. The map carries a faint warm band along the string so
the wall takes their light. Where the shelf, the ivy or the cat stand in front of a bulb at either
end of the orbit, that bulb's halo is checked in the captures and trimmed if it draws across them.
The bulbs do not twinkle.

The monitor is decided by the fact above. A dark page gives off little light, so the plan is a
modest cool glow: one soft plane on the wall behind the monitor and one on the desk before it, both
after the map, at about a third of the painting's strength. The chair's night colours take their
light from the monitor's side, so the edges that face the screen carry a thin cool rim and the back,
which faces the camera, stays dark. The painting's strong warm glow round a cream screen is not
built, because the screen is not cream at night.

The window's view takes its own night paint: a deep blue that lightens toward the horizon. The stars
are one child of the view, a seeded scatter of small pale dots, so they sit behind the tree and cost
no plane. The map is held lighter over the window so they keep their strength, and a pale cool spill
on the wall under the sill stands in for moonlight. The tree needs nothing: under the map its trunk
and leaves go to the dark blue shape the painting shows, and the leaves keep swaying. The clouds go
at night, since the painting's sky is clear and a pale cloud would hide the stars.

The shadows mostly look after themselves. The contact shadows under the desk, the chair, the rug,
the stack and the dog are multiplied with everything else and deepen. The stack's shade keeps its
side, because the lamp stands on the window's side of it as the sun does. The monitor's cast shadow
on the wall gives way to its glow. No new shadow is cast from the lamp in this plan.

The room keeps the day room's layout. The night painting's glass cabinet with lights inside, its
moved stack and its wider frame are not built.

## The switch

Nothing is loaded for night under the recommended way, so the click fetches the same 24 requests in
either scheme and a flip of the lamp fetches nothing. Under the fallback, the night bakes are asked
for on the click when the room opens at night, beside the rest and under the same guard that keeps
the bootstrap's list equal to the scene's, and otherwise on the first flip, where the lamp's glow
answers at once and the room turns when the paint is decoded.

At rest, a flip is a crossfade of half a second. The camera loop, which already writes the room
every frame at rest, writes the opacity of the map and the other night pieces up and the day pieces
down. No transform gets a transition, and the opacity transition the lamp's glow carries today is
removed, since the fourteenth pass showed what CSS transitions beside a written camera cost. The
chair cannot fade between two colours without repainting 202 planes a frame, so it steps through
the fade in a few steps, and if a recorded step shows a blank plane it changes once at the midpoint
instead. The animals change at the midpoint. During the camera's move, and under reduced motion, a
change of scheme is applied in one step.

## The animals

The cat is awake at night. Its sleeping eyes move out of the head's drawing into a child of the
head, and a second child holds open eyes with round pupils that look at the camera, painted
brighter than they should read because they lie under the map, where the string's warm band falls
on them. A lid child closes over them for a blink: one loop of about six seconds with two short
blinks, which begins and ends with the eyes open. The z's are off. The body breathes and the tail
flicks as by day, and the sleeping nod of the head is off. The cat stays one plane.

The dog is asleep at night. The jaw rests closed, the head is lowered a little onto the paws, the
skull takes a second drawing with the eye shut, the tail is still and the body breathes more slowly.
The bone leaves the mouth: the child that holds it there is cleared and a second child shows it set
down on the cushion by the paws. Three z's rise from its head on the cat's own keyframes. They are
the one place the brief's rule bends. As children of the dog they lie under the map and would read
grey, so the recommendation is a small plane of their own, drawn after the map, where they are as
pale as the owner asked. The dog is then three planes at night's cost, the card, its shadow and its
breath.

By day both animals are exactly as released. Under reduced motion and under the motion watchdog the
cat's eyes are open and still and one still z stands over the dog, as one stands over the cat by day.

## Everything else

The steam, the ivy, the books and their titles, the drawing in the frame and the rug need no night
paint: the map darkens them as the painting does, and the steam is lit by the lamp. The titles lose
some contrast, as they would. The chair's fade on the way in and out is written by the camera and
does not know the scheme. The document's backdrop takes the night wall's colour. The lamp stays the
one control, on the same planes, and the browser test that clicks it stands.

## What it costs and how it is proved

Five planes are added, 436 to 441 with a consumer's picture in the frame: the map, the lit bulbs,
the monitor's two glows and the dog's breath. Five layers come with them and one blended group. No
clip-path is added, so no mask layer is. No image is added. The stylesheet and the script grow by
the night rules and drawings, a few KB between them.

- Frame rate: headless at 1600 by 900, two device pixels per pixel, 4 times CPU, three runs, day
  and night alternated with the released 0.1.44, the load average stated. The bar is 50 frames a
  second on cold entry, warm entry, pointer sweep and exit, in both schemes.
- Flashing: recordings through the screencast in a visible Chrome window of entry, sweep and exit
  at night, and of the lamp flipped in both directions at rest, each frame scored against its
  neighbours and the worst frames looked at.
- Reduced motion: the switch in one step, the eyes open and still, one still z.
- Guards in the package suite, none of which depend on frame rate: no filter on a plane, the
  provisional block gone, the map last in the back layer and the lit pieces after it, every night
  rule keyed to the stage's attribute, each new loop beginning and ending on its drawn pose, and the
  bootstrap's list still equal to the scene's.
- A browser test in the portfolio that flips the lamp at rest and asserts the map's opacity ends at
  one and the animals' states have changed, with a bound in time and none in frames.
- The gates: the package suite, and in the portfolio the typecheck, the suite, the lint gate and the
  Desk Stage browser tests.

## The order of work

Each slice ends with a capture beside the night painting.

1. The measure. The stage's night attribute, the provisional block removed, and the map in one flat
   dusk colour. Frame rate in both schemes and a recording. This slice decides between the map and
   its fallback.
2. The light. The lamp's pool and glow, the string's band and lit bulbs, the monitor's glows, the
   day pieces cleared, the backdrop.
3. The window. The night sky, the stars, the moonlight under the sill, the clouds cleared.
4. The chair. Night colours for every piece, the washes, the casters and its shadow.
5. The animals. The cat awake and blinking, the dog asleep with its z's.
6. The switch. The crossfade written by the camera loop, the chair's steps, the system scheme,
   reduced motion.
7. The proof. The guards, the gates, the measurements, the recordings, a motion clip, the component
   doc and a nineteenth section in the run report.

## For the owner to decide

1. The light map against a second baked set. The recommendation is the map.
2. The monitor at night. The recommendation is a modest cool glow that is honest to a dark page.
   The other choices are the painting's strong warm glow or none.
3. The clouds at night. The recommendation is that they go.
4. The switch. The recommendation is a crossfade of half a second. The other choice is an instant
   change.
5. The dog's z's. The recommendation is a plane of their own after the map, so they are pale. The
   other choice keeps them children of the dog, and greyer.
6. The layout. The recommendation is the day room's layout under night light, without the night
   painting's glass cabinet and moved stack.

## What this plan does not do

It does not push, merge, publish or deploy. It does not change the day room. It does not fetch
anything before the click.
