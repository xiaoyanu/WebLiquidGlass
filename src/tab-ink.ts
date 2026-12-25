// Only the portion inside the moving lens is drawn by WebGL. Keep the live
// slotted content outside it, including focus, accessibility and hit testing.
export interface TabInk {
  canvas: HTMLCanvasElement
  version: number
  x: number
  y: number
  width: number
  height: number
}

const icons = new WeakMap<SVGSVGElement, { key: string; image: HTMLImageElement }>()

function loadIcon(icon: SVGSVGElement, color: string, width: number, height: number) {
  // The standalone SVG image has no access to the page's stylesheets.
  const style = getComputedStyle(icon)
  const paint = (value: string) => value === style.color ? color : value
  const presentation = {
    color, fill: paint(style.fill), stroke: paint(style.stroke), strokeWidth: style.strokeWidth,
    strokeLinecap: style.strokeLinecap, strokeLinejoin: style.strokeLinejoin,
  }
  const key = [JSON.stringify(presentation), width, height, icon.outerHTML].join('|')
  const cached = icons.get(icon)
  if (cached?.key === key) return cached.image
  const copy = icon.cloneNode(true) as SVGSVGElement
  Object.assign(copy.style, presentation)
  if (!copy.hasAttribute('viewBox')) copy.setAttribute('viewBox', `0 0 ${width} ${height}`)
  copy.setAttribute('width', String(width * 2))
  copy.setAttribute('height', String(height * 2))
  const image = new Image()
  image.onload = () => icon.dispatchEvent(new Event('liquid-slide', { bubbles: true }))
  image.src = 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(new XMLSerializer().serializeToString(copy))
  icons.set(icon, { key, image })
  return image
}

// Leave a pill-shaped opening in the DOM label, in its own coordinates.
function opening(x: number, y: number, w: number, h: number, r: number) {
  const arc = `a${r} ${r} 0 0 1`
  return `path(evenodd, "M-8192 -8192h16384v16384h-16384Z M${x + r} ${y} h${w - 2 * r}
    ${arc} ${r} ${r} v${h - 2 * r} ${arc} ${-r} ${r} h${2 * r - w}
    ${arc} ${-r} ${-r} v${2 * r - h} ${arc} ${r} ${-r}Z")`.replace(/\s+/g, ' ')
}

type Box = { x: number; y: number; width: number; height: number }

export class TabLabels {
  private canvas = document.createElement('canvas')
  private key = ''
  private version = 0
  private painted = new Set<HTMLElement>()

  has(item: HTMLElement) {
    return this.painted.has(item)
  }

  prepare(
    items: HTMLElement[], bounds: DOMRect, ink: string, rail: Box,
    lens: Box & { radius: number }, moving: boolean,
  ): TabInk | undefined {
    this.painted.clear()
    const entries = []
    const clips = new Map<HTMLElement, string>()
    const { width, height } = bounds
    const enabled = moving && !matchMedia('(forced-colors: active)').matches
    for (const item of items) {
      const label = item.shadowRoot?.querySelector('span')
      if (!label) continue
      const icon = item.querySelector(':scope > svg[slot=icon]')
      const simple = !item.childElementCount || (icon instanceof SVGSVGElement && item.childElementCount === 1)
      const color = ink || getComputedStyle(item).color
      const rect = icon?.getBoundingClientRect()
      const image = icon instanceof SVGSVGElement && rect?.width && rect.height
        ? loadIcon(icon, color, rect.width, rect.height) : undefined
      if (!enabled || !simple || item.hasAttribute('disabled') ||
        (icon && (!image?.complete || !image.naturalWidth))) {
        clips.set(label, '')
        continue
      }
      const cell = item.getBoundingClientRect()
      const span = label.getBoundingClientRect()
      const cx = cell.left + cell.width / 2 - bounds.left
      const cy = cell.top + cell.height / 2 - bounds.top
      const x = cx - span.width / 2
      const y = cy - span.height / 2
      const style = getComputedStyle(item)
      const text = Array.from(item.childNodes)
        .filter((node) => node.nodeType === Node.TEXT_NODE)
        .map((node) => node.textContent).join('').trim()
      const font = `${style.fontStyle} ${style.fontWeight} ${style.fontSize} ${style.fontFamily}`
      const iconBox = rect && [x + rect.left - span.left, y + rect.top - span.top, rect.width, rect.height] as const
      const textY = y + span.height - parseFloat(getComputedStyle(label).lineHeight) / 2
      entries.push({ cx, cy, textY, text, color, font, image, iconBox, src: image?.src })
      this.painted.add(item)
      // Both the lens and the label are relative to the tab bar. A stage
      // centred in a page (or scrolled off the top) has its own origin.
      const left = lens.x - x
      const top = lens.y - y
      clips.set(label, left >= span.width || top >= span.height ||
        left + lens.width <= 0 || top + lens.height <= 0
        ? ''
        : opening(left, top, lens.width, lens.height, Math.min(lens.radius, lens.width / 2, lens.height / 2)))
    }
    // Finish all geometry reads before changing any label styles.
    for (const [label, clip] of clips) label.style.clipPath = clip
    if (!entries.length) return
    // Cache the full strip independently of the glass position. A drag only
    // changes the sampling coordinates, never the label texture.
    const key = JSON.stringify([width, height, entries])
    if (key !== this.key) {
      this.canvas.width = Math.ceil(width * 2)
      this.canvas.height = Math.ceil(height * 2)
      const ctx = this.canvas.getContext('2d')!
      ctx.scale(this.canvas.width / width, this.canvas.height / height)
      ctx.textAlign = 'center'
      ctx.textBaseline = 'middle'
      for (const { cx, textY, text, color, font, image, iconBox } of entries) {
        if (image && iconBox) ctx.drawImage(image, ...iconBox)
        ctx.font = font
        ctx.fillStyle = color
        ctx.fillText(text, cx, textY)
      }
      this.version++
      this.key = key
    }
    // The canvas contains the complete tab-bar label strip. Its origin is the
    // same stage-space origin as the rail, so the shader can sample it directly
    // while the lens travels across the bar.
    return { canvas: this.canvas, version: this.version, x: rail.x, y: rail.y,
      width: rail.width, height: rail.height }
  }
}
