import { COVER_ZONE, defaultStyle, duration, hexToRgb, lightStyle, makeParticles, newFront,
  particleAt, rimLumps, waveFront, type Front, type RGB } from './glass-wave-model.js'
import { WaveRenderer } from './glass-wave-renderer.js'
import type { GlassSource } from './renderer.js'

export type SweepFrom = 'top' | 'bottom' | 'left' | 'right' | 'center'
export interface SweepOptions {
  from?: SweepFrom
  at?: { x: number; y: number }
  colors?: readonly [string, string, string, string]
  work?: PromiseLike<unknown>
  change: () => unknown
  /** Optional full-viewport image to refract. The browser owns the DOM snapshots. */
  source?: GlassSource
}

export function sweepFrom(element: Element, from: SweepFrom = 'top') {
  const r = element.getBoundingClientRect()
  return { from, at: { x: r.left + r.width / 2, y: r.top + r.height / 2 } }
}

let playing = false

// Keep the browser's live new view under the old one. The cut follows the
// same moving stadium as the WebGL front, including its tilt and squash.
function cut(front: Front, k: number, width: number, height: number, flipX: boolean, flipY: boolean) {
  const r = front.radius - COVER_ZONE
  if (r <= 0) return 'none'
  const points = ['0 0', '100% 0', '100% 100%', '0 100%', '0 0']
  const c = Math.cos(front.tilt), s = Math.sin(front.tilt)
  for (let i = 0; i <= 56; i++) {
    const angle = Math.PI * 2 * i / 56
    const u = (Math.sign(Math.cos(angle)) * front.spine + r * Math.cos(angle)) / front.squash
    const v = r * Math.sin(angle)
    const x = (front.ox + c * u - s * v) * k
    const y = (front.oy + s * u + c * v) * k
    points.push((flipX ? width - x : x).toFixed(1) + 'px ' + (flipY ? height - y : y).toFixed(1) + 'px')
  }
  return 'polygon(evenodd,' + points.join(',') + ')'
}

function palette(colors?: SweepOptions['colors']) {
  const mix = (a: RGB, b: RGB, t: number) => a.map((v, i) => v + (b[i] - v) * t) as RGB
  if (colors) {
    const [deep, vivid, light, pale] = colors.map(hexToRgb)
    return { colors: [vivid, light, deep, pale, vivid, mix(light, pale, .5), mix(vivid, deep, .5)],
      ahead: pale, behind: deep }
  }
  const sample = (t: number) => [.3868, .4775, .9051].map((a, i) => 255 * Math.max(0, Math.min(1,
    a + [.3987, .2431, .0931][i] * Math.cos(2 * Math.PI * (.5 * t + [.4333, .0268, .7671][i]))))) as RGB
  return { colors: Array.from({ length: 7 }, (_, i) => sample(i / 7)),
    ahead: mix(sample(.2), [255, 255, 255], .45), behind: mix(sample(.7), [0, 0, 0], .3) }
}

// A false return leaves the caller in charge of the change (SSR, reduced
// motion, no view transitions or WebGL, or a transition already in progress).
export function sweepPage(options: SweepOptions): boolean {
  if (typeof document === 'undefined' || playing || document.hidden ||
      !document.startViewTransition || matchMedia('(prefers-reduced-motion: reduce)').matches) return false
  if (options.colors && (options.colors.length !== 4 || options.colors.some(c => !/^#[a-f\d]{6}$/i.test(c))))
    throw new TypeError('Expected four #rrggbb colours')
  const canvas = document.createElement('canvas')
  const renderer = new WaveRenderer(canvas, { alpha: true })
  if (!renderer.ok) return false
  try { renderer.check() } catch { renderer.dispose(); return false }
  playing = true
  const style = document.createElement('style')
  const cleanup = () => {
    playing = false
    canvas.remove()
    style.remove()
    renderer.dispose()
  }
  Promise.resolve(options.work).then(async () => {
    const { from = 'top', at = { x: innerWidth / 2, y: innerHeight / 2 } } = options
    const W = innerWidth, H = innerHeight
    if (!W || !H || document.hidden || renderer.lost) return options.change()
    const k = Math.max(.6, Math.min(2.2, Math.sqrt(W * H / (393 * 852))))
    const w = W / k, h = H / k
    const flipX = from === 'right', flipY = from === 'top'
    const horizontal = from === 'left' || flipX
    const base = defaultStyle(from === 'center' ? 'center' : horizontal ? 'horizontal' : 'vertical')
    base.cornerRadius = 0
    base.hairlineWidth /= Math.sqrt(k)
    base.particleSize /= Math.sqrt(k)
    base.palette = palette(options.colors)
    const light = !getComputedStyle(document.body).colorScheme.startsWith('dark')
    const wave = light ? lightStyle(base) : base
    const source = from === 'center' ? { x: at.x / k - 29, y: at.y / k - 29, w: 58, h: 58 }
      : horizontal ? { x: -20, y: 24, w: 40, h: Math.max(1, h - 48) }
      : { x: 24, y: h - 20, w: Math.max(1, w - 48), h: 40 }
    const scale = Math.min(2, devicePixelRatio, renderer.maxTextureSize / Math.max(W, H))
    canvas.width = Math.round(W * scale)
    canvas.height = Math.round(H * scale)
    canvas.ariaHidden = 'true'
    canvas.style.cssText = 'position:fixed;inset:0;width:100%;height:100%;pointer-events:none;z-index:2147483646;view-transition-name:liquid-wave'
    canvas.style.transform = flipX ? 'scaleX(-1)' : flipY ? 'scaleY(-1)' : ''
    renderer.setSize(w, h)
    renderer.setBlur(wave.blur)
    if (options.source) {
      try { renderer.setScreen(options.source, w, h, wave.blur) } catch { renderer.clearScreen('content') }
    }
    style.textContent = `
      @keyframes liquid-hold {from{opacity:1}to{opacity:1}}
      ::view-transition-group(root),::view-transition-group(liquid-wave){animation:liquid-hold 10s linear}
      ::view-transition-old(root),::view-transition-new(root),::view-transition-new(liquid-wave){
        animation:none;mix-blend-mode:normal}
      ::view-transition-old(root){z-index:2}
      ::view-transition-group(liquid-wave){z-index:3}
      ::view-transition-old(liquid-wave){display:none}`
    document.head.append(style)
    document.body.append(canvas)
    const rule = Array.from(style.sheet?.cssRules ?? []).find((r): r is CSSStyleRule =>
      r instanceof CSSStyleRule && r.selectorText === '::view-transition-old(root)')
    const transition = document.startViewTransition(async () => { await options.change() })
    let frame = 0
    let stop: (() => void) | undefined
    const onHide = () => { if (document.hidden) stop?.() }
    document.addEventListener('visibilitychange', onHide)
    try {
      await transition.ready
      if (!rule) return
      const front = newFront(), particles = makeParticles(wave)
      const dots = { data: new Float32Array(particles.length * 3), count: 0 }
      const spot = { x: 0, y: 0, a: 0 }
      const start = performance.now()
      const total = duration(wave)
      let ended = false
      const finish = () => { ended = true; stop?.() }
      void transition.finished.then(finish, finish)
      while (!ended && !document.hidden && !renderer.lost && W === innerWidth && H === innerHeight) {
        const now = await new Promise<number>(resolve => {
          stop = () => resolve(Infinity)
          frame = requestAnimationFrame(resolve)
        })
        const elapsed = Math.max(0, now - start) / 1000
        if (elapsed >= total) break
        waveFront(elapsed / total, source, w, h, wave, null, front)
        rule.style.clipPath = front.hasCleared ? 'inset(100%)' : cut(front, k, W, H, flipX, flipY)
        dots.count = 0
        for (const particle of particles) {
          particleAt(particle, front, source, wave, spot)
          if (spot.a <= .002) continue
          const i = dots.count++ * 3
          dots.data[i] = spot.x
          dots.data[i + 1] = spot.y
          dots.data[i + 2] = Math.floor(particle.size * 10) + Math.min(spot.a, .999)
        }
        renderer.render(front, wave, rimLumps(elapsed, w, h, 0, wave.rimPulse), dots,
          { floor: 0, round: true, same: true, light })
      }
    } finally {
      cancelAnimationFrame(frame)
      document.removeEventListener('visibilitychange', onHide)
      transition.skipTransition()
      await transition.updateCallbackDone
    }
  }).catch(error => window.dispatchEvent(new CustomEvent('liquid-sweep-error', { detail: error }))).finally(cleanup)
  return true
}
