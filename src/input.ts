import { upgrade } from './form.js'
import { InputMotion } from './action-motion.js'

export interface LiquidInputElement extends HTMLElement {
  readonly input: HTMLInputElement | null
  value: string
  clear(): void
}

declare global {
  interface HTMLElementTagNameMap {
    'liquid-input': LiquidInputElement
  }
}

export interface InputState {
  wrap: HTMLElement
  filled: boolean
  pressed: boolean
  point?: [number, number]
  shake?: Animation
  motion: InputMotion
}

export const inputFields = new WeakMap<Element, InputState>()

// Anchor the light to the whole control so splitting off a droplet doesn't
// move it. Fade the wrapper independently of the slow motion inside it.
export const focusGlow = (focused: string) => `
  .glow {display:none;position:absolute;inset:11px 10%;z-index:-1;pointer-events:none;opacity:0}
  .glow::before {content:'';position:absolute;inset:0;border-radius:50%;
    color:var(--input-focus,#64baff);background:currentColor;box-shadow:0 0 0 29px currentColor;
    filter:blur(40px);opacity:.28;transform:translate(0,6px)}
  ${focused} + .glow {display:block;opacity:1}
  @media (prefers-reduced-motion:no-preference) {
    .glow {transition:opacity .42s,display .42s allow-discrete}
    @starting-style {${focused} + .glow {opacity:0}}
    .glow::before {animation:breathe 8s ease-in-out infinite paused}
    ${focused} + .glow::before {animation-play-state:running}
    @keyframes breathe {
      0%,100% {opacity:.24;transform:translate(-6%,3px) scale(.96,1)}
      50% {opacity:.34;transform:translate(6%,9px) scale(1.04,1.1)}
    }
  }
  @media (forced-colors:active) {.glow {display:none!important}}
`

const style = `
  :host {display:inline-block;vertical-align:middle;width:18rem;max-width:100%;--h:40px;
    --pad:16px;font-size:14px;color:var(--surface-color,inherit);-webkit-tap-highlight-color:transparent}
  :host([size=sm]) {--h:32px;--pad:12px;font-size:13px}
  :host([size=lg]) {--h:48px;--pad:18px;font-size:16px}
  :host([hidden]),[hidden] {display:none!important}
  .wrap {position:relative;isolation:isolate;height:var(--h);--out:0;--size:min(var(--h),50%)}
  [part=error] {position:absolute;inset-inline:var(--pad);top:calc(100% + 6px);
    color:var(--input-error,#c52a38);font-size:.85em;line-height:1.4}
  @media(prefers-reduced-motion:no-preference) {
    [part=error]:not([hidden]) {animation:error-in .25s cubic-bezier(.23,1,.32,1)}
    @keyframes error-in {from {translate:0 6px;filter:blur(3px);opacity:0}}
  }
  .field {display:flex;align-items:center;box-sizing:border-box;height:100%;border-radius:999px;
    margin-inline-end:calc(var(--size)*1.25*var(--out));padding-inline:var(--pad);cursor:text}
  :host(:not([data-painted])) .wrap[data-filled] {--out:1!important}
  :host(:not([data-painted])) .wrap:not([data-filled]) {--out:0!important}
  :host(:not([data-painted])) :is(.field,.clear) {background:var(--surface-fallback,color-mix(in srgb,currentColor 10%,transparent))}
  ${focusGlow('.wrap:not([data-invalid]) .field:focus-within:not(:has(button:focus))')}
  .wrap[data-invalid] .field {box-shadow:inset 0 0 0 1.5px var(--input-invalid,#ff887d)}
  .wrap[data-disabled] .field {opacity:.5;cursor:default}
  ::slotted(input) {appearance:none;box-sizing:border-box;min-width:0;width:0;flex:1;height:100%;
    padding:0;margin:0;border:0;outline:none;background:transparent;color:inherit;
    caret-color:currentColor;font:inherit;letter-spacing:inherit;text-shadow:inherit}
  ::slotted(input)::placeholder {color:currentColor;opacity:.72}
  ::slotted(input)::-webkit-search-cancel-button {appearance:none}
  ::slotted([slot=start]) {margin-inline-end:9px}
  ::slotted([slot=end]) {margin-inline-start:9px}
  ::slotted([slot]) {flex:none;user-select:none}
  button {display:grid;place-items:center;color:inherit;padding:0;background:none;border:0;
    border-radius:999px;cursor:pointer;touch-action:manipulation;height:100%;flex:none}
  button:focus-visible {outline:2px solid currentColor;outline-offset:-3px}
  button:disabled {cursor:default}
  button svg {width:20px;height:20px;pointer-events:none}
  button:active svg {transform:scale(.88)}
  .reveal {width:var(--h);margin-inline-end:calc(5px - var(--pad))}
  .reveal:not([aria-pressed=true]) .slash {display:none}
  .clear {position:absolute;inset-block-start:0;inset-inline-end:0;width:var(--size);
    opacity:clamp(0,(var(--out) - .6)*2.5,1)}
  :host([data-painted]) .wrap:not([data-apart]) .clear {visibility:hidden}
  .clear:disabled {pointer-events:none}
  .clear svg {width:23px;height:23px}
  @media (pointer:coarse) {::slotted(input) {font-size:max(16px,1em)}}
  @media (prefers-reduced-motion:no-preference) {
    .field {transition:box-shadow .15s}
    button svg {transition:transform .14s}
  }
  @media (forced-colors:active) {.field,.clear {outline:1px solid ButtonText}.field:focus-within {outline:2px solid Highlight}}
`

// The actual form field stays in the light DOM. Labels, editing, IME, autofill,
// browser validation and implicit submission all use that same native input.
export function defineInput() {
  if (customElements.get('liquid-input')) return
  class LiquidInput extends HTMLElement implements LiquidInputElement {
    private state: InputState
    private clearButton: HTMLButtonElement
    private reveal: HTMLButtonElement
    private shown?: HTMLInputElement
    private composing?: HTMLInputElement
    private pendingValue?: string
    private events?: AbortController
    private contact?: AbortController
    private changes = new MutationObserver(() => this.sync())

    constructor() {
      super()
      const root = this.attachShadow({ mode: 'open' })
      root.innerHTML = `<style>${style}</style>
        <div class="wrap">
          <div part="field" class="field">
            <slot name="start"></slot><slot></slot><slot name="end"></slot>
            <button part="reveal" class="reveal" type="button" hidden>
              <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" aria-hidden="true">
                <path d="M2 12Q12 -3 22 12Q12 27 2 12Z"/><circle cx="12" cy="12" r="3.1"/>
                <path class="slash" d="M3 3l18 18" stroke-linecap="round"/>
              </svg>
            </button>
          </div>
          <span class="glow" part="glow" aria-hidden="true"></span>
          <button part="clear" type="button" class="clear" aria-hidden="true" disabled>
            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-linecap="round"
              stroke-width="2.2" aria-hidden="true"><path d="M7 7l10 10M17 7 7 17"/></svg>
          </button>
          <div part="error" role="alert" hidden><slot name="error"></slot></div>
        </div>`
      this.state = { wrap: root.querySelector('.wrap')!, filled: false, pressed: false, motion: new InputMotion() }
      this.clearButton = root.querySelector('.clear')!
      this.reveal = root.querySelector('.reveal')!
      this.clearButton.onclick = () => this.clear()
      this.reveal.onclick = () => this.togglePassword()
      root.addEventListener('mousedown', e => {
        if (e.target !== this.input) e.preventDefault()
      })
      root.querySelector('.field')!.addEventListener('click', e => {
        if (e.target !== this.input && !e.composedPath().includes(this.reveal)) this.focus()
      })
      this.addEventListener('compositionstart', e => {
        if (e.target === this.input) this.composing = this.input!
      })
      this.addEventListener('compositionend', () => {
        this.composing = undefined
        this.sync()
      })
      for (const type of ['input', 'change', 'focusin', 'focusout'])
        this.addEventListener(type, () => this.sync())
      this.addEventListener('invalid', e => {
        if (e.target !== this.input) return
        if (!this.querySelector(':scope > [slot=error]')) return this.shake()
        this.validating = true
        if (this.state.wrap.hasAttribute('data-invalid')) this.shake()
        this.sync()
      }, true)
      this.addEventListener('pointerdown', e => this.press(e))
    }

    private validating = false
    get input() { return this.querySelector<HTMLInputElement>(':scope > input:not([slot])') }
    get value() { return this.pendingValue ?? this.input?.value ?? '' }
    set value(value: string) {
      this.pendingValue = value
      this.sync()
    }
    focus(options?: FocusOptions) { this.input?.focus(options) }

    connectedCallback() {
      inputFields.set(this, this.state)
      upgrade(this, ['value'])
      this.events = new AbortController()
      const { signal } = this.events
      this.getRootNode().addEventListener('reset', e => {
        if (e.target !== this.input?.form) return
        // A user-initiated reset may run microtasks between event listeners.
        // Wait for the whole dispatch and its default action, including cancelation.
        const restored = () => {
          if (signal.aborted || e.defaultPrevented) return
          this.composing = undefined
          this.validating = false
          this.mask()
          this.state.shake?.cancel()
          this.sync()
        }
        queueMicrotask(() => e.eventPhase === Event.NONE ? restored() : requestAnimationFrame(restored))
      }, { capture: true, signal })
      window.addEventListener('pageshow', () => this.sync(), { signal })
      this.changes.observe(this, { childList: true, subtree: true, attributes: true,
        attributeFilter: ['value', 'disabled', 'readonly', 'type', 'slot', 'aria-invalid',
          'no-clear', 'show-label', 'hide-label', 'clear-label'] })
      for (let el = this.parentElement; el; el = el.parentElement) {
        if (el.localName === 'fieldset') this.changes.observe(el, { attributes: true, attributeFilter: ['disabled'] })
      }
      this.sync()
    }

    disconnectedCallback() {
      inputFields.delete(this)
      this.changes.disconnect()
      this.events?.abort()
      this.contact?.abort()
      this.state.pressed = false
      this.state.shake?.cancel()
      this.state.motion = new InputMotion()
      this.composing = undefined
      this.mask()
      this.removeAttribute('data-painted')
    }

    clear() {
      const input = this.input
      if (!input || this.composing || !input.value || input.readOnly || input.matches(':disabled')) return
      const edit = { bubbles: true, composed: true, inputType: 'deleteContentBackward' }
      if (!input.dispatchEvent(new InputEvent('beforeinput', { ...edit, cancelable: true }))) return
      input.value = ''
      input.dispatchEvent(new InputEvent('input', edit))
      input.dispatchEvent(new Event('change', { bubbles: true }))
      this.sync()
      input.focus({ preventScroll: true })
    }

    private mask() {
      if (this.shown?.type === 'text') this.shown.type = 'password'
      this.shown = undefined
    }

    private togglePassword() {
      const input = this.input
      if (!input || this.composing || input.matches(':disabled')) return
      const { selectionStart, selectionEnd, selectionDirection } = input
      if (this.shown) this.mask()
      else if (input.type === 'password') {
        input.type = 'text'
        this.shown = input
      }
      this.sync()
      input.focus({ preventScroll: true })
      if (selectionStart !== null) input.setSelectionRange(selectionStart, selectionEnd, selectionDirection ?? 'none')
    }

    private sync() {
      const input = this.input
      if (input && this.pendingValue !== undefined) {
        input.value = this.pendingValue
        this.pendingValue = undefined
      }
      const disabled = !input || input.matches(':disabled')
      if (this.shown && (this.shown !== input || input.type !== 'text' || disabled)) this.mask()
      if (this.composing !== input) this.composing = undefined
      const state = this.state
      const error = this.querySelector(':scope > [slot=error]')
      if (input?.validity.valid || !error || disabled) this.validating = false
      const invalid = input?.getAttribute('aria-invalid') === 'true' || this.validating
      this.state.wrap.querySelector<HTMLElement>('[part=error]')!.hidden = !invalid || !error
      if (invalid && !state.wrap.hasAttribute('data-invalid')) this.shake()
      state.wrap.toggleAttribute('data-invalid', invalid)
      state.wrap.toggleAttribute('data-disabled', disabled)
      this.reveal.hidden = !this.shown && input?.type !== 'password'
      this.reveal.disabled = disabled
      this.reveal.setAttribute('aria-pressed', String(!!this.shown))
      this.reveal.ariaLabel = this.shown ? this.getAttribute('hide-label') || 'Hide password'
        : this.getAttribute('show-label') || 'Show password'
      this.clearButton.ariaLabel = this.getAttribute('clear-label') || 'Clear'
      // Keep the candidate window and caret still until composition commits.
      const filled = !disabled && !input.readOnly && !this.hasAttribute('no-clear') &&
        (this.composing ? state.filled : !!input.value)
      if (filled === state.filled) return
      this.clearButton.disabled = !filled
      this.clearButton.ariaHidden = filled ? null : 'true'
      state.wrap.toggleAttribute('data-filled', filled)
      state.filled = filled
      this.invalidate()
    }

    private invalidate() {
      this.dispatchEvent(new Event('liquid-slide', { bubbles: true }))
    }

    private shake() {
      if (matchMedia('(prefers-reduced-motion: reduce)').matches || this.composing) return
      const active = this.state.shake
      if (active?.playState === 'running' && Number(active.currentTime) < 60) return
      active?.cancel()
      this.state.shake = this.animate(
        [0, -2, 2, -2, 2, 0].map(x => ({ transform: `translateX(${x}px)`, easing: 'ease-in' })),
        { duration: 200, composite: 'add' },
      )
      this.invalidate()
    }

    private press(event: PointerEvent) {
      if (!event.isPrimary || event.button || this.input?.matches(':disabled')) return
      this.contact?.abort()
      this.contact = new AbortController()
      const { signal } = this.contact
      const move = (e: PointerEvent) => {
        if (event.pointerId !== e.pointerId) return
        const box = this.getBoundingClientRect()
        this.state.point = [e.clientX - box.left, e.clientY - box.top]
        this.invalidate()
      }
      const release = (e: Event) => {
        if (e instanceof PointerEvent && event.pointerId !== e.pointerId) return
        this.contact?.abort()
        this.state.pressed = false
        if (e.type === 'pointerup') this.state.motion.release()
        this.invalidate()
      }
      this.state.pressed = true
      move(event)
      // Native text selection and touch handles retain their pointer capture.
      window.addEventListener('pointermove', move, { signal })
      window.addEventListener('pointerup', release, { signal, capture: true })
      window.addEventListener('pointercancel', release, { signal, capture: true })
      window.addEventListener('blur', release, { signal })
    }
  }
  customElements.define('liquid-input', LiquidInput)
}
