import { surfaces } from './surfaces.js'

const style = `
  :host {display:inline-block;max-inline-size:100%;vertical-align:middle;color:var(--surface-color,inherit)}
  :host([hidden]) {display:none}
  [part=rail] {position:relative;box-sizing:border-box;display:flex;align-items:end;gap:var(--dock-gap,7px);
    padding:var(--dock-padding,8px);border-radius:var(--dock-radius,24px)}
  [part=rail]:not([data-painted]) {background:var(--surface-fallback,color-mix(in srgb,currentColor 10%,transparent))}
  [part=item] {flex:0 1 var(--dock-size,46px);inline-size:var(--dock-size,46px);min-inline-size:0;aspect-ratio:1}
  .icon {display:grid;inline-size:100%;block-size:100%;transform-origin:50% 100%}
  ::slotted(*) {display:grid;place-items:center;box-sizing:border-box;inline-size:100%;block-size:100%;
    appearance:none;color:inherit;border:0;border-radius:var(--dock-item-radius,14px);background:#ffffff16;padding:0;
    font:inherit;cursor:pointer;-webkit-tap-highlight-color:transparent;touch-action:manipulation}
  ::slotted([aria-pressed=true]), ::slotted([aria-current=true]) {background:#ffffff36}
  ::slotted(:active) {background:#ffffff40}
  ::slotted(:focus-visible) {outline:2px solid currentColor;outline-offset:-3px}
  ::slotted(:disabled) {opacity:.45;cursor:default}
  @media(prefers-reduced-motion:no-preference) {
    .icon {transition:transform .16s cubic-bezier(.22,.72,.24,1.08)}
  }
  @media(forced-colors:active) {[part=rail] {outline:1px solid CanvasText}}
`

export function defineDock() {
  if (customElements.get('liquid-dock')) return
  class Dock extends HTMLElement {
    private rail: HTMLElement
    private items: { control: HTMLElement; space: HTMLElement; icon: HTMLElement }[] = []
    private changes = new MutationObserver(() => this.sync())

    constructor() {
      super()
      const root = this.attachShadow({ mode: 'open', slotAssignment: 'manual' })
      root.innerHTML = `<style>${style}</style><div part="rail"></div>`
      this.rail = root.querySelector('[part=rail]')!
      surfaces.set(this, { box: this.rail })
      this.addEventListener('pointermove', event => {
        if (event.pointerType === 'mouse' && !event.buttons) this.magnify(event.clientX, true)
      })
      this.addEventListener('pointerleave', () => this.reset())
      this.addEventListener('pointerdown', event => {
        if (event.pointerType === 'touch') this.magnify(event.clientX, true, .24)
      })
      this.addEventListener('pointerup', event => { if (event.pointerType === 'touch') this.reset() })
      this.addEventListener('pointercancel', () => this.reset())
      this.addEventListener('focusin', event => {
        const item = this.items.find(({ control }) => event.composedPath().includes(control))
        if (!item?.control.matches(':focus-visible')) return
        const r = item.space.getBoundingClientRect()
        this.magnify(r.left + r.width / 2, false)
      })
      this.addEventListener('focusout', event => {
        if (event.relatedTarget instanceof Node && this.contains(event.relatedTarget)) return
        if (!this.hasAttribute('data-tracking')) this.reset()
      })
      this.addEventListener('keydown', event => this.navigate(event))
    }
    connectedCallback() {
      if (!this.hasAttribute('role')) this.setAttribute('role', 'toolbar')
      this.changes.observe(this, { childList: true, subtree: true, attributes: true, attributeFilter: ['hidden'] })
      this.sync()
    }
    disconnectedCallback() {
      this.changes.disconnect()
      this.rail.removeAttribute('data-painted')
      this.reset()
    }
    private sync() {
      const controls = Array.from(this.children).filter((node): node is HTMLElement => node instanceof HTMLElement && !node.hidden)
      if (controls.length === this.items.length && controls.every((control, i) => control === this.items[i].control)) return
      this.items = controls.map(control => {
        const space = document.createElement('div')
        space.setAttribute('part', 'item')
        space.innerHTML = '<div class="icon"><slot></slot></div>'
        return { control, space, icon: space.firstElementChild as HTMLElement }
      })
      this.rail.replaceChildren(...this.items.map(item => item.space))
      for (const { control, space } of this.items) space.querySelector('slot')!.assign(control)
      this.reset()
    }
    private magnify(x: number, tracking: boolean, amount = .42) {
      this.toggleAttribute('data-tracking', tracking)
      const items = this.items.map(({ space, icon }) => {
        const rect = space.getBoundingClientRect()
        const influence = Math.max(0, 1 - Math.abs(rect.left + rect.width / 2 - x) / (2.05 * Math.max(30, rect.width)))
        const growth = amount * (1 - Math.cos(influence * Math.PI)) / 2
        return { icon, left: rect.left, growth, extra: rect.width * growth }
      }).sort((a, b) => a.left - b.left)
      let offset = -items.reduce((total, item) => total + item.extra, 0) / 2
      // The wrappers stay still while the icons grow and move.
      for (const { icon, growth, extra } of items) {
        icon.style.transform = 'translate(' + (offset + extra / 2) + 'px,' + (-growth * 13) + 'px) scale(' + (1 + growth) + ')'
        offset += extra
      }
    }
    private reset() {
      this.removeAttribute('data-tracking')
      for (const { icon } of this.items) icon.style.removeProperty('transform')
    }
    private navigate(event: KeyboardEvent) {
      if (event.defaultPrevented || event.altKey || event.ctrlKey || event.metaKey) return
      const controls = this.items.map(item => item.control).filter(control => !control.matches(':disabled,[aria-disabled=true]'))
      const index = controls.findIndex(control => event.composedPath().includes(control))
      if (index < 0) return
      const rtl = getComputedStyle(this).direction === 'rtl'
      const next = event.key === 'Home' ? 0 : event.key === 'End' ? controls.length - 1
        : event.key === 'ArrowLeft' || event.key === 'ArrowRight'
          ? (index + ((event.key === 'ArrowRight') === !rtl ? 1 : -1) + controls.length) % controls.length : -1
      if (next < 0) return
      event.preventDefault()
      controls[next].focus({ preventScroll: true })
    }
  }
  customElements.define('liquid-dock', Dock)
}
