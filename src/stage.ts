import { createRenderer, type GlassSource, type Lens, type PanelLens } from './renderer.js'
import { contacts, createSprings, lensSelector } from './spring.js'
import { isAsyncButton } from './controls.js'
import { ToggleMotion } from './toggle.js'
import { resetSelectionLabel, selections } from './selection.js'
import { SelectionMotion } from './selection-motion.js'
import { surfaces } from './surfaces.js'
import { popupStages } from './popup-motion.js'
import { slideInputs } from './slide-confirm.js'
import { ActionMotion, CheckMotion, SlideMotion } from './action-motion.js'
import { inputFields } from './input.js'
import { searchFields } from './search-motion.js'
import { badges } from './badge.js'
import { drawFab } from './fab.js'
import { observeMaterial, resolveMaterial, type Material } from './material.js'
import { createPressure } from './pressure.js'

export interface LiquidGlassStageElement extends HTMLElement {
  readonly renderCount: number
  source: GlassSource | null
  invalidate(): void
  sweepTo(source: GlassSource, options: LiquidGlassSweepOptions): boolean
}

export interface LiquidGlassSweepOptions {
  direction?: 'left' | 'right' | 'top' | 'bottom'
  /** Duration of the moving edge in milliseconds, excluding exit and entry. */
  duration?: number
  from: HTMLElement
  to: HTMLElement
  signal?: AbortSignal
  onCancel?: () => void
  onChange?: () => void
}

interface SweepState {
  source: GlassSource | null
  target: GlassSource
  from: HTMLElement
  to: HTMLElement
  direction: NonNullable<LiquidGlassSweepOptions['direction']>
  duration: number
  onCancel?: () => void
  onChange?: () => void
  exit: Animation
  fade: Animation
  motion?: Animation
  frame: number
  width: number
  height: number
  abort?: () => void
}

// Derive both the clip and the lens from the same eased position. The lens
// extends past each corner so only the leading straight edge is visible.
function sweepEdge(state: SweepState) {
  const { width, height, direction } = state
  const vertical = direction === 'top' || direction === 'bottom'
  const forward = direction === 'left' || direction === 'top'
  const length = vertical ? height : width
  const progress = state.motion!.effect!.getComputedTiming().progress ?? 0
  const travel = (length + 150) * progress - 75
  const origin = forward ? travel - length - 200 : length - travel
  const inset = Math.max(0, length - travel) + 'px'
  const sides = ['0', '0', '0', '0']
  sides[{ left: 1, right: 3, top: 2, bottom: 0 }[direction]] = inset
  return { x: vertical ? -100 : origin, y: vertical ? origin : -100,
    clip: 'inset(' + sides.join(' ') + ')' }
}

interface SweepEntry {
  canvas: HTMLCanvasElement
  view: HTMLElement
  animations: Animation[]
}

// Built-in optics apply only to fields left unset by the element, its stage and configure().
const glassOptics = { radius: 40, strength: 30, thickness: 32, highlight: 0, innerShadow: 0, outerShadow: 0, blur: 0, whiteTint: 0 }
const controlOptics = { radius: 999, strength: 9, thickness: 10, highlight: 0.9, innerShadow: 0.16, outerShadow: 0.06, blur: 0, whiteTint: 0 }
const badgeOptics = { ...controlOptics, strength: 2.5, thickness: 6, highlight: 0.52, innerShadow: 0.08 }
const fieldOptics = { radius: 999, strength: 15, thickness: 13, highlight: 1, innerShadow: 0.18, outerShadow: 0.11, blur: 0.6, whiteTint: 0.14 }
const selectionOptics = { ...fieldOptics, strength: 20, thickness: 15, innerShadow: 0.26, blur: 0, whiteTint: 0 }
const panelOptics = { ...fieldOptics, radius: 22, blur: 0 }
const popupOptics = { ...panelOptics, blur: 1.5, whiteTint: 0.42 }
const reelOptics = { ...panelOptics, strength: 9, thickness: 10, whiteTint: 0.35 }
// Only the default can be negative. User-supplied radii select ordinary
// rounded corners, including a square corner at zero.
const checkboxOptics = { ...controlOptics, radius: -1, strength: 4, thickness: 5, highlight: 0.72, innerShadow: 0.08, whiteTint: 0.14 }
const checkedOptics = { ...checkboxOptics, highlight: 0.52 }

function numberAttr(el: Element, key: string, fallback: number, max: number) {
  const raw = el.getAttribute(key)?.trim()
  return raw && Number.isFinite(+raw) ? Math.min(max, Math.max(0, +raw)) : fallback
}

function readTint(el: Element, material: Material, active = false, whiteTint = 0): Lens['tint'] {
  let hex: string | undefined = active ? material.activeTint : material.tint
  const badge = el.localName === 'liquid-badge'
  if (!hex || !/^#([\da-f]{3}|[\da-f]{6})$/i.test(hex)) {
    if (badge) return [50 / 255, 145 / 255, 1, material.tintOpacity ?? 0.84]
    if (!active && (el.localName === 'liquid-switch' || el.localName === 'liquid-slider')) {
      const alpha = material.tintOpacity ?? 1
      return getComputedStyle(el).colorScheme.startsWith('dark')
        ? [52 / 255, 53 / 255, 59 / 255, alpha]
        : [198 / 255, 197 / 255, 201 / 255, alpha]
    }
    if (!active) return whiteTint ? [1, 1, 1, material.tintOpacity ?? whiteTint] : [0, 0, 0, 0]
    if (el.localName === 'liquid-slide-confirm' || el.localName === 'liquid-checkbox')
      return [0, 145 / 255, 1, 1]
    if (el.localName === 'liquid-tab-bar') return [1, 1, 1, 1]
    return [50 / 255, 145 / 255, 1, 1]
  }
  if (hex.length === 4) hex = hex.replace(/[\da-f]/gi, '$&$&')
  const rgb = parseInt(hex.slice(1), 16)
  return [
    (rgb >> 16) / 255,
    ((rgb >> 8) & 255) / 255,
    (rgb & 255) / 255,
    active ? 1 : material.tintOpacity ?? (badge ? 0.84 : 0.08),
  ]
}

function dimensions(source: GlassSource | null): [number, number] {
  if (!source) return [0, 0]
  if (source instanceof HTMLVideoElement)
    return source.readyState >= 2 ? [source.videoWidth, source.videoHeight] : [0, 0]
  if (source instanceof HTMLImageElement)
    return source.complete ? [source.naturalWidth, source.naturalHeight] : [0, 0]
  return [source.width, source.height]
}

export function defineStage() {
  class Stage extends HTMLElement implements LiquidGlassStageElement {
    static observedAttributes = ['src', 'dpr']
    private canvas?: HTMLCanvasElement
    private renderer?: ReturnType<typeof createRenderer>
    private media: GlassSource | null = null
    private frame = 0
    private videoFrame?: number
    private sourceDirty = true
    private previous = ''
    private renders = 0
    get renderCount() { return this.renders }
    private pressure?: ReturnType<typeof createPressure>
    private lenses: Element[] = []
    private painted = new Set<Element>()
    private slides = new WeakMap<Element, ToggleMotion>()
    private checks = new WeakMap<Element, CheckMotion>()
    private confirmations = new WeakMap<Element, SlideMotion>()
    private actions = new WeakMap<Element, ActionMotion>()
    private indicators = new WeakMap<Element, SelectionMotion>()
    private reduced = matchMedia('(prefers-reduced-motion: reduce)')
    private resize = new ResizeObserver(() => this.schedule())
    private mutation = new MutationObserver((records) => {
      if (records.some((r) => r.type === 'childList')) this.collect()
      this.schedule()
    })
    private events?: AbortController
    private springs?: ReturnType<typeof createSprings>
    private mediaEvents?: AbortController
    private sourceMutation?: MutationObserver
    private sweep?: SweepState
    private sweepEnter?: SweepEntry
    private ripple?: { item: HTMLElement; x: number; y: number; start: number }

    constructor() {
      super()
      popupStages.set(this, () => !!this.renderer && dimensions(this.media).every(n => n > 0))
      this.attachShadow({ mode: 'open' }).innerHTML = `<style>
        :host {display:block;position:relative;isolation:isolate}
        canvas {position:absolute;inset:0;width:100%;height:100%;z-index:-1;pointer-events:none}
      </style><slot></slot>`
    }

    connectedCallback() {
      // Frameworks may assign the property before the custom element upgrades.
      if (Object.hasOwn(this, 'source')) {
        const source = this.source
        Reflect.deleteProperty(this, 'source')
        this.source = source
      }
      const canvas = (this.canvas = document.createElement('canvas'))
      canvas.setAttribute('aria-hidden', 'true')
      this.shadowRoot!.prepend(canvas)
      this.events = new AbortController()
      const { signal } = this.events
      observeMaterial(this.schedule, signal)
      this.springs = createSprings(this, signal, this.schedule)
      this.pressure = createPressure(this, signal, this.schedule)
      canvas.addEventListener(
        'webglcontextlost',
        (event) => {
          event.preventDefault()
          this.finishSweep(false)
          this.stop()
          this.renderer = undefined
          this.clearSurfaces()
        },
        { signal },
      )
      canvas.addEventListener('webglcontextrestored', () => this.init(), { signal })
      window.addEventListener('resize', this.schedule, { signal })
      window.addEventListener('scroll', () => {
        if (this.lenses.some(el => el.localName === 'liquid-sheet')) this.schedule()
      }, { passive: true, signal })
      this.addEventListener('scroll', this.schedule, { capture: true, signal })
      this.addEventListener('liquid-slide', this.schedule, { signal })
      this.addEventListener('liquid-ripple', e => {
        const item = e.target
        if (!(item instanceof HTMLElement) || item.closest('liquid-glass-stage') !== this ||
          !this.renderer || !this.media || this.reduced.matches || document.hidden) return
        const box = item.getBoundingClientRect()
        const stage = canvas.getBoundingClientRect()
        this.ripple = { item, x: box.left + box.width / 2 - stage.left,
          y: box.top + box.height / 2 - stage.top, start: performance.now() }
        this.schedule()
      }, { signal })
      this.reduced.addEventListener('change', () => {
        this.finishSweep(false)
        this.schedule()
      }, { signal })
      document.addEventListener(
        'visibilitychange',
        () => {
          if (document.hidden) this.stop()
          else {
            if (this.media instanceof HTMLVideoElement) this.invalidate()
            else this.schedule()
            this.watchVideo()
          }
        },
        { signal },
      )
      this.mutation.observe(this, {
        childList: true,
        subtree: true,
        attributes: true,
        characterData: true,
      })
      this.collect()
      this.listen()
      this.init()
    }

    disconnectedCallback() {
      this.cancelSweep()
      this.stop()
      this.events?.abort()
      this.springs = undefined
      this.pressure = undefined
      this.mediaEvents?.abort()
      this.sourceMutation?.disconnect()
      this.resize.disconnect()
      this.mutation.disconnect()
      this.lenses = []
      this.painted.clear()
      this.slides = new WeakMap()
      this.checks = new WeakMap()
      this.confirmations = new WeakMap()
      this.actions = new WeakMap()
      this.indicators = new WeakMap()
      this.renderer?.dispose()
      this.renderer = undefined
      this.canvas?.remove()
      this.canvas = undefined
    }

    attributeChangedCallback(name: string, old: string | null, value: string | null) {
      if (old === value) return
      if (name === 'src') {
        if (!value) {
          this.source = null
          return
        }
        const img = new Image()
        img.crossOrigin = 'anonymous'
        this.source = img
        img.src = value
      } else this.schedule()
    }

    get source() {
      return this.media
    }
    set source(value: GlassSource | null) {
      this.cancelSweep()
      this.setMedia(value)
    }
    private setMedia(value: GlassSource | null) {
      if (
        value !== null &&
        !(
          value instanceof HTMLImageElement ||
          value instanceof HTMLVideoElement ||
          value instanceof HTMLCanvasElement
        )
      )
        throw new TypeError('Expected an image, video or canvas')
      this.stop()
      this.mediaEvents?.abort()
      this.sourceMutation?.disconnect()
      this.media = value
      if (this.canvas) this.listen()
      this.invalidate()
    }

    sweepTo(source: GlassSource, options: LiquidGlassSweepOptions) {
      if (this.sweep || options.signal?.aborted) return false
      this.sweepEnter?.animations.forEach(animation => animation.cancel())
      this.sweepEnter = undefined
      if (this.canvas) this.canvas.style.opacity = ''
      const side = options.direction
      const direction = side === 'right' || side === 'top' || side === 'bottom' ? side : 'left'
      const requested = options.duration ?? 360
      const duration = Number.isFinite(requested) ? Math.min(3000, Math.max(0, requested)) : 360
      const from = options.from
      const to = options.to
      const direct = () => {
        if (this.media !== source) this.setMedia(source)
        from.hidden = true
        from.inert = true
        to.hidden = false
        to.inert = false
        options.onChange?.()
      }
      if (
        this.reduced.matches || !duration ||
        !this.renderer ||
        !this.canvas ||
        !dimensions(this.media)[0] ||
        !dimensions(source)[0]
      ) {
        direct()
        return true
      }
      // draw() measures CSS pixels with subpixel precision as well.
      const { width, height } = this.canvas.getBoundingClientRect()
      if (!width || !height) {
        direct()
        return true
      }
      from.inert = true
      const opacity = +getComputedStyle(from).opacity
      const exit = from.animate({ opacity: [opacity, 0] }, { duration: 155, fill: 'forwards' })
      const fade = this.canvas.animate({ opacity: [1, 0] }, { duration: 155, fill: 'forwards' })
      const state: SweepState = {
        source: this.media,
        target: source,
        from,
        to,
        direction,
        duration,
        onCancel: options.onCancel,
        onChange: options.onChange,
        exit,
        fade,
        frame: 0,
        width,
        height,
      }
      this.sweep = state
      const cancel = () => this.cancelSweep()
      if (options.signal) {
        options.signal.addEventListener('abort', cancel, { once: true })
        state.abort = () => options.signal?.removeEventListener('abort', cancel)
      }
      exit.onfinish = () => this.startReveal(state)
      this.schedule()
      return true
    }

    private startReveal(state: SweepState) {
      if (this.sweep !== state || !this.canvas) return
      state.from.style.visibility = 'hidden'
      if (this.media !== state.target) this.setMedia(state.target)
      state.fade.cancel()
      // The WebGL lens and the reveal read this animation's eased progress.
      // Keeping both in stage coordinates avoids reading a second DOM box.
      // The keyframes leave the canvas visible; it is clipped per frame.
      state.motion = this.canvas.animate(
        { opacity: [1, 1] },
        { duration: state.duration, easing: 'cubic-bezier(.333333,0,.666667,1)', fill: 'both' },
      )
      state.motion.id = 'liquid-sweep'
      this.drawSweep(state)
      state.motion.onfinish = () => this.finishSweep()
      this.followSweep(state)
    }

    private drawSweep(state: SweepState) {
      if (this.sweep !== state || !this.canvas || !state.motion) return
      if (state.motion.playState === 'finished') {
        this.finishSweep()
        return
      }
      this.draw(performance.now())
    }

    private followSweep(state: SweepState) {
      state.frame = requestAnimationFrame(() => {
        state.frame = 0
        if (this.sweep !== state) return
        this.drawSweep(state)
        this.followSweep(state)
      })
    }

    private cancelSweep() {
      const state = this.sweep
      this.sweepEnter?.animations.forEach(animation => animation.cancel())
      this.sweepEnter = undefined
      if (!state) return
      cancelAnimationFrame(state.frame)
      state.abort?.()
      state.exit.cancel()
      state.fade.cancel()
      state.motion?.cancel()
      this.sweep = undefined
      if (this.canvas) {
        this.canvas.style.clipPath = ''
        this.canvas.style.opacity = ''
      }
      state.from.hidden = false
      state.from.inert = false
      state.from.style.visibility = ''
      state.to.hidden = true
      state.to.inert = true
      state.to.style.visibility = ''
      if (this.media !== state.source) this.setMedia(state.source)
      state.onCancel?.()
    }

    invalidate() {
      // Canvas pixels are external state. Call this after drawing a new frame.
      // Geometry and DOM changes only schedule a render and do not re-upload it.
      this.sourceDirty = true
      this.schedule()
    }

    private init() {
      try {
        this.renderer = createRenderer(this.canvas!)
        this.invalidate()
        this.watchVideo()
      } catch (error) {
        this.report(error)
      }
    }
    private report(error: unknown) {
      this.clearSurfaces()
      this.dispatchEvent(
        new CustomEvent('liquid-error', { detail: error, bubbles: true, composed: true }),
      )
    }
    private clearSurfaces() {
      for (const box of this.painted) box.removeAttribute('data-painted')
      this.painted.clear()
      for (const el of this.lenses) {
        const surface = surfaces.get(el)
        selections.get(el)?.labels?.forEach(resetSelectionLabel)
        if (isAsyncButton(el) || el.localName === 'liquid-slide-confirm') el.removeAttribute('data-painted')
        const slide = slideInputs.get(el)
        if (slide) slide.label.style.clipPath = ''
        surface?.motion?.finish()
        surface?.box.removeAttribute('data-painted')
        surface?.trigger?.removeAttribute('data-painted')
      }
    }
    private collect() {
      this.resize.disconnect()
      this.resize.observe(this.canvas!)
      const selector = lensSelector + ',liquid-popover,liquid-select,liquid-dialog,liquid-menu,' +
        'liquid-accordion-item,liquid-carousel,liquid-input,liquid-search,liquid-badge,' +
        'liquid-wheel,liquid-date-reel,liquid-sheet,liquid-dock,liquid-fab'
      this.lenses = Array.from(this.querySelectorAll(selector)).filter(
        (el) => el.closest('liquid-glass-stage') === this,
      )
      for (const el of this.lenses) {
        this.resize.observe(el, { box: 'border-box' })
        const box = surfaces.get(el)?.box
        if (box && el.localName === 'liquid-carousel') {
          this.resize.observe(box)
          const steps = surfaces.get(el)?.steps
          if (steps) this.resize.observe(steps)
        }
        if (el.localName === 'liquid-tab-bar')
          for (const child of el.children) {
            this.resize.observe(child, { box: 'border-box' })
            const label = child.shadowRoot?.querySelector('span')
            if (label) this.resize.observe(label)
          }
      }
    }
    private listen() {
      this.sourceMutation?.disconnect()
      this.sourceMutation = undefined
      if (!this.media) return
      const { signal } = (this.mediaEvents = new AbortController())
      for (const event of ['load', 'loadeddata', 'seeked', 'emptied', 'resize']) {
        this.media.addEventListener(event, () => this.invalidate(), { signal })
      }
      this.media.addEventListener(
        'error',
        () => {
          this.invalidate()
          this.report(new Error('Unable to load background. Check URL and CORS.'))
        },
        { signal },
      )
      if (this.media instanceof HTMLCanvasElement) {
        this.sourceMutation = new MutationObserver((records) => {
          if (records.some((record) => record.attributeName === 'width' || record.attributeName === 'height'))
            this.invalidate()
        })
        this.sourceMutation.observe(this.media, {
          attributes: true,
          attributeFilter: ['width', 'height'],
        })
      }
      this.watchVideo()
    }
    private watchVideo() {
      const video = this.media
      if (
        !this.renderer ||
        document.hidden ||
        !(video instanceof HTMLVideoElement) ||
        this.videoFrame !== undefined
      )
        return
      this.videoFrame = video.requestVideoFrameCallback(() => {
        this.videoFrame = undefined
        this.invalidate()
        this.watchVideo()
      })
    }
    private stop() {
      this.ripple = undefined
      cancelAnimationFrame(this.frame)
      this.frame = 0
      if (this.videoFrame !== undefined && this.media instanceof HTMLVideoElement) {
        this.media.cancelVideoFrameCallback(this.videoFrame)
        this.videoFrame = undefined
      }
    }
    private schedule = () => {
      if (this.frame || document.hidden || !this.renderer) return
      this.frame = requestAnimationFrame((time) => {
        this.frame = 0
        if (document.hidden) return
        try {
          this.springs?.(time)
          this.draw(time)
        } catch (error) {
          this.report(error)
        }
      })
    }
    private switchMotion(el: Element, time: number) {
      let motion = this.slides.get(el)
      if (!motion) {
        motion = new ToggleMotion(el)
        this.slides.set(el, motion)
      }
      motion.advance(el as HTMLElementTagNameMap['liquid-switch'], time, this.reduced.matches, this.schedule)
      return motion
    }
    private draw(time: number) {
      const renderer = this.renderer
      const canvas = this.canvas
      if (!canvas || !renderer) return
      const bounds = canvas.getBoundingClientRect()
      const { width, height } = bounds
      if (!width || !height) return
      const dpr = Math.min(devicePixelRatio, Math.max(0.5, numberAttr(this, 'dpr', 2, 2)))
      const lenses: Lens[] = []
      const panels: PanelLens[] = []
      const painted: Element[] = []
      const [w, h] = dimensions(this.media)
      const sweep = this.sweep
      const pressure = this.pressure?.(time)
      if (sweep) {
        if (sweep.width !== width || sweep.height !== height) {
          this.finishSweep()
          return
        }
        if (sweep.motion) {
          const edge = sweepEdge(sweep)
          canvas.style.clipPath = edge.clip
          lenses.push({
            x: edge.x,
            y: edge.y,
            width: width + 200,
            height: height + 200,
            radius: 80,
            strength: 36,
            thickness: 54,
            blur: 0,
            dispersion: 5,
            lightAngle: 315,
            highlight: 0.78,
            innerShadow: 0,
            outerShadow: 0,
            merge: 0,
            group: '',
            tint: [0, 0, 0, 0],
          })
        }
      }
      const scene = resolveMaterial(this)
      for (const el of this.lenses) {
        const material = resolveMaterial(el, scene)
        const surface = surfaces.get(el)
        if (!w || !h) surface?.motion?.finish()
        // Measure the moving card and the neighbours it pushes on this frame.
        if (el.localName === 'liquid-dialog' && surface?.box.getAnimations().some(a => a.playState === 'running'))
          this.schedule()
        if (el.localName === 'liquid-accordion-item' && el.getAnimations().some(a => a.playState === 'running'))
          this.schedule()
        surface?.motion?.advanceTrigger(this.schedule)
        if (surface?.trigger) {
          // The closed selector sits on the card. Sample that region after the
          // card is drawn, independently of the top-layer listbox.
          const trigger = surface.trigger
          const rect = trigger.getBoundingClientRect()
          if (rect.width && rect.height && getComputedStyle(trigger).visibility === 'visible') {
            painted.push(trigger)
            lenses.push({
              radius: fieldOptics.radius,
              strength: material.strength ?? fieldOptics.strength,
              thickness: material.thickness ?? fieldOptics.thickness,
              highlight: material.highlight ?? fieldOptics.highlight,
              innerShadow: material.innerShadow ?? fieldOptics.innerShadow,
              layer: 'thumb',
              x: rect.left - bounds.left,
              y: rect.top - bounds.top,
              width: rect.width,
              height: rect.height,
              blur: 0,
              softening: material.blurRadius ?? popupOptics.blur,
              dispersion: material.dispersion ?? 1,
              lightAngle: material.lightAngle ?? 315,
              outerShadow: material.outerShadow ?? fieldOptics.outerShadow,
              tint: readTint(el, material, false, popupOptics.whiteTint),
              merge: 0,
              group: '',
            })
          }
        }
        const box = (surface?.box ?? el).getBoundingClientRect()
        if (!box.width || !box.height) continue
        const style = getComputedStyle(surface?.box ?? el)
        if (style.visibility !== 'visible') continue
        const checkbox = el.localName === 'liquid-checkbox'
        const slide = slideInputs.get(el)
        const action = isAsyncButton(el)
        const card = el.localName === 'liquid-glass' && el.hasAttribute('card')
        const input = inputFields.get(el)
        const search = searchFields.get(el)
        const badge = badges.get(el)
        const checked = checkbox && el.hasAttribute('checked')
        const reel = el.localName === 'liquid-wheel' || el.localName === 'liquid-date-reel'
        let optics = controlOptics
        if (el.localName === 'liquid-glass') optics = card ? panelOptics : glassOptics
        else if (el.localName === 'liquid-tab-bar') optics = selectionOptics
        else if (badge) optics = badgeOptics
        else if (checkbox) optics = checked ? checkedOptics : checkboxOptics
        else if (reel) optics = reelOptics
        else if (surface) optics = surface.canvas && el.localName !== 'liquid-sheet' ? popupOptics : panelOptics
        else if (slide || action || input || search) optics = fieldOptics
        const lens: Lens = {
          x: box.left - bounds.left,
          y: box.top - bounds.top,
          width: box.width,
          height: box.height,
          radius: (card || surface) && style.borderTopLeftRadius.endsWith('px')
            ? parseFloat(style.borderTopLeftRadius)
            : numberAttr(el, 'radius', optics.radius, 9999),
          strength: material.strength ?? optics.strength,
          thickness: material.thickness ?? optics.thickness,
          blur: material.blurRadius ?? optics.blur,
          dispersion: material.dispersion ?? (card || surface ? 2 : 0),
          lightAngle: material.lightAngle ?? 315,
          highlight: material.highlight ?? optics.highlight,
          innerShadow: material.innerShadow ?? optics.innerShadow,
          outerShadow: material.outerShadow ?? optics.outerShadow,
          merge: numberAttr(el, 'merge-distance', 0, 160),
          group: el.getAttribute('merge-group')?.trim() ?? '',
          tint: readTint(el, material, false, card ? 0 : optics.whiteTint),
          interaction: contacts.get(el),
        }
        if (el.localName === 'liquid-glass') {
          if (card) painted.push(el)
          lens.reflection = material.reflection ?? 0
          const touch = pressure?.(el as HTMLElement, box)
          if (touch) {
            lens.interaction = touch
            lens.pressure = true
          }
        }
        if (badge) {
          if (w && h) {
            painted.push(el)
            badge.draw(lens, style, time, this.reduced.matches, this.schedule)
            lenses.push(lens)
          }
          continue
        }
        if (search) {
          painted.push(el)
          search.draw(lens, lenses, style.direction === 'rtl', time, this.reduced.matches, this.schedule)
          continue
        }
        if (input) {
          painted.push(el)
          input.motion.draw(input, lens, lenses, style.direction === 'rtl', time, this.reduced.matches, this.schedule)
          continue
        }
        if (surface) {
          painted.push(surface.box)
          if (el.localName === 'liquid-accordion-item' && el.hasAttribute('data-tile'))
            lens.bottomRadius = parseFloat(style.borderBottomLeftRadius)
          if (surface.steps && !surface.steps.hidden) {
            const steps = surface.steps.getBoundingClientRect()
            painted.push(surface.steps)
            lenses.push({ ...lens, x: steps.x - bounds.left, y: steps.y - bounds.top,
              width: steps.width, height: steps.height })
          }
          if (reel) {
            // A single selection band spans the columns and samples the card beneath it.
            lens.layer = 'thumb'
            lens.softening = lens.blur
            lens.blur = 0
          }
          if (surface.canvas) {
            if (el.localName === 'liquid-sheet') lens.bottomRadius = parseFloat(style.borderBottomLeftRadius)
            if (el.localName === 'liquid-toast' && (surface.box.getAnimations().some(a => a.playState === 'running') ||
              el.getAnimations().some(a => a.playState === 'running')))
              this.schedule()
            const panel = { ...lens, canvas: surface.canvas }
            panels.push(surface.motion?.draw(panel, bounds, this.schedule) ?? panel)
            continue
          }
          if (drawFab(el, lens, bounds, lenses, this.schedule)) continue
        }
        if (slide || action) {
          painted.push(el)
          if (slide) {
            let motion = this.confirmations.get(el)
            if (!motion) this.confirmations.set(el, motion = new SlideMotion())
            motion.draw(el as HTMLElement, slide, box, lens, readTint(el, material, true), lenses,
              time, this.reduced.matches, this.schedule)
          } else {
            let motion = this.actions.get(el)
            if (!motion) this.actions.set(el, motion = new ActionMotion())
            motion.draw(el, lens, lenses, time, this.reduced.matches, this.schedule)
          }
          continue
        }
        // Sample the composited surface, including its tint and blur. Going
        // back to the photo here would cut a bright hole through a dark card.
        const nestedButton = el.localName === 'liquid-button' &&
          el.closest('liquid-glass,liquid-glass-stage') !== this
        if (!lens.merge && (nestedButton || checkbox)) {
          lens.layer = 'thumb'
          lens.softening = lens.blur
          lens.blur = 0
          if (nestedButton) {
            if (!material.tint) lens.tint = [1, 1, 1, material.tintOpacity ?? (el.closest('liquid-glass[card]') ? 0 : fieldOptics.whiteTint)]
          } else painted.push(el)
        }
        if (checkbox) {
          let motion = this.checks.get(el)
          if (!motion) this.checks.set(el, motion = new CheckMotion(checked))
          const progress = motion.advance(checked, time, this.reduced.matches || !w || !h, this.schedule)
          // Loading hides only the mark. Merged lenses use the SVG mark instead.
          if (!lens.merge && !el.hasAttribute('loading')) lens.check = progress
          if (progress > 0) {
            const active = readTint(el, material, true)
            active[3] = 0.82
            for (let i = 0; i < 4; i++) lens.tint[i] += (active[i] - lens.tint[i]) * progress
          }
          if (el.matches(':disabled')) lens.tint[3] *= 0.55
        }
        const state = selections.get(el)
        if (state) {
          painted.push(el)
          let motion = this.indicators.get(el)
          if (!motion) {
            motion = new SelectionMotion(state)
            this.indicators.set(el, motion)
          }
          motion.advance(el, state, box, time, this.reduced.matches || !w || !h, this.schedule)
          motion.draw(el, state, lens, readTint(el, material, true), lenses, box, material)
          continue
        }
        lenses.push(lens)
        if (el.localName === 'liquid-switch') {
          painted.push(el)
          const motion = this.switchMotion(el, time)
          lenses.push(motion.draw(el, lens, readTint(el, material, true), material))
        }
      }
      let wave: [number, number, number] | undefined
      if (this.ripple) {
        const { item, x, y, start } = this.ripple
        const progress = Math.max(0, (time - start) / 780)
        if (progress >= 1 || this.reduced.matches || !item.isConnected ||
          !item.parentElement?.hasAttribute('ripple')) this.ripple = undefined
        else {
          wave = [x, y, progress]
          this.schedule()
        }
      }
      const layout = JSON.stringify([width, height, dpr, lenses, panels, wave])
      const nextPainted = new Set(painted)
      for (const box of this.painted) {
        if (!nextPainted.has(box)) box.removeAttribute('data-painted')
      }
      if (!this.sourceDirty && layout === this.previous &&
        painted.every(box => box.hasAttribute('data-painted'))) return
      const pixelWidth = Math.max(1, Math.round(width * dpr))
      const pixelHeight = Math.max(1, Math.round(height * dpr))
      if (canvas.width !== pixelWidth) canvas.width = pixelWidth
      if (canvas.height !== pixelHeight) canvas.height = pixelHeight
      if (this.sourceDirty && this.media && w && h) renderer.upload(this.media, w, h)
      renderer.render(width, height, w, h, lenses, panels, wave)
      if (w && h) this.renders++
      for (const box of painted) box.toggleAttribute('data-painted', !!w && !!h)
      this.painted = nextPainted
      this.previous = layout
      this.sourceDirty = false
    }

    private finishSweep(animate = true) {
      const state = this.sweep
      if (!state) return
      cancelAnimationFrame(state.frame)
      state.abort?.()
      state.motion?.cancel()
      state.exit.cancel()
      state.fade.cancel()
      this.sweep = undefined
      if (this.media !== state.target) this.setMedia(state.target)
      state.from.style.visibility = ''
      state.from.hidden = true
      state.from.inert = true
      state.to.hidden = false
      state.to.inert = false
      if (animate && this.canvas && !this.reduced.matches) {
        this.canvas.style.clipPath = ''
        this.canvas.style.opacity = '1'
        const enter = this.canvas.animate({ opacity: [0, 1] }, { duration: 200, easing: 'ease-out' })
        const toEnter = state.to.animate({ opacity: [0, 1] }, { duration: 200, easing: 'ease-out' })
        const entry = { canvas: this.canvas, view: state.to, animations: [enter, toEnter] }
        this.sweepEnter = entry
        Promise.all(entry.animations.map(animation => animation.finished)).then(() => {
          if (this.sweepEnter !== entry) return
          this.sweepEnter = undefined
          enter.cancel()
          toEnter.cancel()
          entry.canvas.style.opacity = ''
          entry.view.style.opacity = ''
        }).catch(() => {})
      } else if (this.canvas) {
        this.canvas.style.clipPath = ''
        this.canvas.style.opacity = ''
        state.to.style.opacity = ''
      }
      state.onChange?.()
    }
  }
  customElements.define('liquid-glass-stage', Stage)
}
