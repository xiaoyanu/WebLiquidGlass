import { Axis, param } from './spring.js'
import { contactAt, type Lens } from './renderer.js'
import type { SlideInput } from './slide-confirm.js'
import type { InputState } from './input.js'
import { TabLabels } from './tab-ink.js'

const clamp = (n: number) => Math.min(1, Math.max(0, n))

// Run DOM marks and the matching optical surfaces on the stage's clock.
export class Motion {
  private last = 0
  protected dt = 0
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

export class CheckMotion extends Motion {
  private stroke = new Axis()
  constructor(checked: boolean) {
    super()
    this.stroke.value = Number(checked)
  }

  advance(checked: boolean, time: number, reduced: boolean, schedule: () => void) {
    return this.frame(time, reduced, schedule)(this.stroke, Number(checked), 20, .92)
  }
}

// One impulse per completion. A reset or a second action continues from the
// current scale without an independent animation clock or a delayed callback.
class ResultPulse {
  private bounce = new Axis()
  private complete = false

  sample(success: boolean, advance: ReturnType<Motion['frame']>) {
    if (success && !this.complete) this.bounce.velocity = 25
    this.complete = success
    advance(this.bounce, 0, 14, .68)
    return this.bounce.value
  }
}

// One end cap separates from the body. Both shapes share a distance field
// until the gap opens, including when a change reverses the spring.
function droplet(box: Lens, lenses: Lens[], rtl: boolean, out: number, point?: [number, number], light = 0) {
  const size = Math.min(box.height, box.width / 2)
  const extra = size * 1.25 * out
  // At 80% travel the caps stop overlapping. Fade the blend across the
  // remaining gap so neither rim is pulled out of round at rest.
  const remaining = clamp((1 - out) / 0.2)
  const blend = remaining * remaining * (3 - 2 * remaining)
  const merge = size * (0.21 + 0.25 * Math.sin(out * Math.PI)) * out * blend
  const group = '\0action-' + lenses.length
  const body = { ...box, group, merge, width: box.width - extra, x: box.x + (rtl ? extra : 0) }
  const drop = { ...box, group, merge, width: size, x: box.x + (rtl ? 0 : box.width - size) }
  if (point && light) {
    const lens = out > .5 && point[0] >= drop.x && point[0] <= drop.x + size ? drop : body
    lens.interaction = contactAt(point, lens.x + lens.width / 2, lens.y + lens.height / 2,
      lens.width, lens.height, light)
  }
  lenses.push(body)
  if (out > 0) lenses.push(drop)
}

export class ActionMotion extends Motion {
  private join = new Axis()
  private pulse = new ResultPulse()

  draw(
    el: Element,
    box: Lens,
    lenses: Lens[],
    time: number,
    reduced: boolean,
    schedule: () => void,
  ) {
    const advance = this.frame(time, reduced || el.getAttribute('spring') === 'none', schedule)
    const merged = el.matches(':active,[loading],[data-state=pending],[data-state=success]')
    const t = advance(this.join, Number(merged), 19, 0.86)
    const rtl = getComputedStyle(el).direction === 'rtl'
    const button = el.shadowRoot!.querySelector('button')!
    button.style.setProperty('--size', button.offsetHeight + 'px')
    button.style.setProperty('--joined', String(t))
    const pulse = this.pulse.sample(el.matches('[data-state=success]:not([loading])'), advance)
    const dx = pulse * .044
    const dy = pulse * .09
    button.style.setProperty('--pulse', `${1 + dx} ${1 + dy}`)
    box.x -= box.width * dx / 2
    box.y -= box.height * dy / 2
    box.width *= 1 + dx
    box.height *= 1 + dy
    droplet(box, lenses, rtl, 1 - t)
  }
}

export class InputMotion extends Motion {
  private split = new Axis()
  private pressure = new Axis()

  release() {
    // A short tap can start and end between two stage frames.
    if (this.pressure.value < .2) this.pressure.velocity = 28
  }

  draw(state: InputState, box: Lens, lenses: Lens[], rtl: boolean, time: number,
    reduced: boolean, schedule: () => void) {
    const advance = this.frame(time, reduced, schedule)
    const out = advance(this.split, Number(state.filled), state.filled ? 18 : 24, .8)
    const light = advance(this.pressure, Number(state.pressed && !reduced), 28, .78)
    if (state.shake?.playState === 'running') schedule()
    state.wrap.style.setProperty('--out', String(out))
    state.wrap.toggleAttribute('data-apart', out > .6)
    const point: [number, number] | undefined = state.point &&
      [box.x + state.point[0], box.y + state.point[1]]
    droplet(box, lenses, rtl, out, point, light)
  }
}

export class SlideMotion extends Motion {
  private position = new Axis()
  private pressure = new Axis()
  private swell = new Axis()
  private fold = new Axis()
  private check = new Axis()
  private pulse = new ResultPulse()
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
    const instant = reduced || el.getAttribute('spring') === 'none'
    const advance = this.frame(time, instant, schedule)
    const rtl = getComputedStyle(el).direction === 'rtl'
    const locked = el.dataset.state !== 'idle'
    const speed = Math.sqrt(param(el, 'spring-stiffness', 440, 100, 900))
    const damping = param(el, 'spring-damping', 0.76, 0.3, 1)
    // Reopen the rail before sending the lens home. On interruption the
    // new contact takes over immediately at the displayed position.
    const fold = advance(this.fold, Number(locked && (instant || this.position.value > 0.82)), 15, 1)
    if (input.nudge) {
      input.nudge = false
      const travel = box.width - box.height
      if (!instant && !locked && !input.held && !input.position && travel > 0)
        this.position.velocity = Math.min(5, 8 * (box.height - 8) / travel)
    }
    const target = fold > 0.25 && !input.held ? 1 : input.position
    // Drag directly and start the release spring at the last displayed point.
    if (input.held) {
      this.position.value = target
      this.position.velocity = 0
    }
    const pos = input.held ? target : advance(this.position, target, speed, locked ? 1 : damping)
    const inFlight = Math.abs(pos - target) > 0.015
    const press = advance(this.pressure, Number(input.held || inFlight), 28, 0.84)
    if (input.held || !press) this.point = input.point
    const diameter = Math.max(1, box.height - 8)
    const travel = Math.max(0, box.width - box.height)
    const dir = rtl ? -1 : 1
    const center = box.width / 2 + dir * travel * (pos - 0.5)
    input.track.style.setProperty('--display', String(pos))

    const success = el.dataset.state === 'success'
    const check = advance(this.check, Number(success), 18, .85)
    const pulse = this.pulse.sample(success, advance)
    // Interpolate the same three vertices in both directions. In RTL the
    // start and end vertices exchange roles so the check never mirrors.
    const a = 12 - 3 * dir + (rtl ? 5 : -5) * check
    const b = 12 + 4 * dir + (rtl ? 1 : -7) * check
    const c = 12 - 3 * dir + (rtl ? -11 : 11) * check
    const mark = `M${a} ${5 + (rtl ? 1 : 7) * check}L${b} ${12 + 5 * check}L${c} ${19 - (rtl ? 7 : 13) * check}`
    if (input.mark.getAttribute('d') !== mark) input.mark.setAttribute('d', mark)
    input.thumb.style.setProperty('--pop', String(1 + .15 * pulse))

    const roll = Math.tanh(this.position.velocity * 0.15) * dir
    advance(this.swell, Number(!instant && (input.held || inFlight)), 25, .52)
    const lift = Math.max(0, this.swell.value) * box.height * (.044 + .036 * Math.abs(roll))
    const track: Lens = {
      ...box,
      merge: 0,
      width: box.width - travel * fold,
      x: box.x + (rtl ? 0 : travel * fold),
    }
    track.rail = [box.x + center - track.x - track.width / 2, lift]
    lenses.push(track)
    // Only the outer glass lifts. The fill is a uniform pill up to the thumb.
    const fillLength = Math.max(0, (pos - fold) * travel)
    if (fillLength > 0.01 && !el.hasAttribute('no-fill')) {
      const width = diameter + fillLength
      const x = track.x + (rtl ? track.width - width - 4 : 4)
      lenses.push({
        ...box,
        merge: 0,
        layer: 'track',
        width,
        height: diameter,
        x,
        y: box.y + 4,
        tint: [active[0], active[1], active[2], Math.min(1, fillLength / 12) * 0.76],
        blur: 0,
        outerShadow: 0,
      })
    }
    const stretch = Math.abs(roll) * param(el, 'spring-stretch', 0.18, 0, 0.25) * press
    const swell = 1 + (param(el, 'press-scale', 1.12, 1, 1.45) - 1) * press
    const landing = Math.min(0.16, Math.max(0, (-this.position.value * travel) / diameter))
    const width = diameter * swell * (1 + stretch - landing + .1 * pulse)
    const height = diameter * swell * (1 - stretch * 0.55 + landing * 0.6 + .1 * pulse)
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
      reflection: el.hasAttribute('mirror') ? .8 * press : box.reflection,
      magnification: 0.28 * press,
      polish: 1,
      drift: roll * stretch,
      tint: [active[0], active[1], active[2], .88 * check],
      interaction: contactAt(this.point, center, box.height / 2, width, height, press),
    })
  }
}
