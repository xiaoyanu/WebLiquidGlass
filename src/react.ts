import type { DetailedHTMLProps, HTMLAttributes } from 'react'
import type {
  LiquidGlassStageElement,
  LiquidGlassElement,
  LiquidButtonElement,
  LiquidSwitchElement,
} from './index.js'
export * from './index.js'

type Size = number | `${number}`
type Glass<T extends HTMLElement> = DetailedHTMLProps<HTMLAttributes<T>, T> & {
  radius?: Size
  strength?: Size
  thickness?: Size
  'blur-radius'?: Size
  dispersion?: Size
  'light-angle'?: Size
  highlight?: Size
  'inner-shadow'?: Size
  'outer-shadow'?: Size
  tint?: `#${string}`
  'tint-opacity'?: Size
  'press-scale'?: Size
  'spring-stiffness'?: Size
  'spring-damping'?: Size
  'spring-stretch'?: Size
  'merge-distance'?: Size
  'merge-group'?: string
}
interface Elements {
  'liquid-glass-stage': DetailedHTMLProps<
    HTMLAttributes<LiquidGlassStageElement>,
    LiquidGlassStageElement
  > & { src?: string; dpr?: Size }
  'liquid-glass': Glass<LiquidGlassElement> & { spring?: 'press' | 'drag' }
  'liquid-button': Glass<LiquidButtonElement> & {
    disabled?: boolean
    loading?: boolean
    'icon-only'?: boolean
    spring?: 'press'
  }
  'liquid-switch': Glass<LiquidSwitchElement> & {
    spring?: 'press'
    disabled?: boolean
    checked?: boolean
    'active-tint'?: `#${string}`
  }
}
declare module 'react' {
  namespace JSX {
    interface IntrinsicElements extends Elements {}
  }
}
