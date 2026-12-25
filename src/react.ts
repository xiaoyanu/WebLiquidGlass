import type { DetailedHTMLProps, HTMLAttributes } from 'react'
import type {
  LiquidGlassStageElement,
  LiquidGlassElement,
  LiquidButtonElement,
  LiquidButtonGroupElement,
  LiquidInputElement,
  LiquidBadgeElement,
  LiquidCounterElement,
  LiquidWheelElement,
  LiquidDateReelElement,
  LiquidDateMode,
  LiquidSearchElement,
  LiquidSearchLayer,
  LiquidSearchPick,
  LiquidCheckboxElement,
  LiquidSwitchElement,
  LiquidSliderElement,
  LiquidSegmentedElement,
  LiquidSegmentElement,
  LiquidTabBarElement,
  LiquidTabElement,
  LiquidPopoverElement,
  LiquidDialogElement,
  LiquidOpening,
  LiquidSelectElement,
  LiquidOptionElement,
  LiquidAction,
  LiquidActionButtonElement,
  LiquidSlideConfirmElement,
  LiquidToastElement,
  LiquidToasterElement,
  LiquidAccordionElement,
  LiquidCarouselElement,
  LiquidSheetElement,
  LiquidDockElement,
  LiquidFabElement,
  SheetSnap,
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
type MaterialProps = {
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
}
type Glass<T extends HTMLElement> = DetailedHTMLProps<HTMLAttributes<T>, T> & MaterialProps & {
  radius?: Size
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
  indicator?: 'cell' | 'content'
  panels?: boolean
  'active-color'?: `#${string}`
}
type Option<T extends HTMLElement> = DetailedHTMLProps<HTMLAttributes<T>, T> & {
  value: string
  disabled?: boolean
}
type Panel<T extends HTMLElement = LiquidPopoverElement> = Omit<Glass<T>, 'merge-distance' | 'merge-group'> & {
  open?: boolean
  opening?: LiquidOpening
  placement?: 'top-start' | 'top-end' | 'bottom-start' | 'bottom-end'
}
type Action<T extends HTMLElement> = Omit<Glass<T>, 'merge-distance' | 'merge-group'> & {
  action?: LiquidAction
  disabled?: boolean
  'reset-after'?: Size
  'pending-label'?: string
  'success-label'?: string
  'error-label'?: string
}
interface Elements {
  'liquid-wheel': Glass<LiquidWheelElement> & Field & {
    value?: string
    loop?: boolean
    disabled?: boolean
    readonly?: boolean
  }
  'liquid-date-reel': Glass<LiquidDateReelElement> & Field & {
    value?: string
    mode?: LiquidDateMode
    min?: string
    max?: string
    'hour-cycle'?: 12 | 24 | '12' | '24'
    'minute-step'?: Size
    disabled?: boolean
    readonly?: boolean
  }
  'liquid-badge': Omit<Glass<LiquidBadgeElement>, 'merge-distance' | 'merge-group'> & {
    speed?: Size
    paused?: boolean
  }
  'liquid-counter': DetailedHTMLProps<HTMLAttributes<LiquidCounterElement>, LiquidCounterElement> & {
    value?: Size
    locale?: string
    format?: Intl.NumberFormatOptions
    follow?: boolean
  }
  'liquid-accordion': DetailedHTMLProps<HTMLAttributes<LiquidAccordionElement>, LiquidAccordionElement> & {
    value?: string
    multiple?: boolean
    variant?: 'pills' | 'tiles'
    values?: string[]
  }
  'liquid-accordion-item': Glass<HTMLElement> & { value: string; disabled?: boolean }
  'liquid-carousel': Glass<LiquidCarouselElement> & {
    index?: number
    orientation?: 'horizontal' | 'vertical'
    interval?: Size
    playing?: boolean
  }
  'liquid-sheet': Glass<LiquidSheetElement> & { snap?: SheetSnap; 'handle-label'?: string }
  'liquid-dock': Glass<LiquidDockElement>
  'liquid-fab': Glass<LiquidFabElement> & { open?: boolean; disabled?: boolean }
  'liquid-slide-confirm': Action<LiquidSlideConfirmElement> & {
    threshold?: Size
    'active-tint'?: `#${string}`
    spring?: 'none' | 'press'
  }
  'liquid-action-button': Action<LiquidActionButtonElement> & { loading?: boolean; spring?: 'press' }
  'liquid-toast': Omit<Panel<LiquidToastElement>, 'placement' | 'opening'> & { duration?: Size; paused?: boolean }
  'liquid-toaster': Omit<Glass<LiquidToasterElement>, 'merge-distance' | 'merge-group'> & {
    duration?: Size
    'max-visible'?: Size
    expanded?: boolean
    ripple?: boolean
    side?: 'top' | 'bottom'
    align?: 'start' | 'center' | 'end'
    'clear-label'?: string
    'expand-label'?: string
    'collapse-label'?: string
  }
  'liquid-card': Glass<HTMLElement>
  'liquid-popover': Panel
  'liquid-menu': Panel
  'liquid-dialog': Omit<Panel<LiquidDialogElement>, 'placement' | 'opening'> & { alert?: boolean }
  'liquid-select': Panel<LiquidSelectElement> & Field & {
    value?: string
    disabled?: boolean
    placeholder?: string
  }
  'liquid-option': Option<LiquidOptionElement>
  'liquid-glass-stage': DetailedHTMLProps<
    HTMLAttributes<LiquidGlassStageElement>,
    LiquidGlassStageElement
  > & MaterialProps & {
    src?: string
    dpr?: Size
    reflection?: Size
    'active-tint'?: `#${string}`
    'rest-frost'?: Size
    magnification?: Size
  }
  'liquid-glass': Glass<LiquidGlassElement> & { spring?: 'press' | 'drag'; reflection?: Size; pressure?: Size }
  'liquid-input': Omit<Glass<LiquidInputElement>, 'merge-distance' | 'merge-group'> & {
    size?: 'sm' | 'md' | 'lg'
    'no-clear'?: boolean
    'clear-label'?: string
    'show-label'?: string
    'hide-label'?: string
  }
  'liquid-search': Omit<Glass<LiquidSearchElement>, 'merge-distance' | 'merge-group'> & {
    label?: string
    placeholder?: string
    layers?: readonly LiquidSearchLayer[]
    layer?: string | null
    value?: string
    limit?: Size
    disabled?: boolean
    'layers-after'?: Size
    'empty-label'?: string
    'loading-label'?: string
    'error-label'?: string
    'clear-label'?: string
    'onliquid-pick'?: (event: CustomEvent<LiquidSearchPick>) => void
  }
  'liquid-button-group': Glass<LiquidButtonGroupElement> & {
    orientation?: 'horizontal' | 'vertical'
    size?: 'sm' | 'md' | 'lg'
    disabled?: boolean
  }
  'liquid-button': Glass<LiquidButtonElement> & {
    disabled?: boolean
    loading?: boolean
    'icon-only'?: boolean
    spring?: 'press'
    'hover-scale'?: Size
  }
  'liquid-checkbox': Checkable<LiquidCheckboxElement>
  'liquid-switch': Checkable<LiquidSwitchElement> & {
    flick?: boolean
    'knob-bounce'?: Size
    magnification?: Size
    'rest-frost'?: Size
  }
  'liquid-slider': Selection<LiquidSliderElement> &
    Field & {
      min?: Size
      max?: Size
      step?: Size | 'any'
      ticks?: Size
      'show-value'?: boolean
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
