import { contactAt, type Lens } from './renderer.js'
import { Axis, param } from './spring.js'
import type { Material } from './material.js'
import { switchMetrics, switchPress, type LiquidSwitchElement } from './controls.js'

const clamp = (x: number) => Math.min(1, Math.max(0, x))

// A quick tap must still lift the thumb while it travels, even between frames.
// Size and transparency follow the same spring so they settle together.
export class ToggleMotion {
  private position = new Axis()
  private reveal = new Axis()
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
      for (const axis of [this.reveal, this.momentum])
        axis.value = axis.velocity = 0
      this.point = undefined
      this.last = 0
      return
    }
    const speed = Math.sqrt(param(el, 'spring-stiffness', 256, 100, 900))
    const damping = param(el, 'spring-damping', 0.6, 0.3, 1)
    const bounce = el.knobBounce
    const dragging = input?.position !== undefined
    const travelling = Math.abs(this.position.value - target) > 0.08
    const moving = this.position.advance(target, dt,
      speed * (dragging ? 40 : 15) / 16, dragging ? 1 : 1 - bounce, 0.001)
    const lift = el.getAttribute('spring') !== 'none' && (!!input || travelling)
    const reveal = this.reveal.advance(Number(lift), dt, speed, damping, 0.001)
    if (input || !this.reveal.value) this.point = input?.point
    const stretch = param(el, 'spring-stretch', 0, 0, 0.25)
    const roll = this.momentum.advance(stretch * Math.tanh(this.position.velocity * 0.12), dt, 38, 0.8, 0.001)
    this.last = moving || reveal || roll ? time : 0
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
    const swell = Math.max(-0.12, Math.min(1.15, this.reveal.value))
    const scale = 1 + (param(el, 'press-scale', 1.55, 1, 1.8) - 1) * swell
    const drift = direction * this.momentum.value * press
    const width = metrics.width * scale * (1 + Math.abs(drift))
    const height = metrics.height * scale * (1 - Math.abs(drift) * 0.4)
    const opacity = disabled ? 0.55 : 1
    const frost = (material.restFrost ?? 1) * (1 - press)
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
      outerShadow: track.outerShadow * opacity * clarity,
      magnification: (material.magnification ?? 0.16) * clarity,
      // Confine the cool shading to the rim of the white pill.
      frostExponent: frost > 0 ? 6 : 0,
      polish: clarity,
      drift,
      interaction: contactAt(this.point, center, track.height / 2, width, height, press),
    }
    track.layer = 'track'
    for (let i = 0; i < 4; i++) track.tint[i] += (active[i] - track.tint[i]) * position
    if (disabled) track.tint[3] *= 0.55
    track.strength = track.blur = track.highlight = track.innerShadow = track.outerShadow = 0
    return thumb
  }
}
