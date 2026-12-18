export interface LiquidSliderElement extends HTMLElement {
  value: number
  min: number
  max: number
  step: number | 'any'
  disabled: boolean
}
export interface LiquidSegmentElement extends HTMLElement {
  value: string
  disabled: boolean
}
export interface LiquidSegmentedElement extends HTMLElement {
  value: string
  disabled: boolean
}
declare global {
  interface HTMLElementTagNameMap {
    'liquid-slider': LiquidSliderElement
    'liquid-segmented': LiquidSegmentedElement
    'liquid-segment': LiquidSegmentElement
  }
}

// Logical positions run from start to end, regardless of writing direction.
// A drag can sit between stops even while the public value is snapped.
export interface SelectionState {
  position: number
  count?: number
  drag?: number
  pressed?: boolean
  // Local CSS coordinates. The label elements stay outside the WebGL textures.
  pointer?: [number, number]
  pull?: number
  preview?: { origin: number; cancelled?: boolean }
  labels?: HTMLElement[]
  thumb?: { position: number; halfWidth: number }
}
export const selections = new WeakMap<Element, SelectionState>()
const clamp = (n: number) => Math.max(0, Math.min(1, n))
export function selectionMetrics(width: number, height: number, count?: number) {
  const inset = Math.min(4, height / 4, width / 4)
  const cell = (width - 2 * inset) / (count || 1)
  const w = count ? cell : Math.min(40, height * 0.94, width / 2)
  const h = count ? height - 2 * inset : Math.min(24, height * 0.6)
  return { width: w, height: h, travel: count ? cell * (count - 1) : width }
}

function upgrade(el: HTMLElement, keys: string[]) {
  for (const key of keys) {
    if (!Object.hasOwn(el, key)) continue
    const value = Reflect.get(el, key)
    Reflect.deleteProperty(el, key)
    Reflect.set(el, key, value)
  }
}
function readNumber(el: Element, key: string, fallback: number) {
  const s = el.getAttribute(key)?.trim()
  return s && Number.isFinite(+s) ? +s : fallback
}

function horizontalStep(key: string, right: number) {
  if (key === 'ArrowRight') return right
  if (key === 'ArrowLeft') return -right
  return 0
}

export function defineSelection() {
  abstract class Control extends HTMLElement {
    get disabled() {
      return this.hasAttribute('disabled')
    }
    set disabled(on: boolean) {
      this.toggleAttribute('disabled', on)
    }
  }

  class Segment extends Control implements LiquidSegmentElement {
    constructor() {
      super()
      this.attachShadow({ mode: 'open' }).innerHTML = `<style>
        span {display:flex;align-items:center;justify-content:center;gap:inherit;min-width:0;pointer-events:none}
      </style><span part="label"><slot></slot></span>`
    }
    connectedCallback() {
      upgrade(this, ['value', 'disabled'])
    }
    get value() {
      return this.getAttribute('value') ?? ''
    }
    set value(value: string) {
      this.setAttribute('value', value)
    }
  }

  abstract class Selection<T extends number | string> extends Control {
    static observedAttributes = ['value', 'disabled']
    protected state: SelectionState = { position: 0 }
    protected abstract sync(): void
    abstract get value(): T
    abstract set value(value: T)
    protected abstract at(position: number): T | undefined
    protected abstract key(key: string, right: number): T | undefined
    protected abstract get target(): HTMLElement | undefined
    private drag?: {
      id: number
      start: T
      startX: number
      x: number
      offset: number
      moved: boolean
      focusOnRelease: boolean
      pending?: T
      scope: AbortController
    }
    private writing = false

    constructor(segmented: boolean) {
      super()
      this.attachShadow({ mode: 'open' }).innerHTML = `<style>
        :host{display:inline-block;vertical-align:middle;box-sizing:border-box;
          width:${segmented ? '288' : '220'}px;height:44px;border-radius:999px;cursor:pointer;
          user-select:none;-webkit-user-select:none;touch-action:pan-y;-webkit-tap-highlight-color:transparent}
        :host(:focus-visible),::slotted(:focus-visible){outline:2px solid currentColor;outline-offset:2px}
        :host([disabled]),::slotted([disabled]){cursor:not-allowed}
        div{display:grid;grid-auto-flow:column;grid-auto-columns:minmax(0,1fr);height:100%;box-sizing:border-box;padding:4px}
        slot{display:contents}
        ::slotted(liquid-segment){display:flex;align-items:center;justify-content:center;min-width:0;font-weight:500;
          border-radius:999px;gap:.4em;white-space:nowrap;overflow:hidden}
        ::slotted([aria-disabled=true]){opacity:.48}
      </style>${segmented ? '<div><slot></slot></div>' : ''}`
      this.addEventListener('dragstart', (e) => e.preventDefault())
      this.addEventListener('pointerdown', (e) => this.begin(e))
      this.addEventListener('pointermove', (e) => {
        if (this.drag?.id === e.pointerId) this.move(e)
        else if (!this.drag && !this.disabled && e.pointerType === 'mouse' && !e.buttons) {
          const point = this.coordinate(e)
          if (this.state.count || point.onThumb) {
            this.state.pointer = point.pointer
            this.refresh()
          } else this.clearHover()
        }
      })
      this.addEventListener('pointerleave', () => this.clearHover())
      this.addEventListener('pointerup', (e) => {
        if (this.drag?.id !== e.pointerId) return
        if (this.drag.x !== e.clientX) this.move(e)
        this.finish(true)
      })
      for (const type of ['pointercancel', 'lostpointercapture'] as const)
        this.addEventListener(type, (e) => {
          if (this.drag?.id === e.pointerId) this.finish(false)
        })
      this.addEventListener('keydown', (e) => {
        if (this.disabled || e.altKey || e.ctrlKey || e.metaKey || this.drag) return
        const value = this.key(e.key, this.rtl ? -1 : 1)
        if (value === undefined) return
        e.preventDefault()
        this.commit(value)
      })
    }
    connectedCallback() {
      upgrade(this, (this.constructor as typeof Selection).observedAttributes)
      selections.set(this, this.state)
      this.sync()
    }
    disconnectedCallback() {
      this.finish(false)
      this.clearHover()
      delete this.state.thumb
      selections.delete(this)
    }
    attributeChangedCallback(name: string, old: string | null, next: string | null) {
      if (old === next || !this.isConnected) return
      if (!this.writing && this.drag) this.finish(false, name !== 'value')
      if (this.disabled) this.clearHover()
      this.sync()
    }
    private get rtl() {
      return getComputedStyle(this).direction === 'rtl'
    }
    private refresh() {
      this.dispatchEvent(new Event('liquid-slide', { bubbles: true }))
    }
    private emit(type: string) {
      this.dispatchEvent(new Event(type, { bubbles: true, composed: true }))
    }
    private input(value: T) {
      const before = this.value
      if (value === before) return
      this.writing = true
      this.value = value
      this.writing = false
      if (this.value !== before) this.emit('input')
    }
    protected commit(value: T) {
      if (this.disabled || this.drag) return
      const before = this.value
      this.input(value)
      this.target?.focus({ preventScroll: true })
      if (before !== this.value) this.emit('change')
    }
    private clearHover() {
      if (this.drag || !this.state.pointer) return
      delete this.state.pointer
      this.refresh()
    }
    private coordinate(e: PointerEvent) {
      const box = this.getBoundingClientRect()
      const { width, travel } = selectionMetrics(box.width, box.height, this.state.count)
      const pointer: [number, number] = [e.clientX - box.left, e.clientY - box.top]
      const distance = (pointer[0] - box.width / 2) * (this.rtl ? -1 : 1)
      const position = travel ? 0.5 + distance / travel : 0
      const thumb = this.state.thumb
      // Store the moving thumb in logical units. A direction change can occur
      // between hit testing and the next paint.
      const onThumb =
        Math.abs((position - this.state.position) * travel) <= width / 2 ||
        (!!thumb && Math.abs(position - thumb.position) * box.width <= thumb.halfWidth + 2)
      return { position, onThumb, pointer, travel }
    }
    private begin(e: PointerEvent) {
      if (this.drag || this.disabled || e.button !== 0 || !e.isPrimary || !this.target) return
      const { position, onThumb, pointer, travel } = this.coordinate(e)
      // Make both rounded end caps easy to hit without shortening the rail.
      const stop =
        this.state.count || Math.min(position, 1 - position) * travel > 3
          ? clamp(position)
          : Number(position > 0.5)
      const value = this.at(stop)
      if (value === undefined) return
      const scope = new AbortController()
      const { signal } = scope
      const offset = onThumb ? position - this.state.position : 0
      this.drag = {
        id: e.pointerId,
        start: this.value,
        startX: e.clientX,
        x: e.clientX,
        offset,
        moved: false,
        focusOnRelease: e.pointerType === 'mouse',
        scope,
      }
      this.state.pointer = pointer
      this.setPointerCapture(e.pointerId)
      window.addEventListener('blur', () => this.finish(false), { signal })
      window.addEventListener(
        'keydown',
        (event) => {
          if (event.key === 'Escape') this.finish(false)
        },
        { signal },
      )
      document.addEventListener(
        'visibilitychange',
        () => {
          if (document.hidden) this.finish(false)
        },
        { signal },
      )
      if (this.state.count && value !== this.value) {
        // Short taps travel from the old selection. A sustained press grows a
        // separate lens at the contact and leaves the choice open until release.
        this.drag.pending = value
        const timer = window.setTimeout(() => this.openPreview(clamp(position)), 105)
        signal.addEventListener('abort', () => window.clearTimeout(timer), { once: true })
        this.refresh()
        return
      }
      if (!onThumb) this.input(value)
      if (!this.drag) return
      // A press lifts the current indicator in place, even on a coarse step.
      this.state.drag = this.state.position
      this.state.pressed = true
      this.refresh()
    }
    private openPreview(position: number) {
      if (!this.drag || this.drag.pending === undefined || this.state.preview) return
      this.state.preview = { origin: this.state.position }
      this.state.drag = position
      this.refresh()
    }
    private move(event: PointerEvent) {
      const drag = this.drag!
      drag.x = event.clientX
      const dx = drag.x - drag.startX
      const point = this.coordinate(event)
      this.state.pointer = point.pointer
      if (!drag.moved && Math.abs(dx) < (this.state.count ? 4 : 3)) {
        this.refresh()
        return
      }
      drag.moved = true
      // Release the grab offset gradually so both ends remain reachable.
      const fade = clamp(1 - Math.abs(dx) / Math.max(1, point.travel * 0.32))
      const raw = point.position - drag.offset * fade
      const position = clamp(raw)
      this.openPreview(position)
      drag.pending = undefined
      this.state.pull = this.state.count
        ? dx
        : (raw - position) * point.travel * (this.rtl ? -1 : 1)
      this.state.drag = position
      const value = this.at(position)
      if (value !== undefined) this.input(value)
      this.refresh()
    }
    protected finish(commit: boolean, restore = true) {
      const drag = this.drag
      if (!drag) return
      this.drag = undefined
      drag.scope.abort()
      if (this.hasPointerCapture(drag.id)) this.releasePointerCapture(drag.id)
      if (this.state.preview) this.state.preview.cancelled = !commit
      delete this.state.preview
      delete this.state.pointer
      delete this.state.pull
      delete this.state.drag
      if (commit) {
        if (drag.pending !== undefined) this.input(drag.pending)
        // Touch taps get native focus after pointerup. Forcing it earlier can
        // leave a keyboard ring on the old option throughout the next drag.
        if (drag.focusOnRelease) this.target?.focus({ preventScroll: true })
        if (this.value !== drag.start) this.emit('change')
      } else if (restore) this.input(drag.start)
      this.refresh()
    }
  }

  class Slider extends Selection<number> implements LiquidSliderElement {
    static observedAttributes = [...Selection.observedAttributes, 'min', 'max', 'step']
    constructor() {
      super(false)
    }
    get min() {
      return readNumber(this, 'min', 0)
    }
    set min(value: number) {
      this.setAttribute('min', String(value))
    }
    get max() {
      return Math.max(this.min, readNumber(this, 'max', 100))
    }
    set max(value: number) {
      this.setAttribute('max', String(value))
    }
    get step(): number | 'any' {
      if (this.getAttribute('step') === 'any') return 'any'
      const step = readNumber(this, 'step', 1)
      return step > 0 ? step : 1
    }
    set step(value: number | 'any') {
      this.setAttribute('step', String(value))
    }
    private snap(raw: number) {
      const { min, max, step } = this
      const n = Math.max(min, Math.min(max, raw))
      if (step === 'any') return n
      // Work in step units and remove floating-point noise at half steps.
      const last = Math.floor(Number(((max - min) / step).toPrecision(14)))
      const i = Math.round(Number(((n - min) / step).toPrecision(14)))
      return Math.min(max, Math.max(min, Number((min + Math.min(i, last) * step).toPrecision(14))))
    }
    get value() {
      return this.snap(readNumber(this, 'value', (this.min + this.max) / 2))
    }
    set value(value: number) {
      this.setAttribute('value', String(value))
    }
    protected get target() {
      return this
    }
    protected sync() {
      const { min, max, value } = this
      this.state.position = max === min ? 0 : (value - min) / (max - min)
      this.tabIndex = this.disabled ? -1 : 0
      this.setAttribute('role', 'slider')
      this.setAttribute('aria-disabled', String(this.disabled))
      this.setAttribute('aria-valuemin', String(min))
      this.setAttribute('aria-valuemax', String(max))
      this.setAttribute('aria-valuenow', String(value))
    }
    protected at(position: number) {
      return this.snap(this.min + position * (this.max - this.min))
    }
    protected key(key: string, right: number) {
      const step = this.step === 'any' ? (this.max - this.min) / 100 : this.step
      const delta =
        horizontalStep(key, right) || (key === 'ArrowUp' ? 1 : key === 'ArrowDown' ? -1 : 0)
      if (delta) return this.snap(this.value + step * delta)
      if (key === 'Home') return this.min
      if (key === 'End') return this.snap(this.max)
      if (key === 'PageUp' || key === 'PageDown')
        return this.snap(this.value + step * (key === 'PageUp' ? 10 : -10))
    }
  }

  class Segmented extends Selection<string> implements LiquidSegmentedElement {
    private observer = new MutationObserver((records) => {
      if (
        records.some((r) =>
          r.type === 'childList' ? r.target === this : r.target.parentElement === this,
        )
      ) {
        this.finish(false)
        this.sync()
      }
    })
    constructor() {
      super(true)
      this.addEventListener('click', (e) => {
        // Pointer gestures commit on release. Allow assistive and scripted clicks.
        if (e.detail || !(e.target instanceof Element)) return
        const option = e.target.closest('liquid-segment')
        if (option?.parentElement === this && !option.disabled) this.commit(option.value)
      })
    }
    connectedCallback() {
      super.connectedCallback()
      this.observer.observe(this, {
        childList: true,
        subtree: true,
        attributeFilter: ['disabled', 'value'],
      })
    }
    disconnectedCallback() {
      this.observer.disconnect()
      super.disconnectedCallback()
    }
    private get options() {
      return Array.from(this.children).filter(
        (el): el is LiquidSegmentElement => el.localName === 'liquid-segment',
      )
    }
    private get enabled() {
      return this.options.filter((item) => !item.disabled)
    }
    protected get target() {
      const options = this.enabled
      return options.find((item) => item.value === this.getAttribute('value')) ?? options[0]
    }
    get value() {
      return this.target?.value ?? ''
    }
    set value(value: string) {
      this.setAttribute('value', value)
    }
    protected sync() {
      this.setAttribute('role', 'radiogroup')
      this.setAttribute('aria-disabled', String(this.disabled))
      const selected = this.target
      const items = this.options
      this.state.count = items.length
      this.state.labels = items
      this.state.position = items.indexOf(selected!) / Math.max(1, items.length - 1)
      for (const item of items) {
        item.setAttribute('role', 'radio')
        item.setAttribute('aria-checked', String(item === selected))
        item.setAttribute('aria-disabled', String(item.disabled || this.disabled))
        item.tabIndex = item === selected && !this.disabled ? 0 : -1
      }
    }
    protected at(position: number) {
      const items = this.options
      const item = items[Math.round(position * (items.length - 1))]
      if (item && !item.disabled) return item.value
    }
    protected key(key: string, right: number) {
      const items = this.enabled
      if (!items.length) return
      if (key === 'Home') return items[0].value
      if (key === 'End') return items[items.length - 1].value
      const delta =
        horizontalStep(key, right) || (key === 'ArrowDown' ? 1 : key === 'ArrowUp' ? -1 : 0)
      if (delta)
        return items[(items.indexOf(this.target!) + delta + items.length) % items.length].value
      if (key === ' ' || key === 'Enter') {
        const focused = items.find((item) => item === document.activeElement)
        return focused?.value
      }
    }
  }
  if (!customElements.get('liquid-segment')) customElements.define('liquid-segment', Segment)
  if (!customElements.get('liquid-slider')) customElements.define('liquid-slider', Slider)
  if (!customElements.get('liquid-segmented')) customElements.define('liquid-segmented', Segmented)
}
