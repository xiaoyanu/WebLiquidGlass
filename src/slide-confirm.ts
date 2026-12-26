import {
  ActionTask,
  actionLabels,
  type AsyncControl,
  type LiquidAction,
  type LiquidActionState,
} from './async.js'
import { upgrade } from './form.js'
import { ellipsisStyle } from './label.js'
import { param } from './spring.js'

export type LiquidSlideState = Exclude<LiquidActionState, 'error'>
export interface LiquidSlideConfirmElement extends AsyncControl {
  readonly value: number
  readonly state: LiquidSlideState
  size: 'sm' | 'md' | 'lg' | 'xl'
  threshold: number
}

declare global {
  interface HTMLElementTagNameMap {
    'liquid-slide-confirm': LiquidSlideConfirmElement
  }
}

export interface SlideInput {
  track: HTMLElement
  label: HTMLElement
  thumb: HTMLElement
  mark: SVGPathElement
  position: number
  point?: [number, number]
  held: boolean
  nudge?: boolean
}

export const slideInputs = new WeakMap<Element, SlideInput>()

const style = `
  :host {display:inline-block;vertical-align:middle;position:relative;width:min(100%,288px);height:48px;font-size:14px;container-type:size;
    border-radius:999px;user-select:none;-webkit-user-select:none;-webkit-tap-highlight-color:transparent;
    touch-action:pan-y;font-weight:600}
  :host([size=sm]) {height:40px;font-size:13px;width:min(100%,240px)}
  :host([size=lg]) {height:56px;font-size:15px;width:min(100%,336px)}
  :host([size=xl]) {height:96px;font-size:20px;width:min(100%,360px)}
  :host(:focus-visible) {outline:2px solid currentColor;outline-offset:4px}
  :host([disabled]) {opacity:.55}
  [part=track] {position:absolute;inset:0;border-radius:inherit;display:grid;place-items:center;
    container-type:size;--pos:var(--value);--travel:calc(100% - 100cqh)}
  /* The moving lens measures the outer spans, excluding the shadow clearance. */
  [part=label], [part=status] {display:grid;grid-area:1/1;min-width:0;max-width:calc(100% - 200cqh);
    line-height:1.35;pointer-events:none}
  span > span {${ellipsisStyle('32px')}}
  [part=status] {opacity:0}
  :host(:not([data-state=idle])) [part=label], :host([data-error]) [part=label] {opacity:0}
  :host(:not([data-state=idle])) [part=status], :host([data-error]) [part=status] {opacity:1}
  [part=thumb] {box-sizing:border-box;position:absolute;display:grid;place-items:center;
    inset-inline-start:calc(4px + var(--travel) * var(--pos));top:4px;height:calc(100% - 8px);aspect-ratio:1;width:auto;max-width:calc(100% - 8px);
    border-radius:50%;color:var(--thumb-color,inherit);cursor:grab}
  :host([data-drag]) [part=thumb] {cursor:grabbing;color:inherit}
  :host([aria-disabled=true]) [part=thumb] {cursor:default}
  :host([data-painted]) [part=track] {--pos:var(--display, var(--value))}
  :host(:not([data-painted])) [part=track] {isolation:isolate;background:var(--surface-fallback,#dff4ff38);box-shadow:inset 0 0 0 1px #acc5d5}
  :host(:not([data-painted],[no-fill])) [part=track]::before {content:'';position:absolute;inset-inline-start:4px;inset-block:4px;
    border-radius:999px;max-width:calc(100% - 8px);width:calc(100cqh - 8px + var(--travel) * var(--value));background:#2394f580;z-index:-1}
  :host(:not([data-painted])) [part=thumb] {background:white;box-shadow:0 2px 8px #092d4e30;color:#244158}
  :host([data-state=success]) [part=thumb] {color:white}
  :host([data-state=success]:not([data-painted])) [part=thumb] {background:#1682df}
  svg {grid-area:1/1;width:48%;height:48%}
  slot[name=icon] {display:grid;grid-area:1/1;place-items:center}
  :host(:not([data-state=idle])) slot[name=icon],
  :host([data-painted]) [data-overlap] slot[name=icon],
  :host([data-state=idle]) [data-icon] svg {opacity:0;scale:.65}
  .mark {scale:var(--pop,1)}
  :host([data-painted]) [data-overlap] svg {visibility:hidden}
  :host([data-painted]) .fallback, :host(:not([data-painted])) .mark {display:none}
  :host(:dir(rtl):not([data-state=success])) .fallback {scale:-1 1}
  .fallback path:last-child, :host([data-state=success]) .fallback path:first-child {display:none}
  :host([data-state=success]) .fallback path:last-child {display:block}
  [part=thumb]::after {content:'';grid-area:1/1;width:38%;aspect-ratio:1;
    border:2px solid;border-inline-end-color:transparent;border-radius:50%;opacity:0}
  :host([data-state=pending]) svg {opacity:0}
  :host([data-state=pending]) [part=thumb]::after {opacity:1}
  @media (prefers-reduced-motion:no-preference) {
    [part=label], [part=status], [part=thumb] {transition:opacity .16s,color .16s}
    svg, slot[name=icon], [part=thumb]::after {transition:opacity .12s,scale .25s}
    :host([data-state=idle]:not([disabled],[data-error],[no-shimmer],[data-drag])) [part=label] > span {
      mask-image:linear-gradient(105deg,#0009 38%,black 50%,#0009 62%);mask-size:300% 100%;
      animation:shimmer 2s linear infinite}
    @keyframes shimmer {from {mask-position:100% 0} to {mask-position:0 0}}
    :host([data-state=pending]) [part=thumb]::after {animation:spin .7s linear infinite}
    @keyframes spin {to {transform:rotate(360deg)}}
  }
  @media (forced-colors:active) { [part=track], [part=thumb] {outline:1px solid ButtonText} }
`

export function defineSlideConfirm() {
  if (customElements.get('liquid-slide-confirm')) return
  class SlideConfirm extends HTMLElement implements LiquidSlideConfirmElement {
    get size(): 'sm' | 'md' | 'lg' | 'xl' {
      const size = this.getAttribute('size')
      return size === 'sm' || size === 'lg' || size === 'xl' ? size : 'md'
    }
    set size(value: 'sm' | 'md' | 'lg' | 'xl') { this.setAttribute('size', value) }
    static observedAttributes = ['disabled', 'pending-label', 'success-label', 'error-label', 'dir', 'size', 'no-shimmer', 'no-hint', 'no-fill', 'mirror']
    private task = new ActionTask(this, () => this.sync())
    private generatedLabel: string | null = null
    private callback: LiquidAction | null = null
    private input: SlideInput
    private status: HTMLElement
    private drag?: { id: number; start: number; travel: number; origin: number }
    private scope?: AbortController
    private heldKey?: string
    private frame = 0
    private hintTimer = 0
    private touched = false
    private hint = () => {
      if (this.touched || this.disabled || this.state !== 'idle' || this.scope ||
          this.matches('[no-hint],[data-error]') || !this.hasAttribute('data-painted') ||
          document.hidden || matchMedia('(prefers-reduced-motion: reduce)').matches) return
      const rect = this.getBoundingClientRect()
      if (rect.bottom <= 0 || rect.top >= innerHeight || rect.right <= 0 || rect.left >= innerWidth) return
      this.input.nudge = true
      this.dispatchEvent(new Event('liquid-slide', { bubbles: true }))
    }

    constructor() {
      super()
      const root = this.attachShadow({ mode: 'open' })
      root.innerHTML = `<style>${style}</style><div part="track">
        <span part="label"><span><slot></slot></span></span>
        <span part="status" aria-live="polite"><span></span></span>
        <div part="thumb" aria-hidden="true">
          <slot name="icon"></slot>
          <svg class="mark" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round"
            stroke-linejoin="round"><path d="M9 5l7 7-7 7"/></svg>
          <svg class="fallback" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round"
            stroke-linejoin="round"><path d="M9 5l7 7-7 7"/><path d="M4 12l5 5L20 6"/></svg>
        </div>
      </div>`
      this.input = {
        track: root.querySelector('[part=track]')!,
        label: root.querySelector('[part=label]')!,
        thumb: root.querySelector('[part=thumb]')!,
        mark: root.querySelector('.mark path')!,
        position: 0,
        held: false,
      }
      this.status = root.querySelector('[part=status] > span')!
      this.addEventListener('pointerdown', (e) => this.begin(e))
      this.addEventListener('pointermove', (e) => {
        if (this.drag?.id === e.pointerId) this.move(e)
      })
      this.addEventListener('pointerup', (e) => {
        if (this.drag?.id !== e.pointerId) return
        this.move(e)
        this.finish(this.value >= this.threshold && Math.abs(e.clientX - this.drag.start) >= 3)
      })
      for (const type of ['pointercancel', 'lostpointercapture'] as const)
        this.addEventListener(type, (e) => {
          if (this.drag?.id === e.pointerId) this.finish(false)
        })
      this.addEventListener('keydown', (e) => this.key(e))
      this.addEventListener('keyup', (e) => {
        if (e.key === this.heldKey) this.finish(false)
      })
      this.addEventListener('blur', () => this.finish(false))
      const icon = root.querySelector<HTMLSlotElement>('slot[name=icon]')!
      icon.addEventListener('slotchange', () => this.input.thumb.toggleAttribute('data-icon', icon.assignedNodes().length > 0))
      root.querySelector('slot')!.addEventListener('slotchange', () => this.nameLabel())
    }
    connectedCallback() {
      upgrade(this, ['action', 'disabled', 'threshold', 'size'])
      slideInputs.set(this, this.input)
      if (!this.touched) this.hintTimer = window.setInterval(this.hint, 4200)
      this.setAttribute('role', 'slider')
      this.setAttribute('aria-valuemin', '0')
      this.setAttribute('aria-valuemax', '1')
      this.nameLabel()
      this.sync()
    }
    disconnectedCallback() {
      clearInterval(this.hintTimer)
      this.reset()
      this.removeAttribute('data-painted')
      this.input.track.style.removeProperty('--display')
      this.input.label.style.clipPath = ''
      slideInputs.delete(this)
    }
    attributeChangedCallback(name: string) {
      if (!this.isConnected) return
      if (name === 'size' || name === 'no-shimmer' || name === 'mirror') this.finish(false)
      if (name === 'disabled' || name === 'dir') this.finish(false)
      this.sync()
    }
    get action() {
      return this.callback
    }
    set action(value: LiquidAction | null) {
      this.callback = value
    }
    get disabled() {
      return this.hasAttribute('disabled')
    }
    set disabled(on: boolean) {
      this.toggleAttribute('disabled', on)
    }
    get threshold() {
      return param(this, 'threshold', 0.9, 0.5, 1)
    }
    set threshold(value: number) {
      this.setAttribute('threshold', String(value))
    }
    get value() {
      return this.input.position
    }
    get state() {
      return this.task.state === 'error' ? 'idle' : this.task.state
    }
    reset() {
      this.finish(false)
      this.task.reset()
    }
    private nameLabel() {
      if (
        this.hasAttribute('aria-labelledby') ||
        this.getAttribute('aria-label') !== this.generatedLabel
      )
        return
      this.generatedLabel = this.shadowRoot!.querySelector('slot')!.assignedNodes()
        .map(node => node.textContent).join('').trim() || '滑动确认'
      this.setAttribute('aria-label', this.generatedLabel)
    }
    private sync() {
      this.tabIndex = this.disabled ? -1 : 0
      this.dataset.state = this.state
      this.toggleAttribute('data-error', this.task.state === 'error')
      this.setAttribute('aria-disabled', String(this.disabled || this.state !== 'idle'))
      if (this.state === 'pending') this.setAttribute('aria-busy', 'true')
      else this.removeAttribute('aria-busy')
      const phase = this.task.state
      this.status.textContent =
        phase === 'idle' ? '' : (this.getAttribute(phase + '-label') ?? actionLabels[phase])
      this.update(this.state === 'idle' ? (this.scope ? this.value : 0) : 1)
    }
    private update(position: number) {
      this.input.position = Math.round(Math.max(0, Math.min(1, position)) * 1000) / 1000
      this.input.track.style.setProperty('--value', String(this.value))
      this.setAttribute('aria-valuenow', String(this.value))
      this.setAttribute(
        'aria-valuetext',
        this.status.textContent || Math.round(this.value * 100) + '%',
      )
      this.dispatchEvent(new Event('liquid-slide', { bubbles: true }))
    }
    private listen() {
      clearInterval(this.hintTimer)
      this.touched = true
      this.input.nudge = false
      if (this.scope) return
      if (this.task.state === 'error') this.task.reset()
      const { signal } = (this.scope = new AbortController())
      window.addEventListener('blur', () => this.finish(false), { signal })
      window.addEventListener(
        'keydown',
        (e) => {
          if (e.key === 'Escape') this.finish(false)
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
    }
    private begin(e: PointerEvent) {
      if (
        this.disabled ||
        this.state !== 'idle' ||
        this.drag ||
        this.heldKey ||
        e.button ||
        !e.isPrimary
      )
        return
      const thumb = this.input.thumb.getBoundingClientRect()
      if (e.clientX < thumb.left - 4 || e.clientX > thumb.right + 4) return
      const box = this.getBoundingClientRect()
      const travel = box.width - box.height
      if (travel <= 0) return
      const rtl = getComputedStyle(this).direction === 'rtl'
      const origin = (rtl ? box.right - thumb.right - 4 : thumb.left - box.left - 4) / travel
      this.listen()
      this.drag = { id: e.pointerId, start: e.clientX, travel: rtl ? -travel : travel, origin }
      this.setPointerCapture(e.pointerId)
      this.input.held = true
      this.toggleAttribute('data-drag', true)
      this.move(e)
    }
    private move(e: PointerEvent) {
      const drag = this.drag!
      const box = this.getBoundingClientRect()
      this.input.point = [e.clientX - box.left, e.clientY - box.top]
      this.update(drag.origin + (e.clientX - drag.start) / drag.travel)
    }
    private finish(commit: boolean) {
      if (!this.scope && !commit) return
      this.scope?.abort()
      this.scope = undefined
      const drag = this.drag
      this.drag = undefined
      this.heldKey = undefined
      cancelAnimationFrame(this.frame)
      if (drag && this.hasPointerCapture(drag.id)) this.releasePointerCapture(drag.id)
      this.removeAttribute('data-drag')
      this.input.held = false
      this.input.point = undefined
      if (commit) this.task.run()
      else this.update(0)
    }
    private key(e: KeyboardEvent) {
      if (this.disabled || this.state !== 'idle' || e.ctrlKey || e.altKey || e.metaKey) return
      const key = e.key
      if (key === 'Home' || key === 'Escape') {
        e.preventDefault()
        this.finish(false)
        return
      }
      if (this.drag || this.heldKey) return
      if (key === 'End') {
        e.preventDefault()
        if (!e.repeat) this.finish(true)
      } else if (key === ' ' || key === 'Enter') {
        e.preventDefault()
        if (e.repeat) return
        this.listen()
        this.heldKey = key
        this.input.held = true
        const start = performance.now() - this.value * 900
        const hold = () => {
          this.update((performance.now() - start) / 900)
          if (this.value === 1) this.finish(true)
          else this.frame = requestAnimationFrame(hold)
        }
        hold()
      } else if (key.startsWith('Arrow') || key === 'PageUp' || key === 'PageDown') {
        e.preventDefault()
        this.listen()
        const right = getComputedStyle(this).direction === 'rtl' ? -1 : 1
        const step =
          key === 'ArrowUp' ? 1 : key === 'ArrowDown' ? -1 : key === 'ArrowRight' ? right : -right
        this.update(
          this.value + (key === 'PageUp' ? 0.25 : key === 'PageDown' ? -0.25 : step * 0.1),
        )
        if (this.value === 1) this.finish(true)
      }
    }
  }
  customElements.define('liquid-slide-confirm', SlideConfirm)
}
