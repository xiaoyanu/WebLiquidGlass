// Only material attributes cascade. Geometry, behaviour and form state stay local.
const fields = {
  strength: ['strength', 120],
  thickness: ['thickness', 160],
  blurRadius: ['blur-radius', 24],
  dispersion: ['dispersion', 12],
  lightAngle: ['light-angle', 360],
  highlight: ['highlight', 1],
  innerShadow: ['inner-shadow', 1],
  outerShadow: ['outer-shadow', 1],
  tint: ['tint', 'color'],
  tintOpacity: ['tint-opacity', 1],
  activeTint: ['active-tint', 'color'],
  reflection: ['reflection', 1],
  restFrost: ['rest-frost', 1],
  magnification: ['magnification', 1],
} as const

type Key = keyof typeof fields
type Value<K extends Key> = (typeof fields)[K][1] extends 'color' ? `#${string}` : number
export type Material = { [K in Key]?: Value<K> }
/** A partial update. Use null to remove one global default. */
export type LiquidGlassConfig = { [K in Key]?: Value<K> | null }

const keys = Object.keys(fields) as Key[]
const listeners = new Set<() => void>()
let defaults: Material = {}

export function observeMaterial(refresh: () => void, signal: AbortSignal) {
  listeners.add(refresh)
  signal.addEventListener('abort', () => listeners.delete(refresh), { once: true })
}

function parse(key: Key, value: unknown) {
  const limit = fields[key][1]
  if (limit === 'color') {
    return typeof value === 'string' && /^#([\da-f]{3}|[\da-f]{6})$/i.test(value) ? value : undefined
  }
  if (typeof value !== 'number' || !Number.isFinite(value)) return
  return key === 'lightAngle' ? value % 360 : Math.min(limit, Math.max(0, value))
}

function publish(next: Material) {
  if (typeof window === 'undefined' || keys.every(key => defaults[key] === next[key])) return
  defaults = next
  for (const refresh of listeners) refresh()
}

/** Update existing and future stages, without changing their DOM attributes. */
export function configure(options: LiquidGlassConfig) {
  const next = { ...defaults }
  for (const [name, value] of Object.entries(options)) {
    if (!Object.hasOwn(fields, name)) throw new TypeError(`Unknown glass option: ${name}`)
    const key = name as Key
    if (value === undefined) continue
    if (value === null) {
      delete next[key]
      continue
    }
    const parsed = parse(key, value)
    if (parsed === undefined) throw new TypeError(`Invalid glass option: ${name}`)
    Object.assign(next, { [key]: parsed })
  }
  publish(next)
}

/** Clear global overrides. Stage and component attributes are unaffected. */
export function reset() {
  publish({})
}

// Read the stage once per frame, then overlay only the attributes on each lens.
export function resolveMaterial(el: Element, parent = defaults): Material {
  let result = parent
  for (const key of keys) {
    const [attr, limit] = fields[key]
    const raw = el.getAttribute(attr)?.trim()
    if (!raw) continue
    const value = parse(key, limit === 'color' ? raw : +raw)
    if (value === undefined) continue
    if (result === parent) result = { ...parent }
    Reflect.set(result, key, value)
  }
  return result
}
