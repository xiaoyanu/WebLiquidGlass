import { quick } from './tempo.js'
import { upgrade } from './form.js'

export interface LiquidSwapElement extends HTMLElement {
  shown: boolean
}

declare global {
  interface HTMLElementTagNameMap {
    'liquid-swap': LiquidSwapElement
  }
}

export function definePrimitives() {
  if (!customElements.get('liquid-swap')) customElements.define('liquid-swap', class extends HTMLElement {
    static observedAttributes = ['shown', 'keep']
    get shown() { return this.hasAttribute('shown') }
    set shown(value: boolean) { this.toggleAttribute('shown', value) }
    private changes = new MutationObserver(() => this.swap())
    private measure = new ResizeObserver(entries => {
      for (const entry of entries) this.style.setProperty('--' + entry.target.id, entry.contentRect.width + 'px')
    })
    private root = this.attachShadow({ mode: 'open' })
    private content = document.createElement('span')
    private slotEl = document.createElement('slot')
    private icon = document.createElement('span')
    private word = document.createElement('span')
    constructor() {
      super()
      this.root.innerHTML = `<style>
        :host,span{display:inline-flex;align-items:center}
        span{white-space:pre}
        #word{white-space:nowrap}
        #icon{display:none}
        :host([data-icon]){display:inline-grid;width:var(--icon);overflow:hidden;vertical-align:middle}
        :host([data-icon]) :is(#icon,#word){display:inline-flex;grid-area:1/1;width:max-content}
        :host([data-icon]:not([shown])) #word,:host([shown]:not([keep])) #icon{opacity:0}
        :host([data-icon][shown]){width:var(--word)}
        :host([data-icon][keep]) #word{margin-inline-start:calc(var(--icon) + .45em)}
        :host([data-icon][keep][shown]){width:calc(var(--icon) + .45em + var(--word))}
        @media(prefers-reduced-motion:no-preference){
          :host([data-icon]),#icon,#word{transition:width 320ms cubic-bezier(.4,0,.6,1),opacity 320ms cubic-bezier(.4,0,.6,1)}
        }
      </style>`
      this.icon.id = 'icon'
      this.word.id = 'word'
      const slot = document.createElement('slot')
      slot.name = 'icon'
      slot.addEventListener('slotchange', () => this.syncIcon())
      this.icon.append(slot)
      this.content.ariaHidden = 'true'
      this.word.append(this.content, this.slotEl)
      this.root.append(this.icon, this.word)
    }
    private syncIcon() {
      if (!this.isConnected) return
      const hasIcon = !!this.querySelector(':scope > [slot=icon]')
      this.toggleAttribute('data-icon', hasIcon)
      this.measure.disconnect()
      if (hasIcon) {
        this.measure.observe(this.icon)
        this.measure.observe(this.word)
      }
      this.attributeChangedCallback()
    }
    attributeChangedCallback() {
      this.word.ariaHidden = String(this.hasAttribute('data-icon') && !this.shown)
      this.icon.ariaHidden = String(this.shown && !this.hasAttribute('keep'))
    }
    private swap() {
      const fast = quick(this)
      const text = this.textContent ?? ''
      this.content.getAnimations().forEach(a => a.cancel())
      this.word.append(this.slotEl)
      this.content.replaceChildren()
      this.slotEl.removeAttribute('style')
      if (matchMedia('(prefers-reduced-motion: reduce)').matches) return
      if (this.childElementCount || text.length > 100) {
        this.content.append(this.slotEl)
        this.content.removeAttribute('aria-hidden')
        this.content.animate([{ opacity: 0, filter: 'blur(3px)', transform: 'translateY(4px)' }, {}],
          { duration: fast ? 250 : 380, easing: 'cubic-bezier(.2,.8,.2,1)' })
      } else {
        this.content.ariaHidden = 'true'
        this.slotEl.style.cssText = 'position:absolute;display:block;clip-path:inset(50%);width:1px;height:1px;overflow:hidden'
        const letters = Array.from(new Intl.Segmenter(undefined, { granularity: 'grapheme' }).segment(text))
        for (const [i, { segment }] of letters.entries()) {
          const letter = document.createElement('span')
          letter.textContent = segment
          this.content.append(letter)
          letter.animate([{ opacity: 0, filter: 'blur(10px) brightness(0)' }, { opacity: 1, filter: 'none' }],
            { duration: fast ? 250 : 400, delay: i * 10, fill: 'backwards',
              easing: fast ? 'cubic-bezier(.23,1,.32,1)' : 'ease-out' })
        }
      }
    }
    connectedCallback() {
      upgrade(this, ['shown'])
      this.syncIcon()
      this.word.append(this.slotEl)
      this.slotEl.removeAttribute('style')
      this.content.replaceChildren()
      this.changes.observe(this, { subtree: true, childList: true, characterData: true })
    }
    disconnectedCallback() {
      this.changes.disconnect()
      this.measure.disconnect()
    }
  })
}
