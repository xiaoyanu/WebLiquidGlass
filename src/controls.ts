export interface LiquidButtonElement extends HTMLElement {
  disabled: boolean
  loading: boolean
}
export interface LiquidSwitchElement extends LiquidButtonElement {
  checked: boolean
}

declare global {
  interface HTMLElementTagNameMap {
    'liquid-button': LiquidButtonElement
    'liquid-switch': LiquidSwitchElement
  }
}

// A fraction along the logical track. The stage samples this on its next frame.
export const switchDrag = new WeakMap<Element, number>()
export const switchHeld = new WeakSet<Element>()

// At 64 × 28 the thumb is 40 × 24 with two pixels of inset and 20 of travel.
export function switchMetrics(width: number, height: number) {
  const unit = Math.min(width / 48, height / 28)
  const travel = Math.max(width - 44 * unit, width * 0.29)
  return { travel, width: width - travel - 4 * unit, height: 24 * unit }
}

export function defineControls() {
  class GlassButton extends HTMLElement implements LiquidButtonElement {
    static observedAttributes = ['disabled', 'loading', 'aria-label', 'aria-pressed']
    protected button: HTMLButtonElement

    constructor() {
      super()
      const root = this.attachShadow({ mode: 'open', delegatesFocus: true })
      root.innerHTML = `<style>
        :host { display:inline-block; vertical-align:middle; user-select:none; -webkit-tap-highlight-color:transparent; }
        :host([icon-only]) { width:2.75em; height:2.75em }
        :host([icon-only]) span {padding:0}
        :host([disabled]) { opacity:.55 }
        :host(liquid-button[spring="press"]) { touch-action:none; -webkit-user-select:none }
        button { display:grid; place-items:center; position:relative; width:100%; height:100%; border:0; background:none; padding:0;
          font:inherit; color:inherit; cursor:pointer; border-radius:999px; }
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
          if (this.disabled || this.loading) {
            event.stopImmediatePropagation()
            event.preventDefault()
          }
        },
        true,
      )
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
        this.button.disabled = this.disabled || this.loading
        if (this.loading) this.button.setAttribute('aria-busy', 'true')
        else this.button.removeAttribute('aria-busy')
        return
      }
      if (value === null) this.button.removeAttribute(name)
      else this.button.setAttribute(name, value)
    }
  }

  class GlassSwitch extends GlassButton implements LiquidSwitchElement {
    static observedAttributes = [...GlassButton.observedAttributes, 'checked']
    private drag?: { id: number; x: number; travel: number; initial: number }
    private suppressClick = false
    constructor() {
      super()
      this.button.setAttribute('role', 'switch')
      this.button.setAttribute('aria-checked', 'false')
      const style = document.createElement('style')
      style.textContent = `
        :host { width:64px; height:28px; touch-action:pan-y }
        button::before { content:''; position:absolute; inset:min(0px,50% - 22px) 0 }
        span {display:none}`
      this.shadowRoot!.append(style)
      this.button.addEventListener('pointerdown', (e) => {
        if (!e.isPrimary || e.button !== 0 || this.button.disabled || this.drag) return
        this.suppressClick = false
        const box = this.getBoundingClientRect()
        const travel =
          switchMetrics(box.width, box.height).travel *
          (getComputedStyle(this).direction === 'rtl' ? -1 : 1)
        this.drag = { id: e.pointerId, x: e.clientX, travel, initial: Number(this.checked) }
        this.button.setPointerCapture(e.pointerId)
        this.hold()
      })
      this.button.addEventListener('pointermove', (e) => {
        const d = this.drag
        if (!d || d.id !== e.pointerId) return
        const dx = e.clientX - d.x
        if (!switchDrag.has(this) && Math.abs(dx) < 4) return
        switchDrag.set(this, Math.min(1, Math.max(0, d.initial + dx / d.travel)))
        this.refresh()
      })
      this.button.addEventListener('pointerup', (e) => {
        if (e.pointerId !== this.drag?.id) return
        const value = switchDrag.get(this)
        this.finish(value !== undefined)
        if (value !== undefined) this.commit(value >= 0.5)
      })
      for (const type of ['lostpointercapture', 'pointercancel'] as const)
        this.button.addEventListener(type, (e) => {
          if (this.drag?.id === e.pointerId) this.finish(true)
        })
      this.button.addEventListener('blur', () => this.finish(true))
      this.button.addEventListener('keydown', (e) => {
        if (e.key === 'Escape') this.finish(true)
        if (!e.repeat && !this.drag && (e.key === ' ' || e.key === 'Enter')) this.hold()
      })
      this.button.addEventListener('keyup', (e) => {
        if (!this.drag && (e.key === ' ' || e.key === 'Enter')) this.finish(false)
      })
      this.button.addEventListener('click', (e) => {
        // Browsers synthesize a click after a captured drag, even outside the track.
        if (this.suppressClick && e.detail) {
          e.stopPropagation()
          e.preventDefault()
          return
        }
        this.commit(!this.checked)
      })
    }
    private hold() {
      switchHeld.add(this)
      this.refresh()
    }
    private refresh() {
      this.dispatchEvent(new Event('liquid-slide', { bubbles: true }))
    }
    private finish(suppress: boolean) {
      if (this.drag) this.suppressClick = suppress
      this.drag = undefined
      switchDrag.delete(this)
      if (switchHeld.delete(this)) this.refresh()
    }
    disconnectedCallback() {
      this.finish(true)
    }
    private commit(value: boolean) {
      if (this.button.disabled || this.checked === value) return
      this.checked = value
      for (const name of ['input', 'change'])
        this.dispatchEvent(new Event(name, { bubbles: true, composed: true }))
    }
    get checked() {
      return this.hasAttribute('checked')
    }
    set checked(value: boolean) {
      this.toggleAttribute('checked', value)
    }
    attributeChangedCallback(name: string, old: string | null, value: string | null) {
      if (name === 'checked' || name === 'disabled' || name === 'loading') this.finish(true)
      if (name === 'checked') this.button.setAttribute('aria-checked', String(this.checked))
      else super.attributeChangedCallback(name, old, value)
    }
  }
  if (!customElements.get('liquid-button')) customElements.define('liquid-button', GlassButton)
  if (!customElements.get('liquid-switch')) customElements.define('liquid-switch', GlassSwitch)
}
