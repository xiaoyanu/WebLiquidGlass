import type { DetailedHTMLProps, HTMLAttributes } from 'react'
import type {
  LiquidGlassStageElement,
  LiquidGlassElement,
  LiquidButtonElement,
  LiquidSwitchElement,
  LiquidSliderElement,
  LiquidSegmentedElement,
  LiquidSegmentElement,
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
type Selection<T extends HTMLElement> = Omit<Glass<T>, 'merge-distance' | 'merge-group'> & {
  spring?: 'press' | 'none'
  disabled?: boolean
  'active-tint'?: `#${string}`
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
  'liquid-slider': Selection<LiquidSliderElement> & {
    min?: Size
    max?: Size
    step?: Size | 'any'
    'rest-frost'?: Size
    value?: Size
  }
  'liquid-segmented': Selection<LiquidSegmentedElement> & { value?: string }
  'liquid-segment': DetailedHTMLProps<
    HTMLAttributes<LiquidSegmentElement>,
    LiquidSegmentElement
  > & {
    value: string
    disabled?: boolean
  }
}
declare module 'react' {
  namespace JSX {
    interface IntrinsicElements extends Elements {}
  }
}
