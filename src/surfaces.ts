import { formControl, upgrade, type LiquidFormField } from './form.js'
import { ellipsisStyle } from './label.js'
import { PopupMotion } from './popup-motion.js'

export interface LiquidPopoverElement extends HTMLElement {
  open: boolean
  show(): void
  close(): void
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
    'liquid-dialog': LiquidPopoverElement
    'liquid-menu': LiquidPopoverElement
  }
}

// The stage owns the only WebGL context. Top-layer panels need their own
// presentation bitmap because the stage is behind the document's content.
export const surfaces = new WeakMap<
  Element,
  {
    box: HTMLElement
    canvas?: HTMLCanvasElement
    trigger?: HTMLButtonElement
    motion?: PopupMotion
  }
>()

const style = `
  :host { display:contents }
  [part=panel] { position:fixed;inset:auto;margin:0;padding:0;border:0;isolation:isolate;z-index:1;
    box-sizing:border-box;overflow:hidden;font:inherit;color:var(--surface-color,white);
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
  dialog[data-closing]::backdrop {animation:backdrop-out .24s ease-out both}
  [part=panel][data-painted] { background:transparent }
  canvas { position:absolute;inset:0;width:100%;height:100%;z-index:-1;pointer-events:none;display:none }
  [data-painted] canvas { display:block }
  [part=content] { max-height:inherit;overflow:auto;overscroll-behavior:contain;
    padding:var(--panel-padding,18px);box-sizing:border-box }
  :host(liquid-select) {display:inline-block;min-width:0;vertical-align:middle}
  [part=trigger] {width:100%;border:1px solid #ffffff50;border-radius:999px;display:flex;
    align-items:center;justify-content:space-between;padding:0 16px;gap:16px;min-height:42px;
    font:inherit;color:var(--surface-color,white);background:var(--surface-fallback,#dff4ff26);cursor:pointer}
  [part=trigger][data-painted] {border-color:transparent;background:transparent}
  [part=trigger], ::slotted([slot=trigger]) {opacity:var(--liquid-trigger-opacity,1)}
  [part=trigger] span {${ellipsisStyle('16px')}}
  [part=trigger]::after {content:'';height:6px;width:6px;border:solid currentColor;
    border-width:0 1.6px 1.6px 0;transform:translateY(-2px) rotate(45deg);flex:none}
  [part=trigger]:disabled, ::slotted([disabled]) {opacity:.48;cursor:default}
  [role=listbox] {width:var(--panel-width,max(160px,var(--anchor-width)))}
  :is([role=listbox],[role=menu]) [part=content] {padding:6px}
  :is([role=listbox],[role=menu]) ::slotted(*) {display:flex;align-items:center;gap:10px;
    min-height:42px;width:100%;padding:9px 14px;box-sizing:border-box;border-radius:16px;
    background:none;border:none;color:inherit;font:inherit;text-align:start;cursor:pointer}
  :is([role=listbox],[role=menu]) ::slotted(:is(:focus,:hover):not([disabled])) {background:#ffffff24}
  :is([role=listbox],[role=menu]) ::slotted(:focus-visible) {outline:2px solid currentColor;outline-offset:-3px}
  ::slotted([aria-selected=true]) {font-weight:650}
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

function position(panel: HTMLElement, anchor: HTMLElement | undefined, placement: string) {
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
  const a = anchor.getBoundingClientRect()
  const above = a.top - top - 8
  const below = top + height - a.bottom - 8
  panel.style.setProperty('--anchor-width', a.width + 'px')
  const desired = panel.querySelector('[part=content]')!.scrollHeight
  const up = placement.startsWith('top')
    ? above >= desired || above >= below
    : below < desired && above > below
  const right = (getComputedStyle(anchor).direction === 'rtl') !== placement.endsWith('end')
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
        :host{display:block;box-sizing:border-box;border-radius:var(--card-radius,28px);color:var(--surface-color,white)}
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
    protected content: HTMLSlotElement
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
      const tag = modal ? 'dialog' : 'div'
      const trigger = select
        ? '<button type="button" role="combobox" part="trigger" aria-controls="panel"><span></span></button>'
        : '<slot name="trigger"></slot>'
      root.innerHTML = `<style>${style}</style>${trigger}
        <${tag} id="panel" part="panel" hidden ${modal ? '' : 'popover="manual" role="dialog" tabindex="-1"'}>
          <canvas aria-hidden="true"></canvas><div part="content"><slot></slot></div>
        </${tag}>`
      this.panel = root.querySelector('#panel')!
      this.content = root.querySelector('slot:not([name])')!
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
        if (event.defaultPrevented) return
        this.toggleAttribute('data-pointer', event.detail > 0)
        this.open = !this.open
      })
      this.addEventListener('keydown', () => this.removeAttribute('data-pointer'))
      this.panel.addEventListener('click', (e) => {
        if (
          e.target instanceof Element &&
          e.target.closest('[data-close]') &&
          e.target.closest('liquid-popover,liquid-dialog') === this
        )
          this.close()
        if (modal && e.target === this.panel) {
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
      this.trigger =
        this.shadowRoot!.querySelector<HTMLElement>('[part=trigger]') ??
        this.querySelector<HTMLElement>(':scope > [slot=trigger]') ??
        undefined
      this.expanded()
      if (this.open) this.layout()
    }
    private expanded() {
      const button = this.trigger?.shadowRoot?.querySelector('button') ?? this.trigger
      button?.setAttribute('aria-haspopup', this.panel.getAttribute('role') ?? 'dialog')
      button?.setAttribute('aria-expanded', String(this.open))
    }
    connectedCallback() {
      upgrade(this, ['open'])
      this.bindTrigger()
      if (this.open) this.present()
    }
    disconnectedCallback() {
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

    protected layout = () => {
      if (!this.open || !this.isConnected || this.panel instanceof HTMLDialogElement) return
      position(this.panel, this.trigger, this.getAttribute('placement') ?? 'bottom-start')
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
        this.querySelector<HTMLElement>('[autofocus]:not([slot=trigger],:disabled)') ??
        this.querySelector<HTMLElement>(
          ':is(button,input,select,textarea,[href],[tabindex]):not([slot=trigger],:disabled,[hidden],[tabindex="-1"])',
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
        if (this.shadowRoot!.activeElement === this.panel) this.focusPanel()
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
      this.layout()
      this.motion?.play(this.trigger, true)
      const resize = new ResizeObserver(this.schedule)
      if (this.trigger) resize.observe(this.trigger)
      resize.observe(this.panel)
      signal.addEventListener('abort', () => resize.disconnect())
      window.addEventListener('resize', this.schedule, { signal })
      window.addEventListener('scroll', this.schedule, { signal, capture: true })
      visualViewport?.addEventListener('resize', this.schedule, { signal })
      visualViewport?.addEventListener('scroll', this.schedule, { signal })
      const outside = (e: Event) => {
        if (e.composedPath().includes(this)) return
        this.close(false)
      }
      document.addEventListener('pointerdown', outside, { signal, capture: true })
      document.addEventListener('focusin', outside, { signal })
      document.addEventListener(
        'keydown',
        (event) => {
          if (event.key === 'Escape' && !event.defaultPrevented) {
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
        (this.trigger ?? this.previous)?.focus({ preventScroll: true })
      this.previous = undefined
      this.restoreOnClose = true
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
      if (restore) (this.trigger ?? this.previous)?.focus({ preventScroll: true })
      this.previous = undefined
      this.restoreOnClose = true
    }
    private dismiss(restore: boolean) {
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
        if (!this.motion.play(this.trigger, false)) this.finishDismiss()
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
    private search = ''
    private lastKey = 0
    private fromEnd = false
    private changes = new MutationObserver(() => {
      this.sync()
      if (this.open && !this.enabled.some((item) => item.matches(':focus'))) this.focusPanel()
    })

    constructor() {
      super()
      this.panel.setAttribute('role', this.localName === 'liquid-select' ? 'listbox' : 'menu')
      this.addEventListener('keydown', (e) => this.navigate(e))
      this.content.addEventListener('click', (e) => {
        const item = this.items.find((entry) => e.composedPath().includes(entry))
        if (item && this.enabled.includes(item) && !e.defaultPrevented) this.choose(item)
      })
    }
    connectedCallback() {
      this.sync()
      super.connectedCallback()
      this.changes.observe(this, {
        childList: true,
        characterData: true,
        subtree: true,
        attributes: true,
        attributeFilter: ['disabled', 'value', 'hidden', 'aria-disabled'],
      })
    }
    disconnectedCallback() {
      this.changes.disconnect()
      super.disconnectedCallback()
    }
    protected get items(): HTMLElement[] {
      return this.content
        .assignedElements()
        .filter((el): el is HTMLElement => el instanceof HTMLElement)
    }
    protected get enabled() {
      return this.items.filter(
        (item) => !item.matches('[hidden],[disabled],:disabled,[aria-disabled=true]'),
      )
    }
    protected sync() {
      for (const item of this.items) {
        item.tabIndex = -1
        item.setAttribute('role', 'menuitem')
      }
    }
    protected choose(_item: HTMLElement) {
      this.close()
    }
    private moveTo(item?: HTMLElement) {
      if (!item) {
        this.panel.focus({ preventScroll: true })
        return
      }
      item.focus({ preventScroll: true })
      const scroll = this.content.parentElement!
      const box = scroll.getBoundingClientRect()
      const option = item.getBoundingClientRect()
      if (option.top < box.top) scroll.scrollTop += option.top - box.top
      if (option.bottom > box.bottom) scroll.scrollTop += option.bottom - box.bottom
    }
    protected focusPanel() {
      this.search = ''
      const items = this.enabled
      const current = items.find((item) => item.getAttribute('aria-selected') === 'true')
      this.moveTo(current ?? items.at(this.fromEnd ? -1 : 0))
    }
    private navigate(e: KeyboardEvent) {
      if (e.altKey || e.ctrlKey || e.metaKey || e.defaultPrevented || e.isComposing) return
      const items = this.enabled
      if (!items.length) return
      if (!this.open) {
        if (e.key !== 'ArrowDown' && e.key !== 'ArrowUp') return
        e.preventDefault()
        this.fromEnd = e.key === 'ArrowUp'
        this.show()
        this.fromEnd = false
        return
      }
      const current = items.findIndex((item) => item.matches(':focus'))
      const delta = e.key === 'ArrowDown' ? 1 : e.key === 'ArrowUp' ? -1 : 0
      if (delta) this.moveTo(items[(current + delta + items.length) % items.length])
      else if (e.key === 'Home') this.moveTo(items[0])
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
    constructor() {
      super()
      this.attachShadow({ mode: 'open' }).innerHTML = `<style>
        :host([aria-selected=true])::after{content:'✓';margin-inline-start:auto}
      </style><slot></slot>`
    }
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
    static observedAttributes = [...Popover.observedAttributes, 'disabled', 'value', 'placeholder']
    protected get items() {
      return super.items.filter((el): el is Option => el instanceof Option)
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
      for (const item of this.items) {
        item.tabIndex = -1
        item.setAttribute('role', 'option')
        item.setAttribute('aria-selected', String(item === selected))
        if (item.getAttribute('aria-disabled') !== String(item.disabled))
          item.setAttribute('aria-disabled', String(item.disabled))
      }
      if (trigger.disabled) this.close()
    }
    protected choose(item: Option) {
      const changed = this.selected !== item
      this.value = item.value
      this.close()
      if (changed)
        for (const type of ['input', 'change'])
          this.dispatchEvent(new Event(type, { bubbles: true, composed: true }))
    }
  }
  customElements.define('liquid-option', Option)
  customElements.define('liquid-select', Select)
  customElements.define('liquid-dialog', class extends Popover {})
  customElements.define('liquid-menu', class extends Picker {})
}
