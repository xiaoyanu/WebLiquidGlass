import type { DetailedHTMLProps, HTMLAttributes } from 'react'
import type {
  LiquidGlassStageElement,
  LiquidGlassElement,
  LiquidButtonElement,
  LiquidCheckboxElement,
  LiquidSwitchElement,
  LiquidSliderElement,
  LiquidSegmentedElement,
  LiquidSegmentElement,
  LiquidTabBarElement,
  LiquidTabElement,
} from './index.js'
export * from './index.js'

type Size = number | `${number}`
type Field = { name?: string; form?: string }
type Checkable<T extends HTMLElement> = Glass<T> &
  Field & {
    spring?: 'press'
    checked?: boolean
    value?: string
    disabled?: boolean
    loading?: boolean
    'active-tint'?: `#${string}`
  }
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
  'rest-frost'?: Size
  magnification?: Size
}
type Group<T extends HTMLElement> = Selection<T> & {
  value?: string
  orientation?: 'horizontal' | 'vertical'
  sizing?: 'equal' | 'content'
  'active-color'?: `#${string}`
}
type Option<T extends HTMLElement> = DetailedHTMLProps<HTMLAttributes<T>, T> & {
  value: string
  disabled?: boolean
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
  'liquid-checkbox': Checkable<LiquidCheckboxElement>
  'liquid-switch': Checkable<LiquidSwitchElement> & {
    flick?: boolean
    magnification?: Size
    'rest-frost'?: Size
  }
  'liquid-slider': Selection<LiquidSliderElement> &
    Field & {
      min?: Size
      max?: Size
      step?: Size | 'any'
      value?: Size
    }
  'liquid-segmented': Group<LiquidSegmentedElement> & Field
  'liquid-segment': Option<LiquidSegmentElement>
  'liquid-tab-bar': Group<LiquidTabBarElement>
  'liquid-tab': Option<LiquidTabElement>
}
declare module 'react' {
  namespace JSX {
    interface IntrinsicElements extends Elements {}
  }
}
