import { ellipsisStyle } from './label.js'
import { param } from './spring.js'

export type LiquidAction = () => unknown
export type LiquidActionState = 'idle' | 'pending' | 'success' | 'error'
export interface AsyncControl extends HTMLElement {
  action: LiquidAction | null
  disabled: boolean
  reset(): void
}

// Invalidate the receipt, not the caller's operation. A late rejection still
// has a handler but cannot change a newer action or a reconnected control.
export class ActionTask {
  state: LiquidActionState = 'idle'
  private generation = 0
  private timer?: number

  constructor(
    private host: AsyncControl,
    private sync: () => void,
  ) {}

  reset() {
    this.generation++
    clearTimeout(this.timer)
    this.state = 'idle'
    this.sync()
  }

  async run() {
    const el = this.host
    if (!el.isConnected || el.disabled || this.state === 'pending' || this.state === 'success')
      return
    const id = ++this.generation
    this.state = 'pending'
    this.sync()
    try {
      await el.action?.()
    } catch (error) {
      if (id !== this.generation) return
      this.state = 'error'
      this.sync()
      el.dispatchEvent(
        new CustomEvent('liquid-error', { detail: error, bubbles: true, composed: true }),
      )
      return
    }
    if (id !== this.generation) return
    this.state = 'success'
    this.sync()
    const delay = param(el, 'reset-after', 0, 0, 2147483647)
    if (delay) this.timer = window.setTimeout(() => el.reset(), delay)
    el.dispatchEvent(new Event('change', { bubbles: true, composed: true }))
  }
}

export const actionLabels = {
  pending: '处理中…',
  success: '已完成',
  error: '重试',
}

// Reserve the widest label in the same grid cell. The original slot remains
// the accessible name of the native button, even while it is busy.
export const actionStyle = `
  :host { min-width:140px; max-width:100% }
  :host(:not([spring=none])) {touch-action:none;-webkit-user-select:none}
  button {box-sizing:border-box;--size:var(--cap);--apart:calc(var(--size) * 1.25);
    padding-inline-end:var(--apart)}
  :host([data-painted]) button {padding-inline-end:calc(var(--apart) - var(--size) * .25 * var(--joined,0));
    scale:var(--pulse,1)}
  button::before, i {position:absolute;inset-block:0;border-radius:999px}
  button::before {content:'';inset-inline:0 var(--apart)}
  i {display:grid;place-items:center;inset-inline-end:0;width:var(--size)}
  :host(:not([data-painted])) button::before,:host(:not([data-painted])) i {background:var(--surface-fallback,#dff4ff38)}
  :host([data-state=success]) button::before,button[aria-busy]::before {inset-inline-end:0}
  :host([data-state=success]) i, button[aria-busy] i {background:none}
  button[aria-busy]::after {inset-inline-end:calc(var(--size) / 2 - .5em - 2px)}
  button[aria-busy] span {opacity:1}
  svg {display:none}
  :host([data-state=idle]) button:not([aria-busy]) .arrow,
  :host([data-state=error]) button:not([aria-busy]) .retry,
  :host([data-state=success]) button:not([aria-busy]) .check {display:block}
  :host(:dir(rtl)) .arrow {scale:-1 1}
  :host([data-state=success]) button {cursor:default}
  [part=content] {position:relative;display:grid;gap:0;box-sizing:border-box;min-width:0;width:100%;padding:0 1em;overflow:visible}
  b {font:inherit;grid-area:1/1;opacity:0;${ellipsisStyle('1em')}}
  b.active {opacity:1}
  [role=status] {position:absolute;width:1px;height:1px;overflow:hidden;clip-path:inset(50%)}
  @media (prefers-reduced-motion:no-preference) {
    b {transition:opacity .25s,translate .25s cubic-bezier(.23,1,.32,1),filter .25s;translate:0 4px;filter:blur(3px)}
    b.active {translate:0 0;filter:none}
    .check path {stroke-dasharray:1;animation:draw .25s cubic-bezier(.23,1,.32,1) both}
    :host([data-state=error]) b.active {animation:retry .34s ease-out}
    .retry {animation:turn .34s ease-out}
    @keyframes retry {25%,65% {translate:-3px} 45%,85% {translate:2px}}
    @keyframes turn {from {rotate:-100deg;opacity:0}}
    @keyframes draw {from {stroke-dashoffset:1}}
  }
`
