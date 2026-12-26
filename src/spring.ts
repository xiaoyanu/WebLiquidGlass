// Exact solution of a unit-mass damped spring for one frame, in seconds.
export class Axis {
  value = 0
  velocity = 0

  advance(target: number, dt: number, omega: number, damping: number, epsilon: number) {
    const offset = this.value - target
    const decay = omega * damping
    const frequency = omega * Math.sqrt(1 - damping * damping)
    const envelope = Math.exp(-decay * dt)
    const c = Math.cos(frequency * dt)
    const s = frequency ? Math.sin(frequency * dt) / frequency : dt
    const next = envelope * (offset * c + (this.velocity + decay * offset) * s)
    this.velocity =
      envelope * (this.velocity * c - (decay * this.velocity + omega * omega * offset) * s)
    if (Math.abs(next) < epsilon && Math.abs(this.velocity) < omega * epsilon) {
      this.value = target
      this.velocity = 0
      return false
    }
    this.value = target + next
    return true
  }
}

const clamp = (n: number, min: number, max: number) => Math.max(min, Math.min(max, n))

export function param(el: Element, name: string, initial: number, min: number, max: number) {
  const text = el.getAttribute(name)?.trim()
  return text && Number.isFinite(+text) ? clamp(+text, min, max) : initial
}

const buttonSelector = ':is(liquid-button,liquid-checkbox,liquid-action-button)'
const pressSelector = ':is(liquid-button,liquid-action-button):not([spring]),' + buttonSelector + '[spring="press"]'
function motionMode(el: Element) {
  return el.getAttribute('spring') ?? (el.matches('liquid-button,liquid-action-button') ? 'press' : '')
}
export const lensSelector =
  'liquid-glass,liquid-button,liquid-checkbox,liquid-switch,liquid-slider,liquid-lens,liquid-segmented,liquid-tab-bar,' +
  'liquid-slide-confirm,liquid-action-button,liquid-toast,liquid-toaster'

// Local contact in half-size units plus optical pressure, sampled by the stage.
export const contacts = new WeakMap<Element, [number, number, number]>()

class Motion {
  x = new Axis()
  y = new Axis()
  press = new Axis()
  hoverX = new Axis()
  hoverY = new Axis()
  owner: number | string | null = null
  targetX = 0
  targetY = 0
  startX = 0
  startY = 0
  time = 0
  readonly mode: string
  private bounds: DOMRect
  private area: DOMRect
  private effect: KeyframeEffect
  private animation: Animation
  private pendingMove = false
  readonly button: boolean
  private label?: Animation
  private labelEffect?: KeyframeEffect
  private contactX = 0
  private contactY = 0
  dragged = false

  constructor(readonly el: HTMLElement) {
    this.mode = motionMode(el)
    this.button = el.matches(buttonSelector)
    this.bounds = el.getBoundingClientRect()
    this.area = el.parentElement!.getBoundingClientRect()
    // Sample an additive transform manually. The stage is the sole animation
    // clock, and author transforms and positioning survive interruption.
    this.effect = new KeyframeEffect(el, [], { duration: 1, fill: 'both', composite: 'add' })
    this.animation = new Animation(this.effect)
    this.animation.currentTime = 1
    if (this.button) {
      const content = el.shadowRoot?.querySelector('[part=content]')
      if (content) {
        this.labelEffect = new KeyframeEffect(content, [], {
          duration: 1,
          fill: 'both',
          composite: 'add',
        })
        this.label = new Animation(this.labelEffect)
        this.label.currentTime = 1
      }
    }
  }

  point(x: number, y: number) {
    const b = this.bounds
    this.contactX = x - b.left - b.width / 2
    this.contactY = y - b.top - b.height / 2
    const dx = x - this.startX,
      dy = y - this.startY
    const distance = Math.hypot(dx, dy)
    if (distance > 9) this.dragged = true
    // Saturate the combined distance so diagonal pulls have the same limit.
    const reach = clamp(Math.min(b.width, b.height) * 0.42, 10, 30)
    const factor = distance ? (reach * Math.tanh((0.32 * distance) / reach)) / distance : 0
    this.targetX = dx * factor
    this.targetY = dy * factor
    this.pendingMove = true
  }

  hover(x: number, y: number) {
    this.contactX = x - this.bounds.left - this.bounds.width / 2
    this.contactY = y - this.bounds.top - this.bounds.height / 2
  }

  move(x: number, y: number) {
    const b = this.bounds
    const a = this.area
    this.targetX = clamp(x, Math.min(0, a.left - b.left), Math.max(0, a.right - b.right))
    this.targetY = clamp(y, Math.min(0, a.top - b.top), Math.max(0, a.bottom - b.bottom))
    this.pendingMove = true
  }

  release() {
    this.owner = null
    // Keep the last unpainted part of a flick as a bounded impulse.
    if (this.pendingMove) {
      this.x.velocity += clamp((this.targetX - this.x.value) * 8, -1600, 1600)
      this.y.velocity += clamp((this.targetY - this.y.value) * 8, -1600, 1600)
    }
    this.targetX = this.targetY = 0
    // A tap can start and finish between two paints.
    if (this.press.value < 0.2)
      this.press.velocity = Math.max(this.press.velocity, this.button ? 36 : 18)
  }

  dispose() {
    contacts.delete(this.el)
    this.label?.cancel()
    this.animation.cancel()
    if (typeof this.owner === 'number' && this.el.hasPointerCapture(this.owner)) {
      this.el.releasePointerCapture(this.owner)
    }
  }

  advance(time: number, reduced: boolean, hovered: boolean) {
    this.pendingMove = false
    const dt = this.time ? clamp((time - this.time) / 1000, 0, 0.064) : 1 / 60
    const held = this.owner !== null
    const omega = Math.sqrt(param(this.el, 'spring-stiffness', 320, 100, 900))
    const damping = param(this.el, 'spring-damping', 0.56, 0.3, 1)
    const pressScale = this.button
      ? param(
          this.el,
          'press-scale',
          1 + Math.min(0.08, 6 / Math.max(1, this.bounds.height)),
          0.85,
          1.2,
        )
      : param(this.el, 'press-scale', 0.95, 0.85, 1)
    const stretch = param(this.el, 'spring-stretch', 0.06, 0, 0.15)
    // Follow the pointer closely. Use the selected spring for the free return.
    const speed = held ? 2.5 * omega : omega
    const ratio = held ? 0.88 : damping
    let moving = false
    if (reduced) {
      this.x.value = this.button ? 0 : this.targetX
      this.y.value = this.button ? 0 : this.targetY
      this.press.value = this.hoverX.value = this.hoverY.value = 0
      this.x.velocity = this.y.velocity = this.press.velocity = 0
      this.hoverX.velocity = this.hoverY.velocity = 0
    } else {
      const dx = this.x.advance(this.targetX, dt, speed, ratio, 0.05)
      const dy = this.y.advance(this.targetY, dt, speed, ratio, 0.05)
      const dp = this.press.advance(held ? 1 : 0, dt, omega * 1.65, held ? 0.74 : damping, 0.001)
      const hx = this.button && this.hoverX.advance(hovered ? 1 : 0, dt, 17, 0.42, 0.001)
      const hy = this.button && this.hoverY.advance(hovered ? 1 : 0, dt, 12, 0.34, 0.001)
      moving = dx || dy || dp || hx || hy
    }
    this.time = moving ? time : 0
    if (!moving && !held && !hovered) return false
    const scale = 1 - this.press.value * (1 - pressScale)
    const hoverScale = this.button ? param(this.el, 'hover-scale', 1.04, 1, 1.12) : 1
    const hoverX = Math.min(
      1 + 6 / Math.max(1, this.bounds.width),
      1 + (hoverScale - 1) * this.hoverX.value,
    )
    const hoverY = Math.min(
      1 + 6 / Math.max(1, this.bounds.height),
      1 + (hoverScale - 1) * this.hoverY.value,
    )
    // Elongate along the faster axis and compress across it, preserving area.
    let strain = stretch * Math.tanh((Math.abs(this.x.velocity) - Math.abs(this.y.velocity)) / 1100)
    if (this.button) {
      const pull = Math.abs(this.x.value) - Math.abs(this.y.value)
      strain =
        stretch *
        Math.tanh(pull / 14 + (Math.abs(this.x.velocity) - Math.abs(this.y.velocity)) / 460)
    }
    const sx = scale * hoverX * (1 + strain)
    const sy = scale * hoverY / (1 + strain)
    if (this.button) {
      const x = clamp(
        (2 * (this.contactX - this.x.value)) / Math.max(1, this.bounds.width * sx),
        -1,
        1,
      )
      const y = clamp(
        (2 * (this.contactY - this.y.value)) / Math.max(1, this.bounds.height * sy),
        -1,
        1,
      )
      const glow = Math.max(clamp(this.press.value, 0, 1), hovered ? 0.2 : 0)
      if (glow) contacts.set(this.el, [x, y, glow])
      else contacts.delete(this.el)
      const labelScale = 1 + (scale - 1) * 0.4 + (Math.max(hoverX, hoverY) - 1) * 0.35
      this.labelEffect?.setKeyframes([
        { transform: 'scale(' + labelScale / sx + ',' + labelScale / sy + ')', offset: 1 },
      ])
    }
    const transform = `translate(${this.x.value}px,${this.y.value}px) scale(${sx},${sy})`
    this.effect.setKeyframes([{ transform, offset: 1 }])
    return moving
  }
}

export function createSprings(stage: HTMLElement, signal: AbortSignal, schedule: () => void) {
  const active = new Map<HTMLElement, Motion>()
  const reduced = matchMedia('(prefers-reduced-motion: reduce)')
  const options = { signal }
  const cancelled = new WeakSet<Element>()
  let hovered: HTMLElement | undefined
  function clearHover() {
    if (!hovered) return
    hovered = undefined
    if (!signal.aborted) schedule()
  }
  function pointHover(button: HTMLElement | null, x: number, y: number) {
    if (
      !button ||
      button.closest('liquid-glass-stage') !== stage ||
      button.matches('[disabled],:disabled,[loading]')
    )
      button = null
    if (hovered !== button) clearHover()
    if (!button) return
    let motion = active.get(button)
    if (!motion) {
      motion = new Motion(button)
      active.set(button, motion)
    }
    motion.hover(x, y)
    hovered = button
    schedule()
  }
  function hover(e: PointerEvent) {
    if (e.pointerType !== 'mouse' || e.buttons || reduced.matches) return
    const button = e.target instanceof Element ? e.target.closest<HTMLElement>(pressSelector) : null
    pointHover(button, e.clientX, e.clientY)
  }
  stage.addEventListener('pointerover', hover, options)
  stage.addEventListener(
    'pointerout',
    (e) => {
      if (e.pointerType === 'mouse' && hovered &&
          !(e.relatedTarget instanceof Node && hovered.contains(e.relatedTarget)))
        clearHover()
    },
    options,
  )
  stage.addEventListener(
    'click',
    (e) => {
      if (!e.detail || !(e.target instanceof Element)) return
      const button = e.target.closest(buttonSelector)
      if (button && cancelled.delete(button)) {
        e.preventDefault()
        e.stopImmediatePropagation()
      }
    },
    { signal, capture: true },
  )
  function begin(event: PointerEvent | KeyboardEvent, owner: number | string) {
    if (event.defaultPrevented || !(event.target instanceof Element)) return
    const el = event.target.closest<HTMLElement>(lensSelector)
    // Controls with a movable lens keep their track and hit target fixed.
    if (el && el.localName !== 'liquid-glass' && !el.matches(buttonSelector)) return
    if (
      !el ||
      el.closest('liquid-glass-stage') !== stage ||
      el.matches('[disabled],:disabled,[loading]')
    )
      return
    const mode = motionMode(el)
    if (mode !== 'press' && !(mode === 'drag' && el.localName === 'liquid-glass')) return
    const control = event.target.closest(
      'a,button,input,textarea,select,label,[contenteditable],[role=button],[tabindex]',
    )
    if (control && control !== el && el.contains(control)) return
    let m = active.get(el)
    if (m && m.owner !== null) return
    if (!m) {
      m = new Motion(el)
      active.set(el, m)
    }
    m.owner = owner
    m.dragged = false
    schedule()
    return m
  }
  stage.addEventListener(
    'pointerdown',
    (e) => {
      if (e.button !== 0) return
      if (e.target instanceof Element) {
        const button = e.target.closest(buttonSelector)
        if (button) cancelled.delete(button)
      }
      const m = begin(e, e.pointerId)
      if (m?.button) {
        m.startX = e.clientX
        m.startY = e.clientY
        m.point(e.clientX, e.clientY)
        m.el.setPointerCapture(e.pointerId)
        return
      }
      if (!m || m.mode !== 'drag') return
      m.startX = e.clientX - m.x.value
      m.startY = e.clientY - m.y.value
      m.move(m.x.value, m.y.value)
      m.el.setPointerCapture(e.pointerId)
    },
    options,
  )
  stage.addEventListener(
    'pointermove',
    (e) => {
      hover(e)
      for (const m of active.values()) {
        if (m.owner !== e.pointerId) continue
        if (m.button) m.point(e.clientX, e.clientY)
        else if (m.mode === 'drag') m.move(e.clientX - m.startX, e.clientY - m.startY)
        else continue
        schedule()
      }
    },
    options,
  )
  function release(owner: number | string, event?: PointerEvent) {
    for (const m of active.values()) {
      if (m.owner !== owner) continue
      if (m.button && event) {
        if (event.type === 'pointerup') m.point(event.clientX, event.clientY)
        if (event.type !== 'pointerup' || m.dragged) cancelled.add(m.el)
      }
      m.release()
      schedule()
    }
  }
  const end = (e: PointerEvent) => {
    release(e.pointerId, e)
    // Pointer capture suppresses enter/leave while a button is held. Restore
    // the one real mouse hover at release, using the button's settled hit area.
    if (e.type === 'pointerup' && e.pointerType === 'mouse' && !reduced.matches) {
      const target = document.elementFromPoint(e.clientX, e.clientY)
      pointHover(target instanceof Element ? target.closest<HTMLElement>(pressSelector) : null,
        e.clientX, e.clientY)
    }
  }
  window.addEventListener(
    'keydown',
    (e) => {
      if (e.key !== 'Escape') return
      for (const m of active.values()) {
        if (!m.button || typeof m.owner !== 'number') continue
        cancelled.add(m.el)
        m.release()
        schedule()
      }
    },
    options,
  )
  window.addEventListener('pointerup', end, { signal, capture: true })
  window.addEventListener('pointercancel', end, { signal, capture: true })
  stage.addEventListener('lostpointercapture', end, options)
  stage.addEventListener(
    'keydown',
    (e) => {
      if (e.repeat) {
        if (
          e.target instanceof HTMLElement &&
          e.target.localName === 'liquid-glass' &&
          active.get(e.target)?.owner === e.key
        )
          e.preventDefault()
        return
      }
      const arrow = e.key.startsWith('Arrow')
      if (
        arrow &&
        (!(e.target instanceof Element) || !e.target.matches('liquid-glass[spring="drag"]'))
      )
        return
      if (!arrow && e.key !== ' ' && e.key !== 'Enter') return
      const m = begin(e, e.key)
      if (!m) return
      if (m.button) {
        const box = m.el.getBoundingClientRect()
        m.startX = box.left + box.width / 2
        m.startY = box.top + box.height / 2
        m.point(m.startX, m.startY)
      }
      if (m.el.localName === 'liquid-glass') e.preventDefault()
      if (arrow)
        m.move(
          e.key === 'ArrowLeft' ? -48 : e.key === 'ArrowRight' ? 48 : 0,
          e.key === 'ArrowUp' ? -48 : e.key === 'ArrowDown' ? 48 : 0,
        )
    },
    options,
  )
  window.addEventListener('keyup', (e) => release(e.key), { signal, capture: true })
  stage.addEventListener(
    'focusout',
    (e) => {
      if (e.target instanceof HTMLElement) {
        const m = active.get(e.target)
        if (typeof m?.owner === 'string') release(m.owner)
      }
    },
    options,
  )
  function clear() {
    clearHover()
    if (!active.size) return
    for (const m of active.values()) {
      if (m.button && typeof m.owner === 'number') cancelled.add(m.el)
      m.dispose()
    }
    active.clear()
    if (!signal.aborted) schedule()
  }
  signal.addEventListener('abort', clear, { once: true })
  window.addEventListener('blur', clear, options)
  window.addEventListener('resize', clear, options)
  document.addEventListener(
    'visibilitychange',
    () => {
      if (document.hidden) clear()
    },
    options,
  )
  reduced.addEventListener('change', schedule, options)
  return (time: number) => {
    if (
      hovered &&
      (reduced.matches ||
        hovered.closest('liquid-glass-stage') !== stage ||
        !hovered.matches(pressSelector) || hovered.matches('[disabled],:disabled,[loading]'))
    )
      clearHover()
    for (const [el, m] of active) {
      if (
        el.closest('liquid-glass-stage') === stage &&
        motionMode(el) === m.mode &&
        !el.matches('[disabled],:disabled') &&
        (!el.hasAttribute('loading') || (m.button && m.owner === null))
      ) {
        if (m.advance(time, reduced.matches, el === hovered)) {
          schedule()
          continue
        }
        // A stationary hover or press keeps its sampled transform without ticking.
        if (m.owner !== null || el === hovered) continue
      }
      active.delete(el)
      m.dispose()
    }
  }
}
