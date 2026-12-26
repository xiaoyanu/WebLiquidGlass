export type GlassTempo = 'default' | 'quick'

export function glassTempo(): GlassTempo {
  return typeof document !== 'undefined' && document.documentElement.dataset.glassTempo === 'quick'
    ? 'quick' : 'default'
}

export function setGlassTempo(value: GlassTempo) {
  if (typeof document === 'undefined') return
  if (value === 'quick') document.documentElement.dataset.glassTempo = value
  else delete document.documentElement.dataset.glassTempo
}

export function quick(el: Element) {
  return (el.closest('[tempo="quick"],[tempo="default"]')?.getAttribute('tempo') ?? glassTempo()) === 'quick'
}
