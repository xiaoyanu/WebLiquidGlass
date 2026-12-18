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
    static observedAttributes = ['disabled', 'aria-label']
    protected button: HTMLButtonElement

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
        span { display:flex; align-items:center; justify-content:center;
          gap:.45em; padding:.65em 1.2em; }
      </style>
      <button type="button" part="button"><span part="content"><slot></slot></span></button>`
      this.button = root.querySelector('button')!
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
      if (value === null) this.button.removeAttribute(name)
      else this.button.setAttribute(name, value)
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
        span { padding:3px; width:44px; height:24px; justify-content:flex-start;
          box-sizing:content-box; outline:1px solid currentColor }
        :host([checked]) span { outline-color:var(--switch-on,#43ebac) }
        span::before { content:''; background:white; width:24px; height:24px;
          border-radius:50% }
        :host([checked]) span::before { transform:translateX(20px); background:var(--switch-on,#43ebac) }
        @media (prefers-reduced-motion:no-preference) {
          span::before { transition:transform .18s }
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
