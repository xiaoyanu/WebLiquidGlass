import { upgrade } from './form.js'
import { surfaces } from './surfaces.js'

export interface LiquidAccordionElement extends HTMLElement {
  value: string
}

declare global {
  interface HTMLElementTagNameMap {
    'liquid-accordion': LiquidAccordionElement
    'liquid-accordion-item': HTMLElement
  }
}

// The label and the card each keep their own intrinsic size. Only their
// common glass surface changes dimensions, so prose never rewraps mid-morph.
const itemStyle = `
  :host {display:block;position:relative;box-sizing:border-box;width:fit-content;
    max-width:100%;border-radius:28px;overflow:clip;color:var(--surface-color,inherit)}
  :host([hidden]) {display:none}
  :host(:not([data-painted])) {background:var(--surface-fallback,#dff4ff38)}
  :host([disabled]) {opacity:.5}
  #label,#content {box-sizing:border-box;min-height:56px;overflow-wrap:anywhere}
  #label {display:flex;align-items:center;width:max-content;max-width:100cqw;
    padding:10px 48px 10px 22px;font-weight:600;transform-origin:left center}
  :host(:dir(rtl)) #label {padding-inline:22px 48px;transform-origin:right center}
  #content {width:min(400px,100cqw);padding:22px;padding-inline-end:52px}
  #content[inert],:host([data-open]) #label {position:absolute;inset-block-start:0;
    inset-inline-start:0;visibility:hidden;opacity:0;pointer-events:none}
  button {display:grid;place-items:center;position:absolute;inset:0;
    border:0;padding:0;background:none;color:inherit;border-radius:inherit;
    cursor:pointer;touch-action:manipulation;-webkit-tap-highlight-color:transparent}
  button:disabled {cursor:default}
  button:focus-visible {outline:2px solid currentColor;outline-offset:-4px}
  button[aria-expanded=true] {inset:auto;inset-inline-end:5px;top:6px;width:44px;height:44px}
  svg {position:absolute;inset-inline-end:18px;width:16px;height:16px;pointer-events:none}
  button[aria-expanded=true] svg {inset-inline-end:14px;rotate:45deg}
  @media (prefers-reduced-motion:no-preference) {
    #label {transition:opacity .3s ease-out .2s,scale .3s ease-out .2s,visibility 0s .2s}
    :host([data-open]) #label {scale:.9;transition:opacity .15s,scale .15s,visibility 0s .15s}
    #content {transition:opacity .4s ease-out .15s,translate .4s ease-out .15s,visibility 0s}
    #content[inert] {translate:0 16px;transition:opacity .15s,translate .15s,visibility 0s .15s}
    svg {transition:rotate .32s cubic-bezier(.2,.8,.2,1)}
  }
  @media (forced-colors:active) {:host {outline:1px solid ButtonText}}
`

export function defineAccordion() {
  if (customElements.get('liquid-accordion')) return
  class Item extends HTMLElement {
    readonly button: HTMLButtonElement
    private panel: HTMLElement
    private morph?: Animation
    private travel = 1

    constructor() {
      super()
      const root = this.attachShadow({ mode: 'open', delegatesFocus: true })
      root.innerHTML = `<style>${itemStyle}</style>
        <div id="label" part="label"><slot name="label"></slot></div>
        <button type="button" part="trigger" aria-labelledby="label" aria-expanded="false" aria-controls="content">
          <svg viewBox="0 0 16 16" aria-hidden="true" fill="none" stroke="currentColor"
            stroke-width="1.6" stroke-linecap="round"><path d="M2 8h12M8 2v12"/></svg>
        </button>
        <div id="content" part="content" role="region" aria-labelledby="label" inert><slot></slot></div>`
      this.button = root.querySelector('button')!
      this.panel = root.getElementById('content')!
      this.button.onclick = () => {
        if (this.parentElement instanceof Accordion) this.parentElement.toggle(this)
      }
      surfaces.set(this, { box: this })
    }
    disconnectedCallback() {
      this.morph?.cancel()
      this.removeAttribute('data-painted')
    }
    get key() { return this.getAttribute('value') || '' }
    get enabled() { return !!this.key && !this.hidden && !this.hasAttribute('disabled') }

    setOpen(open: boolean, animate: boolean) {
      this.button.disabled = !this.enabled
      if (open === this.hasAttribute('data-open')) return
      const before = this.getBoundingClientRect()
      // Computed progress includes the easing curve. On a second reversal
      // include the section skipped by the preceding shortened animation.
      const progress = this.morph?.effect?.getComputedTiming().progress ?? 1
      this.travel = 1 - (1 - progress) * this.travel
      this.morph?.cancel()
      this.toggleAttribute('data-open', open)
      this.button.setAttribute('aria-expanded', String(open))
      this.panel.inert = !open
      if (!animate || !before.width || !this.travel || matchMedia('(prefers-reduced-motion: reduce)').matches) return
      const after = this.getBoundingClientRect()
      const size = ({ width, height }: DOMRect) => ({ width: width + 'px', height: height + 'px' })
      // Reverse from the live rectangle, then hand the size back to layout.
      this.morph = this.animate([size(before), size(after)], {
        duration: 450 * this.travel,
        easing: 'cubic-bezier(.645,.045,.355,1)',
      })
    }
  }

  class Accordion extends HTMLElement implements LiquidAccordionElement {
    static observedAttributes = ['value']
    private changes = new MutationObserver(() => this.sync(false))

    constructor() {
      super()
      this.attachShadow({ mode: 'open' }).innerHTML = `<style>
        :host {display:flex;flex-direction:column;align-items:flex-start;gap:12px;
          container-type:inline-size;min-width:0}
        ::slotted(liquid-accordion-item) {flex:none}
      </style><slot></slot>`
      this.addEventListener('keydown', e => this.key(e))
    }
    connectedCallback() {
      upgrade(this, ['value'])
      this.changes.observe(this, { childList: true, subtree: true, attributes: true,
        attributeFilter: ['disabled', 'value', 'hidden'] })
      this.sync(false)
    }
    disconnectedCallback() { this.changes.disconnect() }
    attributeChangedCallback() { if (this.isConnected) this.sync(true) }
    private get items() {
      return Array.from(this.children).filter((el): el is Item => el instanceof Item)
    }
    get value() {
      return this.items.find(item => item.enabled && item.key === this.getAttribute('value'))?.key ?? ''
    }
    set value(value: string) {
      if (value) this.setAttribute('value', value)
      else this.removeAttribute('value')
    }
    private sync(animate: boolean) {
      const items = this.items
      const selected = items.find(item => item.enabled && item.key === this.getAttribute('value'))
      for (const item of items) item.setOpen(item === selected, animate)
    }
    toggle(item: Item) {
      if (!item.enabled) return
      this.value = this.value === item.key ? '' : item.key
      this.dispatchEvent(new Event('change', { bubbles: true, composed: true }))
    }
    private key(e: KeyboardEvent) {
      if (e.defaultPrevented || e.altKey || e.ctrlKey || e.metaKey) return
      const items = this.items.filter(item => item.enabled)
      const item = items.find(entry => e.composedPath().includes(entry))
      if (!item) return
      if (e.key === 'Escape' && this.value) {
        const active = items.find(entry => entry.key === this.value)!
        e.preventDefault()
        this.toggle(active)
        active.button.focus({ preventScroll: true })
        return
      }
      if (e.composedPath()[0] !== item.button) return
      const index = items.indexOf(item)
      let next: number
      if (e.key === 'Home') next = 0
      else if (e.key === 'End') next = items.length - 1
      else if (e.key === 'ArrowUp') next = index - 1
      else if (e.key === 'ArrowDown') next = index + 1
      else return
      e.preventDefault()
      items[(next + items.length) % items.length].button.focus()
    }
  }
  customElements.define('liquid-accordion-item', Item)
  customElements.define('liquid-accordion', Accordion)
}
