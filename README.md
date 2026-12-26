# WebLiquidGlass

A TypeScript library built with native Web Components. Each `<liquid-glass-stage>` owns one WebGL2 context. `<liquid-glass>` declares a lens and keeps arbitrary HTML content in the DOM above the canvas. Supply an image, video or canvas for the background. All optical effects use WebGL2. The stage does not snapshot arbitrary DOM content, labels remain real DOM and the runtime has no JavaScript dependencies. Optional carousel fade uses layered CSS backdrop blur. Without WebGL2, cards and floating panels keep a solid background and their controls remain usable.

Step one implements rounded-rectangle signed-distance geometry and a refracted edge using Snell's law. Step two adds a separable Gaussian blur behind each lens. Step three adds chromatic aberration along the curved rim. Step four adds directional highlights, inner and outer shadows, and tint. Step five adds spring motion for pressing, dragging and releasing glass. Step six adds smooth unions between nearby lenses. Steps seven and eight apply these effects to interactive controls. Step nine adds a floating tab bar with a sliding glass indicator. Steps ten through fourteen add native form controls, layered scenes, async actions, cards, floating panels, carousels, accordions and a photo-detail transition. Press and drag behaviour draws inspiration from [Kyant0/AndroidLiquidGlass](https://github.com/Kyant0/AndroidLiquidGlass) (Apache-2.0). Spring motion and transitions are adapted from the MIT-licensed [bilalgursen/liquid-glass](https://github.com/bilalgursen/liquid-glass). Third-party source and license texts are in [THIRD_PARTY_NOTICES.txt](THIRD_PARTY_NOTICES.txt).

## Try the demos

Use Node.js 22.13 or newer.

```sh
npm ci
npm run dev
```

The home page opens step six. Drag either lens away from the other, then release it to watch them rejoin. Under **融合**, adjust the merge distance and gap or choose **关闭融合** to compare independent lenses. Use the grid background to see refraction along the shared edge. Append `?step=1` through `?step=5` to the dev URL for earlier steps.

Open [Step 28](step-28.html) after building to explore the Button, Switch, Slider and Glass examples. The material editor uses four real liquid sliders. Compare global, stage and button overrides, copy HTML, Vue, React or Next.js code, or download a self-contained example. The built guide at `offline/step-28.html` also works directly from disk.

Use the step menu in the controls panel to open any demo. Visit [step-7.html](step-7.html) for buttons and switches, [step-8.html](step-8.html) for sliders and segmented controls, [step-9.html](step-9.html) for the photo album and bottom tabs, [step-10.html](step-10.html) for checkboxes and native forms, [step-12.html](step-12.html) for cards and floating panels, [step-13.html](step-13.html) for slide confirmation, async actions and notifications, [step-14.html](step-14.html) for the carousel, accordion and photo-detail transition, [step-17.html](step-17.html) for grouped buttons, split actions and submenus, [step-18.html](step-18.html) for text and password fields, [step-19.html](step-19.html) for album search, [step-20.html](step-20.html) for the slideshow control centre, [step-21.html](step-21.html) for favourites and photo export, [step-22.html](step-22.html) for the notification centre, [step-23.html](step-23.html) for the shoot planner, [step-24.html](step-24.html) for the vertical album, [step-25.html](step-25.html) for mobile interactions, [step-26.html](step-26.html) for adaptive navigation and history, or [step-27.html](step-27.html) for the glass material lab.

Run `npm run build` to generate twenty-two standalone demos in `offline/` for steps 1–10, 12–14 and 17–25. Double-click any of them to run it. Step 11 adds the dynamic canvas API. Steps 15 and 16 extend the photo and floating panel demos. Each demo includes its images and the IIFE bundle. The minimal [HTML example](examples/html/index.html) uses a photo on the dev server and a striped canvas when opened directly from disk.

## HTML

Use the IIFE build from a script tag. Define the stage's size in CSS and explicitly provide its source.

```html
<script defer src="./dist/liquid-glass.iife.js"></script>
<liquid-glass-stage src="/landscape.jpg" style="display:block;width:800px;height:500px">
  <liquid-glass
    radius="48"
    strength="44"
    thickness="40"
    blur-radius="3"
    dispersion="3"
    light-angle="315"
    highlight="0.9"
    inner-shadow="0.16"
    outer-shadow="0.06"
    tint="#8acfff"
    tint-opacity="0.04"
    spring="drag"
    tabindex="0"
    style="position:absolute;inset:80px auto auto 120px"
  >
    <h1>Sharp, interactive HTML</h1>
    <button>Actions remain real DOM</button>
  </liquid-glass>
</liquid-glass-stage>
```

A source may instead be assigned through the DOM property. The canvas example below requires an explicit redraw after drawing finishes.

```ts
import 'liquid-glass-elements'
import type { LiquidGlassStageElement } from 'liquid-glass-elements'

const stage = document.querySelector<LiquidGlassStageElement>('liquid-glass-stage')!
const backdrop = document.createElement('canvas')
backdrop.width = 1200
backdrop.height = 800
backdrop.getContext('2d')!.fillRect(0, 0, 1200, 800)
stage.source = backdrop
stage.invalidate()
```

`HTMLImageElement`, `HTMLVideoElement`, and `HTMLCanvasElement` are supported. A video must be playing to supply new frames. An `src` URL loads an image and opts into anonymous CORS. Cross-origin servers must allow it. Canvases tainted by cross-origin pixels cannot be uploaded. Canvas pixels use pull-based updates, so call `stage.invalidate()` after drawing a new frame. Changing a source canvas's `width` or `height` attribute invalidates it automatically. Updates made while the document is hidden wait for the next visible frame. Upload or shader errors emit a bubbling, composed `liquid-error` event. The stage's `dpr` attribute is configurable up to 2.

## Vue 3, React and Next.js

All frameworks use the same stage API. Set a source after the component mounts. Three runnable examples are provided under `examples/vue`, `examples/react` and `examples/next`. Each example lists its own framework dependencies and imports the local package with `file:../..`. Run `npm run build` from the repository root before installing a demo. Select **实时参数** to see the current refraction and blur values while adjusting the controls.

Vue projects add Vue's custom-element compiler option for tags prefixed with `liquid-`. React projects import `liquid-glass-elements/react` for JSX declarations. The App Router example uses `'use client'` for media setup. Importing or server rendering the ESM entry is safe when `window` is absent. Actual WebGL resources are created when the stage is connected in a browser.

## Material configuration

Set the shared material once at your application's browser entry point. With a script tag, call `LiquidGlass.configure(options)` after the IIFE loads. With ESM, import the same function from the package.

```ts
import { configure, reset, type LiquidGlassConfig } from 'liquid-glass-elements'

const material: LiquidGlassConfig = { blurRadius: 6, strength: 18, highlight: 0.85 }
configure(material)
```

Each property resolves independently. An attribute on the component wins, followed by the nearest stage's attribute, the global setting, then the component's built-in default. This stage uses 3 px of blur for the switch. The button explicitly disables blur. Both inherit strength 18 and highlight 0.85. Other stages still use 6 px of blur unless they override it.

```html
<liquid-glass-stage src="/lake.jpg" blur-radius="3" style="height:180px">
  <liquid-button blur-radius="0">Save</liquid-button>
  <liquid-switch aria-label="Notifications"></liquid-switch>
</liquid-glass-stage>
```

- Pass the same options to `defineLiquidGlass(options)` to configure during registration. Registration is automatic on import and safe to repeat. Server imports retain no per-request settings.
- `configure({ strength: 0 })` changes only strength. Active stages update on their next frame, and newly mounted stages inherit the current settings.
- `configure({ strength: null })` clears one global override. `reset()` clears all global overrides. Remove a stage or component attribute to resume inheritance.
- Supported numeric keys are `blurRadius`, `strength`, `thickness`, `dispersion`, `lightAngle`, `highlight`, `innerShadow`, `outerShadow`, `tintOpacity`, `reflection`, `restFrost` and `magnification`. Use hex colours for `tint` and `activeTint`. HTML uses hyphenated names such as `inner-shadow`.
- Settings apply where that component supports the effect. For example, `reflection` affects plain lenses and `restFrost` affects moving indicators. Component geometry and interaction options such as `knob-bounce` remain local.
- Numeric settings use the same clamping and angle wrapping as attributes. Unknown options, non-finite numbers and invalid colours reject the entire update. Undefined fields are skipped.

## Glass material lab

Open [step-27.html](step-27.html) or double-click `offline/step-27.html`. Sample A stays at the reference settings. Adjust sample B, press and move inside it, then swap the two samples to compare them over the same part of the photograph. The reset button restores the controls and sample positions while keeping the current photo.

```html
<liquid-glass-stage src="lake.jpg" style="height:320px">
  <liquid-glass reflection="0.8" pressure="0.85" blur-radius="3" highlight="0.9"
    tint="#000" tint-opacity="0.32" style="width:240px;height:240px;touch-action:none">
    Sample
  </liquid-glass>
</liquid-glass-stage>
```

On `liquid-glass`, `reflection` and `pressure` accept values from 0 to 1 and default to 0. Reflection samples the supplied scene beyond the rim along its outward normal. Pressure locally displaces the sampled image while the pointer is held, leaving text and hit areas in place. It relaxes over 240 ms on release or cancellation and follows the reduced motion preference. Reserve `touch-action:none` for a dedicated drag area. Embedded form controls keep their own gestures.

The contrast readout estimates white text over a 10 × 10 source-pixel patch at the centre of each sample, adjusted for the black tint. Blur, rim reflections, pressure and variation across the glyphs are excluded. Use it for comparisons only. With WebGL2 unavailable, the lab keeps photo selection and CSS blur and tint controls available and leaves rendering measurements blank.

Choose a direction and duration, then press **切换并测量** or select another photo. Elapsed time includes exit, reveal, entry and the next browser frame. The read-only `stage.renderCount` counts completed stage render calls with a valid source. One render can issue several GPU draw calls. The lab reports the change in this counter during the transition and again over the following ten browser frames. Leave the controls untouched during those ten frames to check for idle redraws.

## Lens attributes

| Attribute      | Default                                  | Effect                                                                                                    |
| -------------- | ---------------------------------------- | --------------------------------------------------------------------------------------------------------- |
| `radius`       | 40 px on a glass lens, 999 px on buttons | Rounded-rectangle SDF corner radius.                                                                      |
| `strength`     | 30 px on lenses, 9 px on buttons, 15 px on fields and panels, 20 px on selection bars        | Maximum ray travel across the source image. Zero bypasses refraction.                                     |
| `thickness`    | 32 px on lenses, 10 px on buttons, 13 px on fields and panels, 15 px on selection bars       | Width of the curved rim. Zero bypasses refraction.                                                        |
| `blur-radius`  | 0.6 px on fields, cards and selection bars, 1.5 px on popups and notifications, 0 px on plain lenses and buttons | Gaussian blur on lenses, buttons and tab bases. Moving handles use local softening. Range 0–24 CSS px. |
| `dispersion`   | 2 px on panel surfaces, 0 px on plain lenses and buttons                     | Maximum red-to-blue sampling distance in CSS pixels, clamped to 0–12. The step-three demo starts at 3 px. |
| `light-angle`  | 315°                                     | Direction towards the light, clockwise from the top. 90° is right. Angles wrap every 360°.                |
| `highlight`    | 0 on lenses, 0.9 on buttons, 1 on fields, panels and selection bars             | Rim reflection intensity, clamped to 0–1.                                                                 |
| `inner-shadow` | 0 on lenses, 0.16 on buttons, 0.18 on fields and panels, 0.26 on selection bars            | Shadow intensity just inside the rim, clamped to 0–1.                                                     |
| `outer-shadow` | 0 on lenses, 0.06 on buttons, 0.11 on fields, panels and selection bars            | Contact and projected shadow intensity, clamped to 0–1.                                                   |
| `tint`         | White on fields, panels and selection bars, none on plain lenses and buttons | Lens colour in `#RGB` or `#RRGGBB`. Inherited values override built-in colours.                              |
| `tint-opacity` | 0.08 with an explicit colour, 0.84 on badges                   | Colour mix amount, clamped to 0–1. Set to 0 for colourless glass.                                         |

Lighting is opt-in on plain lenses. Interactive controls use the defaults above. The switch track uses a dark off tint and green on tint by default. The step-four demo uses 90% highlight, 16% inner shadow, 6% outer shadow and 4% ice blue. Highlights follow the rim normals, and the projected shadow falls away from the light. The stage draws outer shadows beneath the glass. Moving indicators cast their own shadows onto the rails beneath them. Adjusting the light or tint on a static image reuses the blurred background.

The shader approximates dispersion by keeping green on the original refracted ray and shifting red and blue in opposite directions along the SDF normal. The separation fades to zero at the flat centre and is limited to half the optical depth. With `strength="0"` or `thickness="0"` the rim has no colour separation. Changing `dispersion` alone reuses the existing blur textures.

The hyphenated `blur-radius` name avoids the built-in `HTMLElement.blur()` focus method in framework bindings. Setting `strength="0"` keeps the blur active. Setting `blur-radius="0"` preserves the original refraction.

The stage filters the background horizontally and then vertically into offscreen WebGL2 framebuffers. Lenses with the same blur radius share one result. Moving a lens over a static background reuses the filtered texture. Larger kernels sample a lower mip level. The final SDF pass keeps the refracted rim sharper than the centre. Only outer shadows extend beyond the lens. With no visible blur, the stage releases the blur targets and skips both passes.

Distances are measured in CSS pixels. Per-element attributes update automatically. ResizeObserver tracks stage and lens boxes. Positions and styles are reconciled at the next paint. Images refresh on their load and resize events. Video frames update with requestVideoFrameCallback. Static content is rendered only after a change. Rendering pauses when the document becomes hidden. Removing a stage cancels scheduled work, disconnects observers, releases its GPU resources and loses its WebGL context.

## Press and drag

Add `spring="drag"` to a lens to let the pointer pull it within its parent's bounds. The lens follows the pointer, stretches with velocity and returns to its layout position on release. You can grab it again during the return. With `tabindex="0"` (JSX `tabIndex={0}`), hold an arrow key to pull the lens or press Space or Enter to compress it. Drag gestures reserve touch input on the lens.

Buttons and async buttons use press motion by default. Both accept the `size` property with `sm`, `md`, `lg` and `xl` values for heights of 32, 40, 48 and 64 CSS pixels. Async buttons use the selected size for their label, icon and joining motion. Set `spring="none"` to disable the interaction. Use `spring="press"` to compress a plain lens. A button lifts under the pointer and stretches as you pull it. Its horizontal and vertical hover springs settle independently. The mouse release returns it to its hover size, and leaving it animates it home. Only the button under the pointer receives the hover state. Reduced motion leaves it at rest. Set `hover-scale` between 1 and 1.12 to tune the lift. On a switch the thumb becomes a transparent refracting lens while the track stays fixed. Nested interactive controls keep their normal click and keyboard behaviour.

| Attribute          | Default                                              | Range                        | Effect                                                      |
| ------------------ | ---------------------------------------------------- | ---------------------------- | ----------------------------------------------------------- |
| `hover-scale`     | 1.04 on buttons                                      | 1–1.12                       | Scale the button while the pointer is over it, capped at 6 px of added width and height. |
| `press-scale`      | Lens 0.95, button adds up to 4 px in height (9% max) | Lens 0.85–1, button 0.85–1.2 | Scale while held. Set to 1 for no growth or compression.    |
| `spring-stretch`   | 0.06                                                 | 0–0.15                       | Velocity-dependent stretch during drag and return.          |
| `spring-stiffness` | 320                                                  | 100–900                      | Higher stiffness gives a faster response.                   |
| `spring-damping`   | 0.56                                                 | 0.3–1                        | Damping ratio on release. Lower values give more overshoot. |

The stage advances the spring before measuring each lens for the WebGL pass. The HTML and glass share the same geometry, and static backgrounds reuse the blur textures. The stage stops requesting animation frames once motion settles. With reduced motion enabled, dragging follows the pointer directly and release resets the position immediately. A hidden document cancels the gesture.

## Merge neighbouring lenses

Set `merge-distance` on both lenses. A value of 0 (the default) keeps the lens independent. Values range from 0 to 160 CSS pixels. Two facing edges join when the gap falls below approximately the smaller of the two distances. The demo starts at 64 px with a 22 px gap.

Lenses must share a stage, a `merge-group` string (empty by default) and the same `blur-radius` so they can sample one blurred texture. Use different group names to keep adjacent sets independent.

```html
<liquid-glass-stage
  src="lake.jpg"
  style="display:flex;align-items:center;justify-content:center;gap:22px;height:320px"
>
  <liquid-glass
    spring="drag"
    tabindex="0"
    merge-group="pair"
    merge-distance="64"
    blur-radius="3"
    radius="80"
    style="display:grid;place-items:center;width:160px;height:160px"
    >Liquid</liquid-glass
  >
  <liquid-glass
    spring="drag"
    tabindex="0"
    merge-group="pair"
    merge-distance="64"
    blur-radius="3"
    radius="80"
    style="display:grid;place-items:center;width:160px;height:160px"
    >Glass</liquid-glass
  >
</liquid-glass-stage>
```

The shader uses a polynomial smooth minimum to compute one contour for refraction, highlights and shadows. HTML content, focus and pointer events stay independent. The same attributes work on `<liquid-button>` and `<liquid-switch>`. See the Vue, React and Next.js examples for paired controls.

## Buttons and switches

Open [step-7.html](step-7.html) on the dev server or double-click `offline/step-7.html` after a build. The photo gallery demonstrates loading, selection, autoplay, spring presses and merging. Choose **调节材质** to tune the controls. Favourites live in memory until you reload the page.

```html
<liquid-glass-stage
  src="lake.jpg"
  style="height:320px;display:flex;align-items:center;justify-content:center;gap:16px;color:white"
>
  <liquid-button spring="press" blur-radius="2">Save</liquid-button>
  <liquid-button spring="press" icon-only aria-label="Next photo">→</liquid-button>
  <liquid-switch spring="press" aria-label="Autoplay" active-tint="#21ce76" checked flick></liquid-switch>
</liquid-glass-stage>
```

Both elements use the stage canvas and a focusable native button. Set `disabled` to block interaction. Set `button.loading = true` while an operation is pending and reset it in `finally`. Loading preserves the button's size and accessible name. Use `aria-pressed` for a selectable button. Give icon-only buttons and switches an `aria-label`.

With `spring="press"`, a button responds to hover, tap, keyboard activation and a bounded drag. Dragging beyond 9 CSS pixels cancels activation, even when you release back over the button. Escape cancels a pointer press. The button stays in its layout position after release. The label keeps its proportions while the glass stretches. The button reserves touch gestures on its surface. Reduced motion keeps the button stationary.

The gallery starts with 0% button tint and 0.5 px blur. Keep the DOM background and border transparent so the stage can draw the rim. Use `highlight` for rim and touch lighting, `spring-stretch` for the pull and `spring-damping` for the return.

Click, press Space or Enter, or drag the switch horizontally. By default the switch turns on when you release the thumb at or beyond the midpoint towards the on position. The optional boolean `flick` uses the direction of a quick release at 0.11 CSS px/ms or faster, sampled over the last 80 ms. Pause before releasing to use the midpoint again. Both modes respect RTL. Escape, pointer cancellation, window blur and hiding the page cancel a drag.

A user edit fires one bubbling `input` followed by `change`. Assigning `checked` in code is silent. Read `event.currentTarget.checked` in your input handler, including in Vue (`@input`) and React or Next.js (`onInput`). Set the track dimensions with CSS. The default size is 64 × 28 px with a 40 × 24 px thumb. Use `tint` for the off colour and `active-tint` for the on colour.

In **调节材质**, hold the preview switch to see the highlight follow your finger. **滑钮放大** changes the size of the lifted thumb and **滑钮投影** changes the shadow it casts on the track. The switch uses `press-scale="1.5"`, `spring-stretch="0.14"`, `spring-stiffness="250"` and `spring-damping="0.7"`. Set `rest-frost` from 0 (clear) to 1 (white), with 0.32 as the default, and `magnification` from 0 to 1 (default 0.16) to tune the optics separately.

Set `knob-bounce` (property `.knobBounce`) between 0 and 0.6 to tune the switch release. The default is 0, including with `spring="press"`. The knob stops at the endpoint without overshoot. Positive values enable up to 3 px of overshoot after release. The tint always stops at the selected endpoint.

A `liquid-button` inside a `liquid-card` or `liquid-glass` samples the rendered panel, including its tint and blur. By default a second layer adds a 14% white tint. Set `tint` and `tint-opacity` to override it. Buttons with a positive `merge-distance` keep the shared lens rendering.

## Button groups and split actions

Open [step-17.html](step-17.html) to rotate, mirror, zoom, undo and redo. The arrow next to **导出** opens a format menu. The main button downloads the visible crop at the displayed pixel dimensions. Open **更多编辑** (•••) for additional commands, a **切换照片** submenu and a row of composition guides. Switching photos clears the edit history. The guides stay out of the downloaded JPG or PNG.

```html
<liquid-glass-stage src="lake.jpg" style="height:320px;color:white">
  <liquid-menu aria-label="File format" opening="stretch">
    <liquid-button-group slot="trigger" size="lg" aria-label="Export">
      <button type="button" id="export">Export JPG</button>
      <hr />
      <button type="button" data-trigger aria-label="Choose format">⌄</button>
    </liquid-button-group>
    <button type="button" aria-current="true">JPG</button>
    <button type="button">PNG</button>
  </liquid-menu>
</liquid-glass-stage>
```

Use native buttons as direct children. Attach their click handlers as usual. The group draws one glass rim with a local press highlight. An `hr` separates actions. Optional `span` and `output` elements can display a readout. Set `size` to `sm`, `md` (default) or `lg`. Put `data-reveal` and an `aria-label` on an icon button to expand the label on hover, keyboard focus or briefly after a tap.

Tab enters the toolbar at its last active button. Left and Right follow the writing direction. With `orientation="vertical"` use Up and Down. Home and End go to the first and last available actions. The group's `disabled` flag preserves the disabled state of each button. For a split action, mark the disclosure button with `data-trigger`. The entire group anchors the panel. Only the disclosure opens it and receives focus on dismissal. A single-button group needs no marker.

## Control centre, badges and counters

Open [step-20.html](step-20.html) or `offline/step-20.html`. The slideshow changes photos every 15 seconds. Pause and resume with the switch, or adjust the interval and brightness. Turn off looping to stop at the last photo. With reduced motion the show starts paused. The arrow buttons and thumbnails always work.

Open [step-21.html](step-21.html) or `offline/step-21.html` for four local photographs. Save a favourite to this browser, choose JPEG or PNG and keep the original dimensions or scale the long edge. Drag the glass thumb to the end and release to start the download. An early release returns it to the start. A changed photo or export option cancels work for the old selection. The original JPEG downloads byte-for-byte when its original size is selected. Other combinations encode the image locally. Without WebGL the native track remains usable. If browser storage is blocked, favourites last for the current page.

```html
<liquid-glass-stage src="photo.jpg">
  <liquid-badge speed=".4" tint="#137bef">Playing</liquid-badge>
  <liquid-counter id="time" value="15" locale="en" follow></liquid-counter>
  <liquid-slider aria-label="Interval in seconds" min="5" max="35" step="1"
    ticks="6" show-value value="15"></liquid-slider>
</liquid-glass-stage>
<script>
  const time = document.querySelector('#time')
  time.format = { minimumIntegerDigits: 2 }
  document.querySelector('liquid-slider').addEventListener('input', e => {
    time.value = e.target.value
  })
</script>
```

- `liquid-badge` takes plain text. Set its CSS dimensions, font and colour on the host. It defaults to 64 × 22 px. `speed` is the number of repeats per second (0–5, default 0.4). Hovering over the glass accelerates the text. `paused`, zero speed or reduced motion centres one copy. The stage refracts a cached strip at the rim and stops advancing it offscreen. Without a stage or WebGL2 the badge uses a CSS marquee.
- `liquid-counter` works independently of a stage. Set `.value` to a number, `locale` to a language tag and `.format` to an `Intl.NumberFormat` options object. Read `.formatted` for the complete string exposed to assistive technology. Each changed place scrolls independently. Punctuation stays still. Add `follow` to reverse on decreases. A new value retargets the moving digits without restarting them. Reduced motion shows the final string immediately.

## Sliders and segmented controls

Open [step-8.html](step-8.html) on the dev server or double-click `offline/step-8.html`. Drag the circular lens across the photo. **光学** and **光影** adjust that lens. **动效** adjusts the moving indicators on both selectors and all sliders. The demo listens to `input` for live slider adjustments and `change` for photos and parameter groups, so you can drag across an intermediate option without switching the whole scene.

```html
<liquid-glass-stage src="lake.jpg" style="height:300px;display:grid;place-items:center;color:white">
  <liquid-slider aria-label="Volume" min="0" max="1" step="0.05" value="0.6"
    active-tint="#0091ff" strength="14" dispersion="1" magnification="0.49"></liquid-slider>
  <liquid-segmented aria-label="Period" value="week" sizing="content" active-color="#9ef">
    <liquid-segment value="day">Day</liquid-segment>
    <liquid-segment value="week">Week</liquid-segment>
    <liquid-segment value="month">Month</liquid-segment>
  </liquid-segmented>
</liquid-glass-stage>
```

- `liquid-slider.value` is a number. The range defaults to 0–100 with a step of 1 and starts at the midpoint. Steps are relative to `min`. Use `step="any"` for continuous values. Tap the rail or drag the thumb. Arrow keys move one step, Page Up and Page Down move ten, and Home and End select the limits.
- `liquid-segmented.value` is a string. Give each direct `liquid-segment` child a unique string `value`. Labels and icons stay in the DOM. The options form a radio group with one tab stop. Tap, drag or use the arrow keys. Home and End jump to the first and last enabled options. When the requested value is missing or disabled, the first enabled option is selected. An empty group returns an empty string.
- Set `disabled` on either control or an individual segment. Both controls follow `dir="rtl"`. Give them accessible names via `aria-label` or `aria-labelledby`. Read `event.currentTarget.value` in a native `input`, Vue `@input` or React / Next.js `onInput` handler. TypeScript exports `LiquidSliderElement`, `LiquidSegmentedElement` and `LiquidSegmentElement`.
- User edits emit bubbling, composed `input` events as the value changes. Releasing commits one `change` if the final value differs from the starting value. Escape or pointer cancellation restores the starting value, emitting a compensating `input` when necessary. Programmatic assignment is silent.

Set width and height on the host. Defaults are 220 × 44 px for sliders and 288 × 44 px for segmented controls. Set `tint` and `tint-opacity` for the rail and `active-tint` for the filled track or selected segment. A lifted indicator samples a small region of the shared WebGL canvas, including the rail. The regular lens parameters affect the indicator, including local softening via `blur-radius`. The control layers stay independent of glass merge groups.

Press the slider thumb to reveal and magnify the rail. Set `rest-frost` on the slider from 0 (clear at rest) to 1 (white cap). The default is 0.32. `magnification` controls the optical zoom from 0 to 1, independently of the pressed size. It defaults to 0.49 for sliders and 0.14 for segmented controls and 0.16 for tabs. Dragging stretches the lens along the track. Pulling beyond either end adds resistance while the value stays within range. The highlight follows the contact and fades as the lens settles.

Tap a segment to slide the indicator over from the previous selection. While at rest, hold a different option for 100 ms to grow a lens under your finger while the previous highlight fades. Release to select it, or cancel to restore the original highlight. Changing direction mid-slide preserves the current position, width and momentum. While dragging, the base shifts slightly and the nearest label grows. Labels remain live HTML and can be styled with `liquid-segment::part(label)`.

Both controls enable press motion by default. Set `spring="none"` to turn it off. Reduced motion also follows the pointer directly. The default `press-scale` for the pressed height is 1.5 for the slider and 1.35 for the segmented indicator (range 1–1.8). Adjust `spring-stretch` (0–0.25, default 0.14), `spring-stiffness` (100–900, slider 420, segmented 196) and `spring-damping` (0.3–1, slider 0.7, segmented 0.75) to tune the return.

Set `ticks` to the number of equal intervals to mark along the slider (0–100, default 0). For example, `ticks="6"` draws seven marks including both ends. Only `step` controls snapping. Add `show-value` (property `.showValue`) to show a rolling readout above the inline end of the rail. Leave one line of space above it. Continuous sliders show up to three fractional digits. Style `::part(scale)`, `::part(tick)` and `::part(value)` to change spacing, colour or units. Use `aria-valuetext` for spoken units.

## Forms and checkboxes

In [step-10.html](step-10.html), check both metadata options and select **预览提交**. The preview shows both `include` entries. Turn off **允许下载** to omit the quality slider. Select **重置** to restore the initial settings. This demo previews the browser's form data locally.

```html
<liquid-glass-stage src="lake.jpg" style="height:320px;color:white">
  <form id="share">
    <liquid-switch name="download" aria-label="Allow downloads" checked></liquid-switch>
    <liquid-slider name="quality" aria-label="Quality" min="10" max="100" step="5" value="85"></liquid-slider>
    <label>
      <liquid-checkbox name="include" value="camera" spring="press" checked></liquid-checkbox>
      Camera settings
    </label>
    <button type="submit">Share</button>
    <button type="reset">Reset</button>
  </form>
  <liquid-segmented name="days" form="share" aria-label="Link duration" value="7">
    <liquid-segment value="1">1 day</liquid-segment>
    <liquid-segment value="7">7 days</liquid-segment>
  </liquid-segmented>
</liquid-glass-stage>
```

The form controls use `ElementInternals` for native submission and `new FormData(form)`. Supply a `name` and put the control inside a form or set `form` to the form's ID. Read the owner through `control.form`. The browser omits unnamed and disabled controls, including those disabled by a fieldset. Tab bars remain independent.

| Control | Submitted value |
| --- | --- |
| `liquid-switch`, `liquid-checkbox` | The `value` string, defaulting to `on`, only while checked. |
| `liquid-slider` | The current number after clamping and snapping to the step, serialized as a string. |
| `liquid-segmented` | The selected enabled option's value. A group with no enabled option contributes no entry. |
| `liquid-select` | The selected option's value. A placeholder or an empty list contributes no entry. |

The live `checked` and `value` attributes continue to reflect edits. The first connection captures the starting `checked` state or selection value, including properties assigned before registration. Reconnecting a control preserves that starting point. Programmatic edits and `form.reset()` are silent. A reset restores the original setting using the current slider range and available options. For framework-controlled fields, also restore the bound state in the form's reset handler. See the [Vue](examples/vue/App.vue), [React](examples/react/App.tsx) and [Next.js](examples/next/app/page.tsx) examples.

The checkbox uses a native button with the checkbox role. Give it a label or `aria-label`. Click it or press Space to toggle and emit `input` followed by `change`. Set `active-tint` for the checked colour and `tint` for the unchecked colour. Add `spring="press"` for the same press and drag cancellation as a button. The exported DOM type is `LiquidCheckboxElement`.

The 26 × 26 px checkbox has continuous corners by default. Set `radius` for circular arcs or `radius="0"` for square corners. Its smaller lens defaults to 4 px strength, 5 px thickness, 0.08 inner shadow and 0.52 highlight when checked (0.72 when unchecked). It samples the surface beneath it on the shared stage canvas. Setting `merge-distance` above zero opts into the stage's shared lens and blur rendering.

The stage draws both strokes of the check through the lens. Pressure changes the bend. A quick reversal continues from the current stroke length. Merged checkboxes, forced colours and the WebGL2 fallback retain the SVG mark.

## Text and password inputs

Open [step-18.html](step-18.html) or `offline/step-18.html`. Try submitting an empty form, entering a Chinese account name, showing a password, clearing a field and resetting the form. Use invented credentials. The example validates locally and clears both fields on success. It has no authentication service and sends no form data.

```html
<liquid-glass-stage src="lake.jpg" style="height:360px;color:white">
  <form method="dialog">
    <label for="account">Account</label>
    <liquid-input size="lg" clear-label="Clear account">
      <span slot="start" aria-hidden="true">@</span>
      <input id="account" name="account" autocomplete="username" required />
    </liquid-input>
    <label for="password">Password</label>
    <liquid-input size="lg" clear-label="Clear password" show-label="Show password" hide-label="Hide password">
      <input id="password" name="password" type="password" autocomplete="current-password" required minlength="6" />
    </liquid-input>
    <button type="submit">Validate</button>
    <button type="reset">Reset</button>
  </form>
</liquid-glass-stage>
```

Put one native text-like `input` directly inside `liquid-input`. Attach the label, name, form owner, constraints, placeholder, autocomplete and accessibility attributes to the native field. The browser handles editing, selection, IME, Enter, validity and the single entry in `FormData`. Set `aria-invalid="true"` on the input for a custom error and associate its message with `aria-describedby`. A failed validation gives a short shake unless the user prefers reduced motion.

- `size` accepts `sm`, `md` (default) or `lg` for heights of 32, 40 or 48 CSS px. Set the width on the host. The optional `start` and `end` slots hold text or icons. The default glass has 0.6 px blur and a 14% white tint. The field and clear droplet use the stage's existing canvas. Without WebGL2 they use `--surface-fallback`.
- Entering text separates the clear button from the trailing edge. Composition finishes before the text area resizes. Empty, disabled and read-only inputs hide the button. Set `no-clear` to hide it permanently. Use `clear-label`, `show-label` and `hide-label` to localize the buttons. Changing password visibility preserves the selection. Resetting the form restores the default value and masks the password.
- Input and Search share a diffuse blue focus glow. Set the CSS property `--input-focus` to change its colour. The invalid field indicator takes precedence and forced-colour mode uses the system highlight.
- The exported `LiquidInputElement` exposes the native field as `.input`. Use `.focus()` to focus it and assign `.value` on the wrapper for a silent edit that also updates the glass. For changes made directly to the native field in code, dispatch a bubbling `input` event to refresh the control. `.clear()` sends a cancelable `beforeinput`, then one `input` and one `change` on a successful edit. The component keeps live values out of its HTML attributes.

## Album search

Open [step-19.html](step-19.html) or `offline/step-19.html`. Focus the empty field to see the category droplets. Type **山** to search across photos and notes, or type **晨** and press Tab to complete the title. Press Enter to open a photo with `stage.sweepTo()`. Escape brings back the query and its category. The example reads notes asynchronously from the page and works offline.

```html
<liquid-glass-stage src="/lake.jpg" style="height:480px;color:white">
  <liquid-search label="Find a photo" layers-after="500" placeholder="Search the album">
    <span slot="icon-lakes" aria-hidden="true">≈</span>
  </liquid-search>
</liquid-glass-stage>
<script>
  const search = document.querySelector('liquid-search')
  search.layers = [
    { value: 'lakes', label: 'Lakes', items: [
      { value: 'braies', label: 'Lago di Braies', image: '/lake.jpg', keywords: ['Italy'] },
    ] },
    { value: 'hills', label: 'Hills', items: [
      { value: 'mist', label: 'Misty hills', description: 'At sunrise' },
    ] },
  ]
  search.addEventListener('liquid-pick', ({ detail }) => {
    console.log(detail.layer.value, detail.item.value)
  })
</script>
```

- Assign `.layers` as an array. Give each layer a unique `value` and each item a unique `value` within its layer. A layer can provide `items`, an async `search(query, signal)` returning matching items, or both. Forward the `AbortSignal` to any network request. A new query, filter change, dismissal or removal cancels pending work. Late replies are ignored. Local title and word prefixes rank above substrings and keywords. The component keeps provider matches even when the query only appears in remote metadata.
- The native field waits for composition to finish. Arrow keys move the single highlight past disabled items. Tab or Right Arrow accepts a suggested suffix at the end of the text. Enter or a click emits one bubbling, composed `liquid-pick` event and closes the results. Escape clears the text first. With the field empty, Escape or Backspace removes the category.
- Use `.value` and `.layer` to set the query and category programmatically. Set `.layer = null` for all categories. Read `.input` for native selection and `.open` for panel visibility. `.show()` focuses the field and resumes the search, `.close()` keeps the query and category, and `.clear()` clears the text. Use `disabled` to suspend interaction and `limit` to cap the result count (default 50).
- The 48 px field shares the stage canvas. Allow space below it for the results and set `--results-height` to limit the scrollable list. While focused or hovered, the empty field waits `layers-after` milliseconds (default 2000) before separating two to four droplets if space permits. Give a layer an `icon-<value>` slot or use its initial. Search results also offer filters for matching layers. Reduced motion skips the springs and scrolling placeholder. Without WebGL2, `--surface-fallback` supplies the background.
- Localize with `label`, `placeholder`, `clear-label`, `empty-label`, `loading-label` and `error-label`. TypeScript exports `LiquidSearchElement`, `LiquidSearchLayer`, `LiquidSearchItem` and `LiquidSearchPick`. The React JSX event prop is `onliquid-pick`.

## Bottom tabs

Open [step-9.html](step-9.html) or double-click `offline/step-9.html`. Drag across **精选**, **图库**, **收藏** and **最近**. The lens follows your finger and the current page stays visible until release. Search by Chinese caption, landscape keyword or English title. The album keeps favourites and viewing history in memory until reload.

```html
<liquid-glass-stage src="lake.jpg" style="height:360px;color:white">
  <section id="photos" role="tabpanel" aria-labelledby="photos-tab">All photos</section>
  <section id="saved" role="tabpanel" aria-labelledby="saved-tab" hidden>Saved photos</section>
  <liquid-tab-bar id="albums" aria-label="Albums" value="photos" active-color="#a2faff"
    style="position:absolute;bottom:20px;left:50%;translate:-50%;width:min(90%,320px)">
    <liquid-tab id="photos-tab" value="photos" aria-controls="photos">
      <img slot="icon" src="photos.png" width="22" height="22" alt="" />Photos
    </liquid-tab>
    <liquid-tab id="saved-tab" value="saved" aria-controls="saved">
      <img slot="icon" src="bookmark.png" width="22" height="22" alt="" />Saved
    </liquid-tab>
  </liquid-tab-bar>
</liquid-glass-stage>
<script>
  const bar = document.querySelector('#albums')
  bar.addEventListener('change', () => {
    for (const panel of bar.parentElement.querySelectorAll('[role=tabpanel]')) {
      panel.hidden = panel.id !== bar.value
    }
  })
</script>
```

Give each direct `liquid-tab` a unique string `value`. The bar sets `role="tablist"`, `role="tab"`, `aria-selected` and a single tab stop. Link each tab to its panel with `aria-controls` and `aria-labelledby`. By default the application owns the panels. The optional `icon` slot sits above the label.

Changing tabs emits one bubbling, composed `input` and then `change`. Dragging across intermediate tabs only previews the indicator. Cancelling a gesture keeps the current tab. Programmatic `value` assignments are silent. Use `@input` in Vue and `onInput` in React or Next.js. TypeScript exports `LiquidTabBarElement` and `LiquidTabElement`.

Arrow keys along the bar select the next enabled tab and wrap at the ends. Horizontal movement follows RTL. Home and End select the first and last enabled tabs. Set `disabled` on a tab or the whole bar. A missing or disabled value selects the first enabled tab. A bar with no enabled tabs returns an empty string.

The horizontal bar defaults to 320 × 64 px with a 0.6 px Gaussian blur. The moving indicator samples that base from the stage canvas. Pressing a tab immediately steers the lens toward its centre. It stays lifted for at least 220 ms and starts settling within 8 px of the destination after release. Keyboard and scripted changes slide without lifting. The default spring has a 400 ms natural period (stiffness ≈ 247), damping of 0.85 and stretch of 0.09. Reserve space for the bar below scrolling HTML, as in the album demo. DOM content draws above the stage canvas.

### Options shared by segmented controls and tab bars

| Attribute | Behaviour |
| --- | --- |
| `orientation` | `horizontal` by default. `vertical` stacks options top to bottom, switches the drag axis and defaults to 144 × 192 px. |
| `sizing` | `equal` divides space evenly. `content` accounts for each label and icon. Hit areas and the moving lens follow the measured sizes. |
| `indicator` | `cell` (default) fills the option. `content` fits the glass to the label and icon along the travel axis while keeping the whole cell clickable. |
| `panels` | Opt in to managing the visibility of the elements named by the options’ `aria-controls`. Dragging previews the lens until release on both controls. |
| `active-color` | Optional `#RGB` or `#RRGGBB` foreground. The lens sweeps across plain text. Rich labels and icons using `currentColor` interpolate as the lens passes. |
| `active-tint` | Indicator colour, white by default. Set `tint` and `tint-opacity` on the host for the base. |
| `rest-frost` | Opacity of the resting indicator tint, from 0 to 1. Defaults to 0.46 on segmented controls and tabs. |

### Adaptive navigation and history

Open [step-26.html](step-26.html) or `offline/step-26.html`. Choose a landscape, then switch between the overview, field notes and five colour samples from the original photo. Back and Forward restore both choices and focus. Append `#/aurora/notes` to open the northern lights entry directly.

```html
<liquid-segmented panels indicator="content" value="summary" aria-label="Photo information">
  <liquid-segment value="summary" aria-controls="summary">Summary</liquid-segment>
  <liquid-segment value="notes" aria-controls="notes">Field notes</liquid-segment>
</liquid-segmented>
<p id="summary">Lake at noon</p>
<p id="notes" hidden>Two boats crossing in the shallows.</p>
```

Give each option a single panel ID in the same document or shadow root. With `panels` enabled, only the selected option’s panel is shown. If every option is disabled, all linked panels are hidden. Removing the attribute or disconnecting the control restores each panel’s original `hidden` attribute. If focus was inside a panel that becomes hidden, it moves to the newly selected option. Tab bars retain tab semantics and segmented controls retain radio and form semantics. Leave `panels` off for live segmented input during a drag.

In the [atlas demo](demo/atlas.js) the page writes history on `change` and reads it back with silent `.value` assignments. Components leave routing to the application. Drag cancellation and selecting the same value create no entries. When WebGL2 is unavailable the selected cell uses a CSS highlight.

## Cards and floating panels

Open [step-12.html](step-12.html). Choose a photo under **切换风景**, use **画面比例** to crop it, then select **保存壁纸** to review the result. **下载** saves a JPEG locally. The image contains only the cropped photo.

```html
<liquid-glass-stage src="lake.jpg" style="height:360px;display:grid;place-items:center">
  <liquid-card radius="28" style="padding:24px">
    <liquid-popover aria-label="Cropping" placement="top-start">
      <button type="button" slot="trigger">How does cropping work?</button>
      <p>The crop keeps the centre of the photo.</p>
      <button type="button" data-close>Got it</button>
    </liquid-popover>
    <form>
      <liquid-select name="ratio" aria-label="Aspect ratio" value="original">
        <liquid-option value="original">Original</liquid-option>
        <liquid-option value="square">Square</liquid-option>
      </liquid-select>
      <button type="reset">Reset</button>
    </form>
    <liquid-menu aria-label="Photo actions">
      <liquid-button slot="trigger">Actions</liquid-button>
      <button type="button" id="review">Review crop</button>
      <button type="button" disabled>Share</button>
    </liquid-menu>
    <liquid-dialog aria-label="Preview">
      <p id="ratio"></p>
      <button type="button" data-close autofocus>Close</button>
    </liquid-dialog>
  </liquid-card>
</liquid-glass-stage>
<script>
  document.querySelector('#review').addEventListener('click', () => {
    const form = document.querySelector('liquid-card form')
    document.querySelector('#ratio').textContent = new FormData(form).get('ratio')
    document.querySelector('liquid-menu').close()
    document.querySelector('liquid-dialog').show()
  })
</script>
```

- Set `open` or call `show()` and `close()`. Put a button in the `trigger` slot for a popover, menu or dialog. Use `data-close` on a button inside a popover or dialog. Escape returns focus to the trigger. Clicking outside dismisses the panel. A dialog uses native `showModal()` and keeps focus inside until dismissal.
- Popovers, lists and menus follow the trigger on scroll and resize. Set `placement` to `bottom-start` (default), `bottom-end`, `top-start` or `top-end`. Start and end follow the writing direction. Panels flip when space is tight and scroll when needed.
- Give each `liquid-option` a unique string value. The select defaults to the first enabled option unless a `placeholder` is supplied. In a select or menu, use arrow keys, Home, End or type the first letters to move focus. Enter and Space activate the focused item. A new selection fires `input` followed by `change`. Escape cancels navigation. Use native buttons for menu actions and attach handlers directly to them.
- Set card size and padding with CSS. Cards default to a 28 px radius and panels to 22 px. Both accept `radius`, `blur-radius`, `tint`, `tint-opacity` and the rim lighting attributes. Set `--panel-width`, `--panel-padding`, `--surface-color` and `--surface-fallback` to customise the surface. Use `::part(trigger)` for the select button and `::part(content)` for the panel's scrollable content.

### Selection, menu commands and submenus

A list or menu has one moving highlight. Pointer and keyboard navigation share it. A leading check marks the selected `liquid-option` or the menu button with `aria-current="true"`. Moving the highlight leaves the selection unchanged. Set `--menu-highlight` to customise the moving background and `--menu-path` for the parent row while a submenu is open.

```html
<liquid-menu aria-label="Photo actions">
  <button type="button" slot="trigger">More</button>
  <button type="button" data-destructive>Reset edits</button>
  <button type="button">Rotate left</button>
  <liquid-menu aria-label="Switch photo">
    <button type="button" slot="trigger">Switch photo</button>
    <button type="button" aria-current="true" data-shortcut="1">Lake</button>
    <button type="button" data-shortcut="2">Mountain</button>
  </liquid-menu>
  <hr />
  <button type="button" slot="palette" aria-checked="true">Off</button>
  <button type="button" slot="palette" aria-checked="false">Grid</button>
</liquid-menu>
```

- Nest a `liquid-menu` directly inside another menu. Its trigger becomes a row with a chevron. Hover, tap, press Enter or use Right to open it. Left or Escape returns one level. RTL swaps Left and Right. Choosing a command closes all levels. The submenu flips at an edge and replaces the parent with a back row when neither side has room.
- Use `hr` for separators, `data-destructive` for a destructive action and `data-shortcut` to display a key hint. The application handles shortcuts and updates `aria-current` or `aria-checked` on activation. In the editor, 1–4 switch photos while the submenu is open.
- Place related buttons in `slot="palette"` for a horizontal row. Up and Down enter the row at its checked choice. Left and Right move between enabled buttons. Give icon-only actions an `aria-label`. A persistent outline distinguishes the checked choice from the moving highlight.

### Popup motion

Try the three controls in [step-12.html](step-12.html). Each starts from the current trigger position and follows the side chosen by the layout, including when the panel flips above its trigger.

| Control | Default `opening` | Example | Motion |
| --- | --- | --- | --- |
| `liquid-select` | `stretch` | 画面比例 | The list pulls away on a narrowing glass neck and recoils as it separates. |
| `liquid-popover` | `morph` | 导出说明 | The trigger outline widens into the panel, then the content comes into view. |
| `liquid-menu` | `grow` | 切换风景 | The leading edge moves towards the destination before the body reaches full size. |

Set `opening` on any of these three elements to override its default, for example `<liquid-menu opening="stretch">`. Closing reverses the current motion. Calling `show()` during dismissal continues from the current shape. The trigger and panel keep their normal layout and keyboard behaviour. The stage draws the moving glass in the same WebGL2 context as the other controls. With reduced motion, forced colours, a missing trigger, an unavailable source or no WebGL2, the panel opens directly. Dialogs keep their separate modal transition.

In `stretch` mode a select reveals its options in sequence. On close the labels fade together over the first 70 ms while the glass retraces its path. The select button or grouped trigger flexes towards the returning surface and springs back on contact. A new press can interrupt the rebound.

The stage renders cards and the select button in place. Each open panel uses the same WebGL2 context and background texture. A small 2D canvas presents the rendered pixels in the browser's top layer so the panel can extend beyond the stage. The optical input is the supplied background. HTML text and controls stay interactive and remain outside that texture.

Cards, fields, selection bars, button groups, action buttons and confirmation rails use a 14% white tint and 0.6 px blur. Popups, select triggers and notifications use 42% white with 1.5 px blur. Wheel and date selection bands use 35% white. Set `tint-opacity="0"` to preserve the source colours and `blur-radius="0"` for an unfiltered centre. Text inherits the surrounding colour unless `--surface-color` is set.

## Slide confirmation, async actions and toasts

```html
<liquid-glass-stage src="/lake.jpg" style="min-height: 320px; color: white">
  <liquid-action-button reset-after="1500" success-label="Saved">Save</liquid-action-button>
  <liquid-slide-confirm threshold="0.9" reset-after="2000">Slide to export</liquid-slide-confirm>
  <liquid-toast duration="4000">Export ready</liquid-toast>
</liquid-glass-stage>
<script>
  const save = document.querySelector('liquid-action-button')
  const slide = document.querySelector('liquid-slide-confirm')
  const toast = document.querySelector('liquid-toast')
  save.action = () => savePhoto()
  slide.action = () => exportPhoto()
  slide.addEventListener('change', () => toast.show())
</script>
```

Supply your own `savePhoto` and `exportPhoto` functions. Both controls wait for the returned promise and block duplicate submissions. Success emits `change`. Failure emits `liquid-error` with the error in `event.detail` and allows another attempt. Use `pending-label`, `success-label` and `error-label` for status text. Successful actions stay locked until `reset()` or a positive `reset-after` delay in milliseconds. Resetting ignores late results. The caller remains responsible for cancelling external work.

Drag the thumb and release at or beyond `threshold` (default 0.9). Arrow keys move by 10%, Page Up and Page Down by 25%. Reaching the end confirms. End confirms immediately. Hold Enter or Space for 900 ms from the start to confirm. Home and Escape cancel. The thumb supports RTL.

Call `toast.show()` to display a message or restart its timer. The default duration is 4000 ms. Set `duration="0"` for manual dismissal. Hover, focus and a hidden document pause the timer. Use the `action` slot for a button such as Undo. Dismiss with `hide()`, Escape, the close button or a horizontal swipe. The demo stores favourites only in the current page and downloads the bundled JPEG.

## Notification centre

Open [step-22.html](step-22.html) or the standalone `offline/step-22.html`. Tap the stack or its count to expand it. Each **查看** button opens the photograph in that notification. **提取色板** samples five colours from the current photo. **模拟失败** demonstrates the error path. Clear the stack, then use **发送 3 条** to add new recommendations.

```html
<liquid-glass-stage src="/lake.jpg" style="min-height: 420px">
  <liquid-toaster duration="4500" max-visible="3" side="top" align="end" ripple></liquid-toaster>
</liquid-glass-stage>
<script>
  const queue = document.querySelector('liquid-toaster')
  queue.show('Added to favourites', {
    type: 'success', description: 'Braies',
    action: { label: 'Undo', onAction: () => removeFavourite('Braies') },
  })
  const card = queue.promise(exportPhoto(), {
    loading: 'Preparing photo', success: file => file.name + ' is ready', error: 'Export failed',
  })
</script>
```

Supply `removeFavourite` and `exportPhoto` in your application. Both `show` and `promise` return a `liquid-toast`. Use `card.hide()` to dismiss one or `queue.clear()` to dismiss the whole queue. The loading card remains until the promise settles or the user dismisses it. Settling updates the same card. Dismissed work stays dismissed. Titles and descriptions use plain text. Choose `info`, `success`, `warning` or `error`, or append an element with `slot="icon"` to the card.

The newest card sits in front. `max-visible` sets the collapsed depth from 1 to 6, with 3 by default. Expand to scroll through all `queue.count` messages. Covered cards and the expanded list pause their timers. The default lifetime is 4000 ms. Set `duration: 0` to keep a message until dismissed. F6 moves focus into or out of the queue. Escape collapses the list first, then dismisses the front card. Set `aria-label`, `expand-label`, `collapse-label` and `clear-label` to localise the controls.

Set `side` to `top` or `bottom` and `align` to `start`, `center` or `end`. Start and end follow text direction. Use `--toaster-offset` for the viewport inset. The queue shares the 42% white tint and 1.5 px blur of a standalone notification. The optional `ripple` displaces the supplied stage texture once per arrival. It stops when the wave settles and respects reduced motion. The controls remain available without WebGL2.

## Wheels and date selection

Open [step-23.html](step-23.html) or `offline/step-23.html`. Turn the location wheel to change the photo, then pick a date and time. **明早**, **周末** and **月底** set the date and time together. **确认计划** confirms the choice for this page only. Reloading clears it.

```html
<form id="plan">
  <liquid-wheel name="place" value="lake" aria-label="Location" loop>
    <liquid-option value="lake">Lake</liquid-option>
    <liquid-option value="peak">Peak</liquid-option>
    <liquid-option value="coast">Coast</liquid-option>
  </liquid-wheel>
  <liquid-date-reel name="at" aria-label="Shoot time" mode="datetime"
    value="2028-02-29T07:30" min="2028-01-01" max="2028-12-31"
    minute-step="5" hour-cycle="24"></liquid-date-reel>
  <button>Confirm</button>
  <button type="reset">Reset</button>
</form>
<script>
  const plan = document.querySelector('#plan')
  plan.addEventListener('submit', event => {
    event.preventDefault()
    for (const reel of plan.querySelectorAll('liquid-wheel, liquid-date-reel')) reel.settle()
    console.log(Object.fromEntries(new FormData(plan)))
  })
</script>
```

The wheel skips hidden and disabled options. Add `loop` to wrap around either end. The date reel submits a local calendar value without a time zone. The default `datetime` mode uses `YYYY-MM-DDTHH:mm`. Use `mode="date"` for `YYYY-MM-DD` or `mode="time"` for `HH:mm`. A 12-hour display adds an AM/PM column and still submits a 24-hour time.

The initial value defaults to the local clock. The default year range is 1900–2100. Set inclusive `min` and `max` limits in the same format as the value. A date-only limit in `datetime` mode includes the whole day. Year and month edits keep the day within the selected month. Choose a `minute-step` of 1, 5, 10, 15 or 30. Values round down and range limits round inward. An empty range or wheel contributes no form entry.

Drag and release to coast and snap, tap a row, or use the mouse wheel. Left and Right move between columns. Up and Down adjust one step, Page Up and Page Down adjust five, and Home and End select the limits. Type digits in a date or time column. Escape cancels a pending turn. Reduced motion skips coasting.

Each committed user edit emits `input` followed by `change`. Assigning `.value` or resetting the form is silent. Call `.settle()` before reading a form during motion to commit the pending target immediately. Both elements support `form`, `disabled` and `readonly`. Use `--reel-row-height` for row spacing and `::part(band)` for the centre band. Inside a stage the band shares its WebGL2 context. Without a painted stage it uses `--reel-fallback`.

## Carousel, accordion and photo details

Open [step-14.html](step-14.html) or the built `offline/step-14.html`. Swipe to a photo, tap it, then open **照片信息** to download the original JPEG. Escape closes an open panel first, then returns to the selected photo. Pressing Escape before the detail view appears cancels entry.

The demo fades the controls and glass together over the current photo. The stage uploads the destination photo once and reveals it along the moving WebGL2 lens. The page switches immediately with reduced motion or without WebGL2.

The same transition is available to callers through `stage.sweepTo(source, options)`. Pass the
current and next content containers with `from` and `to`, then update application state in
`onChange`. `direction` specifies the starting edge, `left` (default), `right`, `top` or `bottom`.
`duration` controls the moving edge in milliseconds (default 360, clamped to 0–3000).
A zero duration skips the entire transition. Animated turns also include a 155 ms fade out
and a 200 ms fade in. The optional `signal` cancels before the switch is
committed. A cancelled transition restores the previous source and containers. Overlapping calls
are ignored. The stage owns the WebGL2 edge, clipping, texture upload and cleanup, while the caller
keeps control of selection and focus.

```js
const controller = new AbortController()
stage.sweepTo(nextImage, {
  from: currentView,
  to: nextView,
  direction: 'left',
  signal: controller.signal,
  onCancel() {
    currentButton.focus()
  },
  onChange() {
    selected = nextIndex
    nextButton.focus()
  },
})
```

With reduced motion, unavailable WebGL2 or an unloaded source, the source and containers switch
synchronously and `onChange` still runs once. `onCancel` runs only when an unfinished transition
is cancelled, after the previous source and containers have been restored. The React example
includes a second stage that uses
the same public method with two canvas scenes.

```html
<liquid-glass-stage src="/landscape.jpg" style="min-height:640px;color:white">
  <liquid-carousel index="0" aria-label="Landscape photos">
    <button type="button">
      <img src="/photos/misty-hills.jpg" alt="Misty hills" />
    </button>
    <button type="button">
      <img src="/photos/afterglow.jpg" alt="Afterglow" />
    </button>
  </liquid-carousel>

  <liquid-accordion aria-label="Photo details">
    <liquid-accordion-item value="note">
      <span slot="label">Notes</span>
      <p>The light reached the ridge just before sunset.</p>
    </liquid-accordion-item>
    <liquid-accordion-item value="info">
      <span slot="label">Photo information</span>
      <p>JPEG · 2400 × 1600 px</p>
    </liquid-accordion-item>
  </liquid-accordion>
</liquid-glass-stage>
```

`liquid-carousel` assigns one slide to each direct child. Read the zero-based `index` or assign it silently. User navigation and calls to `previous()` or `next()` emit a bubbling, composed `change` event when the index changes. Set `--slide-size` on the carousel to adjust the slide width or, in vertical mode, its height.

Click a neighbouring slide to select it first. ArrowLeft and ArrowRight navigate a horizontal row. ArrowUp and ArrowDown navigate a vertical column. Home and End select the first and last slides. Focus follows a slide button so Enter activates the newly selected photo. Text fields keep their editing keys. Set `dir="rtl"` to reverse horizontal navigation. Drag along the slide axis and release to commit. Escape or pointer cancellation restores the current slide.

`liquid-accordion` exposes the selected item through its `value` property and attribute. Assign an item value or an empty string to open or close a panel. User changes emit a bubbling, composed `change` event. Each direct `liquid-accordion-item` needs a string `value`, accepts `disabled`, and uses a `label` slot for its collapsed title. By default only one item opens at a time. ArrowUp, ArrowDown, Home and End move between enabled labels. Escape closes the open item and returns focus to its trigger.

Full accordion transitions take 450 ms. Reversing partway through shortens the return in proportion to the distance travelled. Both components respect reduced motion. The accordion and carousel controls share the stage background with a 0.6 px blur and 14% white tint by default. Apply `blur-radius` to the item or carousel to adjust it. TypeScript exports `LiquidCarouselElement` and `LiquidAccordionElement`, and the React JSX declarations include both custom elements.

### Vertical album, progress and confirmation

Open [step-24.html](step-24.html) or `offline/step-24.html`. Swipe up or down on a photograph, use the trackpad or tap the arrows. The bar beside the photo shows how much of the current interval has elapsed. Open several detail tiles to see a note, the actual image dimensions and six colours sampled from the photograph. Tap the central photo for the large view. Removing a photo affects this page only. **全部恢复** brings back the original order.

```html
<liquid-carousel orientation="vertical" interval="8000" playing aria-label="Album"
  style="--carousel-height: 460px; --slide-size: 280px">
  <button>Lake</button>
  <button>Ridge</button>
  <button>Forest</button>
</liquid-carousel>
<liquid-accordion variant="tiles" multiple value="note info">
  <liquid-accordion-item value="note">
    <span slot="label">Field notes</span>Early morning on the lake
  </liquid-accordion-item>
  <liquid-accordion-item value="info">
    <span slot="label">Photo details</span>JPEG, 2200 × 1467 px
  </liquid-accordion-item>
</liquid-accordion>
```

Use `orientation="vertical"` to put the page indicators and arrows on opposite sides of the photos. Both use the same WebGL2 stage. The default height is `32rem`. Set `--carousel-gap` to adjust the distance from the controls. Small trackpad movements move the slides directly. The carousel ignores residual motion after a page turn and releases outward scrolling at the ends. Browser zoom and cross-axis scrolling remain available.

Set `interval` in milliseconds to show the play button and `playing` to start on load. Without an explicit interval, `play()` uses 5000 ms. The read-only `progress` runs from 0 to 1. `pause()` keeps the elapsed time, and `play()` resumes it. Playback also waits during a gesture, while the pointer or focus is on a slide, while the carousel is offscreen and while the document is hidden. A new selection starts a fresh interval. Playback returns to the first slide after the last one. Reduced motion turns off automatic start and skips spring motion.

`variant="tiles"` keeps the labels visible. Closed neighbours meet along a straight edge and separate as an item opens. `multiple` works with either layout. Use space-separated keys in `value` or assign an array to `.values`. In multiple mode, use keys without spaces. `.values` returns enabled open keys in document order and `.value` returns the first one. Escape closes only the focused item.

```html
<button id="remove">Remove photo</button>
<liquid-dialog id="question" alert aria-label="Remove this photo?">
  <p>Remove this photo from the album?</p>
  <button data-close>Cancel</button>
  <button data-close="confirm">Remove</button>
</liquid-dialog>
<script>
  const question = document.querySelector('#question')
  document.querySelector('#remove').onclick = async () => {
    if (await question.confirm()) removeCurrentPhoto()
  }
</script>
```

Supply `removeCurrentPhoto` in your application. `confirm()` opens a native modal with the `alertdialog` role, focuses the cancel action and ignores backdrop clicks. Only `data-close="confirm"` resolves `true`. Cancel, Escape, `close()` and removal from the document resolve `false`. Repeated calls while awaiting an answer return the same promise. Use the `alert` attribute for the same focus and dismissal behaviour with a declarative trigger or `show()`. Ordinary dialogs keep their existing light dismissal.

### Mobile sheet, dock and quick actions

Open [step-25.html](step-25.html) or `offline/step-25.html`. Drag the sheet handle to peek, half or full height. Hover or focus a dock item to enlarge it while neighbours make room. Open the floating action button to reveal its actions, then choose one or press Escape to return.

```html
<liquid-sheet snap="peek" style="--sheet-peek:150px;--sheet-half:52dvh;--sheet-full:calc(100dvh - 24px)">
  <h2>Route details</h2>
</liquid-sheet>
<liquid-dock aria-label="Route stops">
  <button type="button" aria-current="true">Lake</button>
  <button type="button">Forest</button>
</liquid-dock>
<liquid-fab aria-label="Quick actions">
  <button slot="action" type="button">Save</button>
</liquid-fab>
```

Set the sheet's `snap` to `peek`, `half` or `full`, with matching `--sheet-*` heights. Its `expand()` and `collapse()` methods move between stops. The handle supports pointer dragging and Arrow, Home and End keys. The dock enlarges one hovered or focused item at a time. `liquid-fab.open` controls the action fan. Escape closes it and restores focus. All three share the stage WebGL2 context and keep controls usable without it.

## Build and test

```sh
npm test
npm run test:frameworks
npm pack
```

Vite builds IIFE and ESM files in `dist/`, with TypeScript declarations. The runtime has no JavaScript package dependencies. Browser tests use Playwright and SwiftShader to inspect the rendered WebGL pixels, SDF clipping, Gaussian falloff on both axes, DOM sharpness, texture reuse, DPR, redraw scheduling, video frames, context cleanup and normal-motion gallery transitions. JSX declarations are checked by TypeScript. The framework suite installs, builds and exercises all three framework examples.

Demo photos are not included in the package. [Unsplash licence](https://unsplash.com/license).
