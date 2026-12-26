import { formControl, upgrade, type LiquidFormField } from './form.js'
import { ellipsisStyle } from './label.js'
import { PopupMotion } from './popup-motion.js'

export interface LiquidPopoverElement extends HTMLElement {
  open: boolean
  show(): void
  close(): void
}
export interface LiquidDialogElement extends LiquidPopoverElement {
  alert: boolean
  confirm(): Promise<boolean>
}
export interface LiquidSelectElement extends LiquidPopoverElement, LiquidFormField {
  disabled: boolean
  value: string
}
export interface LiquidOptionElement extends HTMLElement {
  disabled: boolean
  value: string
}

declare global {
  interface HTMLElementTagNameMap {
    'liquid-card': HTMLElement
    'liquid-popover': LiquidPopoverElement
    'liquid-select': LiquidSelectElement
    'liquid-option': LiquidOptionElement
    'liquid-dialog': LiquidDialogElement
    'liquid-menu': LiquidPopoverElement
  }
}

// The stage owns the only WebGL context. Top-layer panels need their own
// presentation bitmap because the stage is behind the document's content.
export const surfaces = new WeakMap<
  Element,
  {
    box: HTMLElement
    steps?: HTMLElement
    canvas?: HTMLCanvasElement
    trigger?: HTMLButtonElement
    motion?: PopupMotion
  }
>()

const style = `
  :host { display:contents }
  [part=panel] { position:fixed;inset:auto;margin:0;padding:0;border:0;isolation:isolate;z-index:1;
    box-sizing:border-box;overflow:hidden;font:inherit;color:var(--surface-color,inherit);
    width:var(--panel-width, 280px);border-radius:var(--panel-radius,22px);
    background:var(--surface-fallback,#dff4ff2b);box-shadow:0 14px 44px #07182418,0 2px 7px #07182412;
    transform-origin:var(--origin-x,50%) var(--origin-y,50%);will-change:transform,opacity,clip-path }
  [part=panel][hidden] { display:none }
  [part=panel][data-closing] { pointer-events:none }
  dialog[data-closing] { animation:panel-out .28s cubic-bezier(.23,1,.32,1) both }
  ::slotted([hidden]) {display:none!important}
  :host([data-pointer]) [part=content] ::slotted(:focus-visible) {outline:none!important}
  dialog[part=panel] {inset:0;margin:auto;width:var(--panel-width,360px);
    max-width:calc(100% - 32px);max-height:calc(100% - 32px);--fold:12% 8%}
  dialog[part=panel][open] {display:flex;flex-direction:column}
  dialog [part=content] {min-height:0}
  dialog::backdrop {background:#0614242e}
  :host([inline]) [part=panel] {position:absolute;inset:0;margin:auto;z-index:3;max-width:calc(100% - 32px);max-height:calc(100% - 32px)}
  [part=dim] {position:absolute;inset:0;z-index:2;background:rgb(0 0 0 / .3)}
  [part=search] {position:sticky;top:0;z-index:1;box-sizing:border-box;width:100%;padding:10px 14px;border:0;border-radius:16px;font:inherit;color:inherit;background:#7388a31c;margin-bottom:4px}
  [part=empty] {padding:12px 14px;opacity:.7}
  [role=listbox] ::slotted([data-filtered]) {display:none!important}
  dialog[data-closing]::backdrop {animation:backdrop-out .24s ease-out both}
  [part=panel][data-painted] { background:transparent }
  canvas { position:absolute;inset:0;width:100%;height:100%;z-index:-1;pointer-events:none;display:none }
  [data-painted] canvas { display:block }
  [part=content] { max-height:inherit;overflow:auto;overscroll-behavior:contain;
    padding:var(--panel-padding,18px);box-sizing:border-box }
  :host(liquid-select) {display:inline-block;min-width:0;vertical-align:middle}
  [part=trigger] {width:100%;border:1px solid #ffffff50;border-radius:999px;display:flex;
    align-items:center;justify-content:space-between;padding:0 16px;gap:16px;min-height:42px;
    font:inherit;color:var(--surface-color,inherit);background:var(--surface-fallback,#dff4ff26);cursor:pointer}
  [part=trigger][data-painted] {border-color:transparent;background:transparent}
  [part=trigger], ::slotted([slot=trigger]) {opacity:var(--liquid-trigger-opacity,1)}
  [part=trigger] span {${ellipsisStyle('16px')}}
  [part=trigger]::after {content:'';height:6px;width:6px;border:solid currentColor;
    border-width:0 1.6px 1.6px 0;transform:translateY(-2px) rotate(45deg);flex:none}
  [part=trigger]:disabled, ::slotted([disabled]) {opacity:.48;cursor:default}
  [role=listbox] {width:var(--panel-width,max(160px,var(--anchor-width)))}
  :is([role=listbox],[role=menu]) [part=content] {padding:6px;position:relative;isolation:isolate}
  [part=highlight] {position:absolute;inset:0 auto auto 0;z-index:-1;pointer-events:none;
    background:var(--menu-highlight,#2467da18);opacity:0}
  [part=highlight][data-visible] {opacity:1}
  :host([data-branch]) [part=highlight] {background:var(--menu-path,#ffffff24)}
  @media (prefers-reduced-motion:no-preference) {
    [part=highlight] {transition:opacity 90ms ease-out}
    [part=highlight][data-visible][data-moving] {transition:opacity 90ms ease-out,
      transform 155ms cubic-bezier(.22,.9,.3,1),width 155ms ease-out,height 155ms ease-out}
  }
  :is([role=listbox],[role=menu]) ::slotted(:not(hr,liquid-menu)),
  :host([data-submenu]) [name=trigger]::slotted(button), [part=back]:not([hidden]) {display:flex;align-items:center;gap:10px;
    min-height:42px;width:100%;padding:9px 14px;box-sizing:border-box;border-radius:16px;
    background:none;border:none;color:inherit;font:inherit;text-align:start;cursor:pointer}
  [role=menu] ::slotted(hr) {height:1px;margin:5px 14px;border:none;background:currentColor;color:inherit;opacity:.22}
  [role=menu] ::slotted([data-shortcut])::after {content:attr(data-shortcut);margin-inline-start:auto;
    color:inherit;opacity:.65;font-size:.9em;font-variant-numeric:tabular-nums;white-space:nowrap}
  :host([data-submenu]) [name=trigger]::slotted(button)::after, [part=back]::before {
    content:'';width:7px;height:7px;border:solid currentColor;border-width:2px 2px 0 0;
    border-radius:1px;transform:rotate(45deg);margin-inline-start:auto;flex:none}
  :host([data-submenu]:dir(rtl)) [name=trigger]::slotted(button)::after, [part=back]::before {transform:rotate(-135deg)}
  :host(:dir(rtl)) [part=back]::before {transform:rotate(45deg)}
  [part=back]::before {margin-inline:0 4px}
  [part=back] {text-shadow:inherit;font-weight:600;border-bottom:1px solid #ffffff36}
  :host([data-submenu]) [name=trigger]::slotted(button:focus-visible) {outline:none}
  :host([data-submenu]) [part=panel] {visibility:visible}
  :host([data-covered]) [part=panel] {visibility:hidden}
  @media (prefers-reduced-motion:no-preference) {
    :host([data-submenu]) [part=panel]:not([hidden]) {animation:side-in .14s ease-out}
  }
  @keyframes side-in {from{opacity:0}}
  [role=menu] ::slotted([data-destructive]:not(:disabled,[disabled],[aria-disabled=true])) {color:var(--destructive-color,#ff453a)}
  [role=menu] [name=palette] {display:flex;align-items:center;gap:3px;overflow-x:auto;scrollbar-width:none}
  [role=menu] [name=palette]::slotted(button) {flex:1 0 42px;justify-content:center;width:auto;
    padding:0 4px;border-radius:12px}
  [role=menu] [name=palette]::slotted([aria-checked=true]) {box-shadow:inset 0 0 0 1.5px currentColor;
    background:var(--palette-selection,#ffffff1c)}
  :is([role=listbox],[role=menu]) ::slotted(:focus-visible) {outline:none}
  :host(:not([data-pointer])) [part=panel]:not([data-closing]) [part=highlight] {outline:1.5px solid currentColor;outline-offset:-2px}
  @media (forced-colors:active) {[part=highlight] {outline:2px solid Highlight;outline-offset:-2px}}
  :is([role=listbox],[role=menu][data-choices]) ::slotted(:not(hr,liquid-menu,[slot=palette])),
  :host([data-indent]) [name=trigger]::slotted(button) {padding-inline-start:10px}
  :is([role=listbox],[role=menu][data-choices]) ::slotted(:not(hr,liquid-menu,[slot=palette]))::before,
  :host([data-indent]) [name=trigger]::slotted(button)::before {
    content:'';box-sizing:border-box;flex:none;width:7px;height:13px;margin-inline:2px 4px}
  [role=listbox] ::slotted([aria-selected=true])::before,
  [role=menu] ::slotted([aria-current=true])::before {border:solid currentColor;border-width:0 2px 2px 0;
    border-radius:1px;transform:translateY(-1px) rotate(36deg)}
  [role=listbox][data-stretch] ::slotted(liquid-option) {
    --appear:clamp(0,calc((var(--arrival,1) - var(--liquid-delay,0)) * 3.6),1);
    opacity:var(--appear)}
  [role=listbox][data-stretch] ::slotted(liquid-option[disabled]) {opacity:calc(.48 * var(--appear))}
  @media (prefers-reduced-motion:no-preference) {
    dialog:not([hidden]):not([data-closing]) { animation:panel-in .28s cubic-bezier(.2,.8,.25,1) both }
    dialog [part=content] {animation:appear .2s ease-out;will-change:opacity,transform}
    dialog[data-closing] [part=content] {animation:content-out .14s cubic-bezier(.4,0,1,1) .025s both}
  }
  @keyframes panel-in {
    from {clip-path:inset(var(--fold) round 24px);opacity:0;transform:scale(.92)}
    to {clip-path:inset(0 round var(--panel-radius,22px));opacity:1;transform:scale(1)}
  }
  @keyframes panel-out {
    from {clip-path:inset(0 round var(--panel-radius,22px));opacity:1;transform:scale(1)}
    to {clip-path:inset(var(--fold) round 24px);opacity:0;transform:scale(.965)}
  }
  @keyframes backdrop-out {to {opacity:0}}
  @keyframes content-out {
    from {opacity:1;transform:translate3d(0,0,0)}
    to {opacity:0;transform:translate3d(0,3px,0)}
  }
  @media (prefers-reduced-motion:reduce) {
    [part=panel][data-closing] {animation-duration:.01ms}
    dialog[data-closing]::backdrop {animation-duration:.01ms}
  }
  @keyframes appear {from{opacity:0;translate:0 4px}}
  [part=panel][data-motion][data-painted] {overflow:visible;box-shadow:none}
  [data-motion][data-painted] canvas {right:auto;bottom:auto;filter:drop-shadow(0 6px 12px #07182420)}
  @media (forced-colors:active) { [part=panel] {border:1px solid CanvasText;background:Canvas!important}
    canvas {display:none!important} }
`

function position(panel: HTMLElement, anchor: HTMLElement | undefined, placement: string,
  parent?: HTMLElement, motion?: PopupMotion) {
  const view = window.visualViewport
  const left = (view?.offsetLeft ?? 0) + 8
  const top = (view?.offsetTop ?? 0) + 8
  const width = (view?.width ?? document.documentElement.clientWidth) - 16
  const height = (view?.height ?? document.documentElement.clientHeight) - 16
  panel.style.maxWidth = width + 'px'
  if (!anchor) {
    panel.style.maxHeight = height + 'px'
    panel.style.left = left + (width - panel.offsetWidth) / 2 + 'px'
    panel.style.top = top + (height - panel.offsetHeight) / 2 + 'px'
    return
  }
  const a = motion?.anchorRect(anchor) ?? anchor.getBoundingClientRect()
  if (parent) {
    const menu = parent.getBoundingClientRect()
    panel.style.removeProperty('width')
    const w = panel.offsetWidth
    const after = menu.right - 5
    const before = menu.left + 5 - w
    const rtl = getComputedStyle(anchor).direction === 'rtl'
    const fitsRight = after + w <= left + width
    const stacked = !fitsRight && before < left
    if (stacked) panel.style.width = menu.width + 'px'
    const x = stacked ? menu.left : fitsRight && (!rtl || before < left) ? after : before
    const back = panel.querySelector<HTMLElement>('[part=back]')!
    back.hidden = !stacked
    const root = parent.getRootNode() as ShadowRoot
    root.host.toggleAttribute('data-covered', stacked)
    panel.style.maxHeight = height + 'px'
    const inset = parseFloat(getComputedStyle(back.parentElement!).paddingTop)
    const y = stacked ? (menu.top + menu.bottom - panel.offsetHeight) / 2 : a.top - inset
    panel.style.left = Math.max(left, Math.min(x, left + width - panel.offsetWidth)) + 'px'
    panel.style.top = Math.max(top, Math.min(y, top + height - panel.offsetHeight)) + 'px'
    return
  }
  const above = a.top - top - 8
  const below = top + height - a.bottom - 8
  panel.style.setProperty('--anchor-width', a.width + 'px')
  const desired = panel.querySelector('[part=content]')!.scrollHeight
  const up = placement.startsWith('top')
    ? above >= desired || above >= below
    : below < desired && above > below
  const right = (getComputedStyle(anchor).direction === 'rtl') !== placement.endsWith('end')
  panel.toggleAttribute('data-above', up)
  panel.style.maxHeight = Math.max(0, Math.min(height, up ? above : below)) + 'px'
  const w = panel.offsetWidth
  const h = panel.offsetHeight
  const x = right ? a.right - w : a.left
  const y = up ? a.top - h - 8 : a.bottom + 8
  const panelLeft = Math.max(left, Math.min(x, left + width - w))
  const panelTop = Math.max(top, Math.min(y, top + height - h))
  panel.style.left = panelLeft + 'px'
  panel.style.top = panelTop + 'px'
}

function syncRadius(box: HTMLElement, property: string, value: string | null) {
  if (value?.trim() && Number.isFinite(+value))
    box.style.setProperty(property, Math.max(0, Math.min(+value, 9999)) + 'px')
  else box.style.removeProperty(property)
}

export function defineSurfaces() {
  if (customElements.get('liquid-card')) return
  class Card extends HTMLElement {
    static observedAttributes = ['radius']
    constructor() {
      super()
      this.attachShadow({ mode: 'open' }).innerHTML = `<style>
        :host{display:block;box-sizing:border-box;border-radius:var(--card-radius,28px);color:var(--surface-color,inherit)}
        :host(:not([data-painted])){background:var(--surface-fallback,#dff4ff24)}
      </style><slot></slot>`
      surfaces.set(this, { box: this })
    }
    attributeChangedCallback(_name: string, _old: string | null, value: string | null) {
      syncRadius(this, '--card-radius', value)
    }
    disconnectedCallback() {
      this.removeAttribute('data-painted')
    }
  }
  customElements.define('liquid-card', Card)

  class Popover extends HTMLElement implements LiquidPopoverElement {
    static observedAttributes = ['open', 'placement', 'aria-label', 'radius']
    protected panel: HTMLElement
    protected trigger?: HTMLElement
    private disclosure?: HTMLButtonElement
    private triggerChanges?: MutationObserver
    protected content: HTMLSlotElement
    protected get parentPanel(): HTMLElement | undefined { return undefined }
    private listeners?: AbortController
    private previous?: HTMLElement
    private frame = 0
    private closing = false
    private closingTimer?: number
    private closingEnd?: (event: AnimationEvent) => void
    private restoreOnClose = true
    private popoverShown = false
    private motion?: PopupMotion

    constructor() {
      super()
      const root = this.attachShadow({ mode: 'open' })
      const select = this.localName === 'liquid-select'
      const modal = this.localName === 'liquid-dialog'
      const inline = modal && this.hasAttribute('inline')
      const tag = modal && !inline ? 'dialog' : 'div'
      const palette = this.localName === 'liquid-menu' ? '<slot name="palette"></slot>' : ''
      const trigger = select
        ? '<button type="button" role="combobox" part="trigger" aria-controls="panel"><span></span></button>'
        : '<slot name="trigger"></slot>'
      root.innerHTML = `<style>${style}</style>${trigger}
        ${inline ? '<div part="dim" hidden></div>' : ''}<${tag} id="panel" part="panel" hidden ${tag === 'dialog' ? '' : 'popover="manual" role="dialog" tabindex="-1"'}>
          <canvas aria-hidden="true"></canvas><div part="content"><slot></slot>${palette}</div>
        </${tag}>`
      this.panel = root.querySelector('#panel')!
      this.content = root.querySelector('slot:not([name])')!
      if (inline) this.panel.style.position = 'absolute'
      const canvas = root.querySelector('canvas')!
      if (!modal) this.motion = new PopupMotion(this, this.panel, canvas, () => this.finishDismiss())
      surfaces.set(this, {
        box: this.panel,
        canvas,
        motion: this.motion,
        trigger: root.querySelector<HTMLButtonElement>('[part=trigger]') ?? undefined,
      })
      const slot = root.querySelector<HTMLElement>('[name=trigger], [part=trigger]')!
      slot.addEventListener('slotchange', () => this.bindTrigger())
      slot.addEventListener('click', (event) => {
        if (event.defaultPrevented || !this.acceptsTrigger(event)) return
        this.toggleAttribute('data-pointer', event.detail > 0)
        if (this.parentPanel && this.open) { this.focusPanel(); return }
        this.open = !this.open
      })
      this.addEventListener('keydown', () => {
        if (!this.hasAttribute('data-branch')) this.removeAttribute('data-pointer')
      })
      this.panel.addEventListener('click', (e) => {
        if (!this.open || e.defaultPrevented) return
        const action = e.target instanceof Element ? e.target.closest('[data-close]') : null
        if (action && action.closest('liquid-popover,liquid-dialog') === this &&
          !action.matches(':disabled,[disabled],[aria-disabled=true]')) this.closeAction(action)
        if (modal && e.target === this.panel && this.panel.getAttribute('role') !== 'alertdialog') {
          const r = this.panel.getBoundingClientRect()
          if (
            e.clientX < r.left ||
            e.clientX >= r.right ||
            e.clientY < r.top ||
            e.clientY >= r.bottom
          )
            this.close()
        }
      })
      this.panel.addEventListener('cancel', (event) => {
        event.preventDefault()
        this.close()
      })
      this.panel.addEventListener('close', () => {
        if (this.panel instanceof HTMLDialogElement && !this.panel.open && this.open) this.close()
      })
    }

    protected bindTrigger() {
      this.triggerChanges?.disconnect()
      this.trigger =
        this.shadowRoot!.querySelector<HTMLElement>('[part=trigger]') ??
        this.querySelector<HTMLElement>(':scope > [slot=trigger]') ??
        undefined
      // Keep the whole glass as the geometric anchor. Only the disclosure
      // owns popup semantics, keyboard activation and focus restoration.
      const group = this.trigger?.localName === 'liquid-button-group' ? this.trigger : undefined
      const disclosure = group?.querySelector<HTMLButtonElement>(':scope > button[data-trigger]') ??
        group?.querySelector<HTMLButtonElement>(':scope > button:only-of-type') ?? undefined
      if (this.disclosure && this.disclosure !== disclosure) {
        this.disclosure.removeAttribute('aria-expanded')
        this.disclosure.removeAttribute('aria-haspopup')
      }
      this.disclosure = disclosure
      if (group && this.isConnected) {
        this.triggerChanges ??= new MutationObserver(() => this.bindTrigger())
        this.triggerChanges.observe(group, { childList: true, subtree: true, attributes: true,
          attributeFilter: ['data-trigger', 'disabled', 'hidden', 'aria-disabled', 'inert'] })
        if (this.open && !this.acceptsTrigger()) this.close(false)
      }
      this.expanded()
      if (this.open) this.layout()
    }
    protected acceptsTrigger(event?: Event) {
      if (this.trigger?.localName !== 'liquid-button-group') return true
      return !!this.disclosure && (!event || event.composedPath().includes(this.disclosure)) &&
        !this.trigger.matches('[disabled],[hidden],[inert]') &&
        !this.disclosure.matches(':disabled,[hidden],[aria-disabled=true],[inert]')
    }
    private expanded() {
      const button = this.trigger?.localName === 'liquid-button-group' ? this.disclosure
        : this.trigger?.shadowRoot?.querySelector('button') ?? this.trigger
      button?.setAttribute('aria-haspopup', this.panel instanceof HTMLDialogElement ? 'dialog' : this.panel.getAttribute('role') ?? 'dialog')
      button?.setAttribute('aria-expanded', String(this.open))
    }
    connectedCallback() {
      upgrade(this, ['open'])
      this.bindTrigger()
      if (this.open) this.present()
    }
    disconnectedCallback() {
      this.triggerChanges?.disconnect()
      this.forceDismiss(false)
      surfaces.get(this)?.trigger?.removeAttribute('data-painted')
    }
    attributeChangedCallback(name: string, old: string | null, value: string | null) {
      if (old === value) return
      if (name === 'radius') syncRadius(this.panel, '--panel-radius', value)
      if (name === 'aria-label') {
        this.panel.setAttribute('aria-label', value ?? '')
        this.shadowRoot!.querySelector('[part=trigger]')?.setAttribute('aria-label', value ?? '')
      }
      if (!this.isConnected) return
      if (name === 'open') {
        if (this.open && !this.acceptsTrigger()) {
          this.close(false)
          return
        }
        this.expanded()
        if (this.open) this.present()
        else {
          const restore = this.restoreOnClose
          this.restoreOnClose = true
          this.dismiss(restore)
        }
      } else if (this.open) this.layout()
    }
    get open() {
      return this.hasAttribute('open')
    }
    set open(value: boolean) {
      this.toggleAttribute('open', value)
    }
    show() {
      this.open = true
    }
    close(restore = true) {
      this.restoreOnClose = restore
      this.open = false
    }
    protected closeAction(_action: Element) { this.close() }
    protected didDismiss() {}

    protected layout = () => {
      if (!this.open || !this.isConnected || this.panel instanceof HTMLDialogElement) return
      position(this.panel, this.trigger, this.getAttribute('placement') ?? 'bottom-start',
        this.parentPanel, this.motion)
      this.dispatchEvent(new Event('liquid-slide', { bubbles: true }))
    }
    private schedule = () => {
      if (!this.frame)
        this.frame = requestAnimationFrame(() => {
          this.frame = 0
          this.layout()
        })
    }
    protected focusPanel() {
      const focusable =
        this.querySelector<HTMLElement>('[autofocus]:not([slot=trigger],[slot=trigger] *,:disabled)') ??
        this.querySelector<HTMLElement>(
          ':is(button,input,select,textarea,[href],[tabindex]):not([slot=trigger],[slot=trigger] *,:disabled,[hidden],[tabindex="-1"])',
        )
      const target = focusable ?? this.panel
      target.focus({ preventScroll: true })
    }
    private present() {
      this.cancelClosing()
      if (this.listeners) return
      this.restoreOnClose = true
      this.previous =
        document.activeElement instanceof HTMLElement ? document.activeElement : undefined
      const { signal } = (this.listeners = new AbortController())
      this.panel.hidden = false
      if (this.panel instanceof HTMLDialogElement) {
        if (!this.panel.open) this.panel.showModal()
        // Some engines focus the dialog itself when autofocus is in a slot.
        if (this.shadowRoot!.activeElement === this.panel || this.panel.getAttribute('role') === 'alertdialog')
          this.focusPanel()
        const resize = new ResizeObserver(() => {
          this.layoutDialog()
          this.dispatchEvent(new Event('liquid-slide', { bubbles: true }))
        })
        resize.observe(this.panel)
        signal.addEventListener('abort', () => resize.disconnect())
        this.layoutDialog()
        return
      }
      if (!this.popoverShown) {
        this.panel.showPopover?.()
        this.popoverShown = true
      }
      this.motion?.cancelRebound()
      this.layout()
      if (!this.parentPanel) this.motion?.play(this.trigger, true)
      const resize = new ResizeObserver(this.schedule)
      if (this.trigger) resize.observe(this.trigger)
      resize.observe(this.panel)
      signal.addEventListener('abort', () => resize.disconnect())
      window.addEventListener('resize', this.schedule, { signal })
      window.addEventListener('scroll', this.schedule, { signal, capture: true })
      visualViewport?.addEventListener('resize', this.schedule, { signal })
      visualViewport?.addEventListener('scroll', this.schedule, { signal })
      const outside = (e: Event) => {
        const path = e.composedPath()
        const otherAction = this.disclosure && this.trigger && path.includes(this.trigger) && !path.includes(this.disclosure)
        if (!path.includes(this) || otherAction) this.close(false)
      }
      document.addEventListener('pointerdown', outside, { signal, capture: true })
      document.addEventListener('focusin', outside, { signal })
      document.addEventListener(
        'keydown',
        (event) => {
          if (event.key === 'Escape' && !event.defaultPrevented && !this.hasAttribute('data-branch')) {
            event.preventDefault()
            this.close()
          }
        },
        { signal },
      )
      this.focusPanel()
    }
    private layoutDialog() {
      if (!(this.panel instanceof HTMLDialogElement)) return
      const anchor = this.trigger?.getBoundingClientRect()
      const panel = this.panel.getBoundingClientRect()
      if (!anchor || !panel.width || !panel.height) return
      const x = Math.max(
        0,
        Math.min(100, ((anchor.left + anchor.width / 2 - panel.left) / panel.width) * 100),
      )
      const y = Math.max(
        0,
        Math.min(100, ((anchor.top + anchor.height / 2 - panel.top) / panel.height) * 100),
      )
      this.panel.style.setProperty('--origin-x', `${x}%`)
      this.panel.style.setProperty('--origin-y', `${y}%`)
      this.panel.style.setProperty('--fold', y < 50 ? '72% 8% 0 8%' : '0 8% 72% 8%')
    }
    private cancelClosing() {
      if (!this.closing) return
      this.closing = false
      if (this.closingTimer != null) {
        clearTimeout(this.closingTimer)
        this.closingTimer = undefined
      }
      if (this.closingEnd) {
        this.panel.removeEventListener('animationend', this.closingEnd)
        this.closingEnd = undefined
      }
      this.panel.removeAttribute('data-closing')
    }
    private finishDismiss() {
      if (!this.closing) return
      this.cancelClosing()
      if (this.panel instanceof HTMLDialogElement) {
        if (this.panel.open) this.panel.close()
      } else {
        this.panel.hidePopover?.()
        this.popoverShown = false
      }
      this.panel.hidden = true
      this.panel.removeAttribute('data-painted')
      this.removeAttribute('data-pointer')
      const active = document.activeElement
      const focusStillInside =
        !active ||
        active === document.body ||
        active === this ||
        this.contains(active) ||
        this.shadowRoot?.activeElement === active
      if (this.restoreOnClose && focusStillInside)
        (this.disclosure ?? this.trigger ?? this.previous)?.focus({ preventScroll: true })
      this.previous = undefined
      this.restoreOnClose = true
      this.didDismiss()
    }
    private forceDismiss(restore: boolean) {
      this.motion?.stop()
      this.listeners?.abort()
      this.listeners = undefined
      cancelAnimationFrame(this.frame)
      this.frame = 0
      this.cancelClosing()
      if (this.panel instanceof HTMLDialogElement) this.panel.close()
      else {
        this.panel.hidePopover?.()
        this.popoverShown = false
      }
      this.panel.hidden = true
      this.panel.removeAttribute('data-painted')
      this.removeAttribute('data-pointer')
      if (restore) (this.disclosure ?? this.trigger ?? this.previous)?.focus({ preventScroll: true })
      this.previous = undefined
      this.restoreOnClose = true
    }
    protected dismiss(restore: boolean) {
      if (this.closing) {
        this.restoreOnClose ||= restore
        return
      }
      if (!this.listeners) return
      this.restoreOnClose = restore
      this.listeners.abort()
      this.listeners = undefined
      cancelAnimationFrame(this.frame)
      this.frame = 0
      this.removeAttribute('data-pointer')
      this.panel.hidden = false
      this.panel.setAttribute('data-closing', '')
      this.closing = true
      if (this.motion) {
        if (this.parentPanel || !this.motion.play(this.trigger, false)) this.finishDismiss()
        return
      }
      this.closingEnd = (event) => {
        if (event.target === this.panel && event.animationName === 'panel-out') this.finishDismiss()
      }
      this.panel.addEventListener('animationend', this.closingEnd)
      this.closingTimer = window.setTimeout(() => this.finishDismiss(), 340)
      if (matchMedia('(prefers-reduced-motion: reduce)').matches)
        queueMicrotask(() => this.finishDismiss())
    }
  }
  customElements.define('liquid-popover', Popover)

  class Picker extends Popover {
    private palette = this.panel.querySelector<HTMLSlotElement>('[name=palette]')
    private marker = document.createElement('div')
    private back = document.createElement('button')
    private branch?: Picker
    private pending?: number
    private hovered?: HTMLElement
    private get parentMenu(): Picker | undefined {
      const owner = this.parentElement
      return owner instanceof Picker && owner.localName === 'liquid-menu' && this.localName === 'liquid-menu'
        ? owner : undefined
    }
    protected get parentPanel(): HTMLElement | undefined { return this.parentMenu?.panel }
    private marked?: HTMLElement
    private size = new ResizeObserver(() => this.placeMarker(this.marked, false))
    private search = ''
    private lastKey = 0
    private fromEnd = false
    private changes = new MutationObserver(() => {
      this.sync()
      if (this.branch && !this.enabled.includes(this.branch.trigger!)) {
        this.branch.close(false)
        this.clearBranch()
      }
      if (this.open && !this.branch && !this.enabled.some((item) => item.matches(':focus'))) this.focusPanel()
      if (this.marked) this.placeMarker(this.enabled.includes(this.marked) ? this.marked : undefined, false)
    })

    constructor() {
      super()
      this.panel.setAttribute('role', this.localName === 'liquid-select' ? 'listbox' : 'menu')
      this.marker.setAttribute('part', 'highlight')
      this.marker.setAttribute('aria-hidden', 'true')
      this.content.before(this.marker)
      if (this.palette) {
        this.back.hidden = true
        this.back.type = 'button'
        this.back.tabIndex = -1
        this.back.setAttribute('role', 'menuitem')
        this.back.setAttribute('part', 'back')
        this.content.before(this.back)
      }
      this.palette?.addEventListener('scroll', () => this.placeMarker(this.marked, false))
      this.addEventListener('keydown', (e) => this.navigate(e))
      // The last input owns the highlight. Moving focus with the pointer also
      // makes Enter and arrow navigation start from the row the user sees.
      this.panel.addEventListener('pointermove', e => {
        if (!this.open || e.pointerType === 'touch' || !this.owns(e)) return
        this.parentMenu?.cancelHover()
        this.toggleAttribute('data-pointer', true)
        const path = e.composedPath()
        const item = this.enabled.find(entry => path.includes(entry))
        if (item === this.hovered && (this.pending != null || this.marked === item)) return
        this.cancelHover()
        this.hovered = item
        // Allow diagonal travel through a neighbouring row on the way into
        // the side panel. Entering the panel cancels this pending change.
        if (this.branch && this.branch.trigger !== item) {
          if (item) this.pending = window.setTimeout(() => this.pointTo(item), 210)
        } else this.pointTo(item)
      })
      this.panel.addEventListener('pointerleave', () => {
        this.cancelHover()
        if (!this.branch && this.hasAttribute('data-pointer')) this.placeMarker()
      })
      this.panel.addEventListener('focusin', e => {
        if (this.owns(e) && !this.hasAttribute('data-pointer'))
          this.placeMarker(this.enabled.find(item => item === e.target))
      })
      this.panel.addEventListener('click', (e) => {
        if (!this.owns(e)) return
        const item = this.items.find((entry) => e.composedPath().includes(entry))
        if (item && !this.submenu(item) && this.enabled.includes(item) && !e.defaultPrevented) this.choose(item)
      })
      this.content.parentElement!.addEventListener('scroll', () => this.branch?.layout())
    }
    connectedCallback() {
      this.toggleAttribute('data-submenu', !!this.parentMenu)
      this.sync()
      super.connectedCallback()
      this.size.observe(this.panel)
      this.changes.observe(this, {
        childList: true,
        characterData: true,
        subtree: true,
        attributes: true,
        attributeFilter: ['disabled', 'value', 'hidden', 'aria-disabled', 'aria-current', 'aria-checked', 'slot'],
      })
    }
    disconnectedCallback() {
      this.cancelHover()
      this.branch?.close(false)
      this.clearBranch()
      this.changes.disconnect()
      this.size.disconnect()
      this.placeMarker()
      super.disconnectedCallback()
    }
    private owns(e: Event) {
      return e.composedPath().find(node => node instanceof HTMLElement && node.part.contains('panel')) === this.panel
    }
    private submenu(item?: HTMLElement) {
      return item?.slot === 'trigger' && item.parentElement instanceof Picker && item.parentElement !== this
        ? item.parentElement : undefined
    }
    private cancelHover() {
      clearTimeout(this.pending)
      this.pending = undefined
      this.hovered = undefined
    }
    private clearBranch() {
      this.branch = undefined
      this.removeAttribute('data-branch')
      this.removeAttribute('data-covered')
    }
    private pointTo(item?: HTMLElement) {
      this.pending = undefined
      if (!this.open || (item && !this.enabled.includes(item))) return
      const sub = this.submenu(item)
      if (this.branch !== sub) this.branch?.close(false)
      if (item && !item.matches(':focus')) item.focus({ preventScroll: true })
      this.placeMarker(item)
      if (sub && !sub.open) this.pending = window.setTimeout(() => {
        if (!this.open || !this.enabled.includes(item!)) return
        sub.setAttribute('data-pointer', '')
        sub.show()
      }, 135)
    }
    protected dismiss(restore: boolean) {
      this.cancelHover()
      this.branch?.close(false)
      const parent = this.parentMenu
      if (parent?.branch === this) {
        parent.clearBranch()
        if (restore) parent.removeAttribute('data-pointer')
      }
      super.dismiss(restore)
    }
    // One moving background serves every row. The scroll container owns it so
    // the glass, text and highlight stay aligned while the list is scrolling.
    private placeMarker(item?: HTMLElement, animate = true) {
      const previous = this.marked
      this.marked = item
      const marker = this.marker
      marker.toggleAttribute('data-moving', animate && !!previous)
      marker.toggleAttribute('data-visible', !!item)
      if (!item) return
      const area = this.content.parentElement!
      const list = area.getBoundingClientRect()
      const row = item.getBoundingClientRect()
      const x = row.left - list.left + area.scrollLeft
      const y = row.top - list.top + area.scrollTop
      marker.style.transform = `translate3d(${x}px,${y}px,0)`
      marker.style.width = row.width + 'px'
      marker.style.height = row.height + 'px'
      marker.style.borderRadius = getComputedStyle(item).borderRadius
    }
    protected get items(): HTMLElement[] {
      const rows = this.content.assignedElements().map(el => el.localName === 'liquid-menu'
        ? el.querySelector(':scope > button[slot=trigger]') : el)
      if (!this.back.hidden) rows.unshift(this.back)
      if (this.palette) rows.push(...this.palette.assignedElements())
      return rows.filter((el): el is HTMLElement => el instanceof HTMLElement && el.localName !== 'hr')
    }
    protected get enabled() {
      return this.items.filter(
        (item) => !item.matches('[hidden],[data-filtered],[disabled],:disabled,[aria-disabled=true]'),
      )
    }
    protected sync() {
      const items = this.items
      const choices = items.some(item => !item.slot && item.hasAttribute('aria-current'))
      this.panel.toggleAttribute('data-choices', choices)
      if (this.parentMenu) this.back.textContent = this.getAttribute('aria-label') || this.trigger?.textContent || 'Back'
      for (const item of items) {
        if (item.slot === 'trigger') item.parentElement?.toggleAttribute('data-indent', choices)
        item.tabIndex = -1
        if (!item.hasAttribute('role'))
          item.setAttribute('role', item.matches('[slot=palette][aria-checked]') ? 'menuitemradio' : 'menuitem')
      }
    }
    protected choose(item: HTMLElement) {
      if (item === this.back) { this.close(); return }
      const role = item.getAttribute('role')
      if (role === 'menuitemcheckbox') {
        item.setAttribute('aria-checked', String(item.getAttribute('aria-checked') !== 'true'))
        if (!item.hasAttribute('data-keep-open')) this.close()
        return
      }
      if (role === 'menuitemradio') {
        const group = item.getAttribute('data-group')
        if (group) {
          for (const option of this.items)
            if (option.getAttribute('role') === 'menuitemradio' && option.getAttribute('data-group') === group)
              option.setAttribute('aria-checked', String(option === item))
        } else item.setAttribute('aria-checked', 'true')
        if (!item.hasAttribute('data-keep-open')) this.close()
        return
      }
      let root: Picker = this
      while (root.parentMenu) root = root.parentMenu
      root.close()
    }
    private moveTo(item?: HTMLElement) {
      if (!item) {
        this.panel.focus({ preventScroll: true })
        this.placeMarker()
        return
      }
      item.focus({ preventScroll: true })
      if (item.slot === 'palette') item.scrollIntoView({ block: 'nearest', inline: 'nearest' })
      const scroll = this.content.parentElement!
      const box = scroll.getBoundingClientRect()
      const option = item.getBoundingClientRect()
      if (option.top < box.top) scroll.scrollTop += option.top - box.top
      if (option.bottom > box.bottom) scroll.scrollTop += option.bottom - box.bottom
      if (!this.hasAttribute('data-pointer')) this.placeMarker(item)
    }
    protected focusPanel() {
      this.search = ''
      this.placeMarker()
      if (this.localName === 'liquid-select') {
        const filter = this.shadowRoot!.querySelector<HTMLInputElement>('[part=search]')
        if (filter && !filter.hidden) { filter.focus({ preventScroll: true }); return }
      }
      const parent = this.parentMenu
      if (parent) {
        parent.cancelHover()
        if (parent.branch !== this) parent.branch?.close(false)
        parent.branch = this
        parent.setAttribute('data-branch', '')
        parent.setAttribute('data-pointer', '')
        parent.placeMarker(this.trigger)
        if (this.hasAttribute('data-pointer') && this.trigger?.matches(':focus') && this.back.hidden) return
      }
      const items = this.enabled
      const current = items.find((item) => item.getAttribute('aria-selected') === 'true')
      this.moveTo(current ?? (this.fromEnd ? items.at(-1) : items.find(item => item !== this.back) ?? items[0]))
    }
    private navigate(e: KeyboardEvent) {
      if (e.altKey || e.ctrlKey || e.metaKey || e.defaultPrevented || e.isComposing) return
      if (this.parentMenu ? !this.owns(e) : this.branch && e.composedPath().includes(this.branch.panel)) return
      this.cancelHover()
      const rtl = getComputedStyle(this).direction === 'rtl'
      const exiting = e.key === (rtl ? 'ArrowRight' : 'ArrowLeft')
      if (this.parentMenu && (e.key === 'Escape' || (exiting && document.activeElement?.slot !== 'palette'))) {
        e.preventDefault()
        this.close()
        return
      }
      const items = this.enabled
      if (!items.length) return
      if (!this.open) {
        if (!this.acceptsTrigger(e) || (e.key !== 'ArrowDown' && e.key !== 'ArrowUp')) return
        e.preventDefault()
        this.fromEnd = e.key === 'ArrowUp'
        this.show()
        this.fromEnd = false
        return
      }
      const current = items.findIndex((item) => item.matches(':focus'))
      const sub = this.submenu(items[current])
      if (sub && (e.key === (rtl ? 'ArrowLeft' : 'ArrowRight') || e.key === 'Enter' || e.key === ' ')) {
        e.preventDefault()
        sub.removeAttribute('data-pointer')
        if (sub.open) sub.focusPanel()
        else sub.show()
        return
      }
      if (this.branch) {
        this.branch.close(false)
        this.removeAttribute('data-pointer')
        if (exiting || e.key === 'Escape') { e.preventDefault(); return }
      }
      const delta = e.key === 'ArrowDown' ? 1 : e.key === 'ArrowUp' ? -1 : 0
      if (items[current]?.slot === 'palette' && (e.key === 'ArrowLeft' || e.key === 'ArrowRight')) {
        const row = items.filter(item => item.slot === 'palette')
        const right = getComputedStyle(this).direction === 'rtl' ? -1 : 1
        const dx = e.key === 'ArrowRight' ? right : -right
        this.moveTo(row[(row.indexOf(items[current]) + dx + row.length) % row.length])
      } else if (delta) {
        // Up/down sees the horizontal choices as one row, entered at its checked item.
        const rows = items.filter(item => item.slot !== 'palette')
        const choices = items.filter(item => item.slot === 'palette')
        if (choices.length) rows.push(choices.find(item => item.ariaChecked === 'true') ?? choices[0])
        const index = Math.min(current, rows.length - 1)
        this.moveTo(rows[(index + delta + rows.length) % rows.length])
      } else if (e.key === 'Home') this.moveTo(items[0])
      else if (e.key === 'End') this.moveTo(items.at(-1))
      else if (e.key === 'Enter' || e.key === ' ') items[current]?.click()
      else if (e.key === 'Tab') {
        this.close()
        return
      } else if (e.key.length === 1) {
        const now = performance.now()
        const letter = e.key.toLocaleLowerCase()
        this.search =
          now - this.lastKey < 600 && this.search !== letter ? this.search + letter : letter
        this.lastKey = now
        const ordered = items.slice(current + 1).concat(items.slice(0, current + 1))
        const found = ordered.find((item) =>
          item.textContent?.trim().toLocaleLowerCase().startsWith(this.search),
        )
        if (found) this.moveTo(found)
      } else return
      e.preventDefault()
    }
  }

  class Option extends HTMLElement implements LiquidOptionElement {
    static observedAttributes = ['value', 'disabled', 'hidden']
    private field: HTMLElement | null = null
    connectedCallback() {
      upgrade(this, ['value', 'disabled'])
      this.field = this.parentElement
      this.notifyField()
    }
    disconnectedCallback() {
      this.notifyField()
      this.field = null
    }
    attributeChangedCallback() {
      this.notifyField()
    }
    private notifyField() {
      if (this.field instanceof Select && this.field.isConnected) this.field.optionsChanged()
    }
    get value() {
      return this.getAttribute('value') ?? this.textContent?.trim() ?? ''
    }
    set value(value: string) {
      this.setAttribute('value', value)
    }
    get disabled() {
      return this.hasAttribute('disabled')
    }
    set disabled(value: boolean) {
      this.toggleAttribute('disabled', value)
    }
  }

  class Select extends formControl(Picker, 'value') implements LiquidSelectElement {
    static observedAttributes = [...Popover.observedAttributes, 'disabled', 'value', 'placeholder', 'search', 'empty']
    protected get items() {
      return super.items.filter((el): el is Option => el instanceof Option)
    }
    private filter = document.createElement('input')
    private empty = document.createElement('div')
    constructor() {
      super()
      this.filter.type = 'search'
      this.filter.part.add('search')
      this.filter.hidden = !this.hasAttribute('search')
      this.filter.placeholder = this.getAttribute('search') || 'Search'
      this.filter.setAttribute('aria-label', this.filter.placeholder)
      this.empty.part.add('empty')
      this.empty.hidden = true
      this.empty.textContent = this.getAttribute('empty') || 'No results'
      this.content.parentElement!.prepend(this.filter, this.empty)
      this.filter.addEventListener('input', () => this.filterItems())
      this.filter.addEventListener('keydown', e => {
        if (e.key === 'Enter') { e.preventDefault(); this.enabled[0]?.click() }
        if (e.key === 'Escape') { e.preventDefault(); this.filter.value = ''; this.filterItems() }
      })
    }
    private filterItems() {
      const query = this.filter.value.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLocaleLowerCase().trim()
      for (const item of this.items) {
        const group = item.getAttribute('group') || ''
        const text = (item.textContent || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLocaleLowerCase()
        const normalizedGroup = group.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLocaleLowerCase()
        item.toggleAttribute('data-filtered', !!query && !text.includes(query) && !normalizedGroup.includes(query))
      }
      this.empty.hidden = !query || this.items.some(item => !item.hasAttribute('data-filtered'))
    }
    private get selected() {
      const value = this.getAttribute('value')
      const items = this.items.filter((item) => !item.disabled && !item.hidden)
      return (
        items.find((item) => item.value === value) ??
        (this.hasAttribute('placeholder') ? undefined : items[0])
      )
    }
    get value() {
      return this.selected?.value ?? ''
    }
    set value(value: string) {
      this.setAttribute('value', value)
    }
    get disabled() {
      return this.hasAttribute('disabled')
    }
    set disabled(value: boolean) {
      this.toggleAttribute('disabled', value)
    }
    connectedCallback() {
      upgrade(this, ['value', 'disabled'])
      this.connectField()
      super.connectedCallback()
      if (!this.hasAttribute('aria-label') && this.labels) {
        this.trigger!.ariaLabelledByElements = Array.from(this.labels) as Element[]
      }
    }
    attributeChangedCallback(name: string, old: string | null, next: string | null) {
      if (
        name === 'open' &&
        next != null &&
        (this.matches(':disabled,[disabled]') ||
          (this.trigger instanceof HTMLButtonElement && this.trigger.disabled))
      ) {
        this.close()
        return
      }
      super.attributeChangedCallback(name, old, next)
      if (this.isConnected && name !== 'open') this.sync()
    }
    formResetCallback() {
      this.close()
      this.resetField()
    }
    formDisabledCallback() {
      this.sync()
    }
    // A form can be submitted before the observer updates the visible list.
    optionsChanged() {
      this.setFormValue(this.selected?.value ?? null)
    }
    protected sync() {
      const selected = this.selected
      const trigger = this.shadowRoot!.querySelector('button')!
      trigger.disabled =
        this.matches(':disabled,[disabled]') ||
        !this.items.some((item) => !item.disabled && !item.hidden)
      trigger.querySelector('span')!.textContent =
        selected?.textContent ?? this.getAttribute('placeholder') ?? ''
      this.setFormValue(selected?.value ?? null)
      this.filter.hidden = !this.hasAttribute('search')
      this.filter.placeholder = this.getAttribute('search') || 'Search'
      this.filter.setAttribute('aria-label', this.filter.placeholder)
      this.empty.textContent = this.getAttribute('empty') || 'No results'
      for (const [i, item] of this.items.entries()) {
        const delay = String(Math.min(i, 6) * .04)
        if (item.style.getPropertyValue('--liquid-delay') !== delay) item.style.setProperty('--liquid-delay', delay)
        item.tabIndex = -1
        item.setAttribute('role', 'option')
        item.setAttribute('aria-selected', String(item === selected))
        if (item.getAttribute('aria-disabled') !== String(item.disabled))
          item.setAttribute('aria-disabled', String(item.disabled))
      }
      this.filterItems()
      if (trigger.disabled) this.close()
    }
    protected focusPanel() {
      this.filter.value = ''
      this.filterItems()
      super.focusPanel()
    }
    protected choose(item: Option) {
      const changed = this.selected !== item
      this.value = item.value
      this.filter.value = ''
      this.close()
      if (changed)
        for (const type of ['input', 'change'])
          this.dispatchEvent(new Event(type, { bubbles: true, composed: true }))
    }
  }
  customElements.define('liquid-option', Option)
  customElements.define('liquid-select', Select)
  class Dialog extends Popover implements LiquidDialogElement {
    static observedAttributes = [...Popover.observedAttributes, 'alert']
    private question?: { promise: Promise<boolean>; resolve: (answer: boolean) => void; accepted: boolean }

    get alert() { return this.hasAttribute('alert') }
    set alert(on: boolean) { this.toggleAttribute('alert', on) }
    connectedCallback() {
      upgrade(this, ['alert'])
      super.connectedCallback()
    }
    attributeChangedCallback(name: string, old: string | null, value: string | null) {
      if (name === 'alert') this.syncRole()
      if (name === 'open' && value !== null && this.question) this.question.accepted = false
      super.attributeChangedCallback(name, old, value)
    }
    private syncRole() {
      if (this.alert || this.question) this.panel.setAttribute('role', 'alertdialog')
      else this.panel.removeAttribute('role')
    }
    protected focusPanel() {
      if (!this.alert && !this.question) return super.focusPanel()
      const cancel = this.querySelector<HTMLElement>(
        '[data-close]:not([data-close="confirm"],:disabled,[disabled],[hidden],[aria-disabled="true"])')
      const target = cancel ?? this.panel
      target.focus({ preventScroll: true })
    }
    confirm() {
      if (!this.isConnected) return Promise.resolve(false)
      if (this.question) return this.question.promise
      let resolve!: (answer: boolean) => void
      const promise = new Promise<boolean>(done => { resolve = done })
      this.question = { promise, resolve, accepted: false }
      this.syncRole()
      if (this.open) this.focusPanel()
      else this.show()
      return promise
    }
    protected closeAction(action: Element) {
      if (this.question) this.question.accepted = action.getAttribute('data-close') === 'confirm'
      this.close()
    }
    protected didDismiss() {
      if (!this.question) return
      this.question.resolve(this.question.accepted)
      this.question = undefined
      this.syncRole()
    }
    disconnectedCallback() {
      super.disconnectedCallback()
      if (this.question) {
        this.question.accepted = false
        this.didDismiss()
        this.open = false
      }
    }
  }
  customElements.define('liquid-dialog', Dialog)
  customElements.define('liquid-menu', class extends Picker {})
  customElements.define('liquid-dropdown-menu', class extends Picker {})
}
