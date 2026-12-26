import { configure, type LiquidGlassConfig } from './material.js'
import { defineStage, type LiquidGlassStageElement } from './stage.js'
import { definePrimitives } from './primitives.js'
export type { LiquidSwapElement } from './primitives.js'
import { defineControls } from './controls.js'
import { defineSelection } from './selection.js'
import { defineSurfaces, syncRadius } from './surfaces.js'
import { defineSlideConfirm } from './slide-confirm.js'
import { defineToast } from './toast.js'
import { defineToaster } from './toaster.js'
import { defineAccordion } from './accordion.js'
import { defineCarousel } from './carousel.js'
import { defineInput } from './input.js'
import { defineSearch } from './search.js'
import { defineCounter } from './counter.js'
import { defineBadge } from './badge.js'
import { defineReels } from './reel.js'
import { defineMobile } from './mobile.js'
export { sweepPage, sweepFrom, type SweepFrom, type SweepOptions } from './sweep.js'
export { setGlassTempo, glassTempo, type GlassTempo } from './tempo.js'
export { configure, reset, type LiquidGlassConfig } from './material.js'
export type { SheetSnap, LiquidSheetElement, LiquidDockElement, LiquidFabElement } from './mobile.js'
export type { LiquidWheelElement, LiquidDateReelElement } from './reel.js'
export type { LiquidDateMode } from './date-reel.js'
export type { LiquidBadgeElement } from './badge.js'
export type { LiquidCounterElement } from './counter.js'
export type { LiquidSearchElement, LiquidSearchItem, LiquidSearchLayer, LiquidSearchPick } from './search.js'
export type { LiquidInputElement } from './input.js'
export type { LiquidAccordionElement } from './accordion.js'
export type { LiquidCarouselElement } from './carousel.js'
export type { LiquidDialogElement, LiquidPopoverElement, LiquidSelectElement, LiquidOptionElement } from './surfaces.js'
export type { LiquidOpening } from './popup-motion.js'
export type { LiquidAction, LiquidActionState } from './async.js'
export type { LiquidSlideConfirmElement, LiquidSlideState } from './slide-confirm.js'
export type { LiquidToastElement } from './toast.js'
export type { LiquidToasterElement, LiquidToastOptions, LiquidToastPromise } from './toaster.js'

export type { LiquidGlassStageElement, LiquidGlassSweepOptions } from './stage.js'
export type { GlassSource } from './renderer.js'
export type { LiquidButtonElement, LiquidSwitchElement, LiquidCheckboxElement } from './controls.js'
export type {
  LiquidSliderElement,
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

export function defineLiquidGlass(options?: LiquidGlassConfig) {
  if (typeof window === 'undefined') return
  if (options) configure(options)
  if (!customElements.get('liquid-glass')) {
    customElements.define(
      'liquid-glass',
      class extends HTMLElement {
        static observedAttributes = ['card', 'radius']
        constructor() {
          super()
          this.attachShadow({ mode: 'open' }).innerHTML = `<style>
            :host{display:block}
            :host([card]){--glass-radius:initial;box-sizing:border-box;border-radius:var(--glass-radius,var(--card-radius,28px));color:var(--surface-color,inherit)}
            :host([card]:not([data-painted])){background:var(--surface-fallback,#dff4ff08)}
            :host([spring="drag"]){touch-action:none;user-select:none;cursor:grab}
            :host([spring="drag"]:active){cursor:grabbing}
          </style><slot></slot>`
        }
        attributeChangedCallback() {
          syncRadius(this, '--glass-radius', this.hasAttribute('card') ? this.getAttribute('radius') : null)
        }
        disconnectedCallback() { this.removeAttribute('data-painted') }
      },
    )
  }
  definePrimitives()
  defineControls()
  defineCounter()
  defineBadge()
  defineInput()
  defineSearch()
  defineSelection()
  defineSurfaces()
  defineReels()
  defineSlideConfirm()
  defineToast()
  defineToaster()
  defineAccordion()
  defineCarousel()
  defineMobile()
  if (!customElements.get('liquid-glass-stage')) defineStage()
}
defineLiquidGlass()
