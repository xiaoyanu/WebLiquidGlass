import { selections, type SelectionState } from './selection.js'
import { quick } from './tempo.js'
import { upgrade } from './form.js'

export interface LiquidLensElement extends HTMLElement {
  value: string
}
export interface LiquidRevealElement extends HTMLElement {
  shown: boolean
}

declare global {
  interface HTMLElementTagNameMap {
    'liquid-lens': LiquidLensElement
    'liquid-swap': HTMLElement
    'liquid-reveal': LiquidRevealElement
  }
}

// Observe the application's selection. The tablist still owns keyboard
// navigation, focus, disabled items and any associated panels.
export function definePrimitives() {
  if (!customElements.get('liquid-lens')) customElements.define('liquid-lens', class extends HTMLElement {
    private state: SelectionState = { position: -1, labels: [] }
    private changes = new MutationObserver(() => this.sync())
    private events?: AbortController
    get value() { return this.getAttribute('value') ?? '' }
    set value(value: string) { this.setAttribute('value', value) }

    constructor() {
      super()
      this.attachShadow({ mode: 'open' }).innerHTML = `<style>
        :host{display:inline-flex;align-items:stretch;padding:4px;box-sizing:border-box;border-radius:999px}
        :host{touch-action:pan-y pinch-zoom}
        :host([orientation=vertical]){flex-direction:column;touch-action:pan-x pinch-zoom}
        :host(:not([data-painted])){background:#ffffff40;backdrop-filter:blur(10px)}
        :host(:not([data-painted])) ::slotted(:is([aria-selected=true],[aria-checked=true],[aria-pressed=true])){
          background:#ffffff80;border-radius:999px}
      </style><slot></slot>`
      this.addEventListener('pointerdown', e => {
        if (e.button || !e.isPrimary || this.events || this.hasAttribute('disabled')) return
        const labels = this.state.labels!
        const index = labels.findIndex(item => e.composedPath().includes(item))
        if (index < 0 || labels[index].matches(':disabled,[disabled],[aria-disabled=true]')) return
        const { signal } = this.events = new AbortController()
        const position = index / Math.max(1, labels.length - 1)
        let dragged = false
        const hold = () => {
          if (dragged) return
          this.state.drag = position
          this.state.pressed = true
          this.invalidate()
        }
        if (position === this.state.position) hold()
        else {
          const timer = window.setTimeout(hold, 100)
          signal.addEventListener('abort', () => clearTimeout(timer))
        }
        const vertical = this.state.vertical
        const axis = (p: PointerEvent) => vertical ? p.clientY : p.clientX
        const centres = labels.map(label => {
          const box = label.getBoundingClientRect()
          return vertical ? box.top + box.height / 2 : box.left + box.width / 2
        })
        const direction = centres[0] > centres[centres.length - 1] ? -1 : 1
        function locate(event: PointerEvent) {
          const at = axis(event)
          for (let i = 1; i < centres.length; i++) {
            if (direction * (at - centres[i]) <= 0) {
              const gap = centres[i] - centres[i - 1]
              return i - 1 + Math.max(0, gap ? (at - centres[i - 1]) / gap : 0)
            }
          }
          return centres.length - 1
        }
        window.addEventListener('pointermove', event => {
          if (event.pointerId !== e.pointerId || (!dragged && Math.abs(axis(event) - axis(e)) < 5)) return
          dragged = true
          this.state.drag = locate(event) / Math.max(1, labels.length - 1)
          this.invalidate()
        }, { signal })
        const release = (event: PointerEvent) => {
          if (event.pointerId !== e.pointerId) return
          this.release()
          if (!dragged || event.type !== 'pointerup') return
          const target = labels[Math.round(locate(event))]
          // Retain the host application's click handler as the only writer.
          // Ignore the compatibility click that follows pointerup.
          const swallow = (click: MouseEvent) => {
            if (!click.detail) return
            click.preventDefault()
            click.stopImmediatePropagation()
          }
          this.addEventListener('click', swallow, true)
          setTimeout(() => this.removeEventListener('click', swallow, true), 0)
          if (!target.matches(':disabled,[disabled],[aria-disabled=true]')) target.click()
        }
        window.addEventListener('pointerup', release, { capture: true, signal })
        window.addEventListener('pointercancel', release, { signal })
        window.addEventListener('blur', () => this.release(), { signal })
      })
    }
    private invalidate() { this.dispatchEvent(new Event('liquid-slide', { bubbles: true })) }
    private release() {
      this.events?.abort()
      this.events = undefined
      delete this.state.drag
      this.state.pressed = false
      this.invalidate()
    }
    private sync() {
      const labels = Array.from(this.children).filter((child): child is HTMLElement =>
        child instanceof HTMLElement && !child.hidden)
      const selected = labels.findIndex(item => this.hasAttribute('value')
        ? (item.getAttribute('value') ?? item.dataset.value) === this.value
        : item.matches('[aria-selected=true],[aria-checked=true],[aria-pressed=true],[data-state=active]'))
      this.state.vertical = this.getAttribute('orientation') === 'vertical'
      this.state.labels = labels
      this.state.position = selected / Math.max(1, labels.length - 1)
      if (this.events) this.release()
      this.invalidate()
    }
    connectedCallback() {
      upgrade(this, ['value'])
      selections.set(this, this.state)
      this.sync()
      this.changes.observe(this, { subtree: true, childList: true, attributes: true,
        attributeFilter: ['orientation', 'value', 'data-value', 'data-state', 'aria-selected',
          'aria-checked', 'aria-pressed', 'disabled', 'aria-disabled', 'hidden'] })
    }
    disconnectedCallback() {
      this.changes.disconnect()
      this.release()
      selections.delete(this)
      this.removeAttribute('data-painted')
    }
  })

  if (!customElements.get('liquid-swap')) customElements.define('liquid-swap', class extends HTMLElement {
    private changes = new MutationObserver(() => this.swap())
    private root = this.attachShadow({ mode: 'open' })
    private content = document.createElement('span')
    private slotEl = document.createElement('slot')
    constructor() {
      super()
      this.root.innerHTML = `<style>:host,span{display:inline-flex;align-items:center}
        span[hidden],slot[hidden]{display:none}span{white-space:pre}</style>`
      this.content.ariaHidden = 'true'
      this.root.append(this.content, this.slotEl)
    }
    private swap() {
      const fast = quick(this)
      const text = this.textContent ?? ''
      this.content.getAnimations().forEach(a => a.cancel())
      this.root.append(this.slotEl)
      this.content.replaceChildren()
      this.slotEl.removeAttribute('style')
      if (matchMedia('(prefers-reduced-motion: reduce)').matches) return
      if (this.childElementCount || text.length > 100) {
        this.content.append(this.slotEl)
        this.content.removeAttribute('aria-hidden')
        this.content.animate([{ opacity: 0, filter: 'blur(3px)', transform: 'translateY(4px)' }, {}],
          { duration: fast ? 250 : 380, easing: 'cubic-bezier(.2,.8,.2,1)' })
      } else {
        this.root.append(this.slotEl)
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
      this.root.append(this.slotEl)
      this.slotEl.removeAttribute('style')
      this.content.replaceChildren()
      this.changes.observe(this, { subtree: true, childList: true, characterData: true })
    }
    disconnectedCallback() { this.changes.disconnect() }
  })

  if (!customElements.get('liquid-reveal')) customElements.define('liquid-reveal', class extends HTMLElement {
    static observedAttributes = ['shown', 'keep']
    get shown() { return this.hasAttribute('shown') }
    set shown(value: boolean) { this.toggleAttribute('shown', value) }
    private measure = new ResizeObserver(entries => {
      for (const entry of entries) this.style.setProperty('--' + entry.target.id, entry.contentRect.width + 'px')
    })
    constructor() {
      super()
      this.attachShadow({ mode: 'open' }).innerHTML = `<style>
        :host{display:inline-grid;align-items:center;width:var(--icon);overflow:hidden;vertical-align:middle}
        span{display:inline-flex;align-items:center;grid-area:1/1;width:max-content;white-space:nowrap}
        #word{opacity:0}
        :host([shown]){width:var(--word)}
        :host([shown]) #word{opacity:1}
        :host([shown]:not([keep])) #icon{opacity:0}
        :host([keep]) #word{margin-inline-start:calc(var(--icon) + .45em)}
        :host([keep][shown]){width:calc(var(--icon) + .45em + var(--word))}
        @media(prefers-reduced-motion:no-preference){
          :host,span{transition:width 320ms cubic-bezier(.4,0,.6,1),opacity 320ms cubic-bezier(.4,0,.6,1)}
        }
      </style><span id="icon"><slot name="icon"></slot></span><span id="word"><slot></slot></span>`
    }
    connectedCallback() {
      upgrade(this, ['shown'])
      this.shadowRoot!.querySelectorAll('span').forEach(el => this.measure.observe(el))
      this.attributeChangedCallback()
    }
    attributeChangedCallback() {
      this.shadowRoot!.getElementById('word')!.ariaHidden = String(!this.shown)
      this.shadowRoot!.getElementById('icon')!.ariaHidden = String(this.shown && !this.hasAttribute('keep'))
    }
    disconnectedCallback() { this.measure.disconnect() }
  })
}
