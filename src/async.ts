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
  :host { height:48px; min-width:140px; max-width:100% }
  :host([spring=press]) {touch-action:none;-webkit-user-select:none}
  button {box-sizing:border-box;--size:48px;--apart:calc(var(--size) * 1.25);
    padding-inline-end:calc(var(--apart) - var(--size) * .25 * var(--joined,0))}
  button::before, i {position:absolute;inset-block:0;border-radius:999px}
  button::before {content:'';inset-inline:0 var(--apart)}
  i {display:grid;place-items:center;inset-inline-end:0;width:var(--size)}
  :host(:not([data-painted])) button::before,:host(:not([data-painted])) i {background:var(--surface-fallback,#dff4ff38)}
  :host([data-state=success]) button::before,button[aria-busy]::before {inset-inline-end:0}
  :host([data-state=success]) i, button[aria-busy] i {background:none}
  button[aria-busy]::after {inset-inline-end:calc(var(--size) / 2 - .5em - 2px)}
  button[aria-busy] span {opacity:1}
  button[aria-busy] svg, svg:last-child, :host([data-state=success]) svg:first-child {display:none}
  :host([data-state=success]) svg:last-child {display:block}
  :host(:dir(rtl)) svg:first-child {scale:-1 1}
  :host([data-state=success]) button {cursor:default}
  [part=content] {display:grid;gap:0;box-sizing:border-box;min-width:0;width:100%;padding:0 1em;overflow:visible}
  /* Keep the label's clipping edge outside the glyphs. A text shadow belongs to
     the label's paint area, so clipping the text box itself makes every shadow
     end in a hard vertical or horizontal line. */
  b {font:inherit;grid-area:1/1;min-width:0;box-sizing:content-box;overflow:hidden;
    white-space:nowrap;text-overflow:ellipsis;opacity:0;padding:.58em .78em;margin:-.58em -.78em;
    -webkit-mask-image:linear-gradient(90deg,transparent,#000 .78em,#000 calc(100% - .78em),transparent);
    mask-image:linear-gradient(90deg,transparent,#000 .78em,#000 calc(100% - .78em),transparent)}
  b.active {opacity:1}
  [role=status] {position:absolute;width:1px;height:1px;overflow:hidden;clip-path:inset(50%)}
  @media (prefers-reduced-motion:no-preference) {
    b {transition:opacity .14s,translate .24s cubic-bezier(.2,.8,.22,1);translate:0 3px}
    b.active {translate:0 0}
    :host([data-state=success]) path {stroke-dasharray:1;animation:draw .42s ease-out both}
    @keyframes draw {from {stroke-dashoffset:1}}
  }
`
