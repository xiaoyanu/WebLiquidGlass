import { createRenderer, type GlassSource, type Lens } from './renderer.js'
import { contacts, createSprings, lensSelector } from './spring.js'
import { ToggleMotion } from './toggle.js'
import { selections } from './selection.js'
import { SelectionMotion } from './selection-motion.js'

export interface LiquidGlassStageElement extends HTMLElement {
  source: GlassSource | null
  invalidate(): void
}

function numberAttr(el: Element, key: string, fallback: number, max: number) {
  const raw = el.getAttribute(key)?.trim()
  return raw && Number.isFinite(+raw) ? Math.min(max, Math.max(0, +raw)) : fallback
}

function readTint(el: Element, active = false): Lens['tint'] {
  let hex = el.getAttribute(active ? 'active-tint' : 'tint')?.trim()
  if (!hex || !/^#([\da-f]{3}|[\da-f]{6})$/i.test(hex)) {
    if (!active) return [0, 0, 0, 0]
    if (el.localName === 'liquid-slider') return [0, 145 / 255, 1, 1]
    if (el.localName === 'liquid-segmented' || el.localName === 'liquid-tab-bar') return [1, 1, 1, 1]
    return [48 / 255, 209 / 255, 88 / 255, 1]
  }
  if (hex.length === 4) hex = hex.replace(/[\da-f]/gi, '$&$&')
  const rgb = parseInt(hex.slice(1), 16)
  return [
    (rgb >> 16) / 255,
    ((rgb >> 8) & 255) / 255,
    (rgb & 255) / 255,
    active ? 1 : numberAttr(el, 'tint-opacity', 0.08, 1),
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
    private dirty = true
    private previous = ''
    private lenses: Element[] = []
    private slides = new WeakMap<Element, ToggleMotion>()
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

    constructor() {
      super()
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
      this.springs = createSprings(this, signal, this.schedule)
      canvas.addEventListener(
        'webglcontextlost',
        (event) => {
          event.preventDefault()
          this.stop()
          this.renderer = undefined
        },
        { signal },
      )
      canvas.addEventListener('webglcontextrestored', () => this.init(), { signal })
      window.addEventListener('resize', this.schedule, { signal })
      this.addEventListener('scroll', this.schedule, { capture: true, signal })
      this.addEventListener('liquid-slide', this.schedule, { signal })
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
      this.stop()
      this.events?.abort()
      this.springs = undefined
      this.mediaEvents?.abort()
      this.resize.disconnect()
      this.mutation.disconnect()
      this.lenses = []
      this.slides = new WeakMap()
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
      this.media = value
      if (this.canvas) this.listen()
      this.invalidate()
    }

    invalidate() {
      this.dirty = true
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
      this.dispatchEvent(
        new CustomEvent('liquid-error', { detail: error, bubbles: true, composed: true }),
      )
    }
    private collect() {
      this.resize.disconnect()
      this.resize.observe(this.canvas!)
      this.lenses = Array.from(this.querySelectorAll(lensSelector)).filter(
        (el) => el.closest('liquid-glass-stage') === this,
      )
      for (const el of this.lenses) {
        this.resize.observe(el, { box: 'border-box' })
        if (el.localName === 'liquid-segmented' || el.localName === 'liquid-tab-bar')
          for (const child of el.children) this.resize.observe(child, { box: 'border-box' })
      }
    }
    private listen() {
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
      motion.advance(el, time, this.reduced.matches, this.schedule)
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
      for (const el of this.lenses) {
        const box = el.getBoundingClientRect()
        if (!box.width || !box.height || getComputedStyle(el).visibility !== 'visible') continue
        const control = el.localName !== 'liquid-glass'
        const angle = el.getAttribute('light-angle')?.trim()
        const lens: Lens = {
          x: box.left - bounds.left,
          y: box.top - bounds.top,
          width: box.width,
          height: box.height,
          radius: numberAttr(el, 'radius', control ? 999 : 40, 9999),
          strength: numberAttr(el, 'strength', control ? 9 : 30, 120),
          thickness: numberAttr(el, 'thickness', control ? 10 : 32, 160),
          blur: numberAttr(el, 'blur-radius', el.localName === 'liquid-tab-bar' ? 8 : 0, 24),
          dispersion: numberAttr(el, 'dispersion', 0, 12),
          lightAngle: angle && Number.isFinite(+angle) ? +angle % 360 : 315,
          highlight: numberAttr(el, 'highlight', control ? 0.9 : 0, 1),
          innerShadow: numberAttr(el, 'inner-shadow', control ? 0.16 : 0, 1),
          outerShadow: numberAttr(el, 'outer-shadow', control ? 0.06 : 0, 1),
          merge: numberAttr(el, 'merge-distance', 0, 160),
          group: el.getAttribute('merge-group')?.trim() ?? '',
          tint: readTint(el),
          interaction: contacts.get(el),
        }
        const state = selections.get(el)
        if (state) {
          let motion = this.indicators.get(el)
          if (!motion) {
            motion = new SelectionMotion(state)
            this.indicators.set(el, motion)
          }
          motion.advance(el, state, time, this.reduced.matches, this.schedule)
          motion.draw(el, state, lens, readTint(el, true), lenses, box)
          continue
        }
        lenses.push(lens)
        if (el.localName === 'liquid-switch') {
          const motion = this.switchMotion(el, time)
          lenses.push(motion.draw(el, lens, readTint(el, true)))
        }
      }
      const layout = JSON.stringify([width, height, dpr, lenses])
      if (!this.dirty && layout === this.previous) return
      const [w, h] = dimensions(this.media)
      const pixelWidth = Math.max(1, Math.round(width * dpr))
      const pixelHeight = Math.max(1, Math.round(height * dpr))
      if (canvas.width !== pixelWidth) canvas.width = pixelWidth
      if (canvas.height !== pixelHeight) canvas.height = pixelHeight
      if (this.dirty && this.media && w && h) renderer.upload(this.media, w, h)
      renderer.render(width, height, w, h, lenses)
      this.previous = layout
      this.dirty = false
    }
  }
  customElements.define('liquid-glass-stage', Stage)
}
