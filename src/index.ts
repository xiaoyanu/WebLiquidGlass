import { defineStage, type LiquidGlassStageElement } from './stage.js'
import { defineControls } from './controls.js'
import { defineSelection } from './selection.js'
import { defineSurfaces } from './surfaces.js'
export type { LiquidPopoverElement, LiquidSelectElement, LiquidOptionElement } from './surfaces.js'

export type { LiquidGlassStageElement } from './stage.js'
export type { GlassSource } from './renderer.js'
export type { LiquidButtonElement, LiquidSwitchElement, LiquidCheckboxElement } from './controls.js'
export type {
  LiquidSliderElement,
  LiquidSegmentedElement,
  LiquidSegmentElement,
  LiquidTabBarElement,
  LiquidTabElement,
} from './selection.js'
export type LiquidGlassElement = HTMLElement

declare global {
  interface HTMLElementTagNameMap {
    'liquid-glass-stage': LiquidGlassStageElement
    'liquid-glass': LiquidGlassElement
  }
}

export function defineLiquidGlass() {
  if (typeof window === 'undefined') return
  if (!customElements.get('liquid-glass')) {
    customElements.define(
      'liquid-glass',
      class extends HTMLElement {
        constructor() {
          super()
          this.attachShadow({ mode: 'open' }).innerHTML =
            '<style>:host{display:block}:host([spring="drag"]){touch-action:none;user-select:none;cursor:grab}:host([spring="drag"]:active){cursor:grabbing}</style><slot></slot>'
        }
      },
    )
  }
  defineControls()
  defineSelection()
  defineSurfaces()
  if (!customElements.get('liquid-glass-stage')) defineStage()
}
defineLiquidGlass()
