import { contactAt, type Lens } from './renderer.js'
import { Axis, param } from './spring.js'
import type { Material } from './material.js'
import { switchMetrics, switchPress, type LiquidSwitchElement } from './controls.js'

const clamp = (x: number) => Math.min(1, Math.max(0, x))

// Keep position, optical reveal and deformation independent. A quick tap must
// still lift the thumb while it travels, even between two animation frames.
export class ToggleMotion {
  private position = new Axis()
  private reveal = new Axis()
  private horizontal = new Axis()
  private vertical = new Axis()
  private momentum = new Axis()
  private point?: [number, number]
  private last = 0
  constructor(el: Element) {
    this.position.value = Number(el.hasAttribute('checked'))
  }

  advance(el: LiquidSwitchElement, time: number, reduced: boolean, schedule: () => void) {
    const input = switchPress.get(el)
    const target = input?.position ?? Number(el.hasAttribute('checked'))
    const dt = this.last ? Math.min(0.05, (time - this.last) / 1000) : 1 / 60
    if (reduced || el.matches(':disabled')) {
      this.position.value = target
      this.position.velocity = 0
      for (const axis of [this.reveal, this.horizontal, this.vertical, this.momentum])
        axis.value = axis.velocity = 0
      this.point = undefined
      this.last = 0
      return
    }
    const speed = Math.sqrt(param(el, 'spring-stiffness', 250, 100, 900))
    const damping = param(el, 'spring-damping', 0.7, 0.3, 1)
    const bounce = el.knobBounce
    const moving = this.position.advance(target, dt,
      input ? speed * 2.55 : bounce ? speed : speed * 2, input ? 1 : 1 - bounce, 0.001)
    const lifted =
      el.getAttribute('spring') === 'press' &&
      (input || Math.abs(this.position.value - target) > 0.025)
    const lift = Number(!!lifted)
    const reveal = this.reveal.advance(lift, dt, speed * 2, 1, 0.001)
    if (input || !this.reveal.value) this.point = input?.point
    const roll = this.momentum.advance(Math.tanh(this.position.velocity * 0.12), dt, 38, 0.8, 0.001)
    const x = this.horizontal.advance(lift, dt, speed, Math.max(0.3, damping - 0.1), 0.001)
    const y = this.vertical.advance(lift, dt, speed, damping, 0.001)
    this.last = moving || reveal || roll || x || y ? time : 0
    if (this.last) schedule()
  }

  // Track and thumb share the stage but have different optical surfaces.
  draw(el: Element, track: Lens, active: Lens['tint'], material: Material): Lens {
    const position = clamp(this.position.value)
    const press = clamp(this.reveal.value)
    const disabled = el.matches(':disabled')
    const metrics = switchMetrics(track.width, track.height)
    const direction = getComputedStyle(el).direction === 'rtl' ? -1 : 1
    // Only the knob can overshoot. Keep the colour in gamut and the extra
    // travel small, even on long custom tracks and a high-velocity release.
    const extra = Math.max(-3, Math.min(3, (this.position.value - position) * metrics.travel))
    const center = track.width / 2 + direction * ((position - 0.5) * metrics.travel + extra)
    const scale = param(el, 'press-scale', 1.5, 1, 1.8) - 1
    const drift = direction * this.momentum.value * param(el, 'spring-stretch', 0.14, 0, 0.25) * press
    const width = metrics.width * (1 + scale * this.horizontal.value) * (1 + Math.abs(drift))
    const height = metrics.height * (1 + scale * this.vertical.value) * (1 - Math.abs(drift) * 0.4)
    const opacity = disabled ? 0.55 : 1
    const frost = (material.restFrost ?? 0.32) * (1 - press)
    const clarity = 1 - frost
    const thumb: Lens = {
      ...track,
      layer: 'thumb',
      merge: 0,
      width,
      height,
      radius: height / 2,
      x: track.x + center - width / 2,
      y: track.y + (track.height - height) / 2,
      tint: [1, 1, 1, frost * opacity],
      strength: track.strength * clarity,
      thickness: Math.min(height * 0.42, track.thickness),
      blur: 0,
      dispersion: track.dispersion * clarity,
      highlight: track.highlight * clarity * opacity,
      softening: track.blur * (1 - press) + 1.8 * frost,
      innerShadow: track.innerShadow * clarity * opacity,
      outerShadow: track.outerShadow * opacity * (0.25 + 0.75 * clarity),
      magnification: (material.magnification ?? 0.16) * clarity,
      frost,
      polish: clarity,
      drift,
      interaction: contactAt(this.point, center, track.height / 2, width, height, press),
    }
    track.layer = 'track'
    if (!material.tint) track.tint = [0.47, 0.47, 0.5, material.tintOpacity ?? 0.36]
    for (let i = 0; i < 4; i++) track.tint[i] += (active[i] - track.tint[i]) * position
    if (disabled) track.tint[3] *= 0.55
    track.strength = track.blur = track.highlight = track.innerShadow = track.outerShadow = 0
    return thumb
  }
}
