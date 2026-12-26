import type { Material } from './material.js'
import { Axis, param } from './spring.js'
import { optionCells, sliderWidth, type SelectionState } from './selection.js'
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

function paintLabels(
  state: SelectionState,
  cells: Cells,
  center: number,
  grow: number,
  press: number,
  pull: number,
  extent: number,
  direction: number,
  ink: string,
  tabs?: TabLabels,
) {
  const axis = state.vertical ? 'Y' : 'X'
  state.labels?.forEach((item, i) => {
    const label = item.shadowRoot?.querySelector('span')
    if (!label) return
    const enabled = !item.hasAttribute('disabled') && state.position >= 0
    const distance = Math.abs(center - cells[i].center)
    const reach = (extent + cells[i].extent) / 2
    const weight = enabled ? clamp(1 - distance / Math.max(1, reach)) * clamp(grow) : 0
    const refracted = tabs?.has(item)
    const scale = refracted ? 1 : 1 + (state.tabs ? 0.16 : 0.1) * weight * press
    label.style.transform = `translate${axis}(${pull.toFixed(2)}px) scale(${scale.toFixed(3)})`
    label.style.opacity = state.tabs ? '1' : String(0.82 + 0.18 * weight)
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
  private vertical = new Axis()
  private momentum = new Axis()
  private pull = new Axis()
  private hover = new Axis()
  private growth = new Axis()
  private arrival = new Axis()
  private travelling = false
  private preview?: SelectionState['preview']
  private contactPoint?: SelectionState['pointer']
  private last = 0

  constructor(state: SelectionState) {
    if (state.tabs) this.tabs = new TabLabels()
    place(this.position, Math.max(0, state.position))
    place(this.growth, 1)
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
      place(this.growth, 1)
      this.preview = undefined
      this.travelling = false
      this.liftedUntil = 0
      for (const axis of [this.reveal, this.horizontal, this.vertical, this.momentum,
        this.pull, this.hover, this.arrival]) place(axis, 0)
      this.last = 0
      return
    }
    const hovering = this.hover.advance(Number(!!state.pointer && !held), dt, 21, 0.82, 0.001)
    const moving = cell
      ? this.advanceOptions(el, state, cell, !!tapped, time, dt)
      : this.advanceSlider(el, target, held, !!tapped, state.pull ?? 0, dt)
    const glowing = this.arrival.advance(0, dt, 26, 1, 0.001)
    this.last = moving || hovering || glowing ? time : 0
    if (this.last) schedule()
  }

  private advanceOptions(
    el: Element, state: SelectionState, cell: Cells[number], tapped: boolean, time: number, dt: number,
  ) {
    const tabs = !!state.tabs
    const held = state.drag !== undefined
    const follow = held && (!tabs || state.scrubbing)
    const speed = Math.sqrt(param(el, 'spring-stiffness', tabs ? (2 * Math.PI / 0.4) ** 2 : 196, 100, 900))
    const damping = param(el, 'spring-damping', tabs ? 0.85 : 0.75, 0.3, 1)
    const target = cell.center
    // Only a settled segment may bud a second lens. Interruptions retarget
    // the current springs, including their velocities and in-flight width.
    if (state.preview && this.preview !== state.preview && !this.travelling &&
        this.reveal.value < 0.02 && Math.abs(this.position.velocity) < 1) {
      this.preview = state.preview
      place(this.growth, 0)
      place(this.position, target)
      place(this.extent, cell.extent)
      place(this.reveal, 1)
    }
    if (this.preview?.cancelled && (held || state.position !== this.preview.origin))
      this.preview = undefined
    const closing = !!this.preview?.cancelled
    const moving = !closing && this.position.advance(target, dt,
      follow ? (tabs ? 2 * Math.PI / 0.2 : 40) : speed,
      follow ? (tabs ? 0.85 : 0.999) : damping, 0.025)
    const sizing = !closing && this.extent.advance(cell.extent, dt,
      tabs ? 2 * Math.PI / 0.25 : follow ? 40 : speed, tabs || follow ? 1 : damping, 0.025)
    if (tabs && tapped) this.liftedUntil = time + 220
    const waiting = time < this.liftedUntil
    const distant = Math.abs(this.position.value - target) > (tabs ? 8 : cell.length * 0.06)
    const travelling = !closing && (held || waiting || (distant && (!tabs || !!this.liftedUntil)))
    if (this.travelling && !travelling && !closing) this.arrival.velocity = 65
    this.travelling = travelling
    if (!travelling) this.liftedUntil = 0
    const lift = Number(travelling || closing)
    const appearing = this.growth.advance(closing ? 0 : 1, dt, 24, closing ? 1 : 0.72, 0.002)
    const opening = this.horizontal.advance(lift, dt, tabs ? 2 * Math.PI / 0.25 : 16, tabs ? 1 : 0.6, 0.001)
    const revealing = this.reveal.advance(lift, dt, tabs ? 2 * Math.PI / (lift ? 0.25 : 0.4) : 16,
      tabs ? 1 : 0.6, 0.001)
    const rolling = this.momentum.advance(Math.tanh(this.position.velocity / 1100), dt, 35, 0.83, 0.001)
    const pulling = !tabs && this.pull.advance(Math.tanh((state.pull ?? 0) / 120),
      dt, held ? 40 : speed, held ? 1 : damping, 0.001)
    if (closing && this.growth.value < 0.02) {
      this.preview = undefined
      place(this.growth, 1)
      place(this.position, target)
      place(this.extent, cell.extent)
      for (const axis of [this.reveal, this.horizontal, this.momentum, this.pull]) place(axis, 0)
    } else if (!appearing && !state.preview) this.preview = undefined
    return moving || sizing || waiting || appearing || opening || revealing || rolling || pulling
  }

  private advanceSlider(el: Element, target: number, held: boolean, tapped: boolean, pull: number, dt: number) {
    const speed = Math.sqrt(param(el, 'spring-stiffness', 420, 100, 900))
    const damping = param(el, 'spring-damping', 0.7, 0.3, 1)
    const moving = this.position.advance(target, dt, speed * (held ? 2.9 : 1.55),
      held ? 1 : Math.max(0.8, damping), 0.0002)
    const travelling = Math.abs(this.position.value - target) > 0.018
    if (this.travelling && !travelling && !held) this.arrival.velocity = 65
    this.travelling = travelling && !held
    const lift = Number(held || travelling)
    if (tapped && !lift && this.reveal.value < 0.2) {
      this.reveal.velocity = speed * 2
      this.horizontal.velocity = this.vertical.velocity = speed
    }
    const rolling = this.momentum.advance(Math.tanh(this.position.velocity * 0.41), dt, 35, 0.83, 0.001)
    const pulling = this.pull.advance(Math.tanh(pull / 36), dt, held ? 40 : speed, held ? 1 : 0.7, 0.001)
    const revealing = this.reveal.advance(lift, dt, speed * 1.65, 1, 0.001)
    const x = this.horizontal.advance(lift, dt, speed * 0.84, Math.max(0.3, damping - 0.1), 0.001)
    const y = this.vertical.advance(lift, dt, speed, damping, 0.001)
    return moving || rolling || pulling || revealing || x || y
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
    const segmented = !!state.labels
    const vertical = !!state.vertical
    const rtl = this.rtl
    const direction = rtl ? -1 : 1
    const cells = this.cells
    const opacity = el.matches('[disabled],:disabled') ? 0.48 : 1
    const t = clamp(this.position.value)
    const press = clamp(this.reveal.value)
    const grow = Math.min(1.06, Math.max(0, this.growth.value))
    const hover = clamp(this.hover.value)
    const pull = this.pull.value * (segmented ? 4 : 5)
    const dx = vertical ? 0 : pull
    const dy = vertical ? pull : 0
    const thumbWidth = sliderWidth(box.width, box.height)
    const inset = thumbWidth * (0.45 - 0.16 * press)
    const size = cells?.length
      ? optionBox(this.position.value, this.extent.value, vertical, rtl, box)
      : {
          x: Math.max(inset, Math.min(box.width - inset, (rtl ? 1 - t : t) * box.width)),
          y: box.height / 2,
          width: thumbWidth,
          height: Math.min(24, box.height * 0.6),
        }
    // The iOS tab lens keeps its centre on the selected cell. Its body grows
    // around that centre while it travels or opens under a long press.
    const centerX = size.x + dx
    const centerY = size.y + dy
    if (state.pointer || (!press && !hover)) this.contactPoint = state.pointer
    const glow = clamp(this.arrival.value)
    const point: SelectionState['pointer'] = glow > 0 ? [centerX, centerY] : this.contactPoint
    const intensity = Math.max(press, 0.4 * hover, glow)
    const restFrost = material.restFrost ?? (segmented ? 0.46 : 0.32)
    const rail: Lens = {
      ...box,
      layer: 'track',
      merge: 0,
      strength: 0,
      highlight: 0,
      innerShadow: 0,
      outerShadow: 0,
      blur: 0,
      tint: segmented || material.tint
        ? box.tint
        : [0.58, 0.62, 0.68, material.tintOpacity ?? 0.42],
    }
    rail.tint[3] *= opacity
    if (segmented) {
      const length = vertical ? box.height : box.width
      const breadth = vertical ? box.width : box.height
      const expansion = (state.tabs ? 3 : Math.min(16, breadth * 0.3, length * 0.12)) * press
      const width = box.width * (1 + expansion / length)
      const height = box.height * (1 + expansion / length)
      if (vertical) rail.radius = Math.min(rail.radius, size.height / 2 + 4)
      const base: Lens = {
        ...rail,
        // Tab bars frost the scene once. Only the indicator samples the composited bar.
        layer: state.tabs ? undefined : 'thumb',
        x: box.x + dx + (box.width - width) / 2,
        y: box.y + dy + (box.height - height) / 2,
        width,
        height,
        strength: box.strength * 0.9,
        thickness: Math.min(box.thickness, breadth * 0.32),
        blur: state.tabs ? box.blur : 0,
        softening: 1.25 + box.blur * 0.5,
        highlight: box.highlight * (state.tabs ? 1 : 0.8 + 0.2 * press) * opacity,
        innerShadow: box.innerShadow * 0.45,
        outerShadow: box.outerShadow * opacity,
        interaction: contactAt(
          point, box.width / 2 + dx, box.height / 2 + dy, width, height, intensity,
        ),
      }
      lenses.push(base)
      if (!cells?.length) return
      const origin = this.preview?.origin
      if (origin !== undefined && grow < 1) {
        const old = optionTarget(cells, origin)
        const previous = optionBox(old.center, old.extent, vertical, rtl, box)
        lenses.push({
          ...rail,
          width: previous.width,
          height: previous.height,
          x: box.x + previous.x + dx - previous.width / 2,
          y: box.y + previous.y + dy - previous.height / 2,
          tint: [active[0], active[1], active[2], restFrost * opacity * (1 - grow)],
        })
      }
    } else {
      const height = Math.min(6, box.height * 0.16)
      rail.height = height
      rail.y = box.y + (box.height - height) / 2
      lenses.push(rail)
      // Both halves share one pill contour, with a straight cut under the lens.
      if (t > 0)
        lenses.push({
          ...rail,
          fill: direction * t,
          tint: [active[0], active[1], active[2], opacity],
        })
    }
    const scale = param(el, 'press-scale', segmented ? 1.35 : 1.5, 1, 1.8) - 1
    const stretch = param(el, 'spring-stretch', state.tabs ? 0.09 : 0.14, 0, 0.25)
    const roll = direction * this.momentum.value
    const strain = stretch * Math.abs(roll) * press
    const opening = this.horizontal.value
    const extra = state.tabs ? Math.min(16, size.width * 0.12) : size.width * 0.12
    const width = grow * (size.width + opening * (segmented ? extra : size.width * scale * 1.12)) *
      (1 + (vertical ? -0.43 : 1) * strain + (segmented ? 0 : 0.025 * hover))
    const height = grow * size.height * (1 + scale * (segmented ? opening : this.vertical.value)) *
      (1 + (vertical ? 1 : -0.43) * strain + (segmented ? 0 : 0.04 * hover))
    let tabInk: Lens['tabInk']
    if (cells?.length) {
      const color = el.getAttribute('active-color') ?? ''
      const ink = /^#([\da-f]{3}|[\da-f]{6})$/i.test(color) ? color : ''
      const lens = {
        x: centerX - width / 2, y: centerY - height / 2,
        width, height, radius: box.radius,
      }
      tabInk = this.tabs?.prepare(state.labels!, bounds, ink, { ...box, x: box.x + dx, y: box.y + dy }, lens,
        press > 0.01 && grow > 0.015 && state.position >= 0)
      paintLabels(state, cells, this.position.value, grow, press, pull, vertical ? height : width, direction, ink,
        this.tabs)
    }
    if (state.position < 0 || grow < 0.015 || !width || !height) return
    if (!segmented)
      state.thumb = {
        position: 0.5 + direction * (centerX / box.width - 0.5),
        halfWidth: width / 2,
      }
    const frost = restFrost * (1 - press)
    // The resting tab is a flat tint. The rim appears as the lens lifts.
    const clarity = segmented ? press : 1 - frost
    const tint: Lens['tint'] = segmented
      ? [active[0], active[1], active[2], frost * opacity]
      : [1, 1, 1, frost * opacity]
    const optical = segmented && !state.tabs ? 0.2 + 0.8 * clarity : clarity
    // Scale the tab bevel with the resting cell, including a lens budding
    // under a long press. Explicit optical settings remain in CSS pixels.
    const tabHeight = size.height * grow
    const depth = state.tabs && material.strength === undefined ? tabHeight * 0.416 : box.strength * grow
    const rim = state.tabs && material.thickness === undefined ? tabHeight * 0.244 : box.thickness
    // The red and blue rays spread by 4.2% of the bend on either side.
    const dispersion = state.tabs && material.dispersion === undefined ? depth * 0.084 : box.dispersion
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
      strength: depth * optical,
      thickness: Math.min(rim * (state.tabs ? 0.6 + 0.4 * press : 0.78 + 0.22 * press), height * 0.47),
      dispersion: dispersion * clarity,
      // Reflections can reuse the same blurred stage texture as the bar.
      blur: tabInk ? box.blur : 0,
      softening: (state.tabs ? 0 : box.blur) * (1 - press) + (segmented ? 0 : 1.8 * frost),
      magnification: (material.magnification ?? (state.tabs ? 0.16 : segmented ? 0.14 : 0.49)) * clarity,
      highlight: box.highlight * optical * opacity,
      innerShadow: box.innerShadow * optical * opacity,
      outerShadow: box.outerShadow * opacity * (0.24 + 0.76 * clarity),
      tint,
      frost: segmented ? 0 : frost,
      polish: clarity,
      drift: roll * stretch,
      interaction: contactAt(point, centerX, centerY, width, height, intensity),
    })
  }
}
