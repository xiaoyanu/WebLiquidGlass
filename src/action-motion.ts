import { Axis, param } from './spring.js'
import { contactAt, type Lens } from './renderer.js'
import type { SlideInput } from './slide-confirm.js'
import { TabLabels } from './tab-ink.js'

const clamp = (n: number) => Math.min(1, Math.max(0, n))

// Run DOM marks and the matching optical surfaces on the stage's clock.
class Motion {
  private last = 0
  private dt = 0
  protected frame(time: number, reduced: boolean, schedule: () => void) {
    this.dt = this.last ? Math.max(0, Math.min(0.05, (time - this.last) / 1000)) : 1 / 60
    this.last = 0
    return (axis: Axis, target: number, speed: number, damping: number) => {
      if (reduced) {
        axis.value = target
        axis.velocity = 0
      } else if (axis.advance(target, this.dt, speed, damping, 0.001)) {
        this.last = time
        schedule()
      }
      return clamp(axis.value)
    }
  }
}

export class ActionMotion extends Motion {
  private join = new Axis()

  draw(
    el: Element,
    box: Lens,
    lenses: Lens[],
    time: number,
    reduced: boolean,
    schedule: () => void,
  ) {
    const advance = this.frame(time, reduced, schedule)
    const merged = el.matches('[loading],[data-state=pending],[data-state=success]')
    const t = advance(this.join, Number(merged), 19, 0.86)
    const rtl = getComputedStyle(el).direction === 'rtl'
    const size = Math.min(box.height, box.width / 2)
    const gap = size * 0.25
    const extra = (size + gap) * (1 - t)
    // The droplet and body form one distance field. Shrink the blending
    // distance as the two end caps coincide so the final edge stays round.
    const merge = size * (0.21 + 0.25 * Math.sin(t * Math.PI)) * (1 - t)
    const group = '\0action-' + lenses.length
    const button = el.shadowRoot!.querySelector('button')!
    button.style.setProperty('--size', button.offsetHeight + 'px')
    button.style.setProperty('--joined', String(t))
    lenses.push({ ...box, group, merge, width: box.width - extra, x: box.x + (rtl ? extra : 0) })
    if (t < 1)
      lenses.push({
        ...box,
        group,
        merge,
        width: size,
        x: box.x + (rtl ? 0 : box.width - size),
      })
  }
}

export class SlideMotion extends Motion {
  private position = new Axis()
  private pressure = new Axis()
  private fold = new Axis()
  private point?: [number, number]
  private labels = new TabLabels()

  draw(
    el: HTMLElement,
    input: SlideInput,
    bounds: DOMRect,
    box: Lens,
    active: Lens['tint'],
    lenses: Lens[],
    time: number,
    reduced: boolean,
    schedule: () => void,
  ) {
    const advance = this.frame(time, reduced || el.getAttribute('spring') === 'none', schedule)
    const rtl = getComputedStyle(el).direction === 'rtl'
    const locked = el.dataset.state !== 'idle'
    const speed = Math.sqrt(param(el, 'spring-stiffness', 440, 100, 900))
    const damping = param(el, 'spring-damping', 0.76, 0.3, 1)
    // Reopen the rail before sending the lens home. On interruption the
    // new contact takes over immediately at the displayed position.
    const fold = advance(this.fold, Number(locked && this.position.value > 0.82), 15, 1)
    const target = fold > 0.25 && !input.held ? 1 : input.position
    const pos = advance(
      this.position,
      target,
      input.held ? 72 : speed,
      input.held || locked ? 1 : damping,
    )
    const inFlight = Math.abs(pos - target) > 0.015
    const press = advance(this.pressure, Number(input.held || inFlight), 28, 0.84)
    if (input.held || !press) this.point = input.point
    const diameter = Math.max(1, box.height - 8)
    const travel = Math.max(0, box.width - box.height)
    const dir = rtl ? -1 : 1
    const center = box.width / 2 + dir * travel * (pos - 0.5)
    input.track.style.setProperty('--display', String(pos))

    const track = {
      ...box,
      merge: 0,
      width: box.width - travel * fold,
      x: box.x + (rtl ? 0 : travel * fold),
    }
    lenses.push(track)
    const fillLength = Math.max(0, (pos - fold) * travel)
    if (fillLength > 0.01) {
      const width = diameter + fillLength
      lenses.push({
        ...track,
        layer: 'track',
        width,
        height: diameter,
        x: track.x + (rtl ? track.width - width - 4 : 4),
        y: box.y + 4,
        tint: [active[0], active[1], active[2], Math.min(1, fillLength / 12) * 0.76],
        blur: 0,
        outerShadow: 0,
      })
    }
    const roll = Math.tanh(this.position.velocity * 0.15) * dir
    const stretch = Math.abs(roll) * param(el, 'spring-stretch', 0.18, 0, 0.25) * press
    const swell = 1 + (param(el, 'press-scale', 1.12, 1, 1.45) - 1) * press
    const landing = Math.min(0.16, Math.max(0, (-this.position.value * travel) / diameter))
    const width = diameter * swell * (1 + stretch - landing)
    const height = diameter * swell * (1 - stretch * 0.55 + landing * 0.6)
    const shape = {
      x: center - width / 2,
      y: (box.height - height) / 2,
      width,
      height,
      radius: height / 2,
    }
    const overlap =
      Math.abs(center - box.width / 2) < (input.label.offsetWidth + diameter * 0.48) / 2
    input.thumb.toggleAttribute('data-overlap', overlap && !locked)
    const tabInk = this.labels.prepare(
      [el],
      bounds,
      '',
      box,
      shape,
      press > 0.01 && !locked && !el.hasAttribute('data-error') && el.hasAttribute('data-painted'),
    )
    lenses.push({
      ...box,
      ...shape,
      layer: 'thumb',
      merge: 0,
      tabInk,
      x: box.x + shape.x,
      y: box.y + shape.y,
      thickness: Math.min(height * 0.46, box.thickness),
      blur: tabInk ? box.blur : 0,
      magnification: 0.28 * press,
      polish: 1,
      drift: roll * stretch,
      tint: [0, 0, 0, 0],
      interaction: contactAt(this.point, center, box.height / 2, width, height, press),
    })
  }
}
