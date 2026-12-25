import type { Lens } from './renderer.js'
import { upgrade } from './form.js'
import { surfaces } from './surfaces.js'

export interface LiquidFabElement extends HTMLElement {
  open: boolean
  disabled: boolean
}

const fabs = new WeakMap<Element, { group: string; parts: HTMLCollection }>()

const style = `
  :host {display:inline-grid;position:relative;box-sizing:border-box;vertical-align:middle;
    inline-size:var(--fab-size,58px);block-size:var(--fab-size,58px);border-radius:999px;color:var(--surface-color,inherit)}
  :host([hidden]) {display:none}
  [part=trigger], [part=action] {box-sizing:border-box;border-radius:999px;background:var(--surface-fallback,color-mix(in srgb,currentColor 10%,transparent))}
  [part=trigger] {z-index:1;display:grid;place-items:center;position:relative;border:0;padding:0;
    color:inherit;font:inherit;cursor:pointer;-webkit-tap-highlight-color:transparent;touch-action:manipulation}
  [part=trigger]:disabled {opacity:.52;cursor:default}
  :host([data-painted]) :is([part=trigger],[part=action]) {background:transparent}
  #actions {position:absolute;inset:0;pointer-events:none}
  [part=action] {position:absolute;display:grid;place-items:stretch;inset:50% auto auto 50%;
    inline-size:var(--fab-action-size,46px);block-size:var(--fab-action-size,46px);
    transform:translate(-50%,-50%) scale(.52);opacity:0;visibility:hidden;pointer-events:none}
  :host([open]) [part=action] {transform:translate(calc(-50% + var(--x)),calc(-50% + var(--y))) scale(1);
    opacity:1;visibility:visible;pointer-events:auto}
  ::slotted([slot=action]) {padding:0;border:0;border-radius:50%;display:grid;place-items:center;
    color:inherit;font:inherit;background:transparent;cursor:pointer;touch-action:manipulation;-webkit-tap-highlight-color:transparent}
  ::slotted([slot=action]:active) {background:transparent}
  ::slotted([slot=action]:disabled) {opacity:.4;cursor:default}
  [part=trigger]:focus-visible, ::slotted([slot=action]:focus-visible) {outline:2px solid currentColor;outline-offset:-3px}
  [part=trigger]:active {background:#ffffff0d}
  [part=trigger], [part=action] {appearance:none;border:0;padding:0}
  #mark {display:grid;place-items:center;inline-size:100%;block-size:100%;pointer-events:none}
  :host([open]) #mark {transform:rotate(45deg)}
  @media(prefers-reduced-motion:no-preference) {
    [part=action] {transition:transform .34s cubic-bezier(.32,.04,.3,1),opacity .18s ease,visibility 0s linear .34s}
    :host([open]) [part=action] {transition:transform .4s cubic-bezier(.18,.86,.32,1.16),opacity .22s ease,visibility 0s}
    #mark {transition:transform .32s cubic-bezier(.18,.86,.36,1.14)}
  }
  @media(forced-colors:active) {
    :host :is([part=trigger],[part=action]) {background:ButtonFace!important;color:ButtonText;outline:1px solid ButtonText}
  }
`

export function drawFab(host: Element, lens: Lens, bounds: DOMRect, lenses: Lens[], schedule: () => void) {
  const fab = fabs.get(host)
  if (!fab) return false
  const merge = host.hasAttribute('merge-distance') ? lens.merge : 12
  const group = lens.group || fab.group
  lenses.push({ ...lens, radius: lens.width / 2, merge, group })
  for (const piece of fab.parts) {
    if (getComputedStyle(piece).visibility !== 'visible') continue
    const box = piece.getBoundingClientRect()
    if (!box.width || !box.height) continue
    const x = box.left - bounds.left, y = box.top - bounds.top
    if (piece.getAnimations().some(animation => animation.playState === 'running')) schedule()
    // Skip an action while it is still fully inside the main button.
    if (Math.hypot(x + box.width / 2 - lens.x - lens.width / 2, y + box.height / 2 - lens.y - lens.height / 2)
      + box.width / 2 <= lens.width / 2) continue
    lenses.push({ ...lens, x, y, width: box.width, height: box.height, radius: box.width / 2, merge, group })
  }
  return true
}

let nextId = 0

export function defineFab() {
  if (customElements.get('liquid-fab')) return
  class Fab extends HTMLElement implements LiquidFabElement {
    static observedAttributes = ['open', 'disabled', 'aria-label']
    private button: HTMLButtonElement
    private tray: HTMLElement
    private actions: HTMLElement[] = []
    private changes = new MutationObserver(() => this.sync())
    private size = new ResizeObserver(() => this.place())
    private dismiss?: AbortController

    constructor() {
      super()
      const root = this.attachShadow({ mode: 'open', slotAssignment: 'manual' })
      root.innerHTML = `<style>${style}</style><button type="button" part="trigger" aria-controls="actions" aria-expanded="false">
        <span id="mark" aria-hidden="true"><slot><svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor"
          stroke-width="1.8" stroke-linecap="round"><path d="M12 5v14M5 12h14"/></svg></slot></span></button>
        <div id="actions" role="group" inert></div>`
      this.button = root.querySelector('button')!
      this.tray = root.getElementById('actions')!
      fabs.set(this, { group: 'fab-' + ++nextId, parts: this.tray.children })
      surfaces.set(this, { box: this })
      this.button.addEventListener('click', () => { this.open = !this.open })
      this.addEventListener('click', event => {
        if (this.open && !event.defaultPrevented && this.actions.some(action => event.composedPath().includes(action) &&
          !action.matches(':disabled,[aria-disabled=true]'))) this.open = false
      })
    }
    connectedCallback() {
      upgrade(this, ['disabled', 'open'])
      this.changes.observe(this, { childList: true, subtree: true, attributes: true, attributeFilter: ['slot', 'hidden'] })
      this.size.observe(this)
      this.sync()
      this.render()
    }
    disconnectedCallback() {
      this.changes.disconnect()
      this.size.disconnect()
      this.dismiss?.abort()
      this.dismiss = undefined
      this.removeAttribute('data-painted')
    }
    get open() { return this.hasAttribute('open') }
    set open(value: boolean) { this.toggleAttribute('open', value && !this.disabled) }
    get disabled() { return this.hasAttribute('disabled') }
    set disabled(value: boolean) { this.toggleAttribute('disabled', value) }
    attributeChangedCallback() { this.render() }
    private sync() {
      this.button.querySelector('slot')!.assign(...Array.from(this.childNodes).filter((node): node is Text | HTMLElement =>
        (node instanceof Text && !!node.data.trim()) || (node instanceof HTMLElement && !node.slot)))
      const next = Array.from(this.children).filter((node): node is HTMLElement =>
        node instanceof HTMLElement && node.slot === 'action' && !node.hidden)
      if (next.length === this.actions.length && next.every((action, i) => action === this.actions[i])) return
      this.actions = next
      this.tray.replaceChildren(...this.actions.map(action => {
        const box = document.createElement('div')
        box.setAttribute('part', 'action')
        const slot = document.createElement('slot')
        box.append(slot)
        slot.assign(action)
        return box
      }))
      this.place()
      this.render()
    }
    private place() {
      const count = this.actions.length
      const size = (this.tray.firstElementChild as HTMLElement | null)?.offsetWidth || 46
      const spread = Math.PI * .59
      const radius = count < 2 ? size + 20 : Math.max(size + 23, (size + 9) / (2 * Math.sin(spread / (count - 1) / 2)))
      Array.from(this.tray.children).forEach((box, i) => {
        const angle = -Math.PI / 2 + (count === 1 ? 0 : (i / (count - 1) - .5) * spread)
        const style = (box as HTMLElement).style
        style.setProperty('--x', Math.cos(angle) * radius + 'px')
        style.setProperty('--y', Math.sin(angle) * radius + 'px')
      })
    }
    private render() {
      if (this.disabled && this.open) { this.removeAttribute('open'); return }
      const label = this.getAttribute('aria-label') || '快捷操作'
      const opened = this.open
      if (!opened && this.actions.some(item => item.contains(this.ownerDocument.activeElement)))
        this.button.focus({ preventScroll: true })
      this.button.disabled = this.disabled || (this.isConnected && !this.actions.length)
      this.button.setAttribute('aria-expanded', String(opened))
      this.button.setAttribute('aria-label', label)
      this.tray.setAttribute('aria-label', label)
      this.tray.inert = !opened
      if (!opened || !this.isConnected) {
        this.dismiss?.abort()
        this.dismiss = undefined
        return
      }
      if (this.dismiss) return
      const { signal } = (this.dismiss = new AbortController())
      this.ownerDocument.addEventListener('pointerdown', event => {
        if (!event.composedPath().includes(this)) this.open = false
      }, { signal })
      this.ownerDocument.addEventListener('keydown', event => {
        if (event.key !== 'Escape' || event.defaultPrevented) return
        event.preventDefault()
        this.open = false
        this.button.focus({ preventScroll: true })
      }, { signal })
    }
  }
  customElements.define('liquid-fab', Fab)
}
