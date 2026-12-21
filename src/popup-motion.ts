import type { Lens, PanelLens } from './renderer.js'

export type LiquidOpening = 'stretch' | 'morph' | 'grow'
export const popupStages = new WeakMap<Element, () => boolean>()

const mix = (a: number, b: number, t: number) => a + (b - a) * t
const smooth = (n: number) => {
  const t = Math.max(0, Math.min(1, n))
  return t * t * (3 - 2 * t)
}

// A single reversible timeline drives the glass and the slotted content.
// The DOM panel keeps its final layout so focusing an option cannot move it.
export class PopupMotion {
  private clock?: Animation
  private anchor?: HTMLElement
  private mode: LiquidOpening = 'morph'
  private reduced = matchMedia('(prefers-reduced-motion: reduce)')
  private content: HTMLElement
  private trigger: HTMLElement

  constructor(
    private host: HTMLElement,
    private panel: HTMLElement,
    private canvas: HTMLCanvasElement,
    private dismissed: () => void,
  ) {
    this.content = panel.querySelector('[part=content]')!
    this.trigger = host.shadowRoot!.querySelector('[name=trigger], [part=trigger]')!
  }

  private invalidate() {
    this.host.dispatchEvent(new Event('liquid-slide', { bubbles: true }))
  }

  finish = () => {
    if (!this.clock) return
    this.stop()
    if (!this.host.hasAttribute('open')) this.dismissed()
    this.invalidate()
  }

  stop() {
    if (!this.clock) return
    this.reduced.removeEventListener('change', this.finish)
    this.clock.onfinish = null
    this.clock.cancel()
    this.clock = undefined
    this.anchor = undefined
    this.panel.removeAttribute('data-motion')
    this.canvas.removeAttribute('style')
    this.content.removeAttribute('style')
    this.trigger.style.removeProperty('--liquid-trigger-opacity')
  }

  play(anchor: HTMLElement | undefined, opening: boolean) {
    const stage = this.host.closest('liquid-glass-stage')
    if (!anchor || !stage || !popupStages.get(stage)?.() || this.reduced.matches ||
        matchMedia('(forced-colors: active)').matches) {
      this.stop()
      return false
    }
    this.anchor = anchor
    if (!this.clock) {
      const requested = this.host.getAttribute('opening')
      this.mode = requested === 'stretch' || requested === 'grow' || requested === 'morph'
        ? requested : this.host.localName === 'liquid-select' ? 'stretch'
          : this.host.localName === 'liquid-menu' ? 'grow' : 'morph'
      this.panel.setAttribute('data-motion', '')
      const duration = this.mode === 'stretch' ? 360 : 320
      this.clock = this.panel.animate([{}, {}], { duration, fill: 'both' })
      this.clock.currentTime = opening ? 0 : duration
      this.reduced.addEventListener('change', this.finish)
    }
    const clock = this.clock
    clock.playbackRate = opening ? 1 : -1.4
    clock.onfinish = () => {
      if (clock.playState === 'finished') this.finish()
    }
    clock.play()
    this.invalidate()
    return true
  }

  draw(target: PanelLens, bounds: DOMRect, schedule: () => void) {
    if (!this.clock || !this.anchor) return target
    if (this.clock.playState === 'running') schedule()
    const a = this.anchor.getBoundingClientRect()
    if (!a.width || !a.height) {
      this.finish()
      return target
    }
    const t = this.clock.effect!.getComputedTiming().progress ?? 0
    const anchor: Lens = {
      ...target, x: a.left - bounds.left, y: a.top - bounds.top,
      width: a.width, height: a.height, radius: Math.min(a.width, a.height) / 2,
      thickness: 10, strength: 9,
    }
    const up = target.y < anchor.y
    const sign = up ? -1 : 1
    const stretch = this.mode === 'stretch'
    const grow = this.mode === 'grow'
    const reveal = smooth((t - (grow ? 0.45 : 0.39)) / 0.4)
    this.content.style.opacity = String(reveal)
    this.content.style.pointerEvents = reveal < 0.2 ? 'none' : ''
    if (!stretch) {
      const opacity = smooth((t - (grow ? 0.2 : 0.34)) / 0.22)
      this.trigger.style.setProperty('--liquid-trigger-opacity', String(opacity))
    }
    // Throw the leading edge ahead of the body for grow. A morph instead
    // holds its near edge at the button as the opposite edge unfolds.
    const settle = Math.sin(Math.PI * smooth((t - 0.5) / 0.5))
    const size = smooth(t / (grow ? 0.68 : 0.61)) + 0.025 * settle
    const width = mix(anchor.width, target.width, size)
    const height = mix(anchor.height, target.height, size)
    const x = mix(anchor.x, target.x, size)
    const near = anchor.y + (up ? 0 : anchor.height)
    const end = target.y + (up ? target.height : 0)
    const throwBy = grow ? smooth(t / 0.52) : size
    const lead = mix(near, end + sign * target.height, throwBy) + sign * 4 * settle
    const y = grow ? lead - (up ? 0 : height)
      : mix(anchor.y + (up ? anchor.height : 0), end, smooth(t / 0.73)) - (up ? height : 0)
    const body = {
      ...target, x, y, width, height, radius: mix(anchor.radius, target.radius, size),
      strength: mix(anchor.strength, target.strength, size),
      thickness: mix(anchor.thickness, target.thickness, size),
    }
    if (stretch) {
      // Pull a lobe out of the facing edge, then recoil when the neck breaks.
      const pull = smooth(t / 0.45)
      const snap = Math.sin(Math.PI * smooth((t - 0.52) / 0.44))
      const edge = mix(near - sign * anchor.height, end, pull) + sign * snap * 4
      body.y = edge - (up ? height : 0)
    }
    // Move the content with the near edge. Clip in the translated content's
    // coordinates, including when the spring takes the edge past its target.
    const dy = (body.y - target.y + (up ? height - target.height : 0)) * (1 - reveal)
    const dx = (body.x - target.x + (width - target.width) / 2) * (1 - reveal)
    this.content.style.translate = dx + 'px ' + dy + 'px'
    const inset = [
      body.y - target.y - dy, target.x + dx + target.width - body.x - width,
      target.y + dy + target.height - body.y - height, body.x - target.x - dx,
    ].map(n => Math.max(0, n) + 'px').join(' ')
    this.content.style.clipPath = 'inset(' + inset + ' round ' + body.radius + 'px)'
    const surface = stretch && t < 0.56 ? bridge(body, anchor, up, t) : body
    const css = this.canvas.style
    css.left = surface.x - target.x + 'px'
    css.top = surface.y - target.y + 'px'
    css.width = surface.width + 'px'
    css.height = surface.height + 'px'
    // Keep the label in the trigger's own layer. Only its facing lip needs
    // replacing by the shared field while the neck is attached.
    const overlap = 5 * smooth(t / 0.3)
    const cut = up ? surface.y + surface.height - near - overlap : near - surface.y - overlap
    css.clipPath = surface !== body
      ? 'inset(' + (up ? '0 0 ' + cut + 'px 0' : cut + 'px 0 0 0') + ')' : ''
    return surface
  }
}

// Reuse the stage's smooth union, including its normals and tint. The third
// circle narrows independently of the two broad, nearly parallel surfaces.
function bridge(body: PanelLens, anchor: Lens, up: boolean, t: number): PanelLens {
  const left = Math.max(anchor.x, body.x)
  const right = Math.min(anchor.x + anchor.width, body.x + body.width)
  if (right <= left) return body
  const cx = (left + right) / 2
  const cy = up ? (anchor.y + body.y + body.height) / 2 : (anchor.y + anchor.height + body.y) / 2
  const release = smooth((t - 0.32) / 0.24)
  const r = mix(Math.min(28, (right - left) * 0.3), 4, release)
  const merge = 6 * (1 - release)
  const neck = { ...anchor, x: cx - r, y: cy - r, width: 2 * r, height: 2 * r, radius: r, merge }
  const x = Math.min(anchor.x, body.x, neck.x) - 5
  const y = Math.min(anchor.y, body.y, neck.y) - 5
  return {
    ...body, x, y,
    width: Math.max(anchor.x + anchor.width, body.x + body.width, cx + r) + 5 - x,
    height: Math.max(anchor.y + anchor.height, body.y + body.height, cy + r) + 5 - y,
    shapes: [{ ...body, merge }, { ...anchor, merge }, neck],
  }
}
