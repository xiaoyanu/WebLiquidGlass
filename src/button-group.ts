import { upgrade } from './form.js'
import { Axis } from './spring.js'
import { contactAt, type Lens } from './renderer.js'

export interface LiquidButtonGroupElement extends HTMLElement {
  orientation: 'horizontal' | 'vertical'
  disabled: boolean
}

declare global {
  interface HTMLElementTagNameMap {
    'liquid-button-group': LiquidButtonGroupElement
  }
}

const style = `
  :host {display:inline-flex;align-items:center;vertical-align:middle;flex:none;
    --item:32px;--pad:4px;--inset:14px;--icon:16px;--gap:8px;--font:14px;
    padding:var(--pad);border-radius:999px;box-sizing:border-box;white-space:nowrap;
    user-select:none;-webkit-user-select:none;-webkit-tap-highlight-color:transparent;
    font-size:var(--font);font-weight:600;color:var(--surface-color,inherit)}
  :host([size=sm]) {--item:28px;--pad:2px;--inset:12px;--icon:14px;--gap:6px;--font:13px}
  :host([size=lg]) {--item:40px;--inset:18px;--icon:18px;--font:15px}
  :host([orientation=vertical]) {flex-direction:column;align-items:stretch;
    border-radius:calc(var(--item) / 2 + var(--pad))}
  :host([hidden]),::slotted([hidden]) {display:none!important}
  :host(:not([data-painted])) {background:var(--surface-fallback,color-mix(in srgb,currentColor 10%,transparent))}
  ::slotted(button),::slotted(span),::slotted(output) {display:inline-flex;align-items:center;
    justify-content:center;gap:var(--gap);flex:none;box-sizing:border-box;height:var(--item);
    min-width:var(--item);font:inherit;color:inherit;text-shadow:inherit;padding:0 var(--inset)}
  ::slotted(button) {border:0;border-radius:999px;cursor:pointer;background:none;touch-action:manipulation}
  ::slotted(button[aria-pressed=true]) {background:#ffffff80;box-shadow:inset 0 1px 0 #ffffffba,0 2px 7px #243c682e}
  :host(:not([disabled])) ::slotted(button:enabled:active:not([aria-disabled=true])) {background:#ffffffa6}
  ::slotted(button:focus-visible) {outline:2px solid currentColor;outline-offset:-2px}
  ::slotted(button[aria-label]) {padding:0}
  :host([disabled]) ::slotted(button),::slotted(button:is(:disabled,[aria-disabled=true])) {opacity:.42;cursor:default}
  ::slotted(hr) {flex:none;border:0;margin:0 2px;color:inherit;background:currentColor;opacity:.36;
    width:1px;height:calc(var(--item) / 2)}
  :host([orientation=vertical]) ::slotted(hr) {height:1px;width:auto;margin:2px 10px}
  /* The icon keeps its column. The second track reveals the label at its intrinsic width. */
  ::slotted(button[data-reveal]) {display:inline-grid;gap:0;grid-template-columns:max-content 0fr;
    padding-inline:calc((var(--item) - var(--icon)) / 2)}
  ::slotted(button[data-reveal])::after {content:attr(aria-label);min-width:0;overflow:clip visible;
    text-indent:var(--gap);white-space:nowrap;opacity:0}
  ::slotted(button[data-reveal][data-shown]) {grid-template-columns:max-content 1fr;padding-inline:var(--inset)}
  ::slotted(button[data-reveal][data-shown])::after {opacity:1}
  @media (prefers-reduced-motion:no-preference) {
    ::slotted(button) {transition:background-color .18s ease,box-shadow .18s ease,color .18s ease}
    ::slotted(button[data-reveal]) {transition:grid-template-columns .32s cubic-bezier(.4,0,.6,1),
      padding .32s cubic-bezier(.4,0,.6,1)}
    ::slotted(button[data-reveal])::after {transition:opacity .32s cubic-bezier(.4,0,.6,1)}
  }
  @media (forced-colors:active) {
    :host {outline:1px solid ButtonText;background:Canvas}
    ::slotted(button[aria-pressed=true]) {border:2px solid Highlight}
  }
`

// The stage expands only the shared rim. Hit targets and native clicks stay in the DOM.
class GroupMotion {
  private pressure = new Axis()
  private time = 0
  point?: [number, number]
  target = 0

  // A fast tap can start and end before the stage draws its first frame.
  press() {
    if (this.pressure.value < .5) this.pressure.velocity = 24
  }

  draw(lens: Lens, box: DOMRect, time: number, reduced: boolean, schedule: () => void) {
    const dt = this.time ? Math.min((time - this.time) / 1000, .064) : 1 / 60
    if (reduced) this.pressure.value = this.pressure.velocity = 0
    const moving = !reduced && this.pressure.advance(this.target, dt, Math.sqrt(300), .56, .001)
    // Light can't have negative intensity. Stop at the first zero instead of
    // flashing a second time when the returning spring crosses it again.
    if (!this.target && this.pressure.value <= 0) {
      this.time = this.pressure.value = this.pressure.velocity = 0
      return
    }
    if (moving) {
      this.time = time
      schedule()
    } else this.time = 0
    const p = Math.max(0, this.pressure.value)
    if (!p) return
    lens.x -= 2 * p
    lens.y -= 2 * p
    lens.width += 4 * p
    lens.height += 4 * p
    lens.interaction = contactAt(this.point, box.x + box.width / 2, box.y + box.height / 2,
      lens.width, lens.height, Math.min(1, p))
  }
}
export const buttonGroups = new WeakMap<Element, GroupMotion>()

export function defineButtonGroup() {
  if (customElements.get('liquid-button-group')) return
  class ButtonGroup extends HTMLElement implements LiquidButtonGroupElement {
    static observedAttributes = ['disabled', 'orientation']
    private original = new Map<HTMLButtonElement, string | null>()
    private get buttons() { return Array.from(this.querySelectorAll<HTMLButtonElement>(':scope > button')) }
    private current?: HTMLButtonElement
    private keyboard = false
    private shown?: HTMLButtonElement
    private touch?: HTMLButtonElement
    private timer?: number
    private changes = new MutationObserver(() => this.sync())
    private motion = new GroupMotion()
    private rebound?: Animation

    constructor() {
      super()
      this.attachShadow({ mode: 'open' }).innerHTML = `<style>${style}</style><slot></slot>`
      this.addEventListener('focusin', e => {
        const button = this.item(e)
        if (button && this.enabled(button)) {
          this.sync(button)
          this.keyboard = button.matches(':focus-visible')
          if (this.keyboard) this.reveal(button)
        }
      })
      this.addEventListener('focusout', e => {
        if (e.relatedTarget && e.relatedTarget === this.touch) return
        // Some browsers blur a newly disabled button before the observer runs.
        const previous = this.item(e)
        if (e.relatedTarget || !previous || this.enabled(previous)) this.keyboard = false
        this.clear()
      })
      this.addEventListener('click', e => {
        const button = this.item(e)
        if (!button) return
        const touch = this.touch === button && e.detail > 0
        this.touch = undefined
        if (!this.enabled(button)) {
          e.preventDefault()
          e.stopImmediatePropagation()
          return
        }
        this.sync(button)
        if (!matchMedia('(prefers-reduced-motion: reduce)').matches) {
          this.rebound?.cancel()
          this.rebound = button.animate({ scale: ['.92', '1.035', '1'] }, { duration: 240, easing: 'ease-out' })
        }
        // Changing widths between touchend and the compatibility mouse events
        // can shift the next button out from under the tap before click fires.
        if (touch) {
          this.reveal(button)
          this.timer = window.setTimeout(() => this.reveal(), 1200)
        }
      }, true)
      this.addEventListener('keydown', e => this.key(e))
      this.addEventListener('keyup', e => {
        if (e.key === ' ' || e.key === 'Enter') this.light(0)
      })
      this.addEventListener('pointerover', e => {
        if (e.pointerType !== 'mouse' || e.buttons) return
        const button = this.item(e)
        this.reveal(button && this.enabled(button) ? button : undefined)
        this.point(e, .25)
      })
      this.addEventListener('pointermove', e => this.point(e, e.buttons === 1 ? 1 : .25))
      this.addEventListener('pointerdown', e => {
        if (!e.isPrimary || e.button !== 0) return
        this.keyboard = false
        this.touch = e.pointerType === 'touch' ? this.item(e) : undefined
        this.point(e, 1)
      })
      this.addEventListener('pointerup', e => {
        if (e.isPrimary) this.light(0)
      })
      this.addEventListener('pointerleave', e => {
        this.light(0)
        if (e.pointerType === 'mouse') this.reveal(this.current?.matches(':focus-visible') ? this.current : undefined)
      })
      this.addEventListener('pointercancel', () => this.clear())
    }
    connectedCallback() {
      upgrade(this, ['disabled', 'orientation'])
      this.setAttribute('role', 'toolbar')
      buttonGroups.set(this, this.motion)
      this.changes.observe(this, { childList: true, subtree: true, attributes: true,
        attributeFilter: ['disabled', 'hidden', 'aria-disabled', 'inert'] })
      this.sync()
    }
    disconnectedCallback() {
      this.changes.disconnect()
      this.rebound?.cancel()
      this.keyboard = false
      this.clear()
      this.motion = new GroupMotion()
      this.removeAttribute('data-painted')
      this.restore()
    }
    attributeChangedCallback(name: string) {
      if (name === 'disabled' && this.disabled) this.clear()
      if (this.isConnected) this.sync()
    }
    get disabled() { return this.hasAttribute('disabled') }
    set disabled(value: boolean) { this.toggleAttribute('disabled', value) }
    get orientation(): 'horizontal' | 'vertical' {
      return this.getAttribute('orientation') === 'vertical' ? 'vertical' : 'horizontal'
    }
    set orientation(value: 'horizontal' | 'vertical') { this.setAttribute('orientation', value) }

    private item(e: Event) {
      const button = e.target instanceof Element ? e.target.closest('button') : null
      return button?.parentElement === this ? button : undefined
    }
    private enabled(button: HTMLButtonElement) {
      return !this.disabled && !button.matches(':disabled,[hidden],[inert],[aria-disabled=true]')
    }
    private restore() {
      for (const [button, index] of this.original) {
        if (this.isConnected && button.parentElement === this) continue
        if (index == null) button.removeAttribute('tabindex')
        else button.setAttribute('tabindex', index)
        this.original.delete(button)
      }
    }
    private sync(preferred = this.current) {
      this.restore()
      this.setAttribute('aria-orientation', this.orientation)
      if (this.getAttribute('aria-disabled') !== String(this.disabled))
        this.setAttribute('aria-disabled', String(this.disabled))
      const buttons = this.buttons
      const keep = preferred && buttons.includes(preferred) && this.enabled(preferred)
      this.current = keep ? preferred : buttons.find(item => this.enabled(item))
      if (this.shown && (!buttons.includes(this.shown) || !this.enabled(this.shown))) this.clear()
      for (const button of buttons) {
        if (!this.original.has(button)) this.original.set(button, button.getAttribute('tabindex'))
        button.tabIndex = button === this.current ? 0 : -1
      }
      for (const line of this.querySelectorAll(':scope > hr'))
        line.setAttribute('aria-orientation', this.orientation === 'vertical' ? 'horizontal' : 'vertical')
      if (!keep && this.keyboard) {
        this.keyboard = false
        if (document.activeElement === document.body || preferred?.matches(':focus'))
          this.current?.focus({ preventScroll: true })
      }
    }
    private key(e: KeyboardEvent) {
      if (e.defaultPrevented || e.altKey || e.ctrlKey || e.metaKey || e.isComposing) return
      const item = this.item(e)
      if (!item || !this.enabled(item)) return
      this.keyboard = true
      if (e.key === ' ' || e.key === 'Enter') {
        const r = item.getBoundingClientRect()
        this.light(1, [r.x + r.width / 2, r.y + r.height / 2])
        return
      }
      const items = this.buttons.filter(button => this.enabled(button))
      const vertical = this.orientation === 'vertical'
      const right = !vertical && getComputedStyle(this).direction === 'rtl' ? -1 : 1
      const index = items.indexOf(item)
      let next: number
      if (e.key === 'Home') next = 0
      else if (e.key === 'End') next = items.length - 1
      else if (e.key === (vertical ? 'ArrowUp' : 'ArrowLeft')) next = index - right
      else if (e.key === (vertical ? 'ArrowDown' : 'ArrowRight')) next = index + right
      else return
      e.preventDefault()
      items[(next + items.length) % items.length]?.focus()
    }
    private reveal(button?: HTMLButtonElement) {
      clearTimeout(this.timer)
      if (this.shown === button) return
      this.shown?.removeAttribute('data-shown')
      this.shown = button?.hasAttribute('data-reveal') ? button : undefined
      this.shown?.setAttribute('data-shown', '')
    }
    private point(e: PointerEvent, strength: number) {
      const button = this.item(e)
      if (e.isPrimary) this.light(button && this.enabled(button) ? strength : 0, [e.clientX, e.clientY])
    }
    private light(target: number, point?: [number, number]) {
      if (target === 1 && this.motion.target !== 1 && this.hasAttribute('data-painted')) this.motion.press()
      if (target && point) this.motion.point = point
      this.motion.target = target
      this.dispatchEvent(new Event('liquid-slide', { bubbles: true }))
    }
    private clear() {
      this.touch = undefined
      this.reveal()
      this.light(0)
    }
  }
  customElements.define('liquid-button-group', ButtonGroup)
}
