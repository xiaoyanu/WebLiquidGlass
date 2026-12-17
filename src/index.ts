import { defineControls } from './controls.js'
export type { LiquidButtonElement, LiquidSwitchElement } from './controls.js'
import { displacementMap } from './refraction.js'

export interface LiquidGlassElement extends HTMLElement {
  readonly refracting: boolean
}

declare global {
  interface HTMLElementTagNameMap {
    'liquid-glass': LiquidGlassElement
  }
}

function numberAttr(el: Element, key: string, fallback: number, max: number) {
  const value = el.getAttribute(key)?.trim()
  return value && Number.isFinite(+value) ? Math.min(max, Math.max(0, +value)) : fallback
}

export function defineLiquidGlass() {
  if (typeof window === 'undefined' || !window.customElements || customElements.get('liquid-glass'))
    return

  // WebKit and Gecko can accept the URL grammar without filtering the backdrop.
  const supportsSVG =
    /Chrom(e|ium)/.test(navigator.userAgent) &&
    typeof SVGFEDisplacementMapElement !== 'undefined' &&
    window.CSS?.supports('backdrop-filter', 'url(#lens) blur(1px)')

  class Glass extends HTMLElement implements LiquidGlassElement {
    static observedAttributes = ['radius', 'strength', 'blur', 'blur-amount']
    private layer: HTMLDivElement
    private image: SVGFEImageElement
    private displacement: SVGFEDisplacementMapElement
    private observer?: ResizeObserver
    private geometry = ''
    private frame = 0
    get refracting() {
      return this.layer.style.backdropFilter.includes('url(')
    }

    constructor() {
      super()
      const root = this.attachShadow({ mode: 'open' })
      root.innerHTML = `<style>
        :host { display:block; position:relative; isolation:isolate; }
        div { position:absolute; inset:0; pointer-events:none; z-index:-1;
          background:var(--glass-tint, rgb(148 220 255 / 4.5%));
          box-shadow: var(--glass-shadow, 0 8px 30px #06132b24),
            inset 0 1.2px 1px #ffffff80, inset 0 -1px 1px #ffffff45,
            inset 1px 0 1px #ffffff45, inset -1px 0 1px #ffffff35,
            inset 0 0 12px #ffffff17;
        }
        svg { position:absolute; pointer-events:none }
      </style>
      <svg width="0" height="0" aria-hidden="true">
        <filter id="lens" x="0" y="0" width="100%" height="100%" color-interpolation-filters="sRGB">
          <feImage preserveAspectRatio="none" result="map"/>
          <feDisplacementMap in="SourceGraphic" in2="map" xChannelSelector="R" yChannelSelector="G"/>
        </filter>
      </svg>
      <div part="surface"></div><slot></slot>`
      this.layer = root.querySelector('div')!
      this.image = root.querySelector('feImage')!
      this.displacement = root.querySelector('feDisplacementMap')!
    }

    connectedCallback() {
      if (typeof ResizeObserver !== 'undefined') {
        this.observer = new ResizeObserver(() => this.update())
        this.observer.observe(this.layer)
      }
      this.schedule()
    }
    disconnectedCallback() {
      this.observer?.disconnect()
      cancelAnimationFrame(this.frame)
      this.frame = 0
    }
    attributeChangedCallback() {
      this.schedule()
    }
    private schedule() {
      if (!this.isConnected || this.frame) return
      this.frame = requestAnimationFrame(() => {
        this.frame = 0
        this.update()
      })
    }
    private update() {
      const { offsetWidth: w, offsetHeight: h, style } = this.layer
      const radius = numberAttr(this, 'radius', 32, 9999)
      const strength = numberAttr(this, 'strength', 24, 100)
      const blur = numberAttr(this, 'blur-amount', numberAttr(this, 'blur', 4, 64), 64)
      style.borderRadius = radius + 'px'
      let filter = 'blur(' + blur + 'px) saturate(1.08)'
      if (supportsSVG && strength && w && h) {
        const key = [w, h, radius].join('/')
        if (key !== this.geometry) {
          const map = displacementMap(w, h, radius)
          if (map) {
            this.image.setAttribute('href', map)
            this.geometry = key
          }
        }
        if (key === this.geometry) {
          this.displacement.setAttribute('scale', String(Math.min(2 * strength, w, h)))
          filter += ' url(#lens)'
        }
      }
      style.setProperty('-webkit-backdrop-filter', filter)
      style.backdropFilter = filter
    }
  }
  customElements.define('liquid-glass', Glass)
  defineControls()
}

defineLiquidGlass()
