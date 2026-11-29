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

The camera uses flat, in and out views. The in view maps the single live screen plane to the viewport. A WebGL canvas draws the modeled room, furniture and window with depth testing. It reads the same camera matrix as the live page. The screen uses its original proportions. The room crops from the center when the viewport changes shape. Drag adjusts the camera by at most three degrees horizontally and two degrees vertically around the resting angle.

The shade lamp calls the Grain theme switcher. The day prototype uses procedural surfaces and lighting. The dark scheme dims the day model. A separately lit night room is future work.

## Loading and motion

The deferred bootstrap registers the viewport support flag, a delegated click listener and the Grain API. Entry loads the scene stylesheet and renderer and allocates the WebGL context. A late entry uses a browser view transition where supported. Exit removes the rig, stage listeners, stylesheet and GPU resources.

Three steam wisps and the cat’s breathing run while the out view is at rest. Motion pauses when the tab is hidden or the device requests reduced motion or reduced data. Devices reporting less than 4 GB of memory keep the static scene. The cat also stays still on a software renderer or when frame sampling detects that canvas motion is too expensive.

## Where it is off

The viewport must exceed the Grain phone breakpoint. Crossing the breakpoint while staged returns the page to flat.

## Limits

There is one stage per page. Consumers should check their own fixed-position elements and scrollbars in the in view. Mid-zoom text can soften while the compositor scales the live page. The renderer requires a WebGL context. If WebGL cannot start, the page stays flat.

## Not in the vocabulary yet

The stage and lamp are view controls. The public browser API under window.grain.deskStage provides out, in, toggle, view and supported. The stage emits grain:desk-stage when it reaches out or flat.
