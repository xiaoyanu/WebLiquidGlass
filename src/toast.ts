import { upgrade } from './form.js'
import { param } from './spring.js'
import { surfaces } from './surfaces.js'

export interface LiquidToastElement extends HTMLElement {
  open: boolean
  duration: number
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
    background:var(--surface-fallback,#e1f5ff38);box-shadow:0 8px 28px #00183321;transform-origin:50% 80%}
  [part=panel][data-painted] {background:transparent}
  canvas {position:absolute;inset:0;width:100%;height:100%;z-index:-1;display:none;pointer-events:none}
  [data-painted] canvas {display:block}
  [part=content] {min-width:0;overflow-wrap:anywhere;line-height:1.4;flex:1}
  button {width:36px;height:36px;border:1px solid #ffffff80;flex:none;background:none;color:inherit;text-shadow:inherit;
    cursor:pointer;border-radius:50%;font:400 20px/1 system-ui}
  button:focus-visible {outline:2px solid currentColor;outline-offset:2px}
  :host([data-closing]) {pointer-events:none}
  :host([data-closing]) button {opacity:0}
  @media (prefers-reduced-motion:no-preference) {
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
    static observedAttributes = ['open', 'duration', 'radius']
    private panel: HTMLElement
    private status: HTMLElement
    private scope?: AbortController
    private timer?: number
    private remaining = 0
    private started = 0
    private animation?: Animation
    private swipe?: { id: number; start: number }
    private hovered = false

    constructor() {
      super()
      const root = this.attachShadow({ mode: 'open' })
      root.innerHTML = `<style>${style}</style><div part="panel">
        <canvas aria-hidden="true"></canvas>
        <span part="content" role="status" aria-live="polite" aria-atomic="true"><slot></slot></span>
        <slot name="action"></slot><button part="close" type="button" aria-label="关闭通知">×</button>
      </div>`
      this.panel = root.querySelector('[part=panel]')!
      this.status = root.querySelector('[part=content]')!
      surfaces.set(this, { box: this.panel, canvas: root.querySelector('canvas')! })
      root.querySelector('button')!.addEventListener('click', () => this.hide())
      root.querySelector('slot')!.addEventListener('slotchange', () => this.label())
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
        this.pause()
        this.swipe = { id: e.pointerId, start: e.clientX }
        this.panel.setPointerCapture(e.pointerId)
        this.panel.toggleAttribute('data-swipe', true)
      })
      this.panel.addEventListener('pointermove', (e) => {
        if (this.swipe?.id !== e.pointerId) return
        this.panel.style.translate = e.clientX - this.swipe.start + 'px'
        this.refresh()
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
      upgrade(this, ['duration', 'open'])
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
    show() {
      if (this.open) this.restart()
      else this.open = true
    }
    hide() {
      this.open = false
    }
    attributeChangedCallback(name: string, old: string | null, next: string | null) {
      if (old === next) return
      if (name === 'radius')
        this.panel.style.borderRadius = param(this, 'radius', 22, 0, 9999) + 'px'
      if (!this.isConnected) return
      if (name === 'open') {
        if (this.open) this.present()
        else this.dismiss()
      } else if (name === 'duration' && this.open) this.restart()
    }
    private label() {
      const nodes = this.shadowRoot!.querySelector('slot')!.assignedNodes()
      this.status.setAttribute(
        'aria-label',
        nodes
          .map((node) => node.textContent)
          .join('')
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
      window.addEventListener(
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
