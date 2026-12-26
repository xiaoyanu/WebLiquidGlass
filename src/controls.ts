import { formControl, upgrade, type LiquidFormField } from './form.js'
import { param } from './spring.js'
import { ActionTask, actionLabels, actionStyle, type AsyncControl, type LiquidAction, type LiquidActionState } from './async.js'

interface ButtonBase extends HTMLElement {
  disabled: boolean
  loading: boolean
}
export interface LiquidButtonElement extends ButtonBase, AsyncControl {
  size: 'sm' | 'md' | 'lg' | 'xl'
  readonly state: LiquidActionState
}
export interface LiquidCheckboxElement extends ButtonBase, LiquidFormField {
  checked: boolean
  value: string
}
export interface LiquidSwitchElement extends LiquidCheckboxElement {
  flick: boolean
  knobBounce: number
}

declare global {
  interface HTMLElementTagNameMap {
    'liquid-button': LiquidButtonElement
    'liquid-checkbox': LiquidCheckboxElement
    'liquid-switch': LiquidSwitchElement
  }
}

interface SwitchPress {
  position?: number
  point?: [number, number]
}
export const switchPress = new WeakMap<Element, SwitchPress>()
const flickWindow = 80 // ms
const flickSpeed = 0.11 // CSS pixels per ms

// A 137 × 60 track holds an 81 × 51 pill with equal insets. Leave enough
// travel for dragging when a custom track is narrower than that ratio.
export function switchMetrics(width: number, height: number) {
  const unit = Math.min(width / 103, height / 60)
  const travel = Math.max(width - 90 * unit, width * 0.29)
  return { travel, width: width - travel - 9 * unit, height: 51 * unit }
}

export function isAsyncButton(el: Element) {
  return el.localName === 'liquid-button' && (el.hasAttribute('async') || !!(el as LiquidButtonElement).action)
}

export function defineControls() {
  class GlassButton extends HTMLElement implements ButtonBase {
    static observedAttributes = ['disabled', 'loading', 'aria-label', 'aria-pressed']
    protected button: HTMLButtonElement

    constructor() {
      super()
      const root = this.attachShadow({ mode: 'open', delegatesFocus: true })
      root.innerHTML = `<style>
        :host { display:inline-block; vertical-align:middle; user-select:none; -webkit-tap-highlight-color:transparent; }
        :host([icon-only]) {width:2.75em}
        :host([icon-only]) span {padding:0}
        :host([disabled]),:host(:disabled) { opacity:.55 }
        :host(liquid-button:not([spring=none])) { touch-action:none; -webkit-user-select:none }
        button { display:grid; place-items:center; position:relative; width:100%; height:100%; border:0; background:none; padding:0;
          font:inherit; color:inherit; text-shadow:var(--liquid-button-text-shadow,none); cursor:pointer; border-radius:999px; }
        button:disabled { cursor:not-allowed }
        button[aria-busy] {cursor:progress}
        button[aria-busy] span {opacity:0}
        button[aria-busy]::after {content:''; position:absolute; width:1em; height:1em;
          border:2px solid; border-right-color:transparent; border-radius:50% }
        @media (prefers-reduced-motion:no-preference) {
          button[aria-busy]::after { animation:spin .7s linear infinite }
        }
        @keyframes spin { to {transform:rotate(360deg)} }
        button:focus-visible { outline:2px solid currentColor; outline-offset:3px }
        span { display:flex; align-items:center; justify-content:center;
          gap:.45em; padding:.65em 1.2em; }
      </style>
      <button type="button" part="button"><span part="content"><slot></slot></span></button>`
      this.button = root.querySelector('button')!
      this.addEventListener(
        'click',
        (event) => {
          if (this.button.disabled) {
            event.stopImmediatePropagation()
            event.preventDefault()
          }
        },
        true,
      )
    }
    connectedCallback() {
      upgrade(this, ['disabled', 'loading'])
    }
    get disabled() {
      return this.hasAttribute('disabled')
    }
    set disabled(value: boolean) {
      this.toggleAttribute('disabled', value)
    }
    get loading() {
      return this.hasAttribute('loading')
    }
    set loading(value: boolean) {
      this.toggleAttribute('loading', value)
    }
    click() {
      this.button.click()
    }
    attributeChangedCallback(name: string, _old: string | null, value: string | null) {
      if (name === 'disabled' || name === 'loading') {
        this.button.disabled = this.matches('[disabled],:disabled') || this.loading
        if (this.loading) this.button.setAttribute('aria-busy', 'true')
        else this.button.removeAttribute('aria-busy')
        return
      }
      if (value === null) this.button.removeAttribute(name)
      else this.button.setAttribute(name, value)
    }
  }

  class Button extends GlassButton implements LiquidButtonElement {
    static observedAttributes = [...GlassButton.observedAttributes, 'async', 'pending-label', 'success-label', 'error-label']
    private task?: ActionTask
    private status?: HTMLElement
    private callback: LiquidAction | null = null

    constructor() {
      super()
      const style = document.createElement('style')
      style.textContent = `
        :host {--cap:40px;--icon:16px;height:var(--cap);font-size:14px;font-weight:600}
        :host([size=sm]) {--cap:32px;--icon:14px;font-size:13px}
        :host([size=lg]) {--cap:48px;--icon:18px;font-size:15px}
        :host([size=xl]) {--cap:64px;--icon:20px;font-size:18px}
        :host([icon-only]) {width:var(--cap)}
        span {padding:0 calc(var(--cap) / 2);gap:clamp(6px,calc(var(--cap) / 5),10px);white-space:nowrap}
        ::slotted(svg),i svg {width:var(--icon);height:var(--icon);flex:none}
      `
      this.shadowRoot!.append(style)
      this.addEventListener('click', event => {
        if (!event.defaultPrevented && !this.loading) this.task?.run()
      })
    }
    connectedCallback() {
      super.connectedCallback()
      upgrade(this, ['size', 'action'])
      this.syncMode()
    }
    get size(): LiquidButtonElement['size'] {
      const size = this.getAttribute('size')
      return size === 'sm' || size === 'lg' || size === 'xl' ? size : 'md'
    }
    set size(value: LiquidButtonElement['size']) { this.setAttribute('size', value) }

    disconnectedCallback() {
      this.reset()
      this.removeAttribute('data-painted')
    }
    get action() { return this.callback }
    set action(value: LiquidAction | null) {
      this.callback = value
      if (this.isConnected) this.syncMode()
    }
    get state() { return this.task?.state ?? 'idle' }
    reset() { this.task?.reset() }
    attributeChangedCallback(name: string, old: string | null, value: string | null) {
      if (name === 'async') {
        if (this.isConnected) this.syncMode()
        return
      }
      if (!name.endsWith('-label') || name === 'aria-label') super.attributeChangedCallback(name, old, value)
      if (this.task) this.sync()
    }
    private syncMode() {
      if (!isAsyncButton(this)) {
        if (!this.task) return
        this.reset()
        this.task = undefined
        this.status?.remove()
        this.status = undefined
        this.shadowRoot!.querySelector('style[data-async]')?.remove()
        this.button.querySelector('i')?.remove()
        this.button.querySelector('span')!.innerHTML = '<slot></slot>'
        for (const key of ['--size', '--joined', '--pulse']) this.button.style.removeProperty(key)
        this.removeAttribute('data-state')
        this.removeAttribute('data-painted')
        return
      }
      if (this.task) return
      this.task = new ActionTask(this, () => this.sync())
      this.status = document.createElement('div')
      const style = document.createElement('style')
      style.dataset.async = ''
      style.textContent = actionStyle
      this.status.setAttribute('role', 'status')
      this.shadowRoot!.append(style, this.status)
      this.button.querySelector('span')!.innerHTML = `
        <b class="active"><slot></slot></b>
        <b aria-hidden="true"></b><b aria-hidden="true"></b><b aria-hidden="true"></b>`
      this.button.insertAdjacentHTML('beforeend', `<i part="icon" aria-hidden="true">
        <svg class="arrow" width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor"
          stroke-linecap="round" stroke-linejoin="round" stroke-width="2"><path d="M4 12h15m-7-7 7 7-7 7"/></svg>
        <svg class="retry" width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor"
          stroke-linecap="round" stroke-linejoin="round" stroke-width="2"><path d="M4 4v6h6M4 10a8 8 0 1 1 1 7"/></svg>
        <svg class="check" width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor"
          stroke-linecap="round" stroke-linejoin="round" stroke-width="2.5"><path pathLength="1" d="M4 12l5 5L20 6"/></svg>
      </i>`)
      this.sync()
    }
    private sync() {
      const state = this.state
      const busy = state === 'pending' || this.loading
      this.dataset.state = state
      this.toggleAttribute('data-error', state === 'error')
      this.button.disabled = this.disabled || busy || state === 'success'
      if (busy) this.button.setAttribute('aria-busy', 'true')
      else this.button.removeAttribute('aria-busy')
      const labels = this.button.querySelectorAll('b')
      const phase = busy ? 'pending' : state
      labels[0].classList.toggle('active', phase === 'idle')
      let announcement = ''
      Object.entries(actionLabels).forEach(([key, fallback], index) => {
        const label = labels[index + 1]
        const text = this.getAttribute(key + '-label') ?? fallback
        if (label.textContent !== text) label.textContent = text
        label.classList.toggle('active', key === phase)
        if (key === phase) announcement = text
      })
      if (this.status && this.status.textContent !== announcement) this.status.textContent = announcement
    }
  }

  class Checkable extends formControl(GlassButton, 'checked') implements LiquidCheckboxElement {
    static observedAttributes = [...GlassButton.observedAttributes, 'checked', 'value', 'active-tint']
    constructor(role: 'switch' | 'checkbox') {
      super()
      this.button.setAttribute('role', role)
      this.button.setAttribute('aria-checked', 'false')
    }
    connectedCallback() {
      super.connectedCallback()
      upgrade(this, ['checked', 'value'])
      this.connectField()
      if (!this.hasAttribute('aria-label') && this.labels)
        this.button.ariaLabelledByElements = Array.from(this.labels) as Element[]
      this.setFormValue(this.checked ? this.value : null)
    }
    formResetCallback() {
      this.resetField()
    }
    formDisabledCallback(disabled: boolean) {
      this.button.disabled = disabled || this.loading
    }
    get value() {
      return this.getAttribute('value') ?? 'on'
    }
    set value(value: string) {
      this.setAttribute('value', value)
    }
    get checked() {
      return this.hasAttribute('checked')
    }
    set checked(value: boolean) {
      this.toggleAttribute('checked', value)
    }
    protected commit(value: boolean) {
      if (this.button.disabled || this.checked === value) return
      this.checked = value
      for (const name of ['input', 'change'])
        this.dispatchEvent(new Event(name, { bubbles: true, composed: true }))
    }
    attributeChangedCallback(name: string, old: string | null, value: string | null) {
      if (name === 'active-tint') {
        this.button.style.setProperty('--active', value && /^#([\da-f]{3}|[\da-f]{6})$/i.test(value) ? value : '')
      } else if (name === 'checked' || name === 'value') {
        this.button.setAttribute('aria-checked', String(this.checked))
        this.setFormValue(this.checked ? this.value : null)
      } else super.attributeChangedCallback(name, old, value)
    }
  }

  class GlassCheckbox extends Checkable {
    constructor() {
      super('checkbox')
      const style = document.createElement('style')
      style.textContent = `
        :host { width:26px; height:26px; touch-action:manipulation }
        button { border-radius:30% }
        button::before { content:''; position:absolute; inset:min(0px, 50% - 22px) }
        span { width:100%; height:100%; padding:0 }
        svg { width:100%; height:100%; stroke:white; stroke-dasharray:1; stroke-dashoffset:1 }
        [aria-checked=true] svg { stroke-dashoffset:0 }
        :host(:not([data-painted],[merge-distance])) button {background:#26334565;box-shadow:inset 0 0 0 1px #ffffff40}
        :host(:not([data-painted],[merge-distance])) [aria-checked=true] {background:var(--active,#0091ff)}
        @media (forced-colors:none) {
          :host([data-painted]) svg {visibility:hidden;transition:none}
        }
        @media (prefers-reduced-motion:no-preference) {
          :host(:not([data-painted],[merge-distance])) button {transition:background-color .22s ease-in-out}
          svg { transition:stroke-dashoffset .22s ease-in-out }
        }
        @media (forced-colors:active) {
          button { border:2px solid ButtonText }
          svg { stroke:ButtonText }
        }`
      this.shadowRoot!.append(style)
      this.button.querySelector('span')!.innerHTML = `
        <svg viewBox="0 0 24 24" fill="none" aria-hidden="true">
          <path d="M5.8 12.2 10 16.5 18.4 7.7" pathLength="1" stroke-width="2.7"
            stroke-linecap="round" stroke-linejoin="round" />
        </svg>`
      // A label activates the host, whereas a keyboard click starts inside the shadow root.
      this.addEventListener('click', () => this.commit(!this.checked))
    }
  }

  class GlassSwitch extends Checkable implements LiquidSwitchElement {
    private drag?: {
      id: number
      start: number
      travel: number
      initial: number
      samples: { x: number; time: number }[]
      scope: AbortController
    }
    private suppressClick = false
    constructor() {
      super('switch')
      const style = document.createElement('style')
      style.textContent = `
        :host { width:64px; height:28px; touch-action:pan-y }
        button::before { content:''; position:absolute; inset:min(0px,50% - 22px) 0 }
        :host(:not([data-painted])) button {background:#c6c5c9;background:light-dark(#c6c5c9,#34353b)}
        :host(:not([data-painted])) [aria-checked=true] {background:var(--active,#3291ff)}
        :host(:not([data-painted])) button:not([aria-busy])::after {
          content:'';position:absolute;inset-block:7.5%;inset-inline-start:calc(100% * 4.5 / 137);
          width:calc(100% * 81 / 137);background:white;border-radius:inherit;box-shadow:inset 0 1px 3px #14234412}
        :host(:not([data-painted])) [aria-checked=true]:not([aria-busy])::after {inset-inline-start:calc(100% * 51.5 / 137)}
        @media (prefers-reduced-motion:no-preference) {
          :host(:not([data-painted])) button {transition:background-color .2s}
          :host(:not([data-painted])) button:not([aria-busy])::after {transition:inset-inline-start .2s}
        }
        @media (forced-colors:active) {
          button {border:1px solid ButtonText}
          button:not([aria-busy])::after {content:'';position:absolute;inset-block:2px;inset-inline-start:2px;width:60%;
            background:ButtonText;border-radius:inherit}
          [aria-checked=true]::after {inset-inline-start:calc(40% - 2px)}
        }
        span {display:none}`
      this.shadowRoot!.append(style)
      this.button.addEventListener('pointerdown', (e) => {
        if (!e.isPrimary || e.button !== 0 || this.button.disabled || this.drag) return
        this.suppressClick = false
        const box = this.getBoundingClientRect()
        const travel =
          switchMetrics(box.width, box.height).travel *
          (getComputedStyle(this).direction === 'rtl' ? -1 : 1)
        if (!travel) return
        const scope = new AbortController()
        const { signal } = scope
        this.drag = {
          id: e.pointerId,
          start: e.clientX,
          travel,
          initial: Number(this.checked),
          samples: [],
          scope,
        }
        window.addEventListener('blur', () => this.finish(true), { signal })
        window.addEventListener(
          'keydown',
          (event) => {
            if (event.key === 'Escape') this.finish(true)
          },
          { signal },
        )
        document.addEventListener(
          'visibilitychange',
          () => {
            if (document.hidden) this.finish(true)
          },
          { signal },
        )
        this.button.setPointerCapture(e.pointerId)
        switchPress.set(this, {})
        this.move(e)
      })
      this.button.addEventListener('pointermove', (e) => {
        if (e.pointerId === this.drag?.id) this.move(e)
      })
      this.button.addEventListener('pointerup', (e) => {
        const drag = this.drag
        if (!drag || e.pointerId !== drag.id) return
        const value = this.move(e)
        this.finish(value !== undefined)
        if (value === undefined) return
        const first = drag.samples[0]
        const elapsed = first ? e.timeStamp - first.time : 0
        const speed = elapsed > 0 ? ((e.clientX - first.x) * Math.sign(drag.travel)) / elapsed : 0
        this.commit(Math.abs(speed) >= flickSpeed ? speed > 0 : value >= 0.5)
      })
      for (const type of ['lostpointercapture', 'pointercancel'] as const)
        this.button.addEventListener(type, (e) => {
          if (this.drag?.id === e.pointerId) this.finish(true)
        })
      this.button.addEventListener('blur', () => this.finish(true))
      this.button.addEventListener('keydown', (e) => {
        if (e.key === 'Escape') this.finish(true)
        if (!e.repeat && !this.drag && (e.key === ' ' || e.key === 'Enter')) {
          switchPress.set(this, {})
          this.refresh()
        }
      })
      this.button.addEventListener('keyup', (e) => {
        if (!this.drag && (e.key === ' ' || e.key === 'Enter')) this.finish(false)
      })
      this.addEventListener('click', (e) => {
        // Browsers synthesize a click after a captured drag, even outside the track.
        if (this.suppressClick && e.detail) {
          e.stopPropagation()
          e.preventDefault()
          return
        }
        this.commit(!this.checked)
      })
    }
    connectedCallback() {
      super.connectedCallback()
      upgrade(this, ['flick', 'knobBounce'])
    }
    formResetCallback() {
      this.finish(true)
      super.formResetCallback()
    }
    formDisabledCallback(disabled: boolean) {
      if (disabled) this.finish(true)
      super.formDisabledCallback(disabled)
    }
    private move(event: PointerEvent) {
      const drag = this.drag!
      const press = switchPress.get(this)!
      const box = this.getBoundingClientRect()
      press.point = [event.clientX - box.left, event.clientY - box.top]
      const dx = event.clientX - drag.start
      if (press.position !== undefined || Math.abs(dx) >= 3)
        press.position = Math.min(1, Math.max(0, drag.initial + dx / drag.travel))
      if (this.flick) {
        const samples = drag.samples
        samples.push({ x: event.clientX, time: event.timeStamp })
        while (event.timeStamp - samples[0].time > flickWindow) samples.shift()
      }
      this.refresh()
      return press.position
    }
    private refresh() {
      this.dispatchEvent(new Event('liquid-slide', { bubbles: true }))
    }
    private finish(suppress: boolean) {
      const drag = this.drag
      this.drag = undefined
      if (drag) {
        this.suppressClick = suppress
        drag.scope.abort()
        if (this.button.hasPointerCapture(drag.id)) this.button.releasePointerCapture(drag.id)
      }
      if (switchPress.delete(this)) this.refresh()
    }
    disconnectedCallback() {
      this.finish(true)
    }
    get flick() {
      return this.hasAttribute('flick')
    }
    get knobBounce() { return param(this, 'knob-bounce', 0, 0, .6) }
    set knobBounce(value: number) { this.setAttribute('knob-bounce', String(value)) }
    set flick(value: boolean) {
      this.toggleAttribute('flick', value)
    }
    attributeChangedCallback(name: string, old: string | null, value: string | null) {
      if (name === 'checked' || name === 'disabled' || name === 'loading') this.finish(true)
      super.attributeChangedCallback(name, old, value)
    }
  }
  if (!customElements.get('liquid-button')) customElements.define('liquid-button', Button)
  if (!customElements.get('liquid-checkbox'))
    customElements.define('liquid-checkbox', GlassCheckbox)
  if (!customElements.get('liquid-switch')) customElements.define('liquid-switch', GlassSwitch)
}
