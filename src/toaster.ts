import { upgrade } from './form.js'
import { param } from './spring.js'
import { surfaces } from './surfaces.js'
import type { LiquidToastElement } from './toast.js'

export interface LiquidToastOptions {
  type?: 'info' | 'success' | 'warning' | 'error'
  description?: string
  duration?: number
  action?: { label: string; onAction: () => void }
}

export interface LiquidToastPromise<T> extends Omit<LiquidToastOptions, 'type' | 'action'> {
  loading: string
  success: string | ((value: T) => string)
  error: string | ((reason: unknown) => string)
}

export interface LiquidToasterElement extends HTMLElement {
  readonly count: number
  duration: number
  maxVisible: number
  expanded: boolean
  ripple: boolean
  show(title: string, options?: LiquidToastOptions): LiquidToastElement
  promise<T>(work: PromiseLike<T>, options: LiquidToastPromise<T>): LiquidToastElement
  clear(): void
}

declare global {
  interface HTMLElementTagNameMap {
    'liquid-toaster': LiquidToasterElement
  }
}

const optics = ['radius', 'tint', 'tint-opacity', 'blur-radius', 'strength', 'thickness',
  'dispersion', 'highlight', 'inner-shadow', 'outer-shadow', 'light-angle']

const style = `
  :host {--edge:var(--toaster-offset,16px);
    display:block;position:fixed;z-index:1000;inset-inline-end:var(--edge);
    top:max(var(--edge),env(safe-area-inset-top));width:min(376px,100vw - 2 * var(--edge));
    color:var(--surface-color,inherit);font:500 14px/1.4 system-ui,sans-serif;-webkit-tap-highlight-color:transparent}
  :host(:empty), [hidden] {display:none!important}
  :host([side=bottom]) {top:auto;bottom:max(var(--edge),env(safe-area-inset-bottom))}
  :host([align=start]) {inset-inline-start:var(--edge);inset-inline-end:auto}
  :host([align=center]) {inset-inline:0;margin-inline:auto}
  [part=header] {display:flex;align-items:center;gap:6px;position:relative;isolation:isolate;
    overflow:hidden;border-radius:22px;padding:6px 7px 6px 16px;margin-bottom:10px;
    background:var(--surface-fallback,Canvas);color:var(--surface-color,CanvasText);box-shadow:0 4px 16px #03152716}
  [part=header][data-painted] {background:transparent;color:inherit}
  canvas {position:absolute;inset:0;width:100%;height:100%;pointer-events:none;z-index:-1;display:none}
  [data-painted] canvas {display:block}
  strong {flex:1;min-width:0;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;font-weight:600}
  button {flex:none;background:#ffffff20;border:0;color:inherit;font:inherit;font-size:13px;
    border-radius:18px;min-height:32px;padding:0 12px;cursor:pointer;box-shadow:inset 0 0 0 1px #ffffff26}
  button:hover {background:#ffffff38}
  button:active {background:#0002}
  button:focus-visible {outline:2px solid currentColor;outline-offset:1px}
  [part=list] {display:flex;flex-direction:column;gap:10px;position:relative;isolation:isolate}
  /* Keep each shadow inside the four-pixel gutter of the scrolling list. */
  [data-open] {max-height:calc(100dvh - 2 * var(--edge) - 60px - env(safe-area-inset-top) - env(safe-area-inset-bottom));
    --toast-shadow:0 2px 4px -3px #00183326;padding:4px;margin:-4px;
    overflow:hidden auto;overscroll-behavior:contain;scrollbar-width:none}
  [data-open]::-webkit-scrollbar {display:none}
  /* A swiping panel must not extend the scrollable area of its siblings. */
  [data-open] ::slotted(liquid-toast) {overflow-x:clip;overflow-clip-margin:4px}
  :host([side=bottom]) [part=list] {flex-direction:column-reverse}
  slot {display:contents}
  ::slotted(liquid-toast) {display:block;position:relative;inset:auto;margin:0;flex:none;width:100%;
    max-width:none;transform-origin:center;z-index:1}
  ::slotted(liquid-toast[hidden]) {display:none}
  ::slotted([data-behind]) {position:absolute;inset:0;pointer-events:none}
  [data-stack] ::slotted(liquid-toast) {cursor:pointer}
  @media (forced-colors:active) { [part=header] {background:Canvas!important;border:1px solid CanvasText} }
`

export function defineToaster() {
  if (customElements.get('liquid-toaster')) return
  class Toaster extends HTMLElement implements LiquidToasterElement {
    static observedAttributes = ['expanded', 'max-visible', 'side', 'align', 'aria-label',
      'expand-label', 'collapse-label', 'clear-label', ...optics]
    private items: LiquidToastElement[] = []
    private header: HTMLElement
    private list: HTMLElement
    private less: HTMLButtonElement
    private clearButton: HTMLButtonElement
    private more = document.createElement('button')
    private scope?: AbortController
    private origin?: HTMLElement
    private moves = new WeakMap<HTMLElement, Animation>()
    private reduced = matchMedia('(prefers-reduced-motion: reduce)')

    constructor() {
      super()
      const root = this.attachShadow({ mode: 'open' })
      root.innerHTML = `<style>${style}</style>
        <div part="header" hidden><canvas aria-hidden="true"></canvas><strong></strong>
          <button type="button" part="collapse" aria-expanded="true"></button>
          <button type="button" part="clear"></button>
        </div>
        <div part="list"><slot></slot></div>`
      this.header = root.querySelector('[part=header]')!
      this.less = root.querySelector('[part=collapse]')!
      this.clearButton = root.querySelector('[part=clear]')!
      this.list = root.querySelector('[part=list]')!
      surfaces.set(this, { box: this.header, canvas: root.querySelector('canvas')! })
      this.more.type = 'button'
      this.more.slot = 'more'
      this.more.setAttribute('aria-expanded', 'false')
      this.more.addEventListener('click', () => this.expand(true))
      this.less.addEventListener('click', () => this.collapse())
      this.clearButton.addEventListener('click', () => this.clear())
      this.list.addEventListener('scroll', () => this.refresh())
      this.list.addEventListener('click', e => {
        if (!this.expanded && this.count > 1 && !e.composedPath().some(
          node => node instanceof Element && node.matches('button,a,input,[slot=action]'),
        )) this.expand(false)
      })
      this.addEventListener('hide', e => {
        const item = e.target as LiquidToastElement
        if (!this.items.includes(item) || item.open) return
        const before = this.items.some(other => other.open) ? this.measure() : undefined
        const focused = item.matches(':focus-within') || this.header.matches(':focus-within')
        this.items.splice(this.items.indexOf(item), 1)
        item.remove()
        // During a bulk dismissal keep the exiting cards in place until the last one leaves.
        if (before || !this.count) {
          if (this.count < 2 && this.expanded) this.expanded = false
          else this.arrange(before)
        }
        if (focused && !this.matches(':focus-within')) this.restore()
      })
    }

    connectedCallback() {
      upgrade(this, ['duration', 'maxVisible', 'expanded', 'ripple'])
      if (!this.hasAttribute('role')) this.setAttribute('role', 'region')
      if (!this.hasAttribute('aria-label')) this.setAttribute('aria-label', '通知中心')
      this.scope = new AbortController()
      window.addEventListener('keydown', e => {
        if (!this.count || e.defaultPrevented || document.querySelector('dialog:modal')) return
        const active = e.composedPath().find(node => node instanceof Toaster)
        if (active && active !== this) return
        if (e.key === 'F6') {
          e.preventDefault()
          if (this.matches(':focus-within')) this.restore()
          else this.expand(true)
        } else if (e.key === 'Escape') {
          e.preventDefault()
          if (this.expanded) this.collapse()
          else this.items[0].hide()
        }
      }, { signal: this.scope.signal })
      this.arrange()
    }

    disconnectedCallback() {
      this.scope?.abort()
      this.origin = undefined
      this.more.remove()
      for (const item of this.items) item.remove()
      this.items = []
      this.expanded = false
    }

    attributeChangedCallback(name: string, old: string | null, value: string | null) {
      if (!this.isConnected || old === value) return
      if (optics.includes(name)) for (const item of this.items) this.material(item)
      this.arrange()
    }

    get count() { return this.items.length }
    get duration() { return param(this, 'duration', 4000, 0, 2147483647) }
    set duration(value: number) { this.setAttribute('duration', String(value)) }
    get maxVisible() { return Math.floor(param(this, 'max-visible', 3, 1, 6)) }
    set maxVisible(value: number) { this.setAttribute('max-visible', String(value)) }
    get expanded() { return this.hasAttribute('expanded') }
    set expanded(value: boolean) { this.toggleAttribute('expanded', value) }
    get ripple() { return this.hasAttribute('ripple') }
    set ripple(value: boolean) { this.toggleAttribute('ripple', value) }

    show(title: string, options: LiquidToastOptions = {}) {
      const before = this.measure()
      const item = document.createElement('liquid-toast')
      this.material(item)
      item.dataset.type = options.type ?? 'info'
      item.duration = options.duration ?? this.duration
      item.append(title)
      if (options.description) {
        const detail = document.createElement('span')
        detail.slot = 'description'
        detail.textContent = options.description
        item.append(detail)
      }
      if (options.action) {
        const { label, onAction } = options.action
        const button = document.createElement('button')
        button.type = 'button'
        button.slot = 'action'
        button.dataset.button = ''
        button.textContent = label
        button.addEventListener('click', () => {
          if (!item.open) return
          onAction()
          item.hide()
        })
        item.append(button)
      }
      this.items.unshift(item)
      this.prepend(item)
      item.show()
      this.list.scrollTop = 0
      this.arrange(before)
      if (this.ripple && !this.reduced.matches)
        item.dispatchEvent(new Event('liquid-ripple', { bubbles: true }))
      return item
    }

    promise<T>(work: PromiseLike<T>, options: LiquidToastPromise<T>) {
      const item = this.show(options.loading, { description: options.description, duration: 0 })
      item.dataset.type = 'loading'
      const settle = <V,>(type: 'success' | 'error', label: string | ((v: V) => string), value: V) => {
        if (!item.open || item.parentElement !== this) return
        const before = this.measure()
        item.firstChild!.textContent = typeof label === 'function' ? label(value) : label
        item.dataset.type = type
        item.duration = options.duration ?? this.duration
        item.show()
        this.arrange(before)
      }
      Promise.resolve(work).then(value => settle('success', options.success, value),
        reason => settle('error', options.error, reason))
      return item
    }

    clear() {
      if (this.matches(':focus-within')) this.restore()
      for (const item of [...this.items]) item.hide()
    }

    private material(item: LiquidToastElement) {
      for (const name of optics) {
        const value = this.getAttribute(name)
        if (value === null) item.removeAttribute(name)
        else item.setAttribute(name, value)
      }
    }

    private expand(focus: boolean) {
      const active = document.activeElement
      if (active instanceof HTMLElement && active !== document.body && !this.contains(active))
        this.origin = active
      this.expanded = this.count > 1
      if (focus) (this.expanded ? this.less : this.items[0].shadowRoot!.querySelector('button')!).focus()
    }

    private collapse() {
      const focused = this.matches(':focus-within')
      this.expanded = false
      if (focused) this.restore()
    }

    private restore() {
      if (this.origin?.isConnected) this.origin.focus({ preventScroll: true })
      else if (this.count > 1 && !this.expanded) this.more.focus({ preventScroll: true })
      else if (document.activeElement instanceof HTMLElement) document.activeElement.blur()
      this.origin = undefined
    }

    private refresh() {
      this.dispatchEvent(new Event('liquid-slide', { bubbles: true }))
    }

    private measure() {
      const previous = new Map<HTMLElement, DOMRect>()
      if (!this.reduced.matches) {
        for (const item of this.items) if (!item.hidden) previous.set(item, item.getBoundingClientRect())
      }
      return previous
    }

    private arrange(before = this.measure()) {
      const open = this.expanded && this.count > 1
      this.header.hidden = !open
      this.header.querySelector('strong')!.textContent = this.getAttribute('aria-label')
      this.less.textContent = this.getAttribute('collapse-label') ?? '收起'
      this.clearButton.textContent = this.getAttribute('clear-label') ?? '清除全部'
      this.list.toggleAttribute('data-open', open)
      this.list.toggleAttribute('data-stack', !open && this.count > 1)
      if (!open && this.count > 1) {
        this.more.setAttribute('aria-label', this.getAttribute('expand-label') ?? '展开通知')
        this.more.textContent = String(this.count)
        if (this.more.parentElement !== this.items[0]) this.items[0].append(this.more)
      } else this.more.remove()

      const bottom = this.getAttribute('side') === 'bottom'
      this.items.forEach((item, i) => {
        this.moves.get(item)?.cancel()
        const behind = !open && i > 0
        item.hidden = !open && i >= this.maxVisible
        item.inert = behind
        item.paused = open || behind
        item.toggleAttribute('data-behind', behind)
        item.style.zIndex = String(this.count - i)
        item.style.transform = behind ? `translateY(${i * (bottom ? -12 : 12)}px) scale(${1 - .045 * i})` : ''
      })
      // Read the final layout only after all cards have changed places. Start
      // each transition at its actual on-screen position, including reversals.
      for (const [item, from] of before) {
        if (!item.isConnected || item.hidden || !from.width) continue
        const to = item.getBoundingClientRect()
        if (!to.width || !to.height) continue
        const x = from.left - to.left + (from.width - to.width) / 2
        const y = from.top - to.top + (from.height - to.height) / 2
        if (Math.abs(x) + Math.abs(y) + Math.abs(from.width - to.width) + Math.abs(from.height - to.height) < .1) continue
        const start = `translate(${x}px,${y}px) scale(${from.width / to.width},${from.height / to.height})`
        this.moves.set(item, item.animate([{ transform: start }, { transform: 'none' }], {
          composite: 'add', duration: 340, easing: 'cubic-bezier(.21,.86,.25,1.08)',
        }))
      }
      this.refresh()
    }
  }
  customElements.define('liquid-toaster', Toaster)
}
