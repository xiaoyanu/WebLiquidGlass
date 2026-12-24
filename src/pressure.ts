import { lensSelector, param } from './spring.js'

// Keep the pressure point in client space so a moving lens can pass under it.
// The stage owns the only frame loop. A stationary finger needs no new frames.
export function createPressure(stage: HTMLElement, signal: AbortSignal, schedule: () => void) {
  type Touch = { id: number; x: number; y: number; released?: number }
  const points = new Map<HTMLElement, Touch>()
  const reduced = matchMedia('(prefers-reduced-motion: reduce)')
  function release(id?: number) {
    for (const [el, touch] of points) {
      if (touch.released !== undefined || (id !== undefined && touch.id !== id)) continue
      touch.released = performance.now()
      if (el.hasPointerCapture(touch.id)) el.releasePointerCapture(touch.id)
      schedule()
    }
  }
  stage.addEventListener('pointerdown', event => {
    if (event.defaultPrevented || event.button || !event.isPrimary || reduced.matches || !(event.target instanceof Element)) return
    const el = event.target.closest<HTMLElement>(lensSelector)
    if (!el?.matches('liquid-glass[pressure]:not([disabled])') || el.closest('liquid-glass-stage') !== stage ||
        !param(el, 'pressure', 0, 0, 1)) return
    const control = event.target.closest('a,button,input,select,textarea,label,[contenteditable],[tabindex],[role=button]')
    if (control && el !== control && el.contains(control)) return
    points.set(el, { id: event.pointerId, x: event.clientX, y: event.clientY })
    el.setPointerCapture(event.pointerId)
    schedule()
  }, { signal })
  stage.addEventListener('pointermove', event => {
    for (const touch of points.values()) {
      if (touch.id !== event.pointerId || touch.released !== undefined) continue
      touch.x = event.clientX
      touch.y = event.clientY
      schedule()
    }
  }, { signal })
  for (const type of ['pointercancel', 'pointerup', 'lostpointercapture'] as const)
    stage.addEventListener(type, event => release(event.pointerId), { signal, capture: true })
  window.addEventListener('blur', () => release(), { signal })
  window.addEventListener('keydown', event => { if (event.key === 'Escape') release() }, { signal })
  document.addEventListener('visibilitychange', () => { if (document.hidden) release() }, { signal })
  signal.addEventListener('abort', () => points.clear(), { once: true })
  return (time: number) => {
    for (const [el, touch] of points) {
      if (reduced.matches || el.hasAttribute('disabled') || !param(el, 'pressure', 0, 0, 1) || el.closest('liquid-glass-stage') !== stage ||
          (touch.released !== undefined && time - touch.released >= 240)) {
        if (el.hasPointerCapture(touch.id)) el.releasePointerCapture(touch.id)
        points.delete(el)
      } else if (touch.released !== undefined) schedule()
    }
    if (!points.size) return
    return (el: HTMLElement, box: DOMRect): [number, number, number] | undefined => {
      const touch = points.get(el)
      if (!touch) return
      const elapsed = touch.released === undefined ? 0 : Math.max(0, time - touch.released)
      const amount = param(el, 'pressure', 0, 0, 1) * (1 - elapsed / 240) ** 2
      return [2 * (touch.x - box.left) / box.width - 1, 2 * (touch.y - box.top) / box.height - 1, amount]
    }
  }
}
