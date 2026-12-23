import { formControl, upgrade, type LiquidFormField } from './form.js'
import { dateModel, localDateValue, type LiquidDateMode, type ReelModel, type ReelSpec } from './date-reel.js'
import { ReelColumn } from './reel-motion.js'
import { surfaces, type LiquidOptionElement } from './surfaces.js'

interface ReelField extends LiquidFormField {
  value: string
  disabled: boolean
  readOnly: boolean
  settle(): void
}
export interface LiquidWheelElement extends ReelField {
  loop: boolean
}
export interface LiquidDateReelElement extends ReelField {
  mode: LiquidDateMode
  min: string
  max: string
  minuteStep: number
  hourCycle: 12 | 24
}
declare global {
  interface HTMLElementTagNameMap {
    'liquid-wheel': LiquidWheelElement
    'liquid-date-reel': LiquidDateReelElement
  }
}

const style = `
  :host {display:inline-block;vertical-align:middle;box-sizing:border-box;width:min(100%, 420px);
    --row:var(--reel-row-height,40px);font:500 19px/1.2 system-ui,sans-serif;font-variant-numeric:tabular-nums}
  :host(liquid-wheel) {width:min(100%, 180px)}
  :host([mode=date]) {width:min(100%, 280px)}
  :host([mode=time]) {width:min(100%, 200px)}
  :host([disabled]), :host(:disabled) {opacity:.5}
  [part=drum] {display:flex;align-items:center;position:relative;isolation:isolate;height:calc(5 * var(--row));
    user-select:none;-webkit-user-select:none;-webkit-tap-highlight-color:transparent}
  [part=drum][hidden] {display:none}
  [part=band] {position:absolute;inset-inline:0;top:40%;height:20%;border-radius:16px;
    pointer-events:none;background:var(--reel-fallback,#8196ac38)}
  [part=band][data-painted] {background:transparent}
  [part=column] {height:100%;flex:1;min-width:0;position:relative;overflow:clip;
    mask-image:linear-gradient(transparent 4%,black 18%,black 82%,transparent 96%);outline:none}
  [part=column][aria-disabled=false][aria-readonly=false] {touch-action:none;cursor:ns-resize}
  [part=column][aria-disabled=false][aria-readonly=false]:active {cursor:grabbing}
  [part=column]:focus-visible::after {content:"";position:absolute;inset:40% 1px;
    border-radius:12px;box-shadow:inset 0 0 0 2px currentColor}
  [data-field=year] {flex:1.45}
  [data-field=period] {flex:1.15}
  [part=column] span {position:absolute;top:40%;height:20%;inset-inline:0;line-height:var(--row);
    white-space:nowrap;overflow:hidden;text-overflow:ellipsis;text-align:center;pointer-events:none}
  [data-center] {font-weight:650}
  [part=separator] {font-weight:600;margin-inline:-.1em}
  [data-field=day] + [part=column] {margin-inline-start:2%}
  @media (forced-colors:active) {
    [part=band] {outline:1px solid CanvasText}
    [part=column]:focus-visible::after {outline:2px solid Highlight;outline-offset:-2px}
  }
`

export function defineReels() {
  abstract class Reel extends formControl(HTMLElement, 'value') implements ReelField {
    static observedAttributes = ['value', 'disabled', 'readonly', 'aria-label', 'lang']
    protected abstract model(): ReelModel
    protected abstract properties: string[]
    private drum: HTMLElement
    private columns: ReelColumn[] = []
    private current?: ReelModel
    private updating = false

    constructor() {
      super()
      const root = this.attachShadow({ mode: 'open', delegatesFocus: true })
      root.innerHTML = `<style>${style}</style><div part="drum"><div part="band" aria-hidden="true"></div></div>`
      this.drum = root.querySelector('[part=drum]')!
      surfaces.set(this, { box: root.querySelector('[part=band]')! })
      this.drum.addEventListener('keydown', e => {
        if (e.altKey || e.ctrlKey || e.metaKey || !['ArrowLeft', 'ArrowRight'].includes(e.key)) return
        const at = this.columns.findIndex(c => c.node === e.target)
        const rtl = getComputedStyle(this).direction === 'rtl'
        const next = this.columns[at + ((e.key === 'ArrowRight') !== rtl ? 1 : -1)]
        if (!next) return
        e.preventDefault()
        next.node.focus({ preventScroll: true })
      })
    }

    connectedCallback() {
      upgrade(this, [...this.properties, 'disabled', 'readOnly', 'value'])
      this.connectField()
      if (!this.hasAttribute('role')) this.setAttribute('role', 'group')
      this.sync(false)
    }
    disconnectedCallback() {
      for (const column of this.columns) column.cancel()
      this.current = undefined
      surfaces.get(this)?.box.removeAttribute('data-painted')
    }
    attributeChangedCallback(name: string, old: string | null, next: string | null) {
      if (this.isConnected && old !== next && !this.updating) this.sync(name === 'value')
    }
    formResetCallback() {
      this.updating = true
      this.resetField()
      this.updating = false
      this.sync(false)
    }
    formDisabledCallback() { if (this.isConnected) this.sync(false) }
    settle() {
      for (const column of this.columns) column.settle()
    }
    get value() { return this.current?.value ?? this.getAttribute('value') ?? '' }
    set value(value: string) {
      if (this.getAttribute('value') === value && this.isConnected) this.sync(false)
      else this.setAttribute('value', value)
    }
    get disabled() { return this.hasAttribute('disabled') }
    set disabled(on: boolean) { this.toggleAttribute('disabled', on) }
    get readOnly() { return this.hasAttribute('readonly') }
    set readOnly(on: boolean) { this.toggleAttribute('readonly', on) }

    private choose(field: ReelSpec['field'], n: number) {
      if (!this.current || this.matches(':disabled') || this.disabled || this.readOnly) return
      const next = this.current.select(field, n)
      if (next === this.value) return
      this.updating = true
      this.setAttribute('value', next)
      this.updating = false
      this.sync(true, true)
      this.dispatchEvent(new Event('input', { bubbles: true, composed: true }))
      if (this.value === next) this.dispatchEvent(new Event('change', { bubbles: true, composed: true }))
    }

    protected sync(animate: boolean, preserveTurns = false) {
      const model = this.current = this.model()
      this.setFormValue(model.columns.length ? model.value : null)
      const specs = model.columns
      const disabled = this.disabled || this.matches(':disabled')
      if (specs.length !== this.columns.length || specs.some((s, i) => s.field !== this.columns[i].node.dataset.field)) {
        for (const col of this.columns) { col.cancel(); col.node.remove() }
        this.drum.querySelector('[part=separator]')?.remove()
        this.columns = specs.map(spec => {
          const col = new ReelColumn(spec, n => this.choose(spec.field, n))
          if (spec.field === 'minute') {
            const colon = document.createElement('span')
            colon.setAttribute('part', 'separator')
            colon.setAttribute('aria-hidden', 'true')
            colon.textContent = ':'
            this.drum.append(colon)
          }
          this.drum.append(col.node)
          return col
        })
      }
      this.drum.hidden = !specs.length
      this.columns.forEach((col, i) => col.sync(specs[i], disabled, this.readOnly, animate, preserveTurns))
    }
  }

  class Wheel extends Reel implements LiquidWheelElement {
    static observedAttributes = [...Reel.observedAttributes, 'loop']
    protected properties = ['loop']
    private observer = new MutationObserver(records => {
      if (records.some(r => r.type !== 'attributes' || r.target !== this)) this.sync(false)
    })
    get loop() { return this.hasAttribute('loop') }
    set loop(on: boolean) { this.toggleAttribute('loop', on) }
    connectedCallback() {
      super.connectedCallback()
      this.observer.observe(this, { subtree: true, childList: true, characterData: true,
        attributes: true, attributeFilter: ['value', 'disabled', 'hidden'] })
    }
    disconnectedCallback() {
      this.observer.disconnect()
      super.disconnectedCallback()
    }
    protected model(): ReelModel {
      const options = Array.from(this.querySelectorAll<LiquidOptionElement>(':scope > liquid-option:not([disabled]):not([hidden])'))
      const index = Math.max(0, options.findIndex(option => option.value === this.getAttribute('value')))
      return {
        value: options[index]?.value ?? '',
        columns: options.length ? [{
          field: 'option', name: this.getAttribute('aria-label') || '选项',
          min: 0, max: options.length - 1, current: index, step: 1, loop: this.loop && options.length > 1,
          label: i => options[i].textContent?.trim() || options[i].value,
        }] : [],
        select: (_, i) => options[i].value,
      }
    }
  }

  class DateReel extends Reel implements LiquidDateReelElement {
    static observedAttributes = [...Reel.observedAttributes, 'mode', 'min', 'max', 'minute-step', 'hour-cycle']
    protected properties = ['mode', 'min', 'max', 'minuteStep', 'hourCycle']
    private initial = localDateValue('datetime')
    get mode(): LiquidDateMode {
      const mode = this.getAttribute('mode')
      return mode === 'date' || mode === 'time' ? mode : 'datetime'
    }
    set mode(mode: LiquidDateMode) { this.setAttribute('mode', mode) }
    get min() { return this.getAttribute('min') ?? '' }
    set min(value: string) { this.setAttribute('min', value) }
    get max() { return this.getAttribute('max') ?? '' }
    set max(value: string) { this.setAttribute('max', value) }
    get minuteStep() {
      const step = Number(this.getAttribute('minute-step'))
      return [1, 5, 10, 15, 30].includes(step) ? step : 1
    }
    set minuteStep(step: number) { this.setAttribute('minute-step', String(step)) }
    get hourCycle(): 12 | 24 { return this.getAttribute('hour-cycle') === '12' ? 12 : 24 }
    set hourCycle(cycle: 12 | 24) { this.setAttribute('hour-cycle', String(cycle)) }
    protected model() {
      const lang = this.closest('[lang]')?.getAttribute('lang') || navigator.language
      return dateModel(this.mode, this.getAttribute('value') ?? this.initial, this.min, this.max,
        this.minuteStep, this.hourCycle === 12, /^zh/i.test(lang))
    }
  }

  if (!customElements.get('liquid-wheel')) customElements.define('liquid-wheel', Wheel)
  if (!customElements.get('liquid-date-reel')) customElements.define('liquid-date-reel', DateReel)
}
