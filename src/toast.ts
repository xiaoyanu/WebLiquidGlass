import { upgrade } from './form.js'
import { param } from './spring.js'
import { surfaces } from './surfaces.js'

export interface LiquidToastElement extends HTMLElement {
  open: boolean
  duration: number
  paused: boolean
  show(): void
  hide(): void
}

declare global {
  interface HTMLElementTagNameMap {
    'liquid-toast': LiquidToastElement
  }
}

const style = `
  :host {position:fixed;z-index:1000;bottom:max(18px,env(safe-area-inset-bottom));inset-inline:0;margin:auto;
    width:max-content;max-width:min(420px,100% - 32px);touch-action:pan-y;display:block}
  :host(:not([open]):not([data-closing])) {display:none}
  [part=panel] {display:flex;align-items:center;gap:10px;position:relative;isolation:isolate;overflow:hidden;
    border-radius:22px;padding:8px 8px 8px 18px;box-sizing:border-box;min-height:56px;
    background:var(--surface-fallback,#e1f5ff38);box-shadow:var(--toast-shadow,0 8px 28px #00183321);transform-origin:50% 80%}
  :host([data-type]) [part=panel]:not([data-painted]) {background:var(--surface-fallback,Canvas);color:var(--surface-color,CanvasText)}
  [part=panel][data-painted] {background:transparent}
  canvas {position:absolute;inset:0;width:100%;height:100%;z-index:-1;display:none;pointer-events:none}
  [data-painted] canvas {display:block}
  [part=content] {min-width:0;overflow-wrap:anywhere;line-height:1.4;flex:1}
  button {width:36px;height:36px;border:1px solid #ffffff80;flex:none;background:none;color:inherit;text-shadow:inherit;
    cursor:pointer;border-radius:50%;font:400 20px/1 system-ui}
  button:focus-visible {outline:2px solid currentColor;outline-offset:2px}
  :host([data-closing]) {pointer-events:none}
  :host([data-closing]) button {opacity:0}
  [part=icon] {display:none}
  :host([data-type]) {user-select:none;-webkit-user-select:none;
    -webkit-tap-highlight-color:transparent;cursor:default}
  :host([data-type]) [part=panel] {padding:14px 12px 14px 16px;min-height:76px;gap:10px}
  :host([data-type]) [part=content] {font-size:15px;font-weight:600;line-height:1.4}
  ::slotted([slot=description]) {display:block;font-weight:400;font-size:13px;opacity:.8;margin-top:3px}
  :host([data-type]) [part=icon] {display:grid;place-items:center;flex:none;width:34px;height:34px;
    border-radius:50%;background:#208aff;color:white;box-shadow:inset 0 1px 1px #ffffff38}
  :host([data-type]) [part=icon][data-custom] {display:block;width:42px;height:42px;background:none;box-shadow:none}
  [part=icon] svg {width:21px;height:21px;fill:none;stroke:currentColor;stroke-width:2.1;stroke-linecap:round;stroke-linejoin:round}
  :host([data-type=success]) [part=icon] {background:#149a72}
  :host([data-type=error]) [part=icon] {background:#e25453}
  :host([data-type=warning]) [part=icon] {background:#ce7816}
  :host([data-type=loading]) [part=icon] {background:#ffffff1a}
  :host([data-type]) button {width:30px;height:30px;background:#030f201f;border:0}
  ::slotted([slot=action][data-button]), ::slotted([slot=more]) {font:inherit;font-weight:550;
    font-size:13px;color:inherit;background:#ffffff21;box-shadow:inset 0 0 0 1px #ffffff2e;
    padding:0 10px;height:32px;border:0;border-radius:18px;cursor:pointer;flex:none}
  ::slotted([slot=more]) {font-variant-numeric:tabular-nums}
  ::slotted([slot=more])::after {content:'';display:inline-block;width:5px;height:5px;
    border:solid currentColor;border-width:0 1.6px 1.6px 0;transform:translateY(-3px) rotate(45deg);margin-inline-start:7px}
  :host([data-type]) button:hover, ::slotted([data-button]:hover), ::slotted([slot=more]:hover) {background:#ffffff38}
  :host([data-behind]) [part=panel] {height:100%;min-height:0}
  :host([data-behind]) [part=panel] > :not(canvas) {visibility:hidden}
  :host([data-behind]) ::slotted(*) {visibility:hidden}
  @media (max-width:380px) {
    :host([data-type]) [part=panel] {padding:12px 8px 12px 12px;gap:6px}
    :host([data-type]) [part=icon] {width:29px;height:29px}
    :host([data-type]) [part=icon][data-custom] {width:34px;height:34px}
    ::slotted([slot=action][data-button]), ::slotted([slot=more]) {padding:0 8px}
  }
  @media (prefers-reduced-motion:no-preference) {
    :host([data-type=loading]) [part=icon] {animation:turn .8s linear infinite}
    @keyframes turn {to {transform:rotate(360deg)}}
    :host([data-type=success]) [part=icon] path {stroke-dasharray:1;animation:draw .34s ease-out}
    @keyframes draw {from {stroke-dashoffset:1}}
    :host([data-type]) [part=icon] {transition:background .2s}
    :host([data-type]) [part=content] {transition:opacity .16s}
    :host([data-behind]) [part=content] {opacity:0}
    :host([data-closing]) [part=content] {opacity:0;transition:opacity .12s ease-in}
    [part=panel] {transition:translate .32s cubic-bezier(.2,.85,.2,1)}
    [data-swipe] {transition:none}
  }
  @media (forced-colors:active) { [part=panel] {border:1px solid CanvasText;background:Canvas!important}
    canvas {display:none!important} }
`

export function defineToast() {
  if (customElements.get('liquid-toast')) return
  class Toast extends HTMLElement implements LiquidToastElement {
    static observedAttributes = ['open', 'duration', 'radius', 'paused', 'data-type']
    private panel: HTMLElement
    private status: HTMLElement
    private scope?: AbortController
    private timer?: number
    private remaining = 0
    private started = 0
    private animation?: Animation
    private swipe?: { id: number; start: number }
    private dragged = false
    private hovered = false

    constructor() {
      super()
      const root = this.attachShadow({ mode: 'open' })
      root.innerHTML = `<style>${style}</style><div part="panel">
        <canvas aria-hidden="true"></canvas>
        <i part="icon" aria-hidden="true"><slot name="icon"><svg viewBox="0 0 24 24"><path pathLength="1"/></svg></slot></i>
        <span part="content" role="status" aria-live="polite" aria-atomic="true"><slot></slot><slot name="description"></slot></span>
        <slot name="action"></slot><slot name="more"></slot><button part="close" type="button" aria-label="关闭通知">×</button>
      </div>`
      this.panel = root.querySelector('[part=panel]')!
      this.status = root.querySelector('[part=content]')!
      surfaces.set(this, { box: this.panel, canvas: root.querySelector('canvas')! })
      root.querySelector('button')!.addEventListener('click', () => this.hide())
      this.status.addEventListener('slotchange', () => this.label())
      const icon = root.querySelector<HTMLSlotElement>('slot[name=icon]')!
      icon.addEventListener('slotchange', () => {
        icon.parentElement!.toggleAttribute('data-custom', icon.assignedElements().length > 0)
      })
      this.addEventListener('pointerenter', (e) => {
        if (e.pointerType !== 'touch') {
          this.hovered = true
          this.pause()
        }
      })
      this.addEventListener('pointerleave', () => {
        this.hovered = false
        this.resume()
      })
      this.addEventListener('focusin', () => this.pause())
      this.addEventListener('focusout', () => queueMicrotask(() => this.resume()))
      this.panel.addEventListener('pointerdown', (e) => {
        if (
          !e.isPrimary ||
          e.button ||
          this.swipe ||
          e
            .composedPath()
            .some((node) => node instanceof Element && node.matches('button,a,input,[slot=action]'))
        )
          return
        this.dragged = false
        this.pause()
        this.swipe = { id: e.pointerId, start: e.clientX }
        this.panel.setPointerCapture(e.pointerId)
        this.panel.toggleAttribute('data-swipe', true)
      })
      this.panel.addEventListener('pointermove', (e) => {
        if (this.swipe?.id !== e.pointerId) return
        const dx = e.clientX - this.swipe.start
        if (Math.abs(dx) > 5) this.dragged = true
        this.panel.style.translate = dx + 'px'
        this.refresh()
      })
      this.panel.addEventListener('click', (e) => {
        if (this.dragged && e.detail && e.target === this.panel) e.stopPropagation()
      })
      for (const type of ['pointerup', 'pointercancel', 'lostpointercapture'] as const)
        this.panel.addEventListener(type, (e) => {
          if (this.swipe?.id !== e.pointerId) return
          const dx = e.clientX - this.swipe.start
          this.release()
          if (type === 'pointerup' && Math.abs(dx) > this.panel.offsetWidth * 0.32) {
            this.panel.style.translate =
              (Math.sign(dx) * (innerWidth + this.panel.offsetWidth)) / 2 + 'px'
            this.hide()
          } else {
            this.panel.style.translate = ''
            this.refresh()
            this.resume()
          }
        })
    }
    connectedCallback() {
      upgrade(this, ['duration', 'paused', 'open'])
      if (this.open && !this.scope) this.present()
    }
    disconnectedCallback() {
      this.stop()
      this.animation?.cancel()
      this.clear()
    }
    get open() {
      return this.hasAttribute('open')
    }
    set open(value: boolean) {
      this.toggleAttribute('open', value)
    }
    get duration() {
      return param(this, 'duration', 4000, 0, 2147483647)
    }
    set duration(value: number) {
      this.setAttribute('duration', String(value))
    }
    get paused() {
      return this.hasAttribute('paused')
    }
    set paused(value: boolean) {
      this.toggleAttribute('paused', value)
    }
    show() {
      if (this.open) this.restart()
      else this.open = true
    }
    hide() {
      this.open = false
    }
    attributeChangedCallback(name: string, old: string | null, next: string | null) {
      if (old === next) return
      if (name === 'data-type') {
        const marks: Record<string, string> = {
          info: 'M12 11v6M12 7h.01M10 11h2M10 17h4',
          success: 'M5 12l4.5 4.5L19 7',
          error: 'M6.5 6.5l11 11m0-11-11 11',
          warning: 'M12 5v9m0 4h.01',
          loading: 'M20 12a8 8 0 1 1-8-8',
        }
        this.shadowRoot!.querySelector('path')!.setAttribute('d', marks[next ?? ''] ?? marks.info)
      }
      if (name === 'radius')
        this.panel.style.borderRadius = param(this, 'radius', 22, 0, 9999) + 'px'
      if (!this.isConnected) return
      if (name === 'open') {
        if (this.open) this.present()
        else this.dismiss()
      } else if (name === 'duration' && this.open) this.restart()
      else if (name === 'paused') this.paused ? this.pause() : this.resume()
    }
    private label() {
      const nodes = Array.from(this.status.querySelectorAll('slot')).flatMap(slot => slot.assignedNodes())
      this.status.setAttribute(
        'aria-label',
        nodes
          .map((node) => node.textContent)
          .join(' ')
          .trim(),
      )
    }
    private refresh = () => this.dispatchEvent(new Event('liquid-slide', { bubbles: true }))
    private restart() {
      this.pause()
      this.label()
      this.remaining = this.duration
      this.resume()
    }
    private pause() {
      if (this.timer === undefined) return
      clearTimeout(this.timer)
      this.timer = undefined
      this.remaining = Math.max(1, this.remaining - (performance.now() - this.started))
    }
    private resume() {
      if (
        !this.scope ||
        !this.remaining ||
        this.timer !== undefined ||
        this.paused ||
        this.hovered ||
        this.swipe ||
        document.hidden ||
        this.matches(':focus-within')
      )
        return
      this.started = performance.now()
      this.timer = window.setTimeout(() => this.hide(), this.remaining)
    }
    private release() {
      const id = this.swipe?.id
      this.swipe = undefined
      if (id !== undefined && this.panel.hasPointerCapture(id)) this.panel.releasePointerCapture(id)
      this.panel.removeAttribute('data-swipe')
    }
    private stop() {
      this.scope?.abort()
      this.scope = undefined
      this.pause()
      this.release()
      this.hovered = false
    }
    private clear() {
      this.removeAttribute('data-closing')
      this.panel.removeAttribute('data-painted')
      this.panel.style.translate = ''
    }
    private present() {
      this.animation?.cancel()
      this.removeAttribute('data-closing')
      this.panel.style.translate = ''
      const { signal } = (this.scope = new AbortController())
      if (this.parentElement?.localName !== 'liquid-toaster') window.addEventListener(
        'keydown',
        (e) => {
          if (e.key !== 'Escape' || e.defaultPrevented || document.querySelector('dialog:modal'))
            return
          e.preventDefault()
          this.hide()
        },
        { signal },
      )
      document.addEventListener(
        'visibilitychange',
        () => (document.hidden ? this.pause() : this.resume()),
        { signal },
      )
      window.addEventListener('scroll', this.refresh, { capture: true, signal })
      this.restart()
      if (!matchMedia('(prefers-reduced-motion: reduce)').matches)
        this.animation = this.panel.animate(
          [
            { opacity: 0, transform: 'translateY(10px) scale(.83)' },
            { opacity: 1, transform: 'translateY(-1px) scale(1.025)', offset: 0.55 },
            { opacity: 1, transform: 'none' },
          ],
          { duration: 390, easing: 'cubic-bezier(.22,.72,.22,1)' },
        )
      this.refresh()
      this.dispatchEvent(new Event('show', { bubbles: true, composed: true }))
    }
    private dismiss() {
      this.stop()
      this.setAttribute('data-closing', '')
      const { transform, opacity } = getComputedStyle(this.panel)
      this.animation?.cancel()
      const finish = () => {
        this.clear()
        this.dispatchEvent(new Event('hide', { bubbles: true, composed: true }))
      }
      if (matchMedia('(prefers-reduced-motion: reduce)').matches) return finish()
      this.animation = this.panel.animate(
        [
          { transform, opacity },
          { transform: 'scale(1.03)', opacity: 0 },
        ],
        { duration: 190, easing: 'ease-out' },
      )
      this.animation.onfinish = () => {
        if (!this.open && this.isConnected) finish()
      }
      this.refresh()
    }
  }
  customElements.define('liquid-toast', Toast)
}
