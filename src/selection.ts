import { formControl, upgrade, type LiquidFormField } from './form.js'
import type { LiquidCounterElement } from './counter.js'
import { SelectionPanels } from './selection-panels.js'

export interface LiquidSliderElement extends LiquidFormField {
  size: 'sm' | 'md' | 'lg' | 'xl'
  value: number
  min: number
  max: number
  step: number | 'any'
  ticks: number
  showValue: boolean
  disabled: boolean
}
export interface LiquidTabElement extends HTMLElement {
  value: string
  disabled: boolean
}
export interface LiquidTabBarElement extends LiquidFormField {
  value: string
  disabled: boolean
  orientation: 'horizontal' | 'vertical'
  sizing: 'equal' | 'content'
  indicator: 'cell' | 'content'
  panels: boolean
}
declare global {
  interface HTMLElementTagNameMap {
    'liquid-slider': LiquidSliderElement
    'liquid-tab-bar': LiquidTabBarElement
    'liquid-tab': LiquidTabElement
  }
}

// Logical positions run from start to end, regardless of writing direction.
// A drag can sit between stops even while the public value is snapped.
export interface SelectionState {
  position: number
  vertical?: boolean
  drag?: number
  pressed?: boolean
  scrubbing?: boolean
  // Local CSS coordinates. The label elements stay outside the WebGL textures.
  pointer?: [number, number]
  pull?: number
  labels?: HTMLElement[]
  thumb?: { position: number; halfWidth: number }
}
export const selections = new WeakMap<Element, SelectionState>()

// The tab texture temporarily replaces only the covered part of a DOM label.
// A lost renderer or a detached item cannot rely on another frame to undo it.
export function resetSelectionLabel(item: HTMLElement) {
  const label = item.shadowRoot?.querySelector('span')
  if (!label) return
  label.style.clipPath = ''
  label.style.transform = ''
  label.style.opacity = ''
  label.classList.remove('ink', 'cut')
}

const clamp = (n: number) => Math.max(0, Math.min(1, n))
const trackHeights = { sm: 8, md: 12, lg: 18, xl: 26 }

// Keep the resting thumb within half the rail even on narrow parameter rows.
export function sliderUnit(el: Element, width: number) {
  const track = trackHeights[(el as LiquidSliderElement).size]
  return Math.min(track / 32, width / 264)
}

// Measure the fixed hit areas, never the animated labels. Each cell occupies
// one logical index, with the transition to its neighbour at the shared edge.
export function optionCells(labels: HTMLElement[], host: DOMRect, vertical: boolean, rtl: boolean, fit = false) {
  return labels.map((item) => {
    const rect = item.getBoundingClientRect()
    const length = vertical ? rect.height : rect.width
    const start = vertical
      ? rect.top - host.top
      : rtl
        ? host.right - rect.right
        : rect.left - host.left
    // offsetWidth/Height ignore the press transform on the label.
    const label = fit && item.shadowRoot?.querySelector('span')
    const content = label ? (vertical ? label.offsetHeight + 16 : label.offsetWidth + 32) : length
    return { center: start + length / 2, length, extent: Math.min(length, Math.max(44, content)) }
  })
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
  class Control extends HTMLElement {
    get disabled() {
      return this.hasAttribute('disabled')
    }
    set disabled(on: boolean) {
      this.toggleAttribute('disabled', on)
    }
  }

  class Tab extends Control implements LiquidTabElement {
    static observedAttributes = ['value', 'disabled', 'aria-controls']
    private group: HTMLElement | null = null
    constructor() {
      super()
      this.attachShadow({ mode: 'open' }).innerHTML = `<style>
        span {display:flex;align-items:center;justify-content:center;min-width:0;pointer-events:none;flex-direction:column;line-height:1.2;gap:3px}
        ::slotted([slot=icon]) {display:block;flex:none}
        @media (forced-colors:none) {
          .ink {color:color-mix(in srgb, var(--ink) var(--weight), currentColor)}
          .cut {background-image:linear-gradient(var(--axis),currentColor var(--start),var(--ink) var(--start),
            var(--ink) var(--end),currentColor var(--end));background-clip:text;-webkit-text-fill-color:transparent}
        }
      </style><span part="label"><slot name="icon"></slot><slot></slot></span>`
    }
    connectedCallback() {
      upgrade(this, ['value', 'disabled'])
      this.group = this.parentElement
      if (this.group instanceof TabBar) this.group.optionsChanged()
    }
    disconnectedCallback() {
      resetSelectionLabel(this)
      if (this.group instanceof TabBar) this.group.optionsChanged()
      this.group = null
    }
    attributeChangedCallback(name: string, old: string | null, value: string | null) {
      if (old !== value && this.group instanceof TabBar && (name !== 'aria-controls' || this.group.panels))
        this.group.optionsChanged()
    }
    get value() {
      return this.getAttribute('value') ?? ''
    }
    set value(value: string) {
      this.setAttribute('value', value)
    }
  }

  abstract class Selection<T extends number | string> extends formControl(Control, 'value') {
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
      startCoord: number
      coord: number
      offset: number
      moved: boolean
      focusOnRelease: boolean
      pending?: T
      scope: AbortController
    }
    private writing = false

    constructor(tabs: boolean) {
      super()
      this.attachShadow({ mode: 'open' }).innerHTML = `<style>
        :host{display:inline-block;vertical-align:middle;box-sizing:border-box;
          width:220px;height:44px;border-radius:999px;cursor:pointer;
          user-select:none;-webkit-user-select:none;touch-action:pan-y;-webkit-tap-highlight-color:transparent}
        :host(:focus-visible),::slotted(:focus-visible){outline:2px solid currentColor;outline-offset:2px}
        :host([disabled]),:host(:disabled),::slotted([disabled]){cursor:not-allowed}
        div{display:flex;height:100%;box-sizing:border-box;padding:4px}
        :host(liquid-tab-bar){width:320px;height:64px;font-size:12px}
        :host([orientation=vertical]){width:144px;height:192px;touch-action:pan-x;border-radius:24px}
        :host([orientation=vertical]) div{flex-direction:column}
        :host([sizing=content]) ::slotted(*){flex-basis:auto}
        slot{display:contents}
        ::slotted(liquid-tab){display:flex;flex:1 1 0;align-items:center;justify-content:center;min-width:0;min-height:0;font-weight:500;
          border-radius:999px;gap:.4em;white-space:nowrap;overflow:hidden}
        ::slotted([aria-disabled=true]){opacity:.48}
        :host(liquid-tab-bar:not([data-painted])) div {
          border-radius:inherit;background:var(--surface-fallback,color-mix(in srgb,currentColor 10%,transparent))}
        :host(:not([data-painted])) ::slotted([aria-selected=true]) {background:#ffffff1a;box-shadow:0 1px 4px #162d5512}
        @media (prefers-reduced-motion:no-preference) and (forced-colors:none) {
          :host(:not([data-painted],[spring=none],[disabled],:disabled)) ::slotted(liquid-tab) {
            transition:background-color 180ms ease-out,box-shadow 180ms ease-out}
        }
        @media (forced-colors:active) {
          ::slotted([aria-selected=true]) {outline:2px solid Highlight;outline-offset:-3px}
        }
      </style>${tabs ? '<div><slot></slot></div>' : ''}`
      this.addEventListener('dragstart', (e) => e.preventDefault())
      this.addEventListener('pointerdown', (e) => this.begin(e))
      this.addEventListener('pointermove', (e) => {
        if (this.drag?.id === e.pointerId) this.move(e)
        else if (!this.drag && !this.inactive && e.pointerType === 'mouse' && !e.buttons) {
          const point = this.coordinate(e)
          if (this.state.labels || point.onThumb) {
            this.state.pointer = point.pointer
            this.refresh()
          } else this.clearHover()
        }
      })
      this.addEventListener('pointerleave', () => this.clearHover())
      this.addEventListener('pointerup', (e) => {
        if (this.drag?.id !== e.pointerId) return
        if (this.drag.coord !== this.coord(e)) this.move(e)
        this.finish(true)
      })
      for (const type of ['pointercancel', 'lostpointercapture'] as const)
        this.addEventListener(type, (e) => {
          if (this.drag?.id === e.pointerId) this.finish(false)
        })
      this.addEventListener('keydown', (e) => {
        if (e.defaultPrevented || this.inactive || e.altKey || e.ctrlKey || e.metaKey || this.drag) return
        const value = this.key(e.key, this.rtl ? -1 : 1)
        if (value === undefined) return
        e.preventDefault()
        this.commit(value)
      })
    }
    connectedCallback() {
      upgrade(this, (this.constructor as typeof Selection).observedAttributes)
      this.connectField()
      selections.set(this, this.state)
      this.sync()
    }
    protected get inactive() {
      return this.disabled || this.matches(':disabled')
    }
    formResetCallback() {
      // Unnamed tab bars navigate without participating in a form reset.
      if (this.state.labels && !this.name) return
      this.finish(false, false)
      this.resetField()
    }
    formDisabledCallback(disabled: boolean) {
      if (disabled) {
        this.finish(false)
        this.clearHover()
      }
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
      if (this.inactive) this.clearHover()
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
      if (this.inactive || this.drag) return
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
    private coord(e: PointerEvent) {
      return this.state.vertical ? e.clientY : e.clientX
    }
    private coordinate(e: PointerEvent, grab = 0) {
      const box = this.getBoundingClientRect()
      const pointer: [number, number] = [e.clientX - box.left, e.clientY - box.top]
      const { labels, vertical } = this.state
      const rtl = !vertical && this.rtl
      const distance = vertical ? pointer[1] : rtl ? box.width - pointer[0] : pointer[0]
      if (labels?.length) {
        const cells = optionCells(labels, box, !!vertical, rtl)
        const cursor = distance - grab
        const hit = (px: number) => {
          const i = cells.findIndex((cell) => px <= cell.center + cell.length / 2)
          return i < 0 ? cells.length - 1 : i
        }
        const index = hit(cursor)
        const cell = cells[index]
        const grabOffset = distance - cell.center
        const offset = (cursor - cell.center) / Math.max(1, cell.length)
        const travel = cells[cells.length - 1].center - cells[0].center
        const position = travel ? (index + offset) / (cells.length - 1) : 0
        const onThumb = index === Math.round(this.state.position * (cells.length - 1))
        return { position, onThumb, pointer, travel, grabOffset, stop: hit(distance) / Math.max(1, cells.length - 1) }
      }
      const travel = box.width
      const unit = sliderUnit(this, box.width)
      const position = travel ? distance / travel : 0
      const thumb = this.hasAttribute('data-painted') && this.state.thumb
      // Store the moving thumb in logical units. A direction change can occur
      // between hit testing and the next paint.
      const half = 66 * unit
      const rest = Math.max(half, Math.min(travel - half, this.state.position * travel))
      const center = thumb ? thumb.position * travel : rest
      const onThumb = Math.abs(distance - center) <= (thumb ? thumb.halfWidth : half) + 8 * unit
      return { position, onThumb, pointer, travel }
    }
    private begin(e: PointerEvent) {
      if (this.drag || this.inactive || e.button !== 0 || !e.isPrimary || !this.target) return
      const { position, onThumb, pointer, travel, grabOffset, stop: cell } = this.coordinate(e)
      // Make both rounded end caps easy to hit without shortening the rail.
      const stop =
        this.state.labels || Math.min(position, 1 - position) * travel > 3
          ? clamp(position)
          : Number(position > 0.5)
      const value = this.at(cell ?? stop)
      if (value === undefined) return
      const scope = new AbortController()
      const { signal } = scope
      const offset = this.state.labels ? grabOffset ?? 0 : onThumb ? position - this.state.position : 0
      this.drag = {
        id: e.pointerId,
        start: this.value,
        startCoord: this.coord(e),
        coord: this.coord(e),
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
      if (this.state.labels) {
        // Follow the pressed cell immediately. Panels and focus wait for release.
        this.drag.pending = value
        this.state.drag = cell
        this.state.pressed = true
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
    private move(event: PointerEvent) {
      const drag = this.drag!
      drag.coord = this.coord(event)
      const delta = drag.coord - drag.startCoord
      const point = this.coordinate(event, this.state.labels ? drag.offset : 0)
      this.state.pointer = point.pointer
      if (!drag.moved && Math.abs(delta) < (this.state.labels ? 4 : 3)) {
        this.refresh()
        return
      }
      // Release the grab offset gradually so both ends remain reachable.
      const fade = clamp(1 - Math.abs(delta) / Math.max(1, point.travel * 0.32))
      const raw = this.state.labels ? point.position : point.position - drag.offset * fade
      const position = clamp(raw)
      this.state.scrubbing = true
      drag.moved = true
      drag.pending = undefined
      if (!this.state.labels) this.state.pull = (raw - position) * point.travel * (this.rtl ? -1 : 1)
      this.state.drag = position
      // The glass keeps the grab offset. The tab under the finger wins on release.
      const value = this.at(this.state.labels ? point.stop ?? position : position)
      // Scrub a parameter live. A tab can switch an entire screen, so choose
      // the final panel only once the gesture has been committed.
      if (this.state.labels) drag.pending = value
      else if (value !== undefined) this.input(value)
      this.refresh()
    }
    protected finish(commit: boolean, restore = true) {
      const drag = this.drag
      if (!drag) return
      this.drag = undefined
      drag.scope.abort()
      if (this.hasPointerCapture(drag.id)) this.releasePointerCapture(drag.id)
      delete this.state.pointer
      delete this.state.pull
      delete this.state.scrubbing
      delete this.state.drag
      if (commit) {
        if (drag.pending !== undefined) this.input(drag.pending)
        // Touch taps get native focus after pointerup. Forcing it earlier can
        // leave a keyboard ring on the old option throughout the next drag.
        if (drag.focusOnRelease) this.target?.focus({ preventScroll: true })
        if (this.value !== drag.start) this.emit('change')
      } else if (restore && !this.state.labels) this.input(drag.start)
      this.refresh()
    }
  }

  class Slider extends Selection<number> implements LiquidSliderElement {
    static observedAttributes = [...Selection.observedAttributes, 'min', 'max', 'step', 'ticks', 'show-value', 'active-tint', 'size']
    private scale: HTMLElement
    private fallback: HTMLElement
    private readout?: LiquidCounterElement
    constructor() {
      super(false)
      const style = document.createElement('style')
      style.textContent = `
        :host {position:relative;container-type:inline-size;cursor:grab}
        :host(:active) {cursor:grabbing}
        :host([size=lg]) {height:47px}
        :host([size=xl]) {height:64px}
        span,liquid-counter {pointer-events:none}
        :host(:disabled) span,:host(:disabled) liquid-counter {opacity:.5}
        [part=scale] {position:absolute;inset:auto 1px 0;display:flex;justify-content:space-between;align-items:start}
        [part=tick] {width:1px;height:3px;background:currentColor;opacity:.46;border-radius:1px}
        [part=tick]:is(:first-child,:last-child,:nth-child(5n+1)) {height:5px;opacity:.78}
        [part=value],::slotted([slot=label]) {position:absolute;bottom:calc(100% + 3px);font:500 13px/1.25 system-ui;
          pointer-events:none}
        [part=value] {inset-inline-end:0;opacity:.65}
        ::slotted([slot=label]) {inset-inline-start:0}
        ::slotted(:is([slot=start],[slot=end])) {position:absolute;top:50%;translate:0 -50%;pointer-events:none;
          width:16px;height:16px;opacity:.65}
        ::slotted([slot=start]) {inset-inline-end:calc(100% + 14px)}
        ::slotted([slot=end]) {inset-inline-start:calc(100% + 14px)}
        .rail {position:absolute;inset:50% 0 auto;translate:0 -50%;border-radius:999px;
          --unit:min(var(--track) / 32,100cqw / 264);height:calc(32 * var(--unit));
          background:#c6c5c9;background:light-dark(#c6c5c9,#34353b)}
        .rail::before,.rail::after {content:'';position:absolute;border-radius:inherit}
        .rail::before {inset-block:0;inset-inline-start:0;width:var(--position);background:var(--active,#3291ff)}
        .rail::after {height:calc(68 * var(--unit));width:calc(132 * var(--unit));top:50%;translate:0 -50%;
          background:white;box-shadow:inset 0 0 0 1px #0001,inset 0 1px 3px #14234412;
          inset-inline-start:clamp(0px,var(--position) - 66 * var(--unit),100% - 132 * var(--unit))}
        :host([data-painted]) .rail {display:none}
        @media (forced-colors:active) {
          :host([data-painted]) .rail {display:block;background:GrayText}
          .rail::before,.rail::after {background:Highlight}
        }`
      this.scale = document.createElement('span')
      this.scale.setAttribute('part', 'scale')
      this.scale.setAttribute('aria-hidden', 'true')
      this.fallback = document.createElement('span')
      this.fallback.className = 'rail'
      this.fallback.setAttribute('aria-hidden', 'true')
      this.shadowRoot!.append(style, this.scale, this.fallback)
      for (const name of ['label', 'start', 'end']) {
        const slot = document.createElement('slot')
        slot.name = name
        this.shadowRoot!.append(slot)
      }
    }
    connectedCallback() {
      upgrade(this, ['showValue'])
      super.connectedCallback()
    }
    get size(): LiquidSliderElement['size'] {
      const size = this.getAttribute('size')
      return size === 'sm' || size === 'lg' || size === 'xl' ? size : 'md'
    }
    set size(size: LiquidSliderElement['size']) {
      this.setAttribute('size', size)
    }
    get ticks() {
      return Math.max(0, Math.min(100, Math.trunc(readNumber(this, 'ticks', 0))))
    }
    set ticks(value: number) {
      this.setAttribute('ticks', String(value))
    }
    get showValue() {
      return this.hasAttribute('show-value')
    }
    set showValue(value: boolean) {
      this.toggleAttribute('show-value', value)
    }
    private display(value: number) {
      const ticks = this.ticks
      const count = ticks ? ticks + 1 : 0
      if (this.scale.childElementCount !== count) {
        this.scale.replaceChildren(...Array.from({ length: count }, () => {
          const tick = document.createElement('i')
          tick.setAttribute('part', 'tick')
          return tick
        }))
      }
      this.fallback.style.setProperty('--track', trackHeights[this.size] + 'px')
      this.fallback.style.setProperty('--position', this.state.position * 100 + '%')
      const color = this.getAttribute('active-tint') ?? ''
      this.fallback.style.setProperty('--active', /^#([\da-f]{3}|[\da-f]{6})$/i.test(color) ? color : '')
      if (!this.showValue) {
        this.readout?.remove()
        this.readout = undefined
        return
      }
      const precision = this.step === 'any' ? 3 : 14
      if (!this.readout) {
        const counter = document.createElement('liquid-counter')
        counter.setAttribute('part', 'value')
        counter.setAttribute('aria-hidden', 'true')
        counter.follow = true
        counter.format = { maximumFractionDigits: precision }
        counter.value = value
        this.shadowRoot!.append(counter)
        this.readout = counter
      } else {
        if (this.readout.format.maximumFractionDigits !== precision)
          this.readout.format = { maximumFractionDigits: precision }
        this.readout.value = value
      }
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
      this.display(value)
      this.setFormValue(String(value))
      this.tabIndex = this.inactive ? -1 : 0
      this.setAttribute('role', 'slider')
      this.setAttribute('aria-disabled', String(this.inactive))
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

  class TabBar extends Selection<string> implements LiquidTabBarElement {
    static observedAttributes = [...Selection.observedAttributes, 'orientation', 'sizing', 'indicator', 'panels']
    private binding?: SelectionPanels
    get indicator(): 'cell' | 'content' {
      return this.getAttribute('indicator') === 'content' ? 'content' : 'cell'
    }
    set indicator(value: 'cell' | 'content') {
      this.setAttribute('indicator', value)
    }
    get panels() {
      return this.hasAttribute('panels')
    }
    set panels(value: boolean) {
      this.toggleAttribute('panels', value)
    }
    disconnectedCallback() {
      super.disconnectedCallback()
      this.binding?.disconnect()
      this.binding = undefined
      this.removeAttribute('data-painted')
    }
    get orientation(): 'horizontal' | 'vertical' {
      return this.getAttribute('orientation') === 'vertical' ? 'vertical' : 'horizontal'
    }
    set orientation(value: 'horizontal' | 'vertical') {
      this.setAttribute('orientation', value)
    }
    get sizing(): 'equal' | 'content' {
      return this.getAttribute('sizing') === 'content' ? 'content' : 'equal'
    }
    set sizing(value: 'equal' | 'content') {
      this.setAttribute('sizing', value)
    }
    constructor() {
      super(true)
      this.addEventListener('click', (e) => {
        // Pointer gestures commit on release. Allow assistive and scripted clicks.
        if (e.detail || !(e.target instanceof Element)) return
        const option = e.target.closest('liquid-tab')
        if (option?.parentElement === this && !option.disabled) this.commit(option.value)
      })
    }
    // FormData may be read in the same turn as an option edit, before a
    // MutationObserver would have had a chance to update the selected value.
    optionsChanged() {
      if (!this.isConnected) return
      this.finish(false)
      this.sync()
    }
    private get options() {
      return Array.from(this.children).filter(
        (el): el is LiquidTabElement => el.localName === 'liquid-tab',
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
      this.setAttribute('role', 'tablist')
      this.setAttribute('aria-disabled', String(this.inactive))
      const selected = this.target
      this.setFormValue(selected?.value ?? null)
      const items = this.options
      this.setAttribute('aria-orientation', this.orientation)
      this.state.vertical = this.orientation === 'vertical'
      this.state.labels = items
      this.state.position = items.indexOf(selected!) / Math.max(1, items.length - 1)
      for (const item of items) {
        item.setAttribute('role', 'tab')
        item.setAttribute('aria-selected', String(item === selected))
        item.setAttribute('aria-disabled', String(item.disabled || this.inactive))
        item.tabIndex = item === selected && !this.inactive ? 0 : -1
      }
      if (this.panels && this.isConnected) {
        this.binding ??= new SelectionPanels(this, this.getRootNode() as Document | ShadowRoot, () => this.sync())
        this.binding.sync(items, selected)
      } else if (this.binding) {
        this.binding.disconnect()
        this.binding = undefined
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
      if (key.startsWith('Arrow')) {
        const horizontal = key === 'ArrowLeft' || key === 'ArrowRight'
        if (horizontal === this.state.vertical) return
      }
      const delta =
        horizontalStep(key, right) || (key === 'ArrowDown' ? 1 : key === 'ArrowUp' ? -1 : 0)
      if (delta)
        return items[(items.indexOf(this.target!) + delta + items.length) % items.length].value
      if (key === ' ' || key === 'Enter') {
        const focused = items.find((item) => item.matches(':focus'))
        return focused?.value
      }
    }
  }
  if (!customElements.get('liquid-slider')) customElements.define('liquid-slider', Slider)
  if (!customElements.get('liquid-tab')) customElements.define('liquid-tab', Tab)
  if (!customElements.get('liquid-tab-bar')) customElements.define('liquid-tab-bar', TabBar)
}
