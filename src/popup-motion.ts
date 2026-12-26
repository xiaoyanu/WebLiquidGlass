import { quick } from './tempo.js'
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
  private flex?: Animation
  private rebound?: Animation
  private turn = 0
  private visibility = 0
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
    if (!this.clock) {
      this.stop()
      return
    }
    const landed = this.clock.playState === 'finished' && this.clock.playbackRate < 0 &&
      this.flex && !this.reduced.matches ? this.anchor : undefined
    this.stop()
    if (!this.host.hasAttribute('open')) {
      this.dismissed()
      if (landed?.isConnected && !this.clock) {
        // The glass has already reached the button. Only the button takes the
        // last impulse, so it can be pressed again during the settling tail.
        const away = this.panel.hasAttribute('data-above') ? 1 : -1
        this.rebound = landed.animate([
          { transform: 'none', easing: 'ease-out' },
          { transform: `translateY(${2.4 * away}px) scale(1.04,.94)`, offset: .25, easing: 'ease-in-out' },
          { transform: `translateY(${-away}px) scale(.988,1.025)`, offset: .58, easing: 'ease-in-out' },
          { transform: 'none' },
        ], { duration: 240, composite: 'add' })
        this.rebound.onfinish = () => {
          this.rebound = undefined
          this.invalidate()
        }
      }
    }
    this.invalidate()
  }

  cancelRebound() {
    this.rebound?.cancel()
    this.rebound = undefined
  }

  // Resize and scroll can land during a pull. Measure the layout anchor with
  // only our additive transform detached, keeping the author's own transforms.
  anchorRect(anchor: HTMLElement) {
    const flex = this.flex
    if (!flex || anchor !== this.anchor) return anchor.getBoundingClientRect()
    const effect = flex.effect
    flex.effect = null
    try {
      return anchor.getBoundingClientRect()
    } finally {
      flex.effect = effect
    }
  }

  stop() {
    this.cancelRebound()
    if (!this.clock) return
    this.flex?.cancel()
    this.flex = undefined
    this.reduced.removeEventListener('change', this.finish)
    this.clock.onfinish = null
    this.clock.cancel()
    this.clock = undefined
    this.anchor = undefined
    this.panel.removeAttribute('data-motion')
    this.panel.removeAttribute('data-stretch')
    this.canvas.removeAttribute('style')
    this.content.removeAttribute('style')
    this.trigger.style.removeProperty('--liquid-trigger-opacity')
  }

  play(anchor: HTMLElement | undefined, opening: boolean) {
    const stage = this.host.closest('liquid-glass-stage')
    if (!anchor || !stage || !popupStages.get(stage)?.() || this.reduced.matches ||
        (!opening && this.clock?.currentTime === 0) ||
        matchMedia('(forced-colors: active)').matches) {
      this.stop()
      return false
    }
    this.anchor = anchor
    if (!this.clock) {
      const requested = this.host.getAttribute('opening')
      this.mode = requested === 'stretch' || requested === 'grow' || requested === 'morph'
        ? requested : this.host.matches('liquid-select,liquid-dropdown-menu') ? 'stretch'
          : this.host.localName === 'liquid-menu' ? 'grow' : 'morph'
      this.panel.setAttribute('data-motion', '')
      this.panel.toggleAttribute('data-stretch', this.mode === 'stretch')
      const duration = this.mode === 'stretch' ? 360 : 320
      this.clock = this.panel.animate([{}, {}], { duration, fill: 'both' })
      this.clock.currentTime = opening ? 0 : duration
      this.content.style.opacity = opening ? '0' : '1'
      if (this.mode === 'stretch' && (anchor === this.trigger || anchor.matches('liquid-button-group,liquid-button'))) {
        // A paused additive transform keeps author styles intact. Only the
        // stage advances it, on the same frame as the joining glass.
        this.flex = anchor.animate([], { duration: 1, fill: 'both', composite: 'add' })
        this.flex.pause()
        this.flex.currentTime = 1
      }
      this.reduced.addEventListener('change', this.finish)
    }
    const clock = this.clock
    this.turn = Number(clock.currentTime)
    this.visibility = Number(this.content.style.opacity)
    const duration = Number(clock.effect!.getTiming().duration)
    clock.playbackRate = quick(this.host) ? duration / (opening ? 250 : -200) : opening ? 1 : -1.4
    clock.onfinish = () => {
      if (clock.playState === 'finished') this.finish()
    }
    clock.play()
    this.invalidate()
    return true
  }

  // Sample before the stage measures the trigger. Its DOM and refracting rim
  // occupy the same rectangle, including during the final, panel-free bounce.
  advanceTrigger(schedule: () => void) {
    if (this.rebound) {
      if (this.reduced.matches) this.stop()
      else if (this.rebound.playState === 'running') schedule()
    }
    if (!this.clock || !this.flex) return
    const t = this.clock.effect!.getComputedTiming().progress ?? 0
    const dir = this.panel.hasAttribute('data-above') ? -1 : 1
    const hold = smooth(t / .22) * (1 - smooth((t - .3) / .26))
    const recoil = Math.sin(Math.PI * smooth((t - .46) / .42))
    const dy = dir * (4.5 * hold - 2 * recoil)
    const sx = 1 - .018 * hold + .012 * recoil
    const sy = 1 + .06 * hold - .03 * recoil
    const effect = this.flex.effect as KeyframeEffect
    effect.setKeyframes([{ transform: `translateY(${dy}px) scale(${sx},${sy})`, offset: 1 }])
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
    let reveal = smooth((t - (grow ? 0.45 : 0.39)) / 0.4)
    if (stretch) {
      // Labels leave together in the first 70 ms. The reversible glass path
      // stays independent, including when a user changes direction mid-flight.
      const dt = (Number(this.clock.currentTime) - this.turn) / this.clock.playbackRate
      const opening = this.clock.playbackRate > 0
      reveal = Math.min(smooth((t - .35) / .28), mix(this.visibility, +opening, smooth(dt / 70)))
      this.content.style.setProperty('--arrival', String(t - .46))
    }
    this.content.style.opacity = String(reveal)
    this.content.style.pointerEvents = reveal < 0.2 ? 'none' : ''
    if (!stretch) {
      const opacity = smooth((t - (grow ? 0.2 : 0.34)) / 0.22)
      this.trigger.style.setProperty('--liquid-trigger-opacity', String(opacity))
    }
    // Throw the leading edge ahead of the body for grow. A morph instead
    // holds its near edge at the button as the opposite edge unfolds.
    const settle = Math.sin(Math.PI * smooth((t - 0.5) / 0.5))
    // A critically damped reach evaluated analytically can retrace any frame.
    const size = stretch ? (1 - (1 + 7 * t) * Math.exp(-7 * t)) / (1 - 8 * Math.exp(-7))
      : smooth(t / (grow ? 0.68 : 0.61)) + 0.025 * settle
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
      // The near edge holds on while the far edge travels. Both end inside
      // the original outline, even for an upward or end-aligned list.
      const snap = Math.sin(Math.PI * smooth((t - .47) / .46))
      // Start just inside the facing lip. Starting at the opposite edge would
      // cut two straight sidewalls off at the top of a rounded button.
      const edge = mix(near - sign * 6, end, smooth(t / .4)) + sign * snap * 3
      const far = mix(near, end + sign * target.height, size) + sign * snap * 3
      const tuck = Math.min(anchor.radius, width / 3) * (1 - smooth(t / .4))
      body.x += tuck
      body.width -= 2 * tuck
      body.height = Math.abs(far - edge)
      body.y = Math.min(edge, far)
    }
    // Move the content with the near edge. Clip in the translated content's
    // coordinates, including when the spring takes the edge past its target.
    // Translate labels and the keyboard highlight together, leaving each row's
    // hit area at a constant offset within the list during its staggered fade.
    const lift = stretch ? sign * 5 * (1 - smooth((t - .46) / .38)) : 0
    const dy = (body.y - target.y + (up ? body.height - target.height : 0)) * (1 - reveal) + lift
    const dx = (body.x - target.x + (body.width - target.width) / 2) * (1 - reveal)
    this.content.style.translate = dx + 'px ' + dy + 'px'
    const inset = [
      body.y - target.y - dy, target.x + dx + target.width - body.x - body.width,
      target.y + dy + target.height - body.y - body.height, body.x - target.x - dx,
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
    const cut = up ? surface.y + surface.height - near : near - surface.y
    css.maskImage = surface !== body
      ? `linear-gradient(to ${up ? 'top' : 'bottom'}, transparent ${cut - 9}px, black ${cut - 3}px)` : ''
    return surface
  }
}

// Thin across the gap, never along it. A shrinking circle would leave an
// isolated speck midway between the two surfaces just before separation.
function bridge(body: PanelLens, anchor: Lens, up: boolean, t: number): PanelLens {
  const left = Math.max(anchor.x, body.x)
  const right = Math.min(anchor.x + anchor.width, body.x + body.width)
  if (right <= left) return body
  const cx = (left + right) / 2
  const a = up ? anchor.y : anchor.y + anchor.height
  const b = up ? body.y + body.height : body.y
  const cy = (a + b) / 2
  const release = smooth((t - 0.32) / 0.24)
  const r = Math.max(.01, (right - left) * .37 * (1 - release))
  // Let the overlap disappear inside the button as the last lobe goes in.
  const half = Math.abs(b - a) / 2 + 2 * smooth(t / .2)
  const merge = 7 * smooth(t / .2) * (1 - release)
  const neck = { ...anchor, x: cx - r, y: cy - half, width: 2 * r, height: 2 * half, radius: half, merge }
  const x = Math.min(anchor.x, body.x, neck.x) - 5
  const y = Math.min(anchor.y, body.y, neck.y) - 5
  return {
    ...body, x, y,
    width: Math.max(anchor.x + anchor.width, body.x + body.width, cx + r) + 5 - x,
    height: Math.max(anchor.y + anchor.height, body.y + body.height, cy + half) + 5 - y,
    shapes: [{ ...body, merge }, { ...anchor, merge }, neck],
  }
}
