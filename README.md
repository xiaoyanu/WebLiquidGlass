# WebLiquidGlass

A WebGL2-first TypeScript library built with native Web Components. Each `<liquid-glass-stage>` owns one shared canvas and WebGL2 context. `<liquid-glass>` declares a lens and keeps arbitrary HTML content in the DOM above the canvas. Background images, video and canvases must be explicitly supplied. The renderer never reads ordinary DOM. There is no SVG filter, CSS backdrop-filter, WebGL compatibility fallback or runtime library dependency.

The effect is being developed one verified layer at a time. The current first step implements rounded-rectangle signed-distance geometry and a refracted edge using Snell's law. The Gaussian blur, chromatic aberration, lighting and material, spring animation, and smooth-min blending remain unimplemented. The reference is [AndroidLiquidGlass](https://github.com/Kyant0/AndroidLiquidGlass), Apache-2.0. Geometry and shader code are independently authored.

## Try step one

Use Node.js 22.13 or newer.

```sh
npm ci
npm run dev
```

The home page includes an image picker, a checkerboard backdrop, controls for lens strength, edge thickness and radius, a hold-to-compare control, and mobile layout. To open a completely offline copy, run `npm run build` and double-click `offline/step-1.html`. The single-lens reference is [examples/html/index.html](examples/html/index.html).

## HTML

Use the IIFE build from a script tag. Define the stage's size in CSS and explicitly provide its source.

```html
<script defer src="./dist/liquid-glass.iife.js"></script>
<liquid-glass-stage src="/landscape.jpg" style="display:block;width:800px;height:500px">
  <liquid-glass
    radius="48"
    strength="44"
    thickness="40"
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

## Step-one lens attributes

| Attribute   | Default                                  | Effect                                                                                           |
| ----------- | ---------------------------------------- | ------------------------------------------------------------------------------------------------ |
| `radius`    | 40 px on a glass lens, 999 px on buttons | Rounded-rectangle SDF corner radius.                                                             |
| `strength`  | 30 px on a lens, 9 px on controls        | Maximum ray travel across the source image. Zero bypasses refraction.                            |
| `thickness` | 32 px on a lens, 10 px on controls       | Width of the curved rim between the glass edge and the clear interior. Zero bypasses refraction. |

Numeric values are CSS pixels. Per-element attributes update automatically. ResizeObserver tracks stage and lens boxes. Positions and styles are reconciled at the next paint. Images refresh on their load and resize events. Video frames update with requestVideoFrameCallback. Static content is rendered only after a change. Rendering pauses when the document becomes hidden. Removing a stage cancels scheduled work, disconnects observers, releases its GPU resources and loses its WebGL context.

The current demo does not apply a tint, blur, lighting, edge color, or spring animation. Content is an ordinary slot above the canvas, so it is neither read nor refracted.

## Build and test

```sh
npm test
npm pack
```

Vite builds IIFE and ESM files in `dist/`, with TypeScript declarations. The runtime has no JavaScript package dependencies. Browser tests use Playwright and SwiftShader to inspect the rendered WebGL pixels, SDF corner clipping, DOM sharpness, independent moving lenses, DPR, redraw scheduling, video frames and context cleanup. JSX declarations are checked by TypeScript. `npm run build` also generates the offline demo.

Demo photos are not included in the package. [Unsplash licence](https://unsplash.com/license).
