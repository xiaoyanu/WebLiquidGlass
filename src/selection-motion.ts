import { Axis, param } from './spring.js'
import { optionCells, sliderWidth, type SelectionState } from './selection.js'
import { contactAt, type Lens } from './renderer.js'

const clamp = (value: number) => Math.min(1, Math.max(0, value))
function place(axis: Axis, value: number) {
  axis.value = value
  axis.velocity = 0
}

type Cells = ReturnType<typeof optionCells>

// The centre crosses a cell boundary at its actual edge. The width interpolates
// between neighbours so an interrupted trip never snaps to the new size.
function optionBox(cells: Cells, t: number, vertical: boolean, rtl: boolean, box: Lens) {
  const index = t * (cells.length - 1)
  const nearest = Math.round(index)
  const { center, length } = cells[nearest]
  const offset = center + (index - nearest) * length
  const left = Math.floor(index)
  const a = cells[left].length
  const b = cells[Math.ceil(index)].length
  const extent = a + (b - a) * (index - left)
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
  t: number,
  grow: number,
  press: number,
  pull: number,
  extent: number,
  direction: number,
  ink: string,
) {
  const axis = state.vertical ? 'Y' : 'X'
  const index = t * (cells.length - 1)
  const nearest = Math.round(index)
  const center = cells[nearest].center + (index - nearest) * cells[nearest].length
  state.labels?.forEach((item, i) => {
    const label = item.shadowRoot?.querySelector('span')
    if (!label) return
    const enabled = !item.hasAttribute('disabled') && state.position >= 0
    const weight = enabled ? clamp(1 - Math.abs(i - index)) * clamp(grow) : 0
    const scale = 1 + (state.tabs ? 0.16 : 0.1) * weight * press
    label.style.transform = `translate${axis}(${pull.toFixed(2)}px) scale(${scale.toFixed(3)})`
    label.style.opacity = String(0.82 + 0.18 * weight)
    // Sweep across plain text without cloning user content. Rich labels and
    // icons inherit an interpolated foreground colour from the same lens.
    const colored = enabled && !!ink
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
      this.travelling = false
      for (const axis of [
        this.reveal,
        this.horizontal,
        this.vertical,
        this.momentum,
        this.pull,
        this.hover,
        this.arrival,
      ])
        place(axis, 0)
      this.last = 0
      return
    }
    const speed = Math.sqrt(param(el, 'spring-stiffness', 420, 100, 900))
    const damping = param(el, 'spring-damping', 0.7, 0.3, 1)
    const segmented = !!state.labels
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
      (segmented ? 0.06 / Math.max(1, (state.labels?.length ?? 1) - 1) : 0.018)
    if (this.travelling && !travelling && !held && !closing) this.arrival.velocity = 65
    this.travelling = travelling && !held && !closing
    const glowing = this.arrival.advance(0, dt, 26, 1, 0.001)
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
      moving || rolling || pulling || hovering || appearing || revealing || glowing || x || y ? time : 0
    if (this.last) schedule()
  }

  draw(
    el: Element,
    state: SelectionState,
    box: Lens,
    active: Lens['tint'],
    lenses: Lens[],
    bounds: DOMRect,
  ) {
    const segmented = !!state.labels
    const vertical = !!state.vertical
    const rtl = !vertical && getComputedStyle(el).direction === 'rtl'
    const direction = rtl ? -1 : 1
    const cells = state.labels && optionCells(state.labels, bounds, vertical, rtl)
    const opacity = el.hasAttribute('disabled') ? 0.48 : 1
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
      ? optionBox(cells, t, vertical, rtl, box)
      : {
          x: Math.max(inset, Math.min(box.width - inset, (rtl ? 1 - t : t) * box.width)),
          y: box.height / 2,
          width: thumbWidth,
          height: Math.min(24, box.height * 0.6),
        }
    const centerX = size.x + dx
    const centerY = size.y + dy
    if (state.pointer || (!press && !hover)) this.contactPoint = state.pointer
    const glow = clamp(this.arrival.value)
    const point: SelectionState['pointer'] = glow > 0 ? [centerX, centerY] : this.contactPoint
    const intensity = Math.max(press, 0.4 * hover, glow)
    const defaultFrost = state.tabs ? 0.26 : segmented ? 0.18 : 1
    const restFrost = param(el, 'rest-frost', defaultFrost, 0, 1)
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
      const length = vertical ? box.height : box.width
      const breadth = vertical ? box.width : box.height
      const expansion = Math.min(16, breadth * 0.3, length * 0.12) * press
      const width = box.width * (1 + expansion / length)
      const height = box.height * (1 + expansion / length)
      if (vertical) rail.radius = Math.min(rail.radius, size.height / 2 + 4)
      lenses.push({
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
        highlight: box.highlight * (state.tabs ? 1 : 0.36 + 0.2 * press) * opacity,
        innerShadow: box.innerShadow * 0.45,
        outerShadow: state.tabs ? box.outerShadow * opacity : 0,
        interaction: contactAt(
          point, box.width / 2 + dx, box.height / 2 + dy, width, height, intensity,
        ),
      })
      if (!cells?.length) return
      const origin = this.preview?.origin
      if (origin !== undefined && grow < 1) {
        const previous = optionBox(cells, origin, vertical, rtl, box)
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
    const stretch = param(el, 'spring-stretch', 0.14, 0, 0.25)
    const roll = direction * this.momentum.value
    const strain = stretch * Math.abs(roll) * press
    const swell = scale * this.horizontal.value
    const width =
      grow *
      (size.width + swell * (segmented ? size.height : size.width * 1.12)) *
      (1 + (vertical ? -0.43 : 1) * strain + 0.025 * hover)
    const height =
      grow *
      size.height *
      (1 + scale * this.vertical.value) *
      (1 + (vertical ? 1 : -0.43) * strain + 0.04 * hover)
    if (cells?.length) {
      const color = el.getAttribute('active-color') ?? ''
      const ink = /^#([\da-f]{3}|[\da-f]{6})$/i.test(color) ? color : ''
      paintLabels(state, cells, t, grow, press, pull, vertical ? height : width, direction, ink)
    }
    if (state.position < 0 || grow < 0.015 || !width || !height) return
    if (!segmented)
      state.thumb = {
        position: 0.5 + direction * (centerX / box.width - 0.5),
        halfWidth: width / 2,
      }
    const frost = restFrost * (1 - press)
    // The segmented pill sits flat at rest. Tabs keep a polished rim on the frosted base.
    const clarity = segmented && !state.tabs ? press : 1 - frost
    const tint: Lens['tint'] = segmented
      ? [active[0], active[1], active[2], frost * opacity]
      : [1, 1, 1, frost * opacity]
    const optical = segmented ? 0.2 + 0.8 * clarity : clarity
    lenses.push({
      ...box,
      layer: 'thumb',
      merge: 0,
      width,
      height,
      x: box.x + centerX - width / 2,
      y: box.y + centerY - height / 2,
      vertical,
      strength: box.strength * optical * grow,
      thickness: Math.min(box.thickness * (0.78 + 0.22 * press), height * 0.47),
      dispersion: box.dispersion * clarity,
      blur: 0,
      softening: (state.tabs ? 0 : box.blur) * (1 - press) + (segmented ? 0 : 1.8 * frost),
      magnification: param(el, 'magnification', segmented ? 0.14 : 0.49, 0, 1) * clarity,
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
