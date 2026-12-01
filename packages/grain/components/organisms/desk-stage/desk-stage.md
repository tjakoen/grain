# Desk stage

Desk view puts the live page on a monitor in a shallow 3D room. The camera pulls back to reveal the room. Clicking the screen or pressing Escape returns to the page at its previous scroll position.

## Markup

```html
<div class="desk-stage" data-desk-stage data-view="flat">
  <div class="desk-stage__page">
    ...the whole page...
  </div>
</div>
<button data-desk-stage-toggle>Desk view</button>
```

Load the deferred bootstrap from scripts/desk-stage.js. Ship a flat display rule and hide the toggle while the HTML support flag is off. The stage uses one live page node. It moves into the camera rig and back, retaining the contents of form fields and nested scroll panes. Consumers whose application shell owns scrolling should set the flat page display to contents.

## Camera and artwork

The camera uses flat, in and out views. The in view maps the single live screen plane to the viewport. The room is CSS 3D: every surface is a plane placed in world units inside one perspective, and the live page sits in that same perspective, so the browser sorts the page and the furniture by depth and no renderer runs. The desk, the drawer case, the bookshelf and the monitor housing are joined faces. The chair has an extruded back, a rounded seat with a rim, padded arms and five spokes. The window is a hole in the wall with the view placed far behind it, so the view slides as the camera turns. The page is never moved in the tree: the rig is added beside it and both follow one camera transform, which keeps scroll positions, form input and running animations intact.

The camera was fitted to the day reference: a long lens, the room turned eleven degrees so its right end is nearer, and eye level a little above the monitor's centre. The room keeps the reference's proportions, is scaled to the viewport's height and is cropped from its centre, so a wider window shows more wall. Dragging turns the room about the screen by up to nine degrees and it springs back. The monitor housing is rebuilt around the page's own size, so the bezel always frames the real viewport.

The paint is baked from the reference by tools/desk-stage-art.mjs. Each visible face takes the patch of the painting that shows it, rectified to the face's own rectangle. The plant and the cat are keyed out of the wall and keep their cast shadows as a soft veil. The rug is painted by the tool, because the reference shows only part of it. Faces the reference never shows use the oak tile and the day palette at the top of the scene stylesheet.
The shade lamp calls the Grain theme switcher.

## Night

The room follows the scheme the page is in: the explicit data-color-scheme attribute where there is one, and the system's setting where there is not. The script marks the stage with data-night and the document with data-desk-stage-night, and every night rule in the stylesheet is keyed to those marks.

Night is the day room under a light map. The map is one large soft plane, drawn last in the back layer, with a multiply blend: dusk blue where nothing is lit, near white and warm where the lamp shines, with a warm band along the string of lights, a cool glow round the screen and the sky's light in the window. Every surface keeps its day paint, no plane carries a filter, and nothing more is fetched for night. The blend is put on the first time night shows and stays on, so a room opened by day does not pay for it.

Whatever gives off light is drawn after the map: the lit bulbs, the lamp's glow, the cat's eyes and the dog's z's. The window takes a night sky with stars behind the tree, the clouds are cleared, and a thin veil takes the tree to a dark shape. The chair is drawn over the page, where the map cannot reach, so it has a night copy with every colour taken toward the map's dusk and a dusk wash on the fabric.

At night the cat is awake: its eyes are open, look at the camera, glow, and blink twice in each loop of about six seconds. The eyes are a plane of their own after the map, so they glow without lighting the face. The dog is asleep: its head is lowered, its eye is shut, the bone is set down before the bed, and three pale z's rise from it. By day both are as they were, the cat asleep under its z's and the dog chewing.

A change of scheme while the room is at rest is a crossfade of half a second, written by the camera loop a frame at a time. The night chair fades over the day one by opacity and is in the document only for that turn. The animals change at the midpoint. During the camera's move, and under reduced motion, the change is one step. The screen is the live page, so at night it shows the site's dark theme and the room gives it a modest glow.

### Second day pass

The planes no longer share a 3D sorting context. With a few hundred planes in one context Chrome split them against each other and dropped pieces of the wall and the shelf whenever the camera turned. Each plane now carries the whole camera transform and is appended back to front, and the chair is layered over the page, so the draw order is fixed and nothing flickers. Whatever lies flat on a surface, such as the rug, a shadow or the wall picture, is a child of that surface. Round things are single shaded cards turned to the camera, and curved rims are shaded from corner to corner, so no facets show.

The monitor keeps one sixteen by ten shape. On the way out the page reflows from the viewport's shape to the glass's, and back on the way in. The wall picture takes a consumer image through the data-desk-stage-picture attribute. The data-desk-stage-books attribute names a page whose book titles are fetched on entry and lettered down the painted spines. The cat sleeps, breathes and flicks its tail, steam rises from the mug, and a tree outside the window sways. The button stays hidden in a browser without 3D transforms or path clipping, and on a device that reports two cores or two gigabytes or less.

## Loading and motion

The deferred bootstrap registers the viewport support flag, a delegated click listener and the Grain API. Entry loads the scene stylesheet and decodes eleven WebP textures, then builds the rig. A late entry uses a browser view transition where supported. Exit removes the rig, stage listeners, stylesheet and GPU resources.

Three steam wisps and the cat’s breathing run while the out view is at rest. Motion pauses when the tab is hidden or the device requests reduced motion or reduced data. Devices reporting less than 4 GB of memory keep the static scene. The cat also stays still on a software renderer or when frame sampling detects that canvas motion is too expensive.

## Where it is off

The viewport must exceed the Grain phone breakpoint. Crossing the breakpoint while staged returns the page to flat.

## Limits

There is one stage per page. Consumers should check their own fixed-position elements and scrollbars in the in view. Mid-zoom text can soften while the compositor scales the live page. The chair stands between the camera and the screen, so its faces fade out while the camera is on the screen and return once it has passed. The stage element must stay free of background, overflow, opacity and filter while staged, because any of them would flatten the shared 3D context. Reduced motion swaps the views in one step.

Safari drops a parent's perspective when the night light map blends with the room, so the stage carries no perspective rule: each plane and the page write the lens into their own transform.

Safari also resets a nested scroll pane to its top when the page stops being display: contents and becomes the stage's box, which is the move that stages the room. The scene reads every pane that is scrolled before the box is made and puts it back once the box exists, on the way out and on the way back, with scrollTo rather than the scrollTop setter, which WebKit drops in that relayout frame. Chrome and Firefox keep the offset by themselves and the restore writes the value they already hold.

## Not in the vocabulary yet

The stage and lamp are view controls. The public browser API under window.grain.deskStage provides out, in, toggle, view and supported. The stage emits grain:desk-stage when it reaches out or flat. From the click until the camera starts to move, every toggle carries aria-busy set to true and the html element carries data-desk-stage-loading. The scene is fetched only on that click, with its stylesheet and paint asked for beside the script and not after it, so on a first load the wait can pass a second, and the consumer styles the busy toggle so the click is seen to have landed. However long the wait, the entry ends in the camera move.
