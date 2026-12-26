import { upgrade } from './form.js'
import { Axis } from './spring.js'
import { surfaces } from './surfaces.js'

export interface LiquidCarouselElement extends HTMLElement {
  index: number
  orientation: 'horizontal' | 'vertical'
  interval: number
  playing: boolean
  readonly progress: number
  play(): void
  pause(): void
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
  :host([hidden]), [hidden] {display:none!important}
  [part=viewport] {overflow:clip;touch-action:pan-y pinch-zoom;user-select:none;
    -webkit-user-select:none;cursor:grab;-webkit-tap-highlight-color:transparent}
  [part=viewport]:active {cursor:grabbing}
  #track {display:flex;gap:12px}
  :host([fade]) [part=viewport] {position:relative;--edge:var(--fade-edge,min(12%,48px));--axis:to right}
  :host([fade][orientation=vertical]) [part=viewport] {--axis:to bottom}
  :host([fade]) [part=viewport] {mask-image:linear-gradient(var(--axis),transparent,black var(--edge),
    black calc(100% - var(--edge)),transparent)}
  .edge {display:none}
  @media(min-width:640px) {
    :host([fade]) .edge {display:block;position:absolute;inset-block:0;width:var(--edge);pointer-events:none}
    :host([fade][orientation=vertical]) .edge {inset-inline:0;width:auto;height:var(--edge)}
    .edge:first-of-type {left:0;--side:to left}
    .edge:last-of-type {right:0;--side:to right}
    :host([orientation=vertical]) .edge:first-of-type {top:0;bottom:auto;--side:to top}
    :host([orientation=vertical]) .edge:last-of-type {top:auto;bottom:0;--side:to bottom}
    .edge i {position:absolute;inset:0;backdrop-filter:blur(var(--blur));
      mask-image:linear-gradient(var(--side), transparent var(--start), black calc(var(--start) + 25%))}
  }
  [part=slide] {flex:none;min-width:0;width:min(100%,var(--slide-size,min(72%,308px)))}
  [part=controls],[part=steps] {display:flex;align-items:center;justify-content:center;width:fit-content;
    max-width:100%;margin:20px auto 0;border-radius:24px;color:var(--surface-color,inherit)}
  :is([part=controls],[part=steps]):not([data-painted]) {background:var(--surface-fallback,#dff4ff38)}
  button {display:grid;place-items:center;border:0;background:none;color:inherit;cursor:pointer;
    position:relative;isolation:isolate;border-radius:999px;padding:0;width:46px;height:48px;flex:none;touch-action:manipulation;
    -webkit-tap-highlight-color:transparent}
  button::before {content:'';position:absolute;inset:5px;border:1px solid #ffffff24;border-radius:inherit;
    background:radial-gradient(ellipse at 36% 24%,#ffffff28,#ffffff0c 54%,#ffffff04);
    box-shadow:inset 0 1px 1px #ffffff20,inset 0 -1px 2px #03182a20;opacity:0;scale:.72;pointer-events:none}
  button:disabled {opacity:.38;cursor:default}
  button:focus-visible {outline:2px solid currentColor;outline-offset:-4px}
  button:not(:disabled):active {background:#ffffff18;scale:.92;transition-duration:.1s}
  button:focus-visible::before {opacity:1;scale:1}
  button:not(:disabled):active::before {opacity:.72;scale:.9;transition-duration:.1s}
  button svg {position:relative;z-index:1}
  button:not(:disabled):active svg {scale:.88;transition-duration:.1s}
  [part=play] svg [data-icon] {transform-box:fill-box;transform-origin:center}
  [part=play] svg [data-icon=pause] {opacity:0;transform:scale(.68) rotate(-28deg)}
  [part=play][data-playing] svg [data-icon=play] {opacity:0;transform:scale(.68) rotate(28deg)}
  [part=play][data-playing] svg [data-icon=pause] {opacity:1;transform:scale(1) rotate(0)}
  #pages {display:flex;align-items:center;overflow:auto;scrollbar-width:none;overscroll-behavior:contain}
  #pages button {width:24px}
  #pages i {width:8px;height:8px;border-radius:99px;position:relative;overflow:hidden;opacity:.5;scale:.84}
  #pages i::before,[part=progress] {content:'';position:absolute;inset:0;background:currentColor}
  [part=progress] {display:none;transform-origin:left}
  #pages[data-timed] [aria-current] i::before {opacity:.35}
  #pages[data-timed] [aria-current] [part=progress] {display:block}
  #pages [aria-current] {width:40px}
  #pages [aria-current] i {width:24px;opacity:1}
  #pages [aria-current] i {scale:1}
  #pages button:active i {scale:.9;transition-duration:.1s}
  @media (hover:hover) and (pointer:fine) {
    button:not(:disabled):hover {background:#ffffff0a}
    button:not(:disabled):hover::before {opacity:1;scale:1}
    #pages button:not([aria-current]):hover i {opacity:.78;scale:1.08}
  }
  :host(:dir(rtl)) [part=progress] {transform-origin:right}
  :host(:dir(rtl)) button:not([part=play]) svg {scale:-1 1}
  :host([orientation=vertical]) {display:grid;grid-template-columns:auto minmax(0,1fr) auto;
    grid-template-rows:minmax(0,1fr);align-items:center;height:var(--carousel-height,32rem);container-type:size}
  :host([orientation=vertical]) [part=viewport] {grid-column:2;grid-row:1;height:100%;touch-action:pan-x pinch-zoom}
  :host([orientation=vertical]:not([fade])) [part=viewport] {mask-image:linear-gradient(transparent,black 11%,black 89%,transparent)}
    :host([orientation=vertical]) #track {height:100%;flex-direction:column}
  :host([orientation=vertical]) [part=slide] {width:100%;height:min(100%,var(--slide-size,min(60%,308px)))}
  :host([orientation=vertical]) :is([part=controls],[part=steps]) {
    --size:clamp(34px,10cqh,46px);grid-row:1;max-height:100%;flex-direction:column;margin:0}
  :host([orientation=vertical]) [part=controls] {grid-column:1;margin-inline-end:var(--carousel-gap,12px)}
  :host([orientation=vertical]) [part=steps] {grid-column:3;margin-inline-start:var(--carousel-gap,12px)}
  :host([orientation=vertical]) button {width:var(--size);height:var(--size)}
  :host([orientation=vertical]) [part=steps] svg {scale:none;rotate:90deg}
  :host([orientation=vertical]) #pages {flex-direction:column;padding-block:6px;box-sizing:border-box}
  :host([orientation=vertical]) #pages button {width:var(--size);height:24px}
  :host([orientation=vertical]) #pages [aria-current] {height:40px}
  :host([orientation=vertical]) #pages [aria-current] i {height:24px;width:8px}
  :host([orientation=vertical]) #pages [part=progress] {transform-origin:top}
  @media (prefers-reduced-motion:no-preference) {
    button {transition:background-color .18s ease,scale .42s cubic-bezier(.2,.82,.24,1.16)}
    button::before {transition:opacity .2s ease,scale .42s cubic-bezier(.2,.82,.24,1.16)}
    button svg {transition:scale .36s cubic-bezier(.2,.82,.24,1.16)}
    [part=play] svg [data-icon] {transition:opacity .18s ease,transform .38s cubic-bezier(.2,.82,.24,1.16)}
    #pages button,#pages i {transition:width .4s cubic-bezier(.645,.045,.355,1),height .4s cubic-bezier(.645,.045,.355,1),opacity .2s ease,scale .38s cubic-bezier(.2,.82,.24,1.16)}
  }
  @media (forced-colors:active) {[part=controls],[part=steps] {outline:1px solid ButtonText}}
`

export function defineCarousel() {
  if (customElements.get('liquid-carousel')) return
  class Carousel extends HTMLElement implements LiquidCarouselElement {
    static observedAttributes = ['index', 'dir', 'orientation', 'interval', 'playing']
    private viewport: HTMLElement
    private track: HTMLElement
    private pages: HTMLElement
    private controls: HTMLElement
    private steps: HTMLElement
    private playback: HTMLButtonElement
    private clock?: Animation
    private visible = false
    private hovered = false
    private reduced = matchMedia('(prefers-reduced-motion: reduce)')
    private visibility = new IntersectionObserver(entries => {
      this.visible = entries[entries.length - 1].isIntersecting
      this.runClock()
    })
    private prev: HTMLButtonElement
    private forward: HTMLButtonElement
    private position = new Axis()
    private step = 0
    private first = 0
    private direction = 1
    private frame = 0
    private drag?: AbortController
    private wheelIdle?: number
    private wheelDelta = 0
    private wheelTail = 0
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
        <div part="viewport"><div id="window"><div id="track" aria-live="polite"></div></div></div>
        <div part="controls"><button type="button" part="play" hidden>
          <svg width="18" height="18" viewBox="0 0 18 18" fill="currentColor" aria-hidden="true">
            <path data-icon="play" d="M5 2.6Q4 2 4 3.4v11.2q0 1.4 1 .8L15 9.8q1.3-.8 0-1.6Z"/>
            <path data-icon="pause" d="M4 3h3.5v12H4zM10.5 3H14v12h-3.5z"/></svg></button>
          ${arrow('上一张', 'M12.5 4L6.5 10L12.5 16')}
          <div id="pages"></div>${arrow('下一张', 'M7.5 4L13.5 10L7.5 16')}</div>
        <div part="steps" hidden></div>`
      this.viewport = root.querySelector('[part=viewport]')!
      for (let side = 0; side < 2; side++) {
        const edge = document.createElement('span')
        edge.className = 'edge'
        edge.ariaHidden = 'true'
        for (let layer = 0; layer < 4; layer++) {
          const blur = document.createElement('i')
          blur.style.setProperty('--blur', (2 << layer) + 'px')
          blur.style.setProperty('--start', layer * 25 + '%')
          edge.append(blur)
        }
        this.viewport.append(edge)
      }
      this.track = root.getElementById('track')!
      this.pages = root.getElementById('pages')!
      this.controls = root.querySelector('[part=controls]')!
      this.steps = root.querySelector('[part=steps]')!
      this.playback = root.querySelector('[part=play]')!
      this.playback.onclick = () => { this.playing = !this.playing }
      this.prev = this.pages.previousElementSibling as HTMLButtonElement
      this.forward = this.controls.lastElementChild as HTMLButtonElement
      this.prev.onclick = () => this.previous()
      this.forward.onclick = () => this.next()
      surfaces.set(this, { box: this.controls, steps: this.steps })
      this.viewport.addEventListener('wheel', e => this.wheel(e), { passive: false })
      this.viewport.addEventListener('pointerenter', e => {
        if (e.pointerType === 'mouse') { this.hovered = true; this.runClock() }
      })
      this.viewport.addEventListener('pointerleave', () => { this.hovered = false; this.runClock() })
      this.viewport.addEventListener('focusin', this.runClock)
      this.viewport.addEventListener('focusout', () => queueMicrotask(this.runClock))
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
        else if (e.key === (this.vertical ? 'ArrowUp' : 'ArrowLeft')) this.go(this.index - this.direction)
        else if (e.key === (this.vertical ? 'ArrowDown' : 'ArrowRight')) this.go(this.index + this.direction)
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
      // Leave cross-axis scrolling and pinch zoom to the page.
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
          if (index !== this.index && e.clientX >= box.left && e.clientX <= box.right &&
            e.clientY >= box.top && e.clientY <= box.bottom) {
            this.go(index)
            e.preventDefault()
            e.stopPropagation()
            break
          }
        }
      }, true)
    }
    connectedCallback() {
      upgrade(this, ['index', 'orientation', 'interval', 'playing'])
      if (!this.hasAttribute('tabindex')) this.tabIndex = 0
      if (!this.hasAttribute('role')) this.setAttribute('role', 'region')
      if (this.playing && !this.interval) this.interval = 5000
      if (this.reduced.matches) this.pause()
      this.reduced.addEventListener('change', this.reduceMotion)
      document.addEventListener('visibilitychange', this.runClock)
      this.visibility.observe(this)
      this.childrenChanged.observe(this, { childList: true })
      this.populate()
    }
    disconnectedCallback() {
      this.childrenChanged.disconnect()
      this.size.disconnect()
      this.visibility.disconnect()
      this.visible = this.hovered = false
      this.reduced.removeEventListener('change', this.reduceMotion)
      document.removeEventListener('visibilitychange', this.runClock)
      this.stop()
      this.clock?.cancel()
      this.clock = undefined
      this.controls.removeAttribute('data-painted')
      this.steps.removeAttribute('data-painted')
    }
    attributeChangedCallback(name: string, old: string | null, value: string | null) {
      if (!this.isConnected || old === value) return
      if (name === 'playing') {
        if (this.playing && !this.interval) this.interval = 5000
        this.runClock()
        return
      }
      if (name === 'interval') {
        if (!this.interval) this.pause()
        this.resetClock()
        return
      }
      this.stop()
      if (name === 'dir' || name === 'orientation') {
        this.arrange()
        this.position.value = this.index
        this.position.velocity = 0
        this.measure()
        this.resetClock()
        return
      }
      this.select()
      this.settle()
    }
    private get vertical() { return this.orientation === 'vertical' }
    get orientation(): 'horizontal' | 'vertical' {
      return this.getAttribute('orientation') === 'vertical' ? 'vertical' : 'horizontal'
    }
    set orientation(value: 'horizontal' | 'vertical') { this.setAttribute('orientation', value) }
    get interval() {
      const n = Number(this.getAttribute('interval'))
      return Number.isFinite(n) && n > 0 ? n : 0
    }
    set interval(ms: number) { this.setAttribute('interval', String(ms)) }
    get playing() { return this.hasAttribute('playing') }
    set playing(on: boolean) {
      if (on && !this.interval) this.interval = 5000
      this.toggleAttribute('playing', on)
    }
    play() { this.playing = true }
    pause() { this.playing = false }
    get progress() { return this.clock?.effect?.getComputedTiming().progress ?? 0 }
    private reduceMotion = () => {
      if (this.reduced.matches) {
        this.pause()
        this.settle()
      }
    }
    private runClock = () => {
      this.playback.setAttribute('aria-label', this.playing ? '暂停' : '播放')
      this.playback.toggleAttribute('data-playing', this.playing)
      const running = !!this.clock && this.playing && this.visible && !document.hidden && !this.hovered &&
        !this.drag && !this.wheelIdle && !this.viewport.matches(':focus-within')
      this.track.setAttribute('aria-live', running ? 'off' : 'polite')
      if (!this.clock) return
      if (running) this.clock.play()
      else this.clock.pause()
    }
    private resetClock() {
      this.clock?.cancel()
      this.clock = undefined
      const timed = this.count > 1 && this.interval > 0
      this.playback.hidden = !timed
      this.pages.toggleAttribute('data-timed', timed)
      const bar = this.pages.children[this.index]?.querySelector('[part=progress]')
      if (timed && bar) {
        // The fill and page advance use the same clock, including every pause.
        const clock = this.clock = bar.animate(
          { transform: [this.vertical ? 'scaleY(0)' : 'scaleX(0)', 'scale(1)'] },
          { duration: this.interval, fill: 'both' },
        )
        clock.onfinish = () => {
          if (this.clock === clock && this.playing) this.go((this.index + 1) % this.count)
        }
      }
      this.runClock()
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
    private arrange() {
      this.controls.hidden = this.count < 2
      this.steps.hidden = this.controls.hidden || !this.vertical
      if (this.vertical) this.steps.append(this.prev, this.forward)
      else {
        this.pages.before(this.prev)
        this.pages.after(this.forward)
      }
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
        dot.innerHTML = '<i aria-hidden="true"><span part="progress"></span></i>'
        dot.setAttribute('aria-label', '第 ' + (i + 1) + ' 张')
        dot.onclick = () => this.go(i)
        this.pages.append(dot)
      })
      this.arrange()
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
      this.resetClock()
    }
    private measure() {
      const slide = this.track.firstElementChild as HTMLElement | null
      if (!slide) return
      this.direction = !this.vertical && getComputedStyle(this).direction === 'rtl' ? -1 : 1
      const extent = parseFloat(getComputedStyle(slide)[this.vertical ? 'height' : 'width'])
      this.first = ((this.vertical ? this.viewport.clientHeight : this.viewport.clientWidth) - extent) / 2
      this.step = extent + parseFloat(getComputedStyle(this.track)[this.vertical ? 'rowGap' : 'columnGap'])
      this.paint()
    }
    private paint() {
      const position = this.position.value
      this.track.style.translate = (this.vertical ? '0 ' : '') + this.direction * (this.first - position * this.step) + 'px'
      Array.from(this.track.children).forEach((node, i) => {
        const slide = node as HTMLElement
        const distance = Math.min(1, Math.abs(i - position))
        slide.style.scale = String(1 - (this.vertical ? .065 : .1) * distance)
        slide.style.opacity = String(1 - (this.vertical ? .28 : .5) * distance)
      })
    }
    private stop() {
      this.drag?.abort()
      this.drag = undefined
      clearTimeout(this.wheelIdle)
      this.wheelIdle = undefined
      this.wheelDelta = this.wheelTail = 0
      cancelAnimationFrame(this.frame)
    }
    private settle() {
      this.stop()
      this.runClock()
      if (this.reduced.matches || !this.step) {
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
    private wheel(e: WheelEvent) {
      if (e.defaultPrevented || e.ctrlKey || e.metaKey || this.drag || this.count < 2 || !this.step) return
      const shifted = !this.vertical && e.shiftKey && !e.deltaX
      const vertical = this.vertical || shifted
      const delta = (vertical ? e.deltaY : e.deltaX) * this.direction
      if (!delta || Math.abs(delta) < Math.abs(vertical ? e.deltaX : e.deltaY)) return
      const direction = Math.sign(delta)
      const notch = e.deltaMode !== 0 || (!this.wheelIdle && delta % 100 === 0)
      // Let the page scroll at a boundary, except for the tail of a gesture
      // that already advanced this carousel.
      if (!notch && this.wheelTail === direction) {
        e.preventDefault()
        this.waitForWheel()
        return
      }
      if (!this.wheelDelta && this.clamp(this.index + direction) === this.index) return
      e.preventDefault()
      if (notch) return this.go(this.index + direction)
      if (!this.wheelDelta) this.stop()
      this.wheelDelta += delta
      const threshold = Math.min(56, this.step * .26)
      this.position.value = this.index + Math.max(-threshold, Math.min(threshold, this.wheelDelta)) / this.step
      this.position.velocity = 0
      this.paint()
      if (Math.abs(this.wheelDelta) >= threshold) {
        this.go(this.index + direction)
        this.wheelTail = direction
      }
      this.waitForWheel()
    }
    private waitForWheel() {
      clearTimeout(this.wheelIdle)
      this.wheelIdle = window.setTimeout(() => {
        if (!this.wheelTail) this.settle()
        else {
          this.wheelTail = 0
          this.wheelIdle = undefined
          this.runClock()
        }
      }, 130)
      this.runClock()
    }
    private begin(e: PointerEvent) {
      if (!e.isPrimary || e.button !== 0 || this.count < 2 || this.drag || !this.step) return
      this.stop()
      this.ignoreClick = false
      const origin = this.position.value
      const { signal } = (this.drag = new AbortController())
      this.runClock()
      const axis = this.vertical ? 'clientY' : 'clientX'
      const cross = this.vertical ? 'clientX' : 'clientY'
      let moved = false
      let last = e
      let speed = 0
      const cancel = () => {
        this.position.velocity = 0
        this.settle()
      }
      const move = (event: PointerEvent) => {
        if (event.pointerId !== e.pointerId) return
        const delta = event[axis] - e[axis]
        if (!moved) {
          if (Math.abs(delta) < 6) return
          if (Math.abs(event[cross] - e[cross]) > Math.abs(delta)) return cancel()
          moved = this.ignoreClick = true
          this.viewport.setPointerCapture(event.pointerId)
        }
        if (event.timeStamp > last.timeStamp)
          speed = (last[axis] - event[axis]) * this.direction / (event.timeStamp - last.timeStamp)
        last = event
        const target = origin - delta * this.direction / this.step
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
        // through the viewport when we take over a swipe.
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
