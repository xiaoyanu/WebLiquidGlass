import { upgrade } from './form.js'
import { Axis } from './spring.js'
import { surfaces } from './surfaces.js'

export type SheetSnap = 'peek' | 'half' | 'full'
export interface LiquidSheetElement extends HTMLElement {
  snap: SheetSnap
  expand(): void
  collapse(): void
}

const snaps = ['peek', 'half', 'full'] as const
const labels = ['收起', '半开', '展开']
const snapAt = (value: string | null) => snaps.findIndex(snap => snap === value)
const clamp = (value: number, min: number, max: number) => Math.min(max, Math.max(min, value))
const style = `
  :host {position:fixed;inset:auto 12px 12px;z-index:20;box-sizing:border-box;display:flex;flex-direction:column;
    height:var(--drag-height,var(--snap-height));overflow:hidden;isolation:isolate;
    --snap-height:var(--sheet-peek,160px);--full-height:var(--sheet-full,calc(100dvh - 24px));
    --half-height:var(--sheet-half,52dvh);border-radius:var(--sheet-radius,28px);
    color:var(--surface-color,inherit);box-shadow:0 8px 28px #04131f22}
  :host([snap=half]) {--snap-height:var(--half-height)}
  :host([snap=full]) {--snap-height:var(--full-height)}
  :host([hidden]) {display:none}
  :host(:not([data-painted])) {background:var(--surface-fallback,Canvas);color:var(--surface-color,CanvasText)}
  canvas {position:absolute;inset:0;width:100%;height:100%;pointer-events:none;z-index:-1;display:none}
  :host([data-painted]) canvas {display:block}
  [part=handle] {flex:none;height:var(--sheet-handle-height,34px);display:grid;place-items:center;
    touch-action:none;user-select:none;-webkit-user-select:none;cursor:grab;outline-offset:-4px;border-radius:inherit}
  [part=handle]:active {cursor:grabbing}
  [part=handle]::after {content:'';width:36px;height:4px;border-radius:99px;background:currentColor;opacity:.55}
  [part=handle]:focus-visible {outline:2px solid currentColor}
  [part=content] {flex:auto;min-height:0;overflow:auto;overscroll-behavior:contain;padding:var(--sheet-padding,0 18px 16px);scrollbar-width:thin;scrollbar-color:#ffffff55 transparent;scrollbar-gutter:stable}
  [part=content]::-webkit-scrollbar {width:5px}
  [part=content]::-webkit-scrollbar-track {background:transparent}
  [part=content]::-webkit-scrollbar-thumb {border:1px solid transparent;background:#ffffff55;background-clip:padding-box;border-radius:99px}
  [part=content]::-webkit-scrollbar-thumb:hover {background-color:#ffffff88}
  i {position:absolute;top:0;inline-size:0;visibility:hidden;pointer-events:none}
  i:nth-of-type(1) {height:var(--sheet-peek,160px)}
  i:nth-of-type(2) {height:var(--half-height)}
  i:nth-of-type(3) {height:var(--full-height)}
  @media(forced-colors:active) {
    :host {background:Canvas!important;outline:1px solid CanvasText;color:CanvasText}
    canvas {display:none!important}
  }
`

export function defineSheet() {
  if (customElements.get('liquid-sheet')) return
  class Sheet extends HTMLElement implements LiquidSheetElement {
    static observedAttributes = ['snap', 'handle-label']
    private handle: HTMLElement
    private stops: HTMLElement[]
    private position = new Axis()
    private frame = 0
    private reduced = matchMedia('(prefers-reduced-motion: reduce)')
    private drag?: { id: number; y: number; height: number; lastY: number; time: number; speed: number }

    constructor() {
      super()
      const root = this.attachShadow({ mode: 'open' })
      root.innerHTML = `<style>${style}</style><canvas aria-hidden="true"></canvas>
        <i></i><i></i><i></i>
        <div part="handle" role="slider" aria-orientation="vertical" tabindex="0" aria-valuemin="1" aria-valuemax="3" aria-controls="content"></div>
        <div part="content" id="content"><slot></slot></div>`
      this.handle = root.querySelector('[part=handle]')!
      this.stops = Array.from(root.querySelectorAll('i'))
      surfaces.set(this, { box: this, canvas: root.querySelector('canvas')! })
      this.handle.addEventListener('pointerdown', event => this.begin(event))
      this.handle.addEventListener('pointermove', event => this.follow(event))
      this.handle.addEventListener('pointerup', event => this.release(event))
      this.handle.addEventListener('pointercancel', event => this.release(event, true))
      this.handle.addEventListener('lostpointercapture', event => this.release(event, true))
      this.handle.addEventListener('keydown', event => this.key(event))
    }

    connectedCallback() {
      upgrade(this, ['snap'])
      this.syncHandle()
    }
    disconnectedCallback() {
      this.stopDrag()
      this.clearHeight()
      this.removeAttribute('data-painted')
    }
    get snap() { return snaps[Math.max(0, snapAt(this.getAttribute('snap')))] }
    set snap(value: SheetSnap) { if (snaps.includes(value)) this.setAttribute('snap', value) }
    expand() { this.snap = 'full' }
    collapse() { this.snap = 'peek' }

    attributeChangedCallback(name: string, old: string | null) {
      this.syncHandle()
      if (name !== 'snap' || !this.isConnected) return
      const index = snaps.indexOf(this.snap)
      const previous = Math.max(0, snapAt(old))
      if (index === previous) return
      const from = this.style.getPropertyValue('--drag-height')
        ? this.getBoundingClientRect().height : this.heightAt(previous)
      this.stopDrag()
      this.settle(from, index, this.position.velocity)
      this.dispatchEvent(new CustomEvent('snapchange', { bubbles: true, composed: true, detail: { snap: this.snap } }))
    }

    private syncHandle() {
      const index = snaps.indexOf(this.snap)
      this.handle.setAttribute('aria-label', this.getAttribute('handle-label') || '面板高度')
      this.handle.setAttribute('aria-valuenow', String(index + 1))
      this.handle.setAttribute('aria-valuetext', labels[index])
    }
    private heightAt(index: number) { return this.stops[index].getBoundingClientRect().height }
    private setHeight(height: number) { this.style.setProperty('--drag-height', Math.max(0, height) + 'px') }
    private clearHeight() {
      cancelAnimationFrame(this.frame)
      this.frame = 0
      this.position.velocity = 0
      this.style.removeProperty('--drag-height')
    }
    private settle(from: number, index: number, speed = 0) {
      cancelAnimationFrame(this.frame)
      const target = this.heightAt(index)
      if (this.reduced.matches || !from || !target || Math.abs(from - target) < .5) {
        this.clearHeight()
        return
      }
      this.position.value = from
      this.position.velocity = clamp(speed, -1400, 1400)
      const full = index === snaps.length - 1
      this.setHeight(from)
      let time = performance.now()
      const tick = (now: number) => {
        const next = this.heightAt(index)
        if (this.reduced.matches || !next || !this.position.advance(next, clamp((now - time) / 1000, .001, .05), 21, full ? 1 : .75, .35)) {
          this.clearHeight()
          return
        }
        time = now
        this.setHeight(full ? Math.min(this.position.value, Math.max(from, next)) : this.position.value)
        this.frame = requestAnimationFrame(tick)
      }
      this.frame = requestAnimationFrame(tick)
    }
    private begin(event: PointerEvent) {
      if (event.button !== 0 || this.drag) return
      cancelAnimationFrame(this.frame)
      this.frame = 0
      const height = this.getBoundingClientRect().height
      this.setHeight(height)
      this.drag = { id: event.pointerId, y: event.clientY, height, lastY: event.clientY, time: event.timeStamp, speed: 0 }
      this.handle.setPointerCapture(event.pointerId)
    }
    private follow(event: PointerEvent) {
      const drag = this.drag
      if (!drag || drag.id !== event.pointerId) return
      const raw = drag.height + drag.y - event.clientY
      const low = this.heightAt(0)
      const high = this.heightAt(2)
      this.setHeight(raw < low ? low + Math.max(-24, (raw - low) * .22)
        : raw > high ? high + Math.min(10, (raw - high) * .22) : raw)
      const elapsed = event.timeStamp - drag.time
      if (elapsed > 0) drag.speed = (drag.lastY - event.clientY) * 1000 / elapsed
      drag.time = event.timeStamp
      drag.lastY = event.clientY
    }
    private stopDrag() {
      const id = this.drag?.id
      this.drag = undefined
      if (id !== undefined && this.handle.hasPointerCapture(id)) this.handle.releasePointerCapture(id)
    }
    private release(event: PointerEvent, cancelled = false) {
      const drag = this.drag
      if (!drag || drag.id !== event.pointerId) return
      this.stopDrag()
      const height = this.getBoundingClientRect().height
      const speed = cancelled || event.timeStamp - drag.time > 100 ? 0 : clamp(drag.speed, -1400, 1400)
      let index = snaps.indexOf(this.snap)
      if (!cancelled) {
        const projected = height + speed * .105
        index = this.stops.reduce((best, _, i) =>
          Math.abs(this.heightAt(i) - projected) < Math.abs(this.heightAt(best) - projected) ? i : best, index)
      }
      if (this.snap === snaps[index]) this.settle(height, index, speed)
      else {
        this.position.velocity = speed
        this.snap = snaps[index]
      }
    }
    private key(event: KeyboardEvent) {
      if (event.defaultPrevented || event.altKey || event.ctrlKey || event.metaKey) return
      let index = snaps.indexOf(this.snap)
      switch (event.key) {
        case 'ArrowUp': case 'ArrowRight': case 'PageUp': index++; break
        case 'ArrowDown': case 'ArrowLeft': case 'PageDown': index--; break
        case 'Home': index = 0; break
        case 'End': index = 2; break
        default: return
      }
      event.preventDefault()
      this.snap = snaps[clamp(index, 0, 2)]
    }
  }
  customElements.define('liquid-sheet', Sheet)
}
