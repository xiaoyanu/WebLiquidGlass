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

function param(el: Element, name: string, initial: number, min: number, max: number) {
  const text = el.getAttribute(name)?.trim()
  return text && Number.isFinite(+text) ? clamp(+text, min, max) : initial
}

class Motion {
  x = new Axis()
  y = new Axis()
  press = new Axis()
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

  constructor(readonly el: HTMLElement) {
    this.mode = el.getAttribute('spring')!
    this.bounds = el.getBoundingClientRect()
    this.area = el.parentElement!.getBoundingClientRect()
    // Sample an additive transform manually. The stage is the sole animation
    // clock, and author transforms and positioning survive interruption.
    this.effect = new KeyframeEffect(el, [], { duration: 1, fill: 'both', composite: 'add' })
    this.animation = new Animation(this.effect)
    this.animation.currentTime = 1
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
    if (this.press.value < 0.2) this.press.velocity = Math.max(this.press.velocity, 18)
  }

  dispose() {
    this.animation.cancel()
    if (typeof this.owner === 'number' && this.el.hasPointerCapture(this.owner)) {
      this.el.releasePointerCapture(this.owner)
    }
  }

  advance(time: number, reduced: boolean) {
    this.pendingMove = false
    const dt = this.time ? clamp((time - this.time) / 1000, 0, 0.064) : 1 / 60
    const held = this.owner !== null
    const omega = Math.sqrt(param(this.el, 'spring-stiffness', 320, 100, 900))
    const damping = param(this.el, 'spring-damping', 0.56, 0.3, 1)
    const pressScale = param(this.el, 'press-scale', 0.95, 0.85, 1)
    const stretch = param(this.el, 'spring-stretch', 0.06, 0, 0.15)
    // Follow the pointer closely. Use the selected spring for the free return.
    const speed = held ? 2.5 * omega : omega
    const ratio = held ? 0.88 : damping
    let moving = false
    if (reduced) {
      this.x.value = this.targetX
      this.y.value = this.targetY
      this.press.value = this.x.velocity = this.y.velocity = this.press.velocity = 0
    } else {
      const dx = this.x.advance(this.targetX, dt, speed, ratio, 0.05)
      const dy = this.y.advance(this.targetY, dt, speed, ratio, 0.05)
      const dp = this.press.advance(held ? 1 : 0, dt, omega * 1.65, held ? 0.74 : damping, 0.001)
      moving = dx || dy || dp
    }
    this.time = moving ? time : 0
    if (!moving && !held) return false
    const scale = 1 - this.press.value * (1 - pressScale)
    // Elongate along the faster axis and compress across it, preserving area.
    const strain =
      stretch * Math.tanh((Math.abs(this.x.velocity) - Math.abs(this.y.velocity)) / 1100)
    const sx = scale * (1 + strain)
    const sy = scale / (1 + strain)
    const transform = `translate(${this.x.value}px,${this.y.value}px) scale(${sx},${sy})`
    this.effect.setKeyframes([{ transform, offset: 1 }])
    return moving
  }
}

export function createSprings(stage: HTMLElement, signal: AbortSignal, schedule: () => void) {
  const active = new Map<HTMLElement, Motion>()
  const reduced = matchMedia('(prefers-reduced-motion: reduce)')
  const options = { signal }
  function begin(event: PointerEvent | KeyboardEvent, owner: number | string) {
    if (event.defaultPrevented || !(event.target instanceof Element)) return
    const el = event.target.closest<HTMLElement>('liquid-glass,liquid-button,liquid-switch')
    // The switch has its own movable lens. Keep the track and hit target fixed.
    if (el?.localName === 'liquid-switch') return
    if (!el || el.closest('liquid-glass-stage') !== stage || el.matches('[disabled],[loading]'))
      return
    const mode = el.getAttribute('spring')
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
    schedule()
    return m
  }
  stage.addEventListener(
    'pointerdown',
    (e) => {
      if (e.button !== 0) return
      const m = begin(e, e.pointerId)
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
      for (const m of active.values()) {
        if (m.owner !== e.pointerId || m.mode !== 'drag') continue
        m.move(e.clientX - m.startX, e.clientY - m.startY)
        schedule()
      }
    },
    options,
  )
  function release(owner: number | string) {
    for (const m of active.values()) {
      if (m.owner !== owner) continue
      m.release()
      schedule()
    }
  }
  const end = (e: PointerEvent) => release(e.pointerId)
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
    if (!active.size) return
    for (const m of active.values()) m.dispose()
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
    for (const [el, m] of active) {
      if (
        el.closest('liquid-glass-stage') === stage &&
        el.getAttribute('spring') === m.mode &&
        !el.matches('[disabled],[loading]')
      ) {
        if (m.advance(time, reduced.matches)) {
          schedule()
          continue
        }
        if (m.owner !== null) continue
      }
      active.delete(el)
      m.dispose()
    }
  }
}
