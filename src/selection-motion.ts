import type { Material } from './material.js'
import { Axis, param } from './spring.js'
import { optionCells, sliderUnit, type SelectionState } from './selection.js'
import { contactAt, type Lens } from './renderer.js'
import { TabLabels } from './tab-ink.js'

const clamp = (value: number) => Math.min(1, Math.max(0, value))
function place(axis: Axis, value: number) {
  axis.value = value
  axis.velocity = 0
}

type Cells = ReturnType<typeof optionCells>

// Convert a hit position once. The springs integrate CSS pixels, so a trip
// across a wide neighbour never changes speed or borrows its width.
function optionTarget(cells: Cells, t: number) {
  const index = t * (cells.length - 1)
  const nearest = Math.round(index)
  const { center, length } = cells[nearest]
  const a = cells[Math.floor(index)].extent
  const b = cells[Math.ceil(index)].extent
  return { center: center + (index - nearest) * length, length,
    extent: a + (b - a) * (index - Math.floor(index)) }
}

function optionBox(offset: number, extent: number, vertical: boolean, rtl: boolean, box: Lens) {
  return {
    x: vertical ? box.width / 2 : rtl ? box.width - offset : offset,
    y: vertical ? offset : box.height / 2,
    width: vertical ? Math.max(1, box.width - 8) : extent,
    height: vertical ? extent : Math.max(1, box.height - 8),
  }
}

// Use the same units for the rail, the white pill and the lifted lens. The
// visual lead leaves the fill boundary visible without changing the value.
function sliderBox(el: Element, box: Lens, unit: number, t: number, lift: number, rtl: boolean) {
  const scale = param(el, 'press-scale', 120 / 68, 1, 1.8)
  const growth = (scale - 1) / (120 / 68 - 1)
  const swell = growth * Math.max(-0.12, Math.min(1.15, lift))
  const width = unit * (132 + 113 * swell)
  const height = unit * (68 + 52 * swell)
  const inset = width / 2 * (1 - 0.44 * clamp(lift))
  const center = t * box.width - 22 * unit * growth * clamp(lift)
  const x = Math.max(inset, Math.min(box.width - inset, center))
  return { x: rtl ? box.width - x : x, y: box.height / 2, width, height }
}

function paintLabels(
  state: SelectionState,
  cells: Cells,
  center: number,
  press: number,
  extent: number,
  direction: number,
  ink: string,
  tabs?: TabLabels,
) {
  state.labels?.forEach((item, i) => {
    const label = item.shadowRoot?.querySelector('span')
    if (!label) return
    const enabled = !item.hasAttribute('disabled') && state.position >= 0
    const distance = Math.abs(center - cells[i].center)
    const reach = (extent + cells[i].extent) / 2
    const weight = enabled ? clamp(1 - distance / Math.max(1, reach)) : 0
    const refracted = tabs?.has(item)
    const scale = refracted ? 1 : 1 + 0.16 * weight * press
    label.style.transform = `scale(${scale.toFixed(3)})`
    // Sweep across plain text without cloning user content. Rich labels and
    // icons inherit an interpolated foreground colour from the same lens.
    const colored = enabled && !!ink && !refracted
    const cut = colored && !item.childElementCount
    label.classList.toggle('cut', cut)
    label.classList.toggle('ink', colored && !cut)
    if (!colored) return
    label.style.setProperty('--ink', ink)
    if (cut) {
      const delta = direction * (center - cells[i].center)
      label.style.setProperty('--axis', state.vertical ? 'to bottom' : 'to right')
      label.style.setProperty('--start', `calc(50% + ${(delta - extent / 2) / scale}px)`)
      label.style.setProperty('--end', `calc(50% + ${(delta + extent / 2) / scale}px)`)
    } else label.style.setProperty('--weight', weight * 100 + '%')
  })
}

// All axes run on the stage clock. The contact can stop before the lens catches
// up, so track the optical lift separately from the shape and its momentum.
export class SelectionMotion {
  private tabs?: TabLabels
  private position = new Axis()
  private reveal = new Axis()
  private horizontal = new Axis()
  private momentum = new Axis()
  private pull = new Axis()
  private hover = new Axis()
  private arrival = new Axis()
  private travelling = false
  private contactPoint?: SelectionState['pointer']
  private last = 0

  constructor(state: SelectionState) {
    if (state.labels) this.tabs = new TabLabels()
    place(this.position, Math.max(0, state.position))
  }

  private extent = new Axis()
  private liftedUntil = 0
  private layout?: { vertical: boolean; length: number }
  private cells?: Cells
  private rtl = false

  advance(
    el: Element,
    state: SelectionState,
    bounds: DOMRect,
    time: number,
    reduced: boolean,
    schedule: () => void,
  ) {
    const vertical = !!state.vertical
    this.rtl = !vertical && getComputedStyle(el).direction === 'rtl'
    this.cells = state.labels && optionCells(state.labels, bounds, vertical, this.rtl,
      el.getAttribute('indicator') === 'content')
    const held = state.drag !== undefined
    const stop = state.drag ?? Math.max(0, state.position)
    const cell = this.cells?.length ? optionTarget(this.cells, stop) : undefined
    const target = cell?.center ?? stop
    const dt = this.last ? Math.max(0, Math.min(0.05, (time - this.last) / 1000)) : 1 / 60
    const tapped = state.pressed
    state.pressed = false
    const length = vertical ? bounds.height : bounds.width
    const resized = this.layout?.vertical !== vertical || this.layout.length !== length
    this.layout = { vertical, length }
    if (reduced || el.matches('[disabled],:disabled') || el.getAttribute('spring') === 'none' ||
        (state.labels && (!cell || resized || !this.extent.value || state.position < 0))) {
      place(this.position, target)
      place(this.extent, cell?.extent ?? 0)
      this.travelling = false
      this.liftedUntil = 0
      for (const axis of [this.reveal, this.horizontal, this.momentum,
        this.pull, this.hover, this.arrival]) place(axis, 0)
      if (reduced && !state.labels && held && el.getAttribute('spring') !== 'none') place(this.reveal, 1)
      this.last = 0
      return
    }
    const hovering = this.hover.advance(Number(!!state.labels && !!state.pointer && !held), dt, 21, 0.82, 0.001)
    const moving = cell
      ? this.advanceOptions(el, state, cell, !!tapped, time, dt)
      : this.advanceSlider(el, target, held, state.pull ?? 0, length, dt)
    const glowing = this.arrival.advance(0, dt, 26, 1, 0.001)
    this.last = moving || hovering || glowing ? time : 0
    if (this.last) schedule()
  }

  private advanceOptions(
    el: Element, state: SelectionState, cell: Cells[number], tapped: boolean, time: number, dt: number,
  ) {
    const held = state.drag !== undefined
    const follow = held && state.scrubbing
    const speed = Math.sqrt(param(el, 'spring-stiffness', (2 * Math.PI / 0.4) ** 2, 100, 900))
    const damping = param(el, 'spring-damping', 0.85, 0.3, 1)
    const moving = this.position.advance(cell.center, dt,
      follow ? 2 * Math.PI / 0.2 : speed, follow ? 0.85 : damping, 0.025)
    const sizing = this.extent.advance(cell.extent, dt, 2 * Math.PI / 0.25, 1, 0.025)
    // Even a tap completed between frames lifts the lens until it reaches its target.
    if (tapped) this.liftedUntil = time + 220
    const waiting = time < this.liftedUntil
    const distant = Math.abs(this.position.value - cell.center) > 8
    const travelling = held || waiting || (distant && !!this.liftedUntil)
    if (this.travelling && !travelling) this.arrival.velocity = 65
    this.travelling = travelling
    if (!travelling) this.liftedUntil = 0
    const lift = Number(travelling)
    const opening = this.horizontal.advance(lift, dt, 2 * Math.PI / 0.25, 1, 0.001)
    const revealing = this.reveal.advance(lift, dt, 2 * Math.PI / (lift ? 0.25 : 0.4), 1, 0.001)
    const rolling = this.momentum.advance(Math.tanh(this.position.velocity / 1100), dt, 35, 0.83, 0.001)
    return moving || sizing || waiting || opening || revealing || rolling
  }

  private advanceSlider(el: Element, target: number, held: boolean, pull: number, width: number, dt: number) {
    const speed = Math.sqrt(param(el, 'spring-stiffness', 256, 100, 900))
    const damping = param(el, 'spring-damping', 0.6, 0.3, 1)
    const moving = this.position.advance(target, dt, 30, 1, 0.0002)
    const velocity = this.position.velocity * width / (sliderUnit(el, width) || 1)
    const roll = Math.max(-1, Math.min(1, velocity * 0.00225))
    this.momentum.value += (roll - this.momentum.value) * Math.min(1, dt * 18)
    if (Math.abs(this.momentum.value) < 0.001) this.momentum.value = 0
    const pulling = this.pull.advance(Math.tanh(pull / 36), dt, held ? 40 : speed, held ? 1 : 0.7, 0.001)
    const revealing = this.reveal.advance(Number(held), dt, speed, damping, 0.001)
    return moving || !!this.momentum.value || pulling || revealing
  }

  draw(
    el: Element,
    state: SelectionState,
    box: Lens,
    active: Lens['tint'],
    lenses: Lens[],
    bounds: DOMRect,
    material: Material,
  ) {
    const tabs = !!state.labels
    const vertical = !!state.vertical
    const rtl = this.rtl
    const direction = rtl ? -1 : 1
    const cells = this.cells
    const opacity = el.matches('[disabled],:disabled') ? 0.48 : 1
    const t = clamp(this.position.value)
    const press = clamp(this.reveal.value)
    const hover = clamp(this.hover.value)
    const unit = tabs ? 0 : sliderUnit(el, box.width)
    const size = cells?.length
      ? optionBox(this.position.value, this.extent.value, vertical, rtl, box)
      : sliderBox(el, box, unit, t, this.reveal.value, rtl)
    const centerX = size.x + (tabs ? 0 : this.pull.value * 5)
    const centerY = size.y
    if (state.pointer || (!press && !hover)) this.contactPoint = state.pointer
    const glow = clamp(this.arrival.value)
    const point: SelectionState['pointer'] = glow > 0 ? [centerX, centerY] : this.contactPoint
    const intensity = Math.max(press, 0.4 * hover, glow)
    const restFrost = material.restFrost ?? (tabs ? 0.1 : 1)
    const rail: Lens = {
      ...box,
      layer: 'track',
      merge: 0,
      strength: 0,
      highlight: 0,
      innerShadow: 0,
      outerShadow: 0,
      blur: 0,
      tint: box.tint,
    }
    rail.tint[3] *= opacity
    if (tabs) {
      const length = vertical ? box.height : box.width
      const breadth = vertical ? box.width : box.height
      const expansion = 3 * press
      const width = box.width * (1 + expansion / length)
      const height = box.height * (1 + expansion / length)
      if (vertical) rail.radius = Math.min(rail.radius, size.height / 2 + 4)
      const base: Lens = {
        ...rail,
        // Tab bars frost the scene once. Only the indicator samples the composited bar.
        layer: undefined,
        x: box.x + (box.width - width) / 2,
        y: box.y + (box.height - height) / 2,
        width,
        height,
        strength: box.strength * 0.9,
        thickness: Math.min(box.thickness, breadth * 0.32),
        blur: box.blur,
        softening: 1.25 + box.blur * 0.5,
        highlight: box.highlight * opacity,
        innerShadow: box.innerShadow * 0.45,
        outerShadow: box.outerShadow * opacity,
        interaction: contactAt(
          point, box.width / 2, box.height / 2, width, height, intensity,
        ),
      }
      lenses.push(base)
      if (!cells?.length) return
    } else {
      const height = 32 * unit
      rail.height = height
      rail.y = box.y + (box.height - height) / 2
      lenses.push(rail)
      if (t > 0) {
        const filled = Math.max(height, t * box.width)
        lenses.push({
          ...rail,
          x: rail.x + (rtl ? box.width - filled : 0),
          width: filled,
          tint: [active[0], active[1], active[2], opacity],
        })
      }
    }
    const scale = tabs ? param(el, 'press-scale', 1.35, 1, 1.8) - 1 : 0
    const stretch = param(el, 'spring-stretch', tabs ? 0.09 : 0.04, 0, 0.25)
    const roll = direction * this.momentum.value
    const strain = stretch * Math.abs(roll) * (tabs ? press : 1)
    const opening = this.horizontal.value
    const extra = Math.min(16, size.width * 0.12)
    const width = (size.width + opening * extra) * (1 + (vertical ? -0.43 : 1) * strain)
    const height = size.height * (1 + scale * opening) * (1 + (vertical ? 1 : -0.43) * strain)
    let tabInk: Lens['tabInk']
    if (cells?.length) {
      const color = el.getAttribute('active-color') ?? ''
      const ink = /^#([\da-f]{3}|[\da-f]{6})$/i.test(color) ? color : ''
      const lens = {
        x: centerX - width / 2, y: centerY - height / 2,
        width, height, radius: box.radius,
      }
      tabInk = this.tabs?.prepare(state.labels!, bounds, ink, box, lens,
        press > 0.01 && state.position >= 0)
      paintLabels(state, cells, this.position.value, press, vertical ? height : width, direction, ink,
        this.tabs)
    }
    if (state.position < 0 || !width || !height) return
    if (!tabs)
      state.thumb = {
        position: 0.5 + direction * (centerX / box.width - 0.5),
        halfWidth: width / 2,
      }
    const frost = restFrost * (1 - press)
    // The resting tab is a flat tint. The rim appears as the lens lifts.
    const clarity = tabs ? press : 1 - frost
    const tint: Lens['tint'] = tabs
      ? [active[0], active[1], active[2], frost * opacity]
      : [1, 1, 1, frost * opacity]
    // Scale the tab bevel with the resting cell unless explicitly configured.
    const depth = tabs && material.strength === undefined ? size.height * 0.416 : box.strength
    const rim = tabs && material.thickness === undefined ? size.height * 0.244 : box.thickness
    // The red and blue rays spread by 4.2% of the bend on either side.
    const dispersion = tabs && material.dispersion === undefined ? depth * 0.084 : box.dispersion
    lenses.push({
      ...box,
      layer: 'thumb',
      tabInk,
      merge: 0,
      width,
      height,
      x: box.x + centerX - width / 2,
      y: box.y + centerY - height / 2,
      vertical,
      strength: depth * clarity,
      thickness: Math.min(rim * (tabs ? 0.6 + 0.4 * press : 0.78 + 0.22 * press), height * 0.47),
      dispersion: dispersion * clarity,
      // Reflections can reuse the same blurred stage texture as the bar.
      blur: tabInk ? box.blur : 0,
      softening: tabs ? 0 : box.blur * (1 - press) + 1.8 * frost,
      magnification: (material.magnification ?? (tabs ? 0.16 : 0.49)) * clarity,
      highlight: box.highlight * clarity * opacity,
      innerShadow: box.innerShadow * clarity * opacity,
      outerShadow: box.outerShadow * opacity * (tabs ? 0.24 + 0.76 * clarity : clarity),
      tint,
      frostExponent: !tabs && frost > 0 ? 6 : 0,
      polish: clarity,
      drift: roll * stretch,
      interaction: contactAt(point, centerX, centerY, width, height, intensity),
    })
  }
}
