import { defineSheet, type LiquidSheetElement } from './sheet.js'
import { defineDock } from './dock.js'
import { defineFab, type LiquidFabElement } from './fab.js'

export type { SheetSnap, LiquidSheetElement } from './sheet.js'
export type { LiquidFabElement } from './fab.js'
export type LiquidDockElement = HTMLElement

declare global {
  interface HTMLElementTagNameMap {
    'liquid-sheet': LiquidSheetElement
    'liquid-dock': LiquidDockElement
    'liquid-fab': LiquidFabElement
  }
}

export function defineMobile() {
  defineSheet()
  defineDock()
  defineFab()
}
