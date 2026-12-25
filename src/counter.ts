import { upgrade } from './form.js'
import { Axis } from './spring.js'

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

// Each decimal place has its own continuous position. Reversing direction
// retargets the spring, including its velocity, without rebuilding the drum.
class Drum {
  readonly node = document.createElement('span')
  private axis = new Axis()
  private target = 0
  private delay = 0
  private cells: HTMLElement[] = []
  private moving = false

  constructor(private digits: string[], digit: number) {
    this.node.setAttribute('part', 'digit')
    this.axis.value = this.target = digit
    this.node.textContent = digits[digit]
  }

  roll(digit: number, direction: number, delay: number, instant: boolean) {
    if (instant) {
      this.target = digit
      this.rest()
      return false
    }
    if (mod(this.target) === digit) return this.moving
    const here = this.axis.value
    let travel = direction * mod(direction * (digit - here))
    if (this.moving && Math.abs(travel) > 9.5) travel -= direction * 10
    this.target = Math.round(here + travel)
    this.delay = this.moving ? 0 : delay
    this.moving = true
    return true
  }

  rest() {
    this.axis.value = this.target = mod(this.target)
    this.axis.velocity = 0
    this.node.textContent = this.digits[this.target]
    this.cells = []
    this.moving = false
  }

  advance(dt: number) {
    if (!this.moving) return false
    if (this.delay > 0) {
      this.delay -= dt
      if (this.delay > 0) return true
      dt = -this.delay
    }
    // Limit long runs to a few readable turns per second. Let the spring
    // take over for the last step and the small rebound on landing.
    const remaining = this.target - this.axis.value
    const goal = this.axis.value + Math.max(-2, Math.min(2, remaining))
    if (!this.axis.advance(goal, dt, 21, .76, .002)) {
      this.rest()
      return false
    }
    if (!this.cells.length) {
      this.cells = Array.from({ length: 3 }, () => document.createElement('span'))
      this.node.replaceChildren(...this.cells)
    }
    const position = this.axis.value
    const centre = Math.round(position)
    const speed = Math.min(1, Math.abs(this.axis.velocity) / 6 + Math.abs(this.target - position))
    for (let i = 0; i < 3; i++) {
      const cell = this.cells[i]
      const n = centre + i - 1
      const offset = n - position
      const distance = Math.abs(offset)
      const angle = offset * 1.05
      const opacity = Math.max(0, 1 - distance * .84) * (distance > .55 ? speed : 1)
      const scale = 1 - .06 * speed - .29 * (1 - Math.cos(angle)) + .025 * Math.max(0, -remaining * this.axis.velocity)
      const text = this.digits[mod(n)]
      if (cell.textContent !== text) cell.textContent = text
      cell.style.transform = `translateY(${Math.sin(angle) * .78}em) scale(${Math.min(1.035, scale)})`
      cell.style.filter = `blur(${distance * .08 * speed}em)`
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
          if (drum.roll(digit, direction, Math.min(.2, (next.size - 1) * .055), instant)) moving = true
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
