import type { DetailedHTMLProps, HTMLAttributes } from 'react'
import type { LiquidGlassElement, LiquidButtonElement, LiquidSwitchElement } from './index.js'
export * from './index.js'

type Size = number | `${number}`
type GlassProps<T extends HTMLElement> = DetailedHTMLProps<HTMLAttributes<T>, T> & {
  radius?: Size
  strength?: Size
  blur?: Size
  'blur-amount'?: Size
}
interface Tags {
  'liquid-glass': GlassProps<LiquidGlassElement>
  'liquid-button': GlassProps<LiquidButtonElement> & { disabled?: boolean }
  'liquid-switch': GlassProps<LiquidSwitchElement> & { disabled?: boolean; checked?: boolean }
}
declare module 'react' {
  namespace JSX {
    interface IntrinsicElements extends Tags {}
  }
}
declare global {
  namespace JSX {
    interface IntrinsicElements extends Tags {}
  }
}
