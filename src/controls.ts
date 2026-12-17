export interface LiquidButtonElement extends HTMLElement {
  disabled: boolean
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

export function defineControls() {
  class GlassButton extends HTMLElement implements LiquidButtonElement {
    static observedAttributes = ['disabled', 'aria-label', 'radius', 'strength', 'blur', 'blur-amount']
    protected button: HTMLButtonElement
    private glass: HTMLElement

    constructor() {
      super()
      const root = this.attachShadow({ mode: 'open', delegatesFocus: true })
      root.innerHTML = `<style>
        :host { display:inline-block; vertical-align:middle; }
        :host([disabled]) { opacity:.55 }
        button { display:block; width:100%; border:0; background:none; padding:0;
          font:inherit; color:inherit; cursor:pointer; border-radius:999px; }
        button:disabled { cursor:not-allowed }
        button:focus-visible { outline:2px solid currentColor; outline-offset:3px }
        liquid-glass { display:flex; align-items:center; justify-content:center;
          gap:.45em; padding:.65em 1.2em; }
        button:enabled:hover liquid-glass::part(surface) { filter:brightness(1.06) }
        button:enabled:active { transform:scale(.96) }
      </style>
      <button type="button" part="button"><liquid-glass radius="999" strength="8" exportparts="surface" part="content"><slot></slot></liquid-glass></button>`
      this.button = root.querySelector('button')!
      this.glass = root.querySelector('liquid-glass')!
      this.addEventListener(
        'click',
        (event) => {
          if (this.disabled) {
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
    click() {
      this.button.click()
    }
    attributeChangedCallback(name: string, _old: string | null, value: string | null) {
      const target = ['disabled', 'aria-label'].includes(name) ? this.button : this.glass
      if (value === null && name === 'strength') value = '8'
      if (value === null && name === 'radius') value = '999'
      if (value === null) target.removeAttribute(name)
      else target.setAttribute(name, value)
    }
  }

  class GlassSwitch extends GlassButton implements LiquidSwitchElement {
    static observedAttributes = [...GlassButton.observedAttributes, 'checked']
    constructor() {
      super()
      this.button.setAttribute('role', 'switch')
      this.button.setAttribute('aria-checked', 'false')
      const style = document.createElement('style')
      style.textContent = `
        liquid-glass { padding:3px; width:44px; height:24px; justify-content:flex-start;
          --glass-tint:var(--switch-off,#52647b66); --glass-shadow:0 1px 3px #0001 }
        :host([checked]) liquid-glass { --glass-tint:var(--switch-on,#23bd71) }
        liquid-glass::before { content:''; background:white; width:24px; height:24px;
          border-radius:50%; box-shadow:0 1px 4px #0003 }
        :host([checked]) liquid-glass::before { transform:translateX(20px) }
        @media (prefers-reduced-motion:no-preference) {
          liquid-glass::before { transition:transform .18s }
        }`
      this.shadowRoot!.append(style)
      this.button.addEventListener('click', () => {
        this.checked = !this.checked
        for (const name of ['input', 'change']) {
          this.dispatchEvent(new Event(name, { bubbles: true, composed: true }))
        }
      })
    }
    get checked() {
      return this.hasAttribute('checked')
    }
    set checked(value: boolean) {
      this.toggleAttribute('checked', value)
    }
    attributeChangedCallback(name: string, old: string | null, value: string | null) {
      if (name === 'checked') this.button.setAttribute('aria-checked', String(this.checked))
      else super.attributeChangedCallback(name, old, value)
    }
  }
  if (!customElements.get('liquid-button')) customElements.define('liquid-button', GlassButton)
  if (!customElements.get('liquid-switch')) customElements.define('liquid-switch', GlassSwitch)
}
