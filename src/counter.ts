import { upgrade } from './form.js'
import { bezierEase } from './glass-wave-model.js'

export interface LiquidCounterElement extends HTMLElement {
  value: number
  follow: boolean
  format: Intl.NumberFormatOptions
  readonly formatted: string
}

declare global {
  interface HTMLElementTagNameMap {
    'liquid-counter': LiquidCounterElement
  }
}

const mod = (n: number) => ((n % 10) + 10) % 10

// The drum takes 130 ms per digit. A running column retargets from the
// displayed position without repeating the stagger or winding up again.
const easing = bezierEase(.35, -.02, .43, 1)
const step = 50 * Math.PI / 180
function smooth(t: number) {
  t = Math.min(1, Math.max(0, t))
  return t * t * (3 - 2 * t)
}
class Drum {
  readonly node = document.createElement('span')
  private position = 0
  private from = 0
  private carried = false
  private elapsed = 0
  private landing?: { start: number; scale: number; opacity: number }
  private target = 0
  private cells: HTMLElement[] = []
  private moving = false

  constructor(private digits: string[], digit: number) {
    this.node.setAttribute('part', 'digit')
    this.position = this.target = digit
    this.node.textContent = digits[digit]
  }

  roll(digit: number, direction: number, delay: number, instant: boolean) {
    if (instant) {
      this.target = digit
      this.rest()
      return false
    }
    if (mod(this.target) === digit) return this.moving
    const here = this.from = this.position
    let travel = direction * mod(direction * (digit - here))
    // If a reversal brings the destination back into the untravelled arc,
    // finish there directly instead of rewinding through the other nine digits.
    const remaining = this.target - here
    const alternate = travel - direction * 10
    if (this.moving && (Math.abs(travel) > 9.5 ||
        (direction * remaining < 0 && Math.abs(alternate) <= Math.abs(remaining)))) travel = alternate
    this.target = Math.round(here + travel)
    this.carried = this.moving
    this.elapsed = this.moving ? 0 : -delay
    this.landing = undefined
    this.moving = true
    return true
  }

  rest() {
    this.position = this.target = mod(this.target)
    this.node.textContent = this.digits[this.target]
    this.cells = []
    this.moving = false
  }

  advance(dt: number) {
    if (!this.moving) return false
    this.elapsed += dt
    if (this.elapsed <= 0) return true
    const distance = this.target - this.from
    const share = distance ? Math.min(1, this.elapsed / (.13 * Math.abs(distance))) : 1
    this.position = this.from + distance * (this.carried ? share : easing(share))
    const left = Math.abs(this.target - this.position)
    const enter = this.carried ? 1 : Math.min(1, this.elapsed / .12)
    const middle = 1 - .1 * enter
    const look = (offset: number) => {
      const d = Math.abs(offset)
      const angle = Math.min(Math.PI / 2, d * step)
      const face = (Math.cos(angle) - Math.cos(step)) / (1 - Math.cos(step))
      return { scale: .7 + (middle - .7) * face,
        opacity: d <= 1 ? 1 - .83 * d : .17 * Math.max(0, (1.8 - d) / .8),
        y: -Math.sign(offset) * .52 * Math.sin(angle) / Math.sin(step) }
    }
    if (left < .6 && !this.landing) this.landing = { start: this.elapsed, ...look(left) }
    const since = this.landing ? this.elapsed - this.landing.start : -1
    if (since >= .84) {
      this.rest()
      return false
    }
    if (!this.cells.length) {
      this.cells = Array.from({ length: 4 }, () => document.createElement('span'))
      this.node.replaceChildren(...this.cells)
    }
    const spread = since < .1 ? enter : Math.max(0, 1 - (since - .1) / .2)
    for (let i = 0; i < this.cells.length; i++) {
      const cell = this.cells[i]
      const n = Math.floor(this.position) + i - 1
      const offset = n - this.position
      const d = Math.abs(offset)
      let { scale, opacity, y } = look(offset)
      opacity *= 1 - (1 - spread) * Math.max(0, Math.min(1, (d - .3) / .5))
      if (this.landing && n === this.target) {
        const progress = Math.max(0, (since - .1) / .74)
        const bounce = Math.exp(-3 * progress) * Math.cos(3 * Math.PI * progress) * (1 - progress)
        const wind = smooth(since / .1)
        scale = since < .1 ? this.landing.scale + (.94 - this.landing.scale) * wind
          : 1 - (progress < 1 / 6 ? .06 : .11) * bounce
        opacity = this.landing.opacity + (1 - this.landing.opacity) * wind
        y = y * (1 - smooth(since / .315)) - .125 * (since < .1 ? wind : bounce)
      }
      const text = this.digits[mod(n)]
      if (cell.textContent !== text) cell.textContent = text
      cell.style.transform = 'translateY(' + y + 'em) scale(' + scale + ')'
      const side = Math.min(1, d)
      cell.style.filter = spread ? 'blur(calc(' + spread * .042 * (1 - side) +
        'em + ' + spread * side + ' * max(.067em, .171em - 2.1px)))' : 'none'
      cell.style.opacity = String(opacity)
    }
    return true
  }
}

export function defineCounter() {
  if (customElements.get('liquid-counter')) return
  class Counter extends HTMLElement implements LiquidCounterElement {
    static observedAttributes = ['value', 'locale']
    private number!: Intl.NumberFormat
    private digits: string[] = []
    private options: Intl.NumberFormatOptions = {}
    private drums = new Map<number, Drum>()
    private previous?: number
    private text: HTMLElement
    private reel: HTMLElement
    private reduced = matchMedia('(prefers-reduced-motion: reduce)')
    private frame = 0
    private last = 0

    constructor() {
      super()
      const root = this.attachShadow({ mode: 'open' })
      root.innerHTML = `<style>
        :host {display:inline-block;vertical-align:baseline;font:inherit;font-variant-numeric:tabular-nums}
        :host([hidden]) {display:none}
        .text {position:absolute;width:1px;height:1px;overflow:hidden;clip-path:inset(50%);white-space:nowrap}
        .reel {display:inline-flex;direction:ltr;line-height:1.25;white-space:pre}
        [part=digit] {position:relative;display:inline-grid;place-items:center}
        [part=digit]:has(>span)::before {content:var(--digit);visibility:hidden;grid-area:1/1}
        [part=digit]>span {position:absolute;inset:0;display:grid;place-items:center;pointer-events:none}
        /* Fade moving columns in place, leaving punctuation and settled digits untouched. */
        [part=digit]:has(>span) {
          mask-image:linear-gradient(to bottom,transparent,#0002 6%,#000c 17%,#000 24% 76%,#000c 83%,#0002 94%,transparent);
        }
      </style><span class="text"></span><span class="reel" aria-hidden="true"></span>`
      this.text = root.querySelector('.text')!
      this.reel = root.querySelector('.reel')!
      this.configure()
    }

    get value() {
      const n = Number(this.getAttribute('value'))
      return Number.isFinite(n) ? n : 0
    }
    set value(n: number) { this.setAttribute('value', String(n)) }
    get follow() { return this.hasAttribute('follow') }
    set follow(enabled: boolean) { this.toggleAttribute('follow', enabled) }
    get format() { return this.options }
    set format(options: Intl.NumberFormatOptions) {
      this.options = options ?? {}
      this.configure()
    }
    get formatted() { return this.number.format(this.value) }

    connectedCallback() {
      upgrade(this, ['format', 'follow', 'value'])
      this.reduced.addEventListener('change', this.finish)
      this.update(true)
    }
    disconnectedCallback() {
      this.reduced.removeEventListener('change', this.finish)
      this.finish()
    }
    attributeChangedCallback(name: string, old: string | null, value: string | null) {
      if (old === value) return
      if (name === 'locale') this.configure()
      else if (this.isConnected) this.update()
    }

    private configure() {
      const locale = this.getAttribute('locale') || undefined
      try {
        this.number = new Intl.NumberFormat(locale, this.options)
      } catch {
        this.number = new Intl.NumberFormat()
      }
      const { locale: lang, numberingSystem } = this.number.resolvedOptions()
      const plain = new Intl.NumberFormat(lang, { numberingSystem })
      this.digits = Array.from({ length: 10 }, (_, i) => plain.format(i))
      this.reel.style.setProperty('--digit', JSON.stringify(this.digits[0]))
      this.drums.clear()
      if (this.isConnected) this.update(true)
    }

    private update(initial = false) {
      const text = this.formatted
      const value = this.value
      const direction = this.follow && this.previous !== undefined && value < this.previous ? -1 : 1
      const instant = initial || this.previous === undefined || this.reduced.matches
      this.previous = value
      if (!initial && this.text.textContent === text) return
      this.text.textContent = text
      const parts = this.number.formatToParts(value)
      let place = parts.reduce((n, part) => n + (part.type === 'integer' ? [...part.value].length : 0), 0)
      const next = new Map<number, Drum>()
      const nodes: (string | HTMLElement)[] = []
      let moving = false
      for (const part of parts) {
        if (part.type !== 'integer' && part.type !== 'fraction') {
          nodes.push(part.value)
          continue
        }
        for (const char of part.value) {
          const digit = this.digits.indexOf(char)
          place--
          const drum = this.drums.get(place) ?? new Drum(this.digits, instant ? digit : 0)
          next.set(place, drum)
          nodes.push(drum.node)
          if (drum.roll(digit, direction, (next.size - 1) * .09, instant)) moving = true
        }
      }
      this.drums = next
      this.reel.replaceChildren(...nodes)
      if (moving && !this.frame) {
        this.toggleAttribute('data-rolling', true)
        this.last = performance.now()
        this.frame = requestAnimationFrame(this.tick)
      } else if (!moving) this.finish()
    }
    private tick = (time: number) => {
      const dt = Math.max(0, Math.min(.064, (time - this.last) / 1000))
      this.last = time
      let moving = false
      for (const drum of this.drums.values()) if (drum.advance(dt)) moving = true
      if (moving && !this.reduced.matches) this.frame = requestAnimationFrame(this.tick)
      else this.finish()
    }
    private finish = () => {
      cancelAnimationFrame(this.frame)
      this.frame = 0
      for (const drum of this.drums.values()) drum.rest()
      this.removeAttribute('data-rolling')
    }
  }
  customElements.define('liquid-counter', Counter)
}
