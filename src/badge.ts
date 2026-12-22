import { upgrade } from './form.js'
import { param } from './spring.js'
import type { Lens } from './renderer.js'

export interface LiquidBadgeElement extends HTMLElement {
  speed: number
  paused: boolean
}

declare global {
  interface HTMLElementTagNameMap {
    'liquid-badge': LiquidBadgeElement
  }
}

export const badges = new WeakMap<Element, BadgeStrip>()
let version = 0

// The stage samples a moving window of this strip. Only a change in the
// text, typography or geometry requires a new texture.
class BadgeStrip {
  private canvas = document.createElement('canvas')
  private key = ''
  private period = 0
  private version = 0
  private last = 0
  private phase = 0
  private rate = 1
  visible = false
  hovered = false
  text = ''

  constructor(private el: LiquidBadgeElement) {}

  invalidate() {
    this.key = ''
    this.el.dispatchEvent(new Event('liquid-slide', { bubbles: true }))
  }

  draw(lens: Lens, style: CSSStyleDeclaration, time: number, reduced: boolean, schedule: () => void) {
    const { width, height } = lens
    const speed = this.el.speed
    const moving = !!this.text && speed > 0 && !this.el.paused && !reduced
    const font = `${style.fontStyle} ${style.fontWeight} ${style.fontSize} ${style.fontFamily}`
    const key = [this.text, font, style.color, style.letterSpacing, width, height, moving].join('|')
    if (key !== this.key) {
      this.key = key
      this.version = ++version
      const ctx = this.canvas.getContext('2d')!
      const configure = () => {
        ctx.font = font
        ctx.letterSpacing = style.letterSpacing === 'normal' ? '0px' : style.letterSpacing
      }
      configure()
      const metrics = ctx.measureText(this.text)
      const length = Math.min(1536, metrics.width)
      // Centre the visible glyphs. The system font's em box can leave a
      // very different amount of space above Latin and CJK lettering.
      const baseline = (height + metrics.actualBoundingBoxAscent - metrics.actualBoundingBoxDescent) / 2
      const gap = Math.max(14, height * .7)
      this.period = moving ? length + gap : 0
      this.canvas.width = Math.min(8192, Math.ceil((width + this.period) * 2))
      this.canvas.height = Math.min(4096, Math.ceil(height * 2))
      ctx.scale(2, 2)
      configure()
      ctx.fillStyle = style.color
      ctx.textAlign = 'center'
      if (moving) {
        for (let x = length / 2; x < width + 2 * this.period; x += this.period) {
          ctx.fillText(this.text, x, baseline, length)
          const size = Math.max(2, height * .12)
          ctx.fillRect(x + (this.period - size) / 2, (height - size) / 2, size, size)
        }
      } else ctx.fillText(this.text, width / 2, baseline, Math.max(1, width - 8))
    }
    if (moving && this.visible) {
      const dt = this.last ? Math.min(.08, (time - this.last) / 1000) : 0
      this.last = time
      this.rate += ((this.hovered ? 3.5 : 1) - this.rate) * (1 - Math.exp(-dt * 9))
      this.phase = (this.phase + dt * this.rate * speed) % 1
      schedule()
    } else this.last = 0
    lens.layer = 'thumb'
    lens.merge = 0
    lens.polish = .32
    lens.magnification = .025
    lens.softening = lens.blur
    lens.blur = 0
    lens.tabInk = {
      canvas: this.canvas, version: this.version, x: lens.x - this.phase * this.period,
      y: lens.y, width: this.canvas.width / 2, height: this.canvas.height / 2,
    }
  }
}

export function defineBadge() {
  if (customElements.get('liquid-badge')) return
  class Badge extends HTMLElement implements LiquidBadgeElement {
    static observedAttributes = ['paused', 'speed', 'tint']
    private strip = new BadgeStrip(this)
    private mutation = new MutationObserver(() => this.sync())
    private visibility = new IntersectionObserver(([entry]) => {
      this.strip.visible = entry.isIntersecting
      if (this.strip.visible) this.refresh()
    })
    private refresh = () => this.strip.invalidate()

    constructor() {
      super()
      badges.set(this, this.strip)
      this.attachShadow({ mode: 'open' }).innerHTML = `<style>
        :host {display:inline-grid;position:relative;vertical-align:middle;width:64px;height:22px;
          font:600 12px system-ui;color:white;border-radius:999px;white-space:nowrap}
        :host([hidden]) {display:none}
        .text {position:absolute;overflow:hidden;width:1px;height:1px;clip-path:inset(50%)}
        .face {position:absolute;inset:0;overflow:hidden;border-radius:inherit;
          background:var(--badge-fallback,#3291ff);display:flex;align-items:center}
        :host([data-painted]) .face {display:none}
        [part=still] {width:100%;text-align:center;overflow:hidden;text-overflow:ellipsis}
        .copy {display:none;flex:none;min-width:100%;align-items:center;justify-content:space-around}
        .copy::after {content:'';width:.22em;height:.22em;margin:0 .55em;background:currentColor}
        @media (prefers-reduced-motion:no-preference) {
          .moving .copy {display:flex;animation:flow var(--period) linear infinite}
          .moving [part=still] {display:none}
        }
        @keyframes flow {to {transform:translateX(-100%)}}
      </style><span class="text"><slot></slot></span><span class="face" aria-hidden="true">
        <span part="still"></span><span class="copy"></span><span class="copy"></span></span>`
      this.addEventListener('pointerenter', e => { this.strip.hovered = e.pointerType !== 'touch' })
      this.addEventListener('pointerleave', () => { this.strip.hovered = false })
    }
    get speed() { return param(this, 'speed', .4, 0, 5) }
    set speed(value: number) { this.setAttribute('speed', String(value)) }
    get paused() { return this.hasAttribute('paused') }
    set paused(value: boolean) { this.toggleAttribute('paused', value) }

    connectedCallback() {
      upgrade(this, ['speed', 'paused'])
      this.mutation.observe(this, { subtree: true, childList: true, characterData: true })
      this.visibility.observe(this)
      document.fonts.addEventListener('loadingdone', this.refresh)
      this.sync()
    }
    disconnectedCallback() {
      this.mutation.disconnect()
      this.visibility.disconnect()
      document.fonts.removeEventListener('loadingdone', this.refresh)
      this.strip.visible = this.strip.hovered = false
    }
    attributeChangedCallback() {
      if (this.isConnected) this.sync()
    }
    private sync() {
      const face = this.shadowRoot!.querySelector<HTMLElement>('.face')!
      const text = this.textContent?.trim() ?? ''
      if (text !== this.strip.text) {
        this.strip.text = text
        for (const span of face.children) span.textContent = text
        this.refresh()
      }
      const tint = this.getAttribute('tint') ?? ''
      face.style.backgroundColor = /^#([\da-f]{3}|[\da-f]{6})$/i.test(tint) ? tint : ''
      face.style.setProperty('--period', `${1 / (this.speed || 1)}s`)
      face.classList.toggle('moving', !!text && !!this.speed && !this.paused)
    }
  }
  customElements.define('liquid-badge', Badge)
}
