import { Axis } from './spring.js'
import { clamp, type ReelSpec } from './date-reel.js'

const mod = (n: number, size: number) => ((n % size) + size) % size

export class ReelColumn {
  readonly node = document.createElement('div')
  private cells = Array.from({ length: 9 }, () => document.createElement('span'))
  private axis = new Axis()
  private goal = 0
  private frame = 0
  private last = 0
  private pending = false
  private wheelPosition?: number
  private idle?: number
  private prefix = ''
  private typedAt = 0
  private drag?: { id: number; y: number; origin: number; lastY: number; time: number; speed: number; moved: boolean }
  private reduced = matchMedia('(prefers-reduced-motion: reduce)')

  constructor(private spec: ReelSpec, private commit: (value: number) => void) {
    const node = this.node
    node.setAttribute('part', 'column')
    node.setAttribute('role', 'spinbutton')
    node.dataset.field = spec.field
    for (const cell of this.cells) {
      cell.setAttribute('aria-hidden', 'true')
      node.append(cell)
    }
    node.addEventListener('keydown', e => this.key(e))
    node.addEventListener('blur', () => { this.prefix = '' })
    node.addEventListener('wheel', e => this.wheel(e), { passive: false })
    node.addEventListener('pointerdown', e => this.down(e))
    node.addEventListener('pointermove', e => this.move(e))
    node.addEventListener('pointerup', e => this.up(e))
    for (const type of ['pointercancel', 'lostpointercapture'] as const)
      node.addEventListener(type, e => { if (this.drag?.id === e.pointerId) this.cancel() })
    this.axis.value = this.goal = this.index
  }

  private get count() { return (this.spec.max - this.spec.min) / this.spec.step + 1 }
  private get index() { return (this.spec.current - this.spec.min) / this.spec.step }
  private get row() { return this.node.clientHeight / 5 || 40 }
  private get locked() { return this.node.tabIndex < 0 || this.node.getAttribute('aria-readonly') === 'true' }
  private limit(pos: number) { return this.spec.loop ? pos : clamp(pos, 0, this.count - 1) }
  private number(pos: number) { return this.spec.min + mod(Math.round(pos), this.count) * this.spec.step }
  private nearest(index: number) {
    return this.spec.loop ? index + Math.round((this.axis.value - index) / this.count) * this.count : index
  }

  sync(spec: ReelSpec, disabled: boolean, readOnly: boolean, animate: boolean, preserveTurns: boolean) {
    const old = this.spec
    const changed = old.min !== spec.min || old.max !== spec.max || old.step !== spec.step ||
      old.loop !== spec.loop || old.current !== spec.current
    this.spec = spec
    this.node.tabIndex = disabled ? -1 : 0
    this.node.setAttribute('aria-label', spec.name)
    this.node.setAttribute('aria-disabled', String(disabled))
    this.node.setAttribute('aria-readonly', String(readOnly))
    this.node.setAttribute('aria-valuemin', String(spec.min))
    this.node.setAttribute('aria-valuemax', String(spec.max))
    this.node.setAttribute('aria-valuenow', String(spec.current))
    this.node.setAttribute('aria-valuetext', spec.label(spec.current))
    // A preset owns the entire value. A user edit leaves other independent columns spinning.
    if (!preserveTurns) this.prefix = ''
    if (!animate || this.locked) this.cancel()
    else if (changed || !preserveTurns) {
      const from = (old.min + this.axis.value * old.step - spec.min) / spec.step
      this.stop()
      this.axis.value = this.limit(from)
      const target = this.nearest(this.index)
      this.axis.value = clamp(this.axis.value, target - 6, target + 6)
      this.go(target, false)
    }
    this.draw()
  }

  private draw() {
    const centre = Math.round(this.axis.value)
    const size = this.count
    for (let i = 0; i < this.cells.length; i++) {
      const cell = this.cells[i]
      const n = centre + i - 4
      const offset = n - this.axis.value
      const angle = offset * .40
      const cosine = Math.cos(angle)
      const hidden = cosine <= 0 || (!this.spec.loop && n !== this.limit(n)) ||
        (this.spec.loop && size < 7 && Math.abs(offset) > size / 2)
      cell.hidden = hidden
      cell.toggleAttribute('data-center', !hidden && n === centre)
      if (hidden) {
        if (cell.textContent) cell.textContent = ''
        continue
      }
      const label = this.spec.label(this.number(n))
      if (cell.textContent !== label) cell.textContent = label
      // Orthographic projection around a horizontal cylinder. Keep the
      // centre row at full scale, with a one-to-one tangent under the finger.
      const y = Math.sin(angle) * 250
      cell.style.transform = `translateY(${y}%) rotateX(${-angle}rad) scale(${.78 + .22 * cosine})`
      cell.style.opacity = String(Math.pow(cosine, 1.7) * (.64 + .36 * Math.max(0, 1 - Math.abs(offset))))
    }
  }

  private stop() {
    clearTimeout(this.idle)
    this.wheelPosition = undefined
    const id = this.drag?.id
    this.drag = undefined
    if (id !== undefined && this.node.hasPointerCapture(id)) this.node.releasePointerCapture(id)
    cancelAnimationFrame(this.frame)
    this.frame = this.last = this.axis.velocity = 0
    this.pending = false
    this.node.removeAttribute('data-moving')
  }

  cancel() {
    this.stop()
    this.prefix = ''
    this.axis.value = this.goal = this.index
    this.draw()
  }

  // A form can be submitted between release and the last animation frame.
  settle() {
    if (this.drag || (this.wheelPosition !== undefined && !this.pending)) {
      this.goal = this.limit(Math.round(this.axis.value))
      this.pending = true
    }
    this.finish()
  }

  private finish() {
    const n = this.number(this.goal)
    const commit = this.pending && n !== this.spec.current
    this.stop()
    this.axis.value = this.goal = (n - this.spec.min) / this.spec.step
    this.draw()
    if (commit) this.commit(n)
  }

  private tick = (time: number) => {
    const dt = this.last ? clamp((time - this.last) / 1000, .001, .064) : 1 / 60
    this.last = time
    const remaining = Math.abs(this.goal - this.axis.value)
    // Long flicks coast to a stop. Short steps use a quicker spring.
    if (this.reduced.matches || !this.axis.advance(this.goal, dt, remaining > 1.2 ? 11 : 22, .94, .002)) {
      this.finish()
      return
    }
    this.draw()
    this.frame = requestAnimationFrame(this.tick)
  }

  private go(target: number, pending: boolean, speed = 0) {
    this.goal = this.limit(Math.round(target))
    this.pending = pending
    this.axis.velocity = speed
    if (this.reduced.matches || Math.abs(this.goal - this.axis.value) < .001) {
      this.finish()
      return
    }
    this.node.setAttribute('data-moving', '')
    if (!this.frame) this.frame = requestAnimationFrame(this.tick)
  }

  private down(e: PointerEvent) {
    if (this.locked || !e.isPrimary || e.button || this.drag) return
    this.stop()
    this.prefix = ''
    this.node.focus({ preventScroll: true })
    this.node.setPointerCapture(e.pointerId)
    this.drag = { id: e.pointerId, y: e.clientY, origin: this.axis.value, lastY: e.clientY,
      time: e.timeStamp, speed: 0, moved: false }
  }

  private move(e: PointerEvent) {
    const drag = this.drag
    if (!drag || drag.id !== e.pointerId) return
    const dy = drag.y - e.clientY
    if (!drag.moved && Math.abs(dy) < 4) return
    drag.moved = true
    const dt = e.timeStamp - drag.time
    const speed = (drag.lastY - e.clientY) * 1000 / (Math.max(dt, 8) * this.row)
    drag.speed = clamp(dt > 90 ? speed : drag.speed * .3 + speed * .7, -32, 32)
    drag.time = e.timeStamp
    drag.lastY = e.clientY
    const raw = drag.origin + dy / this.row
    const edge = this.limit(raw)
    const beyond = raw - edge
    this.axis.value = edge + beyond / (2 + Math.abs(beyond) * .6)
    this.node.setAttribute('data-moving', '')
    this.draw()
  }

  private up(e: PointerEvent) {
    const drag = this.drag
    if (!drag || drag.id !== e.pointerId) return
    this.drag = undefined
    if (!drag.moved) {
      const rect = this.node.getBoundingClientRect()
      const dy = (e.clientY - rect.top) / rect.height * 2 - 1
      this.go(this.axis.value + Math.asin(clamp(dy, -.94, .94)) / .4, true)
      return
    }
    const speed = e.timeStamp - drag.time > 90 || this.reduced.matches ||
      this.axis.value !== this.limit(this.axis.value) ? 0 : drag.speed
    const target = this.limit(Math.round(this.axis.value + speed * .21))
    this.go(target, true, clamp(speed, -Math.abs(target - this.axis.value) * 10,
      Math.abs(target - this.axis.value) * 10))
  }

  private wheel(e: WheelEvent) {
    if (this.locked || this.drag || e.ctrlKey || e.metaKey || !e.deltaY || Math.abs(e.deltaX) > Math.abs(e.deltaY)) return
    e.preventDefault()
    const unit = e.deltaMode === 1 ? 1 / 3 : e.deltaMode === 2 ? 5 : 1 / 100
    const delta = clamp(e.deltaY * unit, -5, 5)
    const from = this.wheelPosition ?? this.axis.value
    this.stop()
    this.wheelPosition = this.limit(from + delta)
    // Animate discrete notches. Fractional trackpad motion follows the gesture directly.
    if (Number.isInteger(delta) && Number.isInteger(from) && !this.reduced.matches) {
      this.go(this.wheelPosition, true)
      return
    }
    this.axis.value = this.wheelPosition
    this.draw()
    this.node.setAttribute('data-moving', '')
    this.idle = window.setTimeout(() => this.go(this.axis.value, true), 90)
  }

  private key(e: KeyboardEvent) {
    if (this.locked || e.altKey || e.ctrlKey || e.metaKey) return
    if (e.key === 'Escape' && (this.drag || this.pending || this.wheelPosition !== undefined)) {
      e.preventDefault()
      this.cancel()
      return
    }
    if (this.drag) return
    const steps: Record<string, number> = { ArrowUp: 1, ArrowDown: -1, PageUp: 5, PageDown: -5 }
    let next: number
    if (e.key === 'Home') next = 0
    else if (e.key === 'End') next = this.count - 1
    else if (Object.hasOwn(steps, e.key)) next = this.index + steps[e.key]
    else if (/^[0-9]$/.test(e.key) && this.spec.field !== 'option') {
      e.preventDefault()
      const width = this.spec.field === 'year' ? 4 : 2
      if (e.timeStamp - this.typedAt > 900 || this.prefix.length >= width) this.prefix = ''
      this.prefix += e.key
      this.typedAt = e.timeStamp
      let n = Number(this.prefix)
      if (this.spec.twelveHour) {
        if (n < 1 || n > 12) return
        n = n % 12 + Math.floor(this.spec.current / 12) * 12
      }
      const index = (n - this.spec.min) / this.spec.step
      if (!Number.isInteger(index) || index < 0 || index >= this.count) return
      next = index
    } else return
    e.preventDefault()
    if (e.key.length > 1) this.prefix = ''
    const n = this.number(this.limit(next))
    this.stop()
    if (n === this.spec.current) this.go(this.nearest(this.index), false)
    else this.commit(n)
  }
}
