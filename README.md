# WebLiquidGlass

A WebGL2-first TypeScript library built with native Web Components. Each `<liquid-glass-stage>` owns one shared canvas and WebGL2 context. `<liquid-glass>` declares a lens and keeps arbitrary HTML content in the DOM above the canvas. Background images, video and canvases must be explicitly supplied. The renderer never reads ordinary DOM. There is no SVG filter, CSS backdrop-filter, WebGL compatibility fallback or runtime library dependency.

Step one implements rounded-rectangle signed-distance geometry and a refracted edge using Snell's law. Step two adds a separable Gaussian blur behind each lens. Step three adds chromatic aberration along the curved rim. Step four adds directional highlights, inner and outer shadows, and tint. Step five adds spring motion for pressing, dragging and releasing glass. The reference is [AndroidLiquidGlass](https://github.com/Kyant0/AndroidLiquidGlass), Apache-2.0. Geometry and shader code are independently authored.

## Try the demos

Use Node.js 22.13 or newer.

```sh
npm ci
npm run dev
```

The home page opens step five. Press and drag the glass, then release it. Under **弹簧动效**, lower the damping ratio to 0.35 for extra bounce or raise it to 1 for critical damping. Choose **关闭弹簧** to move the lens directly and leave it where you drop it. **恢复弹簧** returns it to the centre. Use **光影材质** for the light dial and **透镜参数** for the optics. Hold **按住查看原图** to see the original background. Append `?step=1` through `?step=4` to the dev URL for previous steps.

Run `npm run build` to generate five standalone demos. Double-click `offline/step-5.html` for spring motion, `offline/step-4.html` for lighting, `offline/step-3.html` for edge dispersion, `offline/step-2.html` for blur or `offline/step-1.html` for refraction. Each includes the example images and IIFE bundle. The minimal HTML example is [examples/html/index.html](examples/html/index.html).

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

`HTMLImageElement`, `HTMLVideoElement`, and `HTMLCanvasElement` are supported. A video must be playing to supply new frames. An `src` URL loads an image and opts into anonymous CORS. Cross-origin servers must allow it. Canvases tainted by cross-origin pixels cannot be uploaded. Upload or shader errors emit a bubbling, composed `liquid-error` event. The stage's `dpr` attribute is configurable up to 2.

## Vue 3, React and Next.js

All frameworks use the same stage API. Set a source after the component mounts. Three runnable examples are provided under `examples/vue`, `examples/react` and `examples/next`. Each example lists its own framework dependencies and imports the local package with `file:../..`. Run `npm run build` from the repository root before installing a demo.

Vue projects add Vue's custom-element compiler option for tags prefixed with `liquid-`. React projects import `liquid-glass-elements/react` for JSX declarations. The App Router example uses `'use client'` for media setup. Importing or server rendering the ESM entry is safe when `window` is absent. Actual WebGL resources are created when the stage is connected in a browser.

## Lens attributes

| Attribute      | Default                                  | Effect                                                                                                    |
| -------------- | ---------------------------------------- | --------------------------------------------------------------------------------------------------------- |
| `radius`       | 40 px on a glass lens, 999 px on buttons | Rounded-rectangle SDF corner radius.                                                                      |
| `strength`     | 30 px on a lens, 9 px on controls        | Maximum ray travel across the source image. Zero bypasses refraction.                                     |
| `thickness`    | 32 px on a lens, 10 px on controls       | Width of the curved rim. Zero bypasses refraction.                                                        |
| `blur-radius`  | 0 px on all elements                     | Gaussian standard deviation in CSS pixels, clamped to 0–24. The step-two demo starts at 3 px.             |
| `dispersion`   | 0 px on all elements                     | Maximum red-to-blue sampling distance in CSS pixels, clamped to 0–12. The step-three demo starts at 3 px. |
| `light-angle`  | 315°                                     | Direction towards the light, clockwise from the top. 90° is right. Angles wrap every 360°.                |
| `highlight`    | 0                                        | Rim reflection intensity, clamped to 0–1.                                                                 |
| `inner-shadow` | 0                                        | Shadow intensity just inside the rim, clamped to 0–1.                                                     |
| `outer-shadow` | 0                                        | Contact and projected shadow intensity, clamped to 0–1.                                                   |
| `tint`         | None                                     | Lens colour in `#RGB` or `#RRGGBB`. Missing or invalid colours disable tint.                              |
| `tint-opacity` | 0.08 with a valid tint                   | Colour mix amount, clamped to 0–1. Set to 0 for colourless glass.                                         |

Lighting and tint are opt-in on each lens, button or switch. The step-four demo uses 90% highlight, 16% inner shadow, 6% outer shadow and 4% ice blue. Highlights follow the rim normals, and the projected shadow falls away from the light. The stage draws all outer shadows before the glass surfaces. Adjusting the light or tint on a static image reuses the blurred background.

The shader approximates dispersion by keeping green on the original refracted ray and shifting red and blue in opposite directions along the SDF normal. The separation fades to zero at the flat centre and is limited to half the optical depth. With `strength="0"` or `thickness="0"` the rim has no colour separation. Changing `dispersion` alone reuses the existing blur textures.

Set `blur-radius` on `<liquid-glass>`, `<liquid-button>` or `<liquid-switch>`. The hyphenated name avoids the built-in `HTMLElement.blur()` focus method in framework bindings. Setting `strength="0"` keeps the blur active. Setting `blur-radius="0"` preserves the original refraction.

The stage filters the background horizontally and then vertically into offscreen WebGL2 framebuffers. Lenses with the same blur radius share one result. Moving a lens over a static background reuses the filtered texture. Larger kernels sample a lower mip level. The final SDF pass keeps the refracted rim sharper than the centre. Only outer shadows extend beyond the lens. With no visible blur, the stage releases the blur targets and skips both passes.

Distances are measured in CSS pixels. Per-element attributes update automatically. ResizeObserver tracks stage and lens boxes. Positions and styles are reconciled at the next paint. Images refresh on their load and resize events. Video frames update with requestVideoFrameCallback. Static content is rendered only after a change. Rendering pauses when the document becomes hidden. Removing a stage cancels scheduled work, disconnects observers, releases its GPU resources and loses its WebGL context.

## Press and drag

Add `spring="drag"` to a lens to let the pointer pull it within its parent's bounds. The lens follows the pointer, stretches with velocity and returns to its layout position on release. You can grab it again during the return. With `tabindex="0"` (JSX `tabIndex={0}`), hold an arrow key to pull the lens or press Space or Enter to compress it. Drag gestures reserve touch input on the lens.

Use `spring="press"` on a lens, button or switch for compression without dragging. Nested interactive controls keep their normal click and keyboard behaviour. Omit `spring` to leave the element static.

| Attribute          | Default | Range   | Effect                                                      |
| ------------------ | ------- | ------- | ----------------------------------------------------------- |
| `press-scale`      | 0.95    | 0.85–1  | Scale while held. Set to 1 to disable compression.          |
| `spring-stretch`   | 0.06    | 0–0.15  | Velocity-dependent stretch during drag and return.          |
| `spring-stiffness` | 320     | 100–900 | Higher stiffness gives a faster response.                   |
| `spring-damping`   | 0.56    | 0.3–1   | Damping ratio on release. Lower values give more overshoot. |

The stage advances the spring before measuring each lens for the WebGL pass. The HTML and glass share the same geometry, and static backgrounds reuse the blur textures. The stage stops requesting animation frames once motion settles. With reduced motion enabled, dragging follows the pointer directly and release resets the position immediately. A hidden document cancels the gesture. Smooth-min blending is reserved for step six.

## Build and test

```sh
npm test
npm run test:frameworks
npm pack
```

Vite builds IIFE and ESM files in `dist/`, with TypeScript declarations. The runtime has no JavaScript package dependencies. Browser tests use Playwright and SwiftShader to inspect the rendered WebGL pixels, SDF clipping, Gaussian falloff on both axes, DOM sharpness, texture reuse, DPR, redraw scheduling, video frames and context cleanup. JSX declarations are checked by TypeScript. The framework suite installs, builds and exercises all three framework examples.

Demo photos are not included in the package. [Unsplash licence](https://unsplash.com/license).
