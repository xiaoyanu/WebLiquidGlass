import { upgrade } from './form.js'
import { Axis } from './spring.js'
import { surfaces } from './surfaces.js'

export interface LiquidCarouselElement extends HTMLElement {
  index: number
  previous(): void
  next(): void
}

declare global {
  interface HTMLElementTagNameMap {
    'liquid-carousel': LiquidCarouselElement
  }
}

const style = `
  :host {display:block;min-width:0;outline-offset:3px}
  :host([hidden]), [hidden] {display:none}
  [part=viewport] {overflow:clip;touch-action:pan-y pinch-zoom;user-select:none;
    -webkit-user-select:none;cursor:grab;-webkit-tap-highlight-color:transparent}
  [part=viewport]:active {cursor:grabbing}
  #track {display:flex;gap:12px}
  [part=slide] {flex:none;min-width:0;width:min(100%,var(--slide-size,min(72%,308px)))}
  [part=controls] {display:flex;align-items:center;justify-content:center;width:fit-content;
    max-width:100%;margin:20px auto 0;border-radius:24px;color:var(--surface-color,inherit)}
  [part=controls]:not([data-painted]) {background:var(--surface-fallback,#dff4ff38)}
  button {display:grid;place-items:center;border:0;background:none;color:inherit;cursor:pointer;
    border-radius:999px;padding:0;width:46px;height:48px;flex:none;touch-action:manipulation;
    -webkit-tap-highlight-color:transparent}
  button:disabled {opacity:.38;cursor:default}
  button:focus-visible {outline:2px solid currentColor;outline-offset:-4px}
  #pages {display:flex;align-items:center;overflow:auto;scrollbar-width:none}
  #pages button {width:24px}
  #pages button::after {content:'';width:8px;height:8px;border-radius:99px;background:currentColor;opacity:.5}
  #pages [aria-current] {width:40px}
  #pages [aria-current]::after {width:24px;opacity:1}
  :host(:dir(rtl)) svg {scale:-1 1}
  @media (prefers-reduced-motion:no-preference) {
    #pages button,#pages button::after {transition:width .4s cubic-bezier(.645,.045,.355,1),opacity .2s}
  }
  @media (forced-colors:active) {[part=controls] {outline:1px solid ButtonText}}
`

export function defineCarousel() {
  if (customElements.get('liquid-carousel')) return
  class Carousel extends HTMLElement implements LiquidCarouselElement {
    static observedAttributes = ['index', 'dir']
    private viewport: HTMLElement
    private track: HTMLElement
    private pages: HTMLElement
    private controls: HTMLElement
    private prev: HTMLButtonElement
    private forward: HTMLButtonElement
    private position = new Axis()
    private step = 0
    private first = 0
    private direction = 1
    private frame = 0
    private drag?: AbortController
    private ignoreClick = false
    private childrenChanged = new MutationObserver(() => this.populate())
    private size = new ResizeObserver(() => this.measure())

    constructor() {
      super()
      const root = this.attachShadow({ mode: 'open', slotAssignment: 'manual' })
      const arrow = (name: string, path: string) => `<button type="button" aria-label="${name}">
        <svg width="20" height="20" viewBox="0 0 20 20" fill="none" stroke="currentColor"
          stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="${path}"/></svg></button>`
      root.innerHTML = `<style>${style}</style>
        <div part="viewport"><div id="track" aria-live="polite"></div></div>
        <div part="controls">${arrow('上一张', 'M12.5 4L6.5 10L12.5 16')}
          <div id="pages"></div>${arrow('下一张', 'M7.5 4L13.5 10L7.5 16')}</div>`
      this.viewport = root.querySelector('[part=viewport]')!
      this.track = root.getElementById('track')!
      this.pages = root.getElementById('pages')!
      this.controls = root.querySelector('[part=controls]')!
      this.prev = this.controls.firstElementChild as HTMLButtonElement
      this.forward = this.controls.lastElementChild as HTMLButtonElement
      this.prev.onclick = () => this.previous()
      this.forward.onclick = () => this.next()
      surfaces.set(this, { box: this.controls })
      this.addEventListener('keydown', e => {
        const activeSlide = this.track.children[this.index]
        const target = e.composedPath()[0]
        if (target instanceof HTMLElement && (target.isContentEditable ||
          target.matches('input,textarea,select,[role=slider],[role=spinbutton]'))) return
        if (e.defaultPrevented || e.altKey || e.ctrlKey || e.metaKey ||
          (e.target !== this && !e.composedPath().includes(activeSlide))) return
        const previous = this.index
        if (e.key === 'Home') this.go(0)
        else if (e.key === 'End') this.go(this.count - 1)
        else if (e.key === 'ArrowLeft') this.go(this.index - this.direction)
        else if (e.key === 'ArrowRight') this.go(this.index + this.direction)
        else return
        e.preventDefault()
        if (previous !== this.index && e.target !== this) {
          // The previous slide is now inert. Keep repeated arrow keys and
          // Enter on the new photo without scrolling its wrapper into view.
          const slide = this.children[this.index]
          const next = slide instanceof HTMLElement && slide.tabIndex >= 0 ? slide : this
          next.focus({ preventScroll: true })
        }
      })
      this.viewport.addEventListener('dragstart', e => e.preventDefault())
      this.viewport.addEventListener('pointerdown', e => this.begin(e))
      // Do not let a browser fling consume the first tap after our own swipe.
      // Leave vertical scrolling and pinch zoom to the page.
      this.viewport.addEventListener('touchmove', e => {
        if (this.drag && this.ignoreClick && e.touches.length === 1 && e.cancelable)
          e.preventDefault()
      }, { passive: false })
      this.viewport.addEventListener('click', e => {
        if (this.ignoreClick && e.detail) {
          e.preventDefault()
          e.stopPropagation()
          return
        }
        if (!e.detail) return
        // Inactive slides are inert. A tap on their visible portion navigates
        // without activating a link or button on the neighbouring slide.
        for (const [index, slide] of Array.from(this.track.children).entries()) {
          const box = slide.getBoundingClientRect()
          if (index !== this.index && e.clientX >= box.left && e.clientX <= box.right) {
            this.go(index)
            e.preventDefault()
            e.stopPropagation()
            break
          }
        }
      }, true)
    }
    connectedCallback() {
      upgrade(this, ['index'])
      if (!this.hasAttribute('tabindex')) this.tabIndex = 0
      if (!this.hasAttribute('role')) this.setAttribute('role', 'region')
      this.childrenChanged.observe(this, { childList: true })
      this.populate()
    }
    disconnectedCallback() {
      this.childrenChanged.disconnect()
      this.size.disconnect()
      this.stop()
      this.controls.removeAttribute('data-painted')
    }
    attributeChangedCallback(name: string) {
      if (!this.isConnected) return
      if (name === 'dir') {
        this.measure()
        return
      }
      this.stop()
      this.select()
      this.settle()
    }
    private get count() { return this.children.length }
    private clamp(n: number) {
      return Math.max(0, Math.min(this.count - 1, Number.isFinite(n) ? Math.trunc(n) : 0))
    }
    get index() { return this.clamp(Number(this.getAttribute('index'))) }
    set index(n: number) { this.setAttribute('index', String(n)) }
    previous() { this.go(this.index - 1) }
    next() { this.go(this.index + 1) }
    private go(n: number) {
      const next = this.clamp(n)
      if (next === this.index) return this.settle()
      this.index = next
      this.dispatchEvent(new Event('change', { bubbles: true, composed: true }))
    }
    private populate() {
      this.stop()
      this.size.disconnect()
      this.track.replaceChildren()
      this.pages.replaceChildren()
      // Slot each original child without changing its attributes, focusability
      // or styles. The wrapper owns scaling and the temporary inert state.
      Array.from(this.children).forEach((child, i) => {
        const slide = document.createElement('div')
        slide.setAttribute('part', 'slide')
        slide.setAttribute('role', 'group')
        slide.setAttribute('aria-label', (i + 1) + ' / ' + this.count)
        const slot = document.createElement('slot')
        slide.append(slot)
        this.track.append(slide)
        slot.assign(child)
        const dot = document.createElement('button')
        dot.type = 'button'
        dot.setAttribute('aria-label', '第 ' + (i + 1) + ' 张')
        dot.onclick = () => this.go(i)
        this.pages.append(dot)
      })
      this.controls.hidden = this.count < 2
      this.size.observe(this.viewport)
      if (this.track.firstElementChild) this.size.observe(this.track.firstElementChild)
      this.position.value = this.index
      this.position.velocity = 0
      this.select()
      this.measure()
    }
    private select() {
      const index = this.index
      this.prev.disabled = index === 0
      this.forward.disabled = index >= this.count - 1
      Array.from(this.track.children).forEach((node, i) => {
        const slide = node as HTMLElement
        slide.inert = i !== index
        const dot = this.pages.children[i]
        if (i === index) dot.setAttribute('aria-current', 'true')
        else dot.removeAttribute('aria-current')
      })
    }
    private measure() {
      const slide = this.track.firstElementChild as HTMLElement | null
      if (!slide) return
      this.direction = getComputedStyle(this).direction === 'rtl' ? -1 : 1
      const width = parseFloat(getComputedStyle(slide).width)
      this.first = (this.viewport.clientWidth - width) / 2
      this.step = width + parseFloat(getComputedStyle(this.track).columnGap)
      this.paint()
    }
    private paint() {
      const position = this.position.value
      this.track.style.translate = this.direction * (this.first - position * this.step) + 'px'
      Array.from(this.track.children).forEach((node, i) => {
        const slide = node as HTMLElement
        const distance = Math.min(1, Math.abs(i - position))
        slide.style.scale = String(1 - 0.1 * distance)
        slide.style.opacity = String(1 - 0.5 * distance)
      })
    }
    private stop() {
      this.drag?.abort()
      this.drag = undefined
      cancelAnimationFrame(this.frame)
    }
    private settle() {
      this.stop()
      if (matchMedia('(prefers-reduced-motion: reduce)').matches || !this.step) {
        this.position.value = this.index
        this.position.velocity = 0
        this.paint()
        return
      }
      let last = performance.now()
      const tick = (now: number) => {
        const dt = Math.min(.064, Math.max(0, (now - last) / 1000))
        last = now
        const moving = this.position.advance(this.index, dt, 15, 1, .0005)
        this.paint()
        if (moving) this.frame = requestAnimationFrame(tick)
      }
      this.frame = requestAnimationFrame(tick)
    }
    private begin(e: PointerEvent) {
      if (!e.isPrimary || e.button !== 0 || this.count < 2 || this.drag || !this.step) return
      this.stop()
      this.ignoreClick = false
      const origin = this.position.value
      const { signal } = (this.drag = new AbortController())
      let moved = false
      let last = e
      let speed = 0
      const cancel = () => {
        this.position.velocity = 0
        this.settle()
      }
      const move = (event: PointerEvent) => {
        if (event.pointerId !== e.pointerId) return
        const dx = event.clientX - e.clientX
        if (!moved) {
          if (Math.abs(dx) < 6) return
          if (Math.abs(event.clientY - e.clientY) > Math.abs(dx)) return cancel()
          moved = this.ignoreClick = true
          this.viewport.setPointerCapture(event.pointerId)
        }
        if (event.timeStamp > last.timeStamp)
          speed = (last.clientX - event.clientX) * this.direction / (event.timeStamp - last.timeStamp)
        last = event
        const target = origin - dx * this.direction / this.step
        const bounded = Math.max(0, Math.min(this.count - 1, target))
        this.position.value = bounded + 0.25 * Math.tanh(target - bounded)
        this.paint()
      }
      window.addEventListener('pointermove', move, { signal })
      window.addEventListener('pointerup', event => {
        if (event.pointerId !== e.pointerId) return
        if (!moved) return cancel()
        const flick = event.timeStamp - last.timeStamp < 90 && Math.abs(speed) > .45
        const target = flick ? this.index + Math.sign(speed) : Math.round(this.position.value)
        this.position.velocity = flick ? Math.sign(speed) * Math.min(4, Math.abs(speed) * 1000 / this.step) : 0
        this.go(target)
      }, { signal })
      window.addEventListener('pointercancel', event => {
        if (event.pointerId === e.pointerId) cancel()
      }, { signal })
      this.viewport.addEventListener('lostpointercapture', event => {
        // A touch first gives the image implicit capture. Its loss bubbles
        // through the viewport when we take over a horizontal swipe.
        if (event.target === this.viewport && event.pointerId === e.pointerId) cancel()
      }, { signal })
      window.addEventListener('keydown', event => {
        if (event.key === 'Escape') cancel()
      }, { signal })
      window.addEventListener('blur', cancel, { signal })
    }
  }
  customElements.define('liquid-carousel', Carousel)
}
