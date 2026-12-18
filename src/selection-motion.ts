import { Axis, param } from './spring.js'
import { selectionMetrics, type SelectionState } from './selection.js'
import type { Lens } from './renderer.js'

const clamp = (value: number) => Math.min(1, Math.max(0, value))
function place(axis: Axis, value: number) {
  axis.value = value
  axis.velocity = 0
}

// All axes run on the stage clock. The contact can stop before the lens catches
// up, so track the optical lift separately from the shape and its momentum.
export class SelectionMotion {
  private position = new Axis()
  private reveal = new Axis()
  private horizontal = new Axis()
  private vertical = new Axis()
  private momentum = new Axis()
  private pull = new Axis()
  private hover = new Axis()
  private growth = new Axis()
  private preview?: SelectionState['preview']
  private contactPoint?: SelectionState['pointer']
  private last = 0

  constructor(state: SelectionState) {
    place(this.position, Math.max(0, state.position))
    place(this.growth, 1)
  }

  advance(
    el: Element,
    state: SelectionState,
    time: number,
    reduced: boolean,
    schedule: () => void,
  ) {
    const held = state.drag !== undefined
    const target = state.drag ?? Math.max(0, state.position)
    const dt = this.last ? Math.min(0.05, (time - this.last) / 1000) : 1 / 60
    const tapped = state.pressed
    state.pressed = false
    if (reduced || el.hasAttribute('disabled') || el.getAttribute('spring') === 'none') {
      place(this.position, target)
      place(this.growth, 1)
      this.preview = undefined
      for (const axis of [
        this.reveal,
        this.horizontal,
        this.vertical,
        this.momentum,
        this.pull,
        this.hover,
      ])
        place(axis, 0)
      this.last = 0
      return
    }
    const speed = Math.sqrt(param(el, 'spring-stiffness', 420, 100, 900))
    const damping = param(el, 'spring-damping', 0.7, 0.3, 1)
    const segmented = state.count !== undefined
    if (state.preview && this.preview !== state.preview) {
      this.preview = state.preview
      place(this.growth, 0)
      place(this.position, target)
      place(this.reveal, 1)
      place(this.momentum, 0)
    }
    if (this.preview?.cancelled && (held || target !== this.preview.origin)) {
      this.preview = undefined
      place(this.growth, 1)
    }
    const closing = !!this.preview?.cancelled
    const moving = this.position.advance(
      closing ? this.position.value : target,
      dt,
      held ? speed * 2.9 : speed * 1.55,
      held ? 1 : Math.max(0.8, damping),
      0.0002,
    )
    const travelling =
      Math.abs(this.position.value - target) >
      (segmented ? 0.06 / Math.max(1, (state.count ?? 1) - 1) : 0.018)
    const lift = Number(held || travelling || closing)
    if (tapped && !held && !travelling && this.reveal.value < 0.2) {
      this.reveal.velocity = speed * 2
      this.horizontal.velocity = this.vertical.velocity = speed
    }
    // Filter signed velocity before deriving stretch. When switching direction,
    // the old deformation relaxes and crosses zero before the next pull.
    const rolling = this.momentum.advance(
      Math.tanh(this.position.velocity * 0.41),
      dt,
      35,
      0.83,
      0.001,
    )
    const pulling = this.pull.advance(
      Math.tanh((state.pull ?? 0) / (segmented ? 120 : 36)),
      dt,
      held ? 40 : speed,
      held ? 1 : 0.7,
      0.001,
    )
    const hovering = this.hover.advance(Number(!!state.pointer && !held), dt, 21, 0.82, 0.001)
    const appearing = this.growth.advance(closing ? 0 : 1, dt, 24, closing ? 1 : 0.72, 0.002)
    const revealing = this.reveal.advance(lift, dt, speed * 1.65, 1, 0.001)
    const x = this.horizontal.advance(lift, dt, speed * 0.84, Math.max(0.3, damping - 0.1), 0.001)
    const y = this.vertical.advance(lift, dt, speed, damping, 0.001)
    if (closing && this.growth.value < 0.02) {
      this.preview = undefined
      place(this.growth, 1)
      place(this.position, target)
      for (const axis of [this.reveal, this.horizontal, this.vertical, this.momentum])
        place(axis, 0)
    } else if (!appearing && !state.preview) this.preview = undefined
    this.last =
      moving || rolling || pulling || hovering || appearing || revealing || x || y ? time : 0
    if (this.last) schedule()
  }

  draw(el: Element, state: SelectionState, box: Lens, active: Lens['tint'], lenses: Lens[]) {
    const segmented = state.count !== undefined
    const opacity = el.hasAttribute('disabled') ? 0.48 : 1
    const direction = getComputedStyle(el).direction === 'rtl' ? -1 : 1
    const t = clamp(this.position.value)
    const press = clamp(this.reveal.value)
    const grow = Math.min(1.06, Math.max(0, this.growth.value))
    const hover = clamp(this.hover.value)
    const size = selectionMetrics(box.width, box.height, state.count)
    const middle = box.y + box.height / 2
    const pull = this.pull.value * (segmented ? 4 : 5)
    const position = (fraction: number) =>
      box.x + box.width / 2 + direction * (fraction - 0.5) * size.travel
    const inset = size.width * (0.45 - 0.16 * press)
    const center =
      pull +
      (segmented
        ? position(t)
        : Math.max(box.x + inset, Math.min(box.x + box.width - inset, position(t))))
    // Keep the last light direction through the release. The springs fade the
    // contact even after pointer capture and its coordinates have gone away.
    if (state.pointer || (!press && !hover)) this.contactPoint = state.pointer
    const point = this.contactPoint
    const contact = (x: number, w: number, h: number): Lens['interaction'] =>
      point
        ? [
            Math.max(-1, Math.min(1, (2 * (box.x + point[0] - x)) / w)),
            Math.max(-1, Math.min(1, (2 * point[1] - box.height) / h)),
            Math.max(press, 0.4 * hover),
          ]
        : undefined
    const rail: Lens = {
      ...box,
      layer: 'track',
      merge: 0,
      strength: 0,
      highlight: 0,
      innerShadow: 0,
      outerShadow: 0,
      blur: 0,
      tint: el.hasAttribute('tint')
        ? box.tint
        : segmented
          ? [0.02, 0.05, 0.09, 0.25]
          : [0.58, 0.62, 0.68, 0.42],
    }
    rail.tint[3] *= opacity
    if (segmented) {
      // The base gives slightly under a finger, independently of the sliding lens.
      const expansion = Math.min(16, box.height * 0.3, box.width * 0.12) * press
      const height = box.height * (1 + expansion / box.width)
      lenses.push({
        ...rail,
        layer: 'thumb',
        x: box.x + pull - expansion / 2,
        width: box.width + expansion,
        y: middle - height / 2,
        height,
        strength: box.strength * 0.9,
        thickness: Math.min(box.thickness, box.height * 0.32),
        softening: 1.25 + box.blur * 0.5,
        highlight: box.highlight * (0.36 + 0.2 * press) * opacity,
        innerShadow: box.innerShadow * 0.45,
        interaction: contact(box.x + box.width / 2 + pull, box.width, height),
      })
      const origin = this.preview?.origin
      if (origin !== undefined && grow < 1) {
        lenses.push({
          ...rail,
          width: size.width,
          height: size.height,
          x: position(origin) + pull - size.width / 2,
          y: middle - size.height / 2,
          tint: [active[0], active[1], active[2], 0.18 * opacity * (1 - grow)],
        })
      }
      // Animate only the label inside each slot. Hit boxes and app transforms stay put.
      state.labels?.forEach((item, i) => {
        const label = item.shadowRoot?.querySelector('span')
        if (!label) return
        const proximity = clamp(1 - Math.abs(i - t * Math.max(0, state.count! - 1)))
        const weight = item.hasAttribute('disabled') ? 0 : proximity * clamp(grow)
        const scale = 1 + 0.1 * weight * press
        label.style.transform = `translateX(${pull.toFixed(2)}px) scale(${scale.toFixed(3)})`
        label.style.opacity = String(0.82 + 0.18 * weight)
      })
    } else {
      const height = Math.min(6, box.height * 0.16)
      rail.height = height
      rail.y = middle - height / 2
      lenses.push(rail)
      // Both halves share one pill contour, with a straight cut under the lens.
      if (t > 0)
        lenses.push({
          ...rail,
          fill: direction * t,
          tint: [active[0], active[1], active[2], opacity],
        })
    }
    if (state.position < 0 || grow < 0.015) return
    const scale = param(el, 'press-scale', segmented ? 1.35 : 1.5, 1, 1.8) - 1
    const stretch = param(el, 'spring-stretch', 0.14, 0, 0.25)
    const roll = direction * this.momentum.value
    const strain = stretch * Math.abs(roll) * press
    const swell = scale * this.horizontal.value
    const width =
      grow *
      (size.width + swell * (segmented ? size.height : size.width * 1.12)) *
      (1 + strain + 0.025 * hover)
    const height =
      grow * size.height * (1 + scale * this.vertical.value) * (1 - 0.43 * strain + 0.04 * hover)
    if (!segmented)
      state.thumb = {
        position: 0.5 + direction * ((center - box.x) / box.width - 0.5),
        halfWidth: width / 2,
      }
    const frost = segmented ? 0 : param(el, 'rest-frost', 1, 0, 1) * (1 - press)
    const clarity = segmented ? press : 1 - frost
    const tint: Lens['tint'] = segmented
      ? [active[0], active[1], active[2], 0.18 * (1 - press) * opacity]
      : [1, 1, 1, frost * opacity]
    const optical = segmented ? 0.2 + 0.8 * press : clarity
    lenses.push({
      ...box,
      layer: 'thumb',
      merge: 0,
      width,
      height,
      x: center - width / 2,
      y: middle - height / 2,
      strength: box.strength * optical * grow,
      thickness: Math.min(box.thickness * (0.78 + 0.22 * press), height * 0.47),
      dispersion: box.dispersion * clarity,
      blur: 0,
      softening: box.blur * (1 - press) + 1.8 * frost,
      magnification: Math.min(1, box.strength / 10) * clarity * (segmented ? 0.14 : 0.49),
      highlight: box.highlight * optical * opacity,
      innerShadow: box.innerShadow * optical * opacity,
      outerShadow: box.outerShadow * opacity * (0.24 + 0.76 * clarity),
      tint,
      frost,
      polish: clarity,
      drift: roll * stretch,
      interaction: contact(center, width, height),
    })
  }
}
