import type { Lens } from './renderer.js'
import { Axis } from './spring.js'
import { switchDrag, switchHeld, switchMetrics } from './controls.js'

const clamp = (x: number) => Math.min(1, Math.max(0, x))

// Keep position, optical reveal and deformation independent. A quick tap must
// still lift the thumb while it travels, even between two animation frames.
export class ToggleMotion {
  private position = new Axis()
  private reveal = new Axis()
  private horizontal = new Axis()
  private vertical = new Axis()
  private last = 0
  constructor(el: Element) {
    this.position.value = Number(el.hasAttribute('checked'))
  }

  advance(el: Element, time: number, reduced: boolean, schedule: () => void) {
    const target = switchDrag.get(el) ?? Number(el.hasAttribute('checked'))
    const dt = this.last ? Math.min(0.05, (time - this.last) / 1000) : 1 / 60
    if (reduced) {
      this.position.value = target
      this.position.velocity = 0
      for (const axis of [this.reveal, this.horizontal, this.vertical])
        axis.value = axis.velocity = 0
      this.last = 0
      return
    }
    const moving = this.position.advance(target, dt, Math.sqrt(1000), 1, 0.001)
    const lifted =
      el.getAttribute('spring') === 'press' &&
      (switchHeld.has(el) || Math.abs(this.position.value - target) > 0.025)
    const reveal = this.reveal.advance(Number(lifted), dt, Math.sqrt(1000), 1, 0.001)
    const x = this.horizontal.advance(Number(lifted), dt, Math.sqrt(250), 0.6, 0.001)
    const y = this.vertical.advance(Number(lifted), dt, Math.sqrt(250), 0.7, 0.001)
    this.last = moving || reveal || x || y ? time : 0
    if (this.last) schedule()
  }

  // Track and thumb share the stage but have different optical surfaces.
  draw(el: Element, track: Lens, active: Lens['tint']): Lens {
    const position = clamp(this.position.value)
    const press = clamp(this.reveal.value)
    const disabled = el.hasAttribute('disabled')
    const metrics = switchMetrics(track.width, track.height)
    const t = getComputedStyle(el).direction === 'rtl' ? 1 - position : position
    const speed = Math.min(0.17, Math.abs(this.position.velocity) * 0.014) * press
    const width = metrics.width * (1 + 0.5 * this.horizontal.value) * (1 + speed)
    const height = metrics.height * (1 + 0.5 * this.vertical.value) * (1 - speed * 0.36)
    const thumb: Lens = {
      ...track,
      layer: 'thumb',
      merge: 0,
      width,
      height,
      radius: height / 2,
      x: track.x + (track.width - width) / 2 + (t - 0.5) * metrics.travel,
      y: track.y + (track.height - height) / 2,
      tint: [1, 1, 1, disabled ? 0.55 : 1 - 0.94 * press],
      strength: track.strength * press,
      thickness: Math.min(metrics.height * 0.25, track.thickness) * press,
      blur: 0,
      dispersion: track.dispersion * press,
      highlight: track.highlight * press,
      softening: track.blur * (1 - press),
      innerShadow: track.innerShadow * press,
      outerShadow: 0,
    }
    track.layer = 'track'
    if (!el.hasAttribute('tint')) track.tint = [0.47, 0.47, 0.5, 0.36]
    for (let i = 0; i < 4; i++) track.tint[i] += (active[i] - track.tint[i]) * position
    if (disabled) track.tint[3] *= 0.55
    track.strength = track.blur = track.highlight = track.innerShadow = track.outerShadow = 0
    return thumb
  }
}
