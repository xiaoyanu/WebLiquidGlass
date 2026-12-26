import { upgrade } from './form.js'
import type { LiquidInputElement } from './input.js'
import { SearchMotion, searchFields, dropStep } from './search-motion.js'
import { param } from './spring.js'
import { searchStyle } from './search-style.js'

export interface LiquidSearchItem {
  value: string
  label: string
  description?: string
  keywords?: readonly string[]
  image?: string
  disabled?: boolean
}

export interface LiquidSearchLayer {
  value: string
  label: string
  items?: readonly LiquidSearchItem[]
  search?: (query: string, signal: AbortSignal) => Promise<readonly LiquidSearchItem[]>
}

export interface LiquidSearchPick {
  layer: LiquidSearchLayer
  item: LiquidSearchItem
}

export interface LiquidSearchElement extends HTMLElement {
  layers: readonly LiquidSearchLayer[]
  layer: string | null
  value: string
  disabled: boolean
  readonly input: HTMLInputElement
  readonly open: boolean
  show(): void
  close(): void
  clear(): void
}

declare global {
  interface HTMLElementTagNameMap {
    'liquid-search': LiquidSearchElement
  }
  interface HTMLElementEventMap {
    'liquid-pick': CustomEvent<LiquidSearchPick>
  }
}

const fold = (s: string) => s.normalize('NFKD').replace(/[\u0300-\u036f]/g, '').toLowerCase()
function score(item: LiquidSearchItem, term: string) {
  if (!term) return 1
  const label = fold(item.label)
  if (label.startsWith(term)) return 4
  if (label.split(/[\s._/-]/).some(word => word.startsWith(term))) return 3
  if (label.includes(term)) return 2
  return item.keywords?.some(word => fold(word).includes(term)) ? 1 : 0
}

type Result = LiquidSearchPick & { rank: number }
function results(layers: readonly LiquidSearchLayer[], query: string,
  remote: Map<LiquidSearchLayer, readonly LiquidSearchItem[]>) {
  const term = fold(query.trim())
  const rows: Result[] = []
  const answered: LiquidSearchLayer[] = []
  for (const layer of layers) {
    const seen = new Set<string>()
    const add = (item: LiquidSearchItem, rank: number) => {
      if (!rank || seen.has(item.value)) return
      seen.add(item.value)
      rows.push({ item, layer, rank })
    }
    for (const item of layer.items ?? []) add(item, score(item, term))
    // A provider can match metadata the client doesn't have.
    for (const item of remote.get(layer) ?? []) add(item, score(item, term) || 1)
    if (seen.size) answered.push(layer)
  }
  return { rows: rows.sort((a, b) => b.rank - a.rank), answered }
}

function chip(layer: LiquidSearchLayer) {
  const button = document.createElement('button')
  button.type = 'button'
  button.setAttribute('aria-pressed', 'false')
  button.textContent = layer.label
  button.value = layer.value
  return button
}

// Providers only add matches during a query. Keep existing nodes attached so
// a response between pointerdown and click doesn't cancel the native click.
function arrange(parent: HTMLElement, nodes: Element[]) {
  nodes.forEach((node, index) => {
    const current = parent.children.item(index)
    if (node !== current) parent.insertBefore(node, current)
  })
  while (parent.childElementCount > nodes.length) parent.lastElementChild!.remove()
}

export function defineSearch() {
  if (customElements.get('liquid-search')) return
  class Search extends HTMLElement implements LiquidSearchElement {
    static observedAttributes = ['label', 'placeholder', 'disabled', 'layers-after', 'limit',
      'empty-label', 'loading-label', 'error-label', 'clear-label']
    private field: LiquidInputElement
    readonly input: HTMLInputElement
    private scope: HTMLButtonElement
    private erase: HTMLButtonElement
    private prompt: HTMLElement
    private hint: HTMLElement
    private panel: HTMLElement
    private filters: HTMLElement
    private list: HTMLElement
    private marker: HTMLElement
    private status: HTMLElement
    private drops: HTMLElement
    private sources: readonly LiquidSearchLayer[] = []
    private chosen?: LiquidSearchLayer
    private current?: AbortController
    private query = ''
    private composing = false
    private hovering = false
    private timer?: number
    private rows: Result[] = []
    private active = -1
    private navigated = false
    private sizes = new ResizeObserver(entries => {
      if (entries.some(entry => entry.target === this)) this.layout()
      if (entries.some(entry => entry.target === this.panel)) this.invalidate()
      this.alignText()
    })

    constructor() {
      super()
      const root = this.attachShadow({ mode: 'open' })
      root.innerHTML = `<style>${searchStyle}</style>
        <div class="body" part="body">
          <liquid-input size="lg" no-clear part="field">
            <svg slot="start" viewBox="0 0 24 24" aria-hidden="true">
              <circle cx="10" cy="10" r="7.5"/><path d="m16 16 5.5 5.5"/>
            </svg>
            <button slot="start" class="scope" type="button" aria-pressed="true" hidden></button>
            <input type="search" autocomplete="off" spellcheck="false" enterkeyhint="search"
              role="combobox" aria-autocomplete="both" aria-controls="results" aria-expanded="false">
            <button slot="end" class="erase" type="button" hidden>
              <svg viewBox="0 0 20 20" aria-hidden="true"><path d="m6 6 8 8m0-8-8 8"/></svg>
            </button>
          </liquid-input>
          <div class="overlay" aria-hidden="true">
            <div class="prompt"><span></span><span></span></div>
            <div class="hint" hidden><span></span><span part="completion"></span></div>
          </div>
          <div part="panel" aria-hidden="true" inert>
            <div class="filters"></div>
            <div id="results" role="listbox"><div part="highlight" aria-hidden="true"></div></div>
            <div role="status" aria-live="polite"></div>
          </div>
        </div>
        <span class="glow" part="glow" aria-hidden="true"></span>
        <div class="drops" inert></div>`
      this.field = root.querySelector('liquid-input')!
      this.input = root.querySelector('input')!
      this.scope = root.querySelector('.scope')!
      this.erase = root.querySelector('.erase')!
      this.prompt = root.querySelector('.prompt')!
      this.hint = root.querySelector('.hint')!
      this.panel = root.querySelector('[part=panel]')!
      this.filters = root.querySelector('.filters')!
      this.list = root.getElementById('results')!
      this.marker = root.querySelector('[part=highlight]')!
      this.status = root.querySelector('[role=status]')!
      this.drops = root.querySelector('.drops')!
      this.field.addEventListener('liquid-slide', () => this.invalidate())

      this.input.onfocus = () => this.refresh()
      this.input.onclick = () => { if (!this.open) this.refresh() }
      this.input.onkeydown = e => this.key(e)
      this.input.oninput = e => {
        if (!this.composing && !(e as InputEvent).isComposing) this.refresh()
      }
      this.input.addEventListener('compositionstart', () => {
        this.composing = true
        this.close()
      })
      this.input.addEventListener('compositionend', () => {
        this.composing = false
        if (this.input.matches(':focus')) this.refresh()
      })
      for (const type of ['selectionchange', 'scroll', 'keyup', 'click'])
        this.input.addEventListener(type, () => this.complete())
      this.addEventListener('focusout', e => {
        if (e.relatedTarget instanceof Node && root.contains(e.relatedTarget)) return
        this.close()
      })
      this.addEventListener('pointerenter', e => {
        if (e.pointerType === 'mouse') {
          this.hovering = true
          this.waitForLayers()
        }
      })
      this.addEventListener('pointerleave', e => {
        if (e.pointerType === 'mouse') {
          this.hovering = false
          if (!this.matches(':focus-within')) this.hideLayers()
        }
      })
      root.addEventListener('mousedown', e => {
        if (e.target !== this.input && e.target !== this.field) e.preventDefault()
      })
      this.scope.onclick = () => this.filter(null)
      this.erase.onclick = () => this.clear()
      this.list.onpointermove = e => {
        if (e.pointerType === 'touch') return
        const index = this.indexOf(e)
        if (index >= 0 && index !== this.active) this.mark(index, true)
      }
      this.list.onclick = e => this.pick(this.indexOf(e))
    }

    connectedCallback() {
      searchFields.set(this, new SearchMotion(this.field, this.panel, this.drops))
      upgrade(this, ['layers', 'layer', 'value', 'disabled'])
      this.sync()
      this.sizes.observe(this)
      this.sizes.observe(this.panel)
      this.sizes.observe(this.input)
      this.sizes.observe(this.prompt.firstElementChild!)
      this.layout()
    }

    disconnectedCallback() {
      searchFields.delete(this)
      this.close()
      this.composing = this.hovering = false
      this.sizes.disconnect()
      this.removeAttribute('data-painted')
    }

    attributeChangedCallback(name: string) {
      if (!this.isConnected) return
      this.sync()
      if (name === 'layers-after') this.hideLayers()
      if (this.disabled) this.close()
      else if (this.matches(':focus-within') || this.hovering) this.refresh(name !== 'placeholder')
    }

    get layers() { return this.sources }
    set layers(layers: readonly LiquidSearchLayer[]) {
      this.sources = layers ?? []
      this.chosen = this.sources.find(layer => layer.value === this.layer)
      this.layout(true)
      this.refresh(true)
    }
    get layer() { return this.chosen?.value ?? null }
    set layer(value: string | null) {
      this.chosen = this.layers.find(layer => layer.value === value)
      this.refresh(true)
    }
    get value() { return this.input.value }
    set value(text: string) {
      this.field.value = text
      this.refresh()
    }
    get open() { return !this.panel.inert }
    get disabled() { return this.hasAttribute('disabled') }
    set disabled(value: boolean) { this.toggleAttribute('disabled', value) }
    focus(options?: FocusOptions) { this.input.focus(options) }
    show() {
      this.focus({ preventScroll: true })
      this.refresh()
    }
    clear() { this.field.clear() }
    private invalidate() {
      this.dispatchEvent(new Event('liquid-slide', { bubbles: true }))
    }
    close() {
      this.current?.abort()
      this.current = undefined
      this.hideLayers()
      this.input.setAttribute('aria-expanded', 'false')
      this.input.removeAttribute('aria-activedescendant')
      this.list.setAttribute('aria-busy', 'false')
      this.panel.inert = true
      this.panel.ariaHidden = 'true'
      this.hint.hidden = true
      this.removeAttribute('open')
      this.rows = []
      this.active = -1
    }
    private sync() {
      const label = this.getAttribute('label') || 'Search'
      this.input.ariaLabel = label
      this.list.ariaLabel = label
      this.input.disabled = this.disabled
      this.erase.ariaLabel = this.getAttribute('clear-label') || 'Clear'
      this.erase.hidden = !this.value || this.disabled
      this.scope.hidden = !this.chosen
      this.scope.disabled = this.disabled
      this.scope.textContent = this.chosen?.label ?? ''
      this.scope.ariaLabel = this.chosen?.label ?? null
      const placeholder = this.getAttribute('placeholder') || label
      if (this.input.placeholder !== placeholder) {
        this.input.placeholder = placeholder
        for (const copy of this.prompt.children) copy.textContent = placeholder
      }
    }
    private filter(layer: LiquidSearchLayer | null) {
      // Move keyboard focus off a chip before the filter removes it.
      if (this.matches(':focus-within')) this.focus({ preventScroll: true })
      this.layer = layer?.value ?? null
      if (!this.input.matches(':focus')) this.focus({ preventScroll: true })
    }
    private layout(rebuild = false) {
      const fit = Math.min(4, this.layers.length, Math.floor((this.clientWidth - 120) / dropStep))
      const count = fit > 1 ? fit : 0
      if (rebuild || count !== this.drops.childElementCount) {
        const buttons = this.layers.slice(0, count).map((layer, index) => {
          const button = chip(layer)
          button.setAttribute('part', 'drop')
          button.ariaLabel = button.title = layer.label
          const icon = document.createElement('slot')
          icon.name = 'icon-' + layer.value
          icon.textContent = layer.label.slice(0, 1)
          button.replaceChildren(icon)
          button.style.insetInlineEnd = (count - index - 1) * dropStep + 'px'
          button.onclick = () => this.filter(layer)
          return button
        })
        this.drops.replaceChildren(...buttons)
        this.field.parentElement!.style.setProperty('--room', count * dropStep + 'px')
        if (!count) this.hideLayers()
        else this.waitForLayers()
      }
      this.invalidate()
    }
    private waitForLayers() {
      if (this.disabled || this.composing || this.value || this.chosen || !this.drops.childElementCount ||
          !this.drops.inert || this.timer !== undefined || !(this.hovering || this.matches(':focus-within'))) return
      this.timer = window.setTimeout(() => {
        this.timer = undefined
        this.drops.inert = false
        this.toggleAttribute('data-apart', true)
      }, param(this, 'layers-after', 2000, 0, 60000))
    }
    private hideLayers() {
      clearTimeout(this.timer)
      this.timer = undefined
      this.drops.inert = true
      this.removeAttribute('data-apart')
    }

    private refresh(force = false) {
      this.sync()
      if (!this.isConnected || this.composing || this.disabled) return
      if (!this.value && !this.chosen && !this.open) {
        this.waitForLayers()
        return
      }
      if (!this.matches(':focus-within') || (!this.value.trim() && !this.chosen)) {
        this.close()
        this.waitForLayers()
        return
      }
      if (!force && this.current && this.query === this.value) return
      this.current?.abort()
      this.hideLayers()
      this.query = this.value
      this.navigated = false
      const query = this.query.trim()
      const layers = this.chosen ? [this.chosen] : this.layers
      const remote = new Map<LiquidSearchLayer, readonly LiquidSearchItem[]>()
      const providers = layers.filter(layer => layer.search)
      const request = this.current = new AbortController()
      const options = new Map<string, HTMLElement>()
      const chips = new Map<LiquidSearchLayer, HTMLButtonElement>()
      let pending = providers.length
      let failed = false
      const update = () => {
        const { rows, answered } = results(layers, query, remote)
        this.render(rows.slice(0, param(this, 'limit', 50, 1, 500)), answered, options, chips)
        this.list.setAttribute('aria-busy', String(pending > 0))
        this.status.textContent = pending ? this.getAttribute('loading-label') || 'Searching…'
          : failed ? this.getAttribute('error-label') || 'Search unavailable'
          : !rows.length ? this.getAttribute('empty-label') || 'No results' : ''
      }
      this.panel.inert = false
      this.panel.ariaHidden = null
      this.toggleAttribute('open', true)
      this.input.setAttribute('aria-expanded', 'true')
      update()
      for (const layer of providers) {
        const { signal } = request
        const answer = async () => {
          try {
            const items = await layer.search!(query, signal)
            if (!signal.aborted) remote.set(layer, items)
          } catch {
            failed = true
          }
          if (signal.aborted) return
          pending--
          update()
        }
        void answer()
      }
    }

    private render(rows: Result[], answered: LiquidSearchLayer[],
      options: Map<string, HTMLElement>, chips: Map<LiquidSearchLayer, HTMLButtonElement>) {
      const previous = this.navigated && this.rows[this.active]
      this.rows = rows
      const nodes = rows.map(({ item, layer }) => {
        const key = JSON.stringify([layer.value, item.value])
        const existing = options.get(key)
        if (existing) return existing
        const option = document.createElement('div')
        option.id = 'result-' + options.size
        options.set(key, option)
        option.setAttribute('part', 'option')
        option.setAttribute('role', 'option')
        option.setAttribute('aria-selected', 'false')
        if (item.disabled) option.setAttribute('aria-disabled', 'true')
        if (item.image) {
          const image = document.createElement('img')
          image.src = item.image
          image.alt = ''
          image.draggable = false
          option.append(image)
        }
        const text = document.createElement('span')
        text.textContent = item.label
        if (item.description) {
          const description = document.createElement('small')
          description.textContent = item.description
          text.append(description)
        }
        option.append(text)
        if (!this.chosen) {
          const category = document.createElement('small')
          category.textContent = layer.label
          option.append(category)
        }
        return option
      })
      this.list.querySelector('[aria-selected=true]')?.setAttribute('aria-selected', 'false')
      arrange(this.list, [this.marker, ...nodes])
      const filters = !this.chosen && answered.length > 1 ? answered : []
      arrange(this.filters, filters.map(layer => {
        const existing = chips.get(layer)
        if (existing) return existing
        const button = chip(layer)
        button.onclick = () => this.filter(layer)
        chips.set(layer, button)
        return button
      }))
      let index = previous ? rows.findIndex(row =>
        row.layer === previous.layer && row.item.value === previous.item.value) : -1
      if (index < 0) index = rows.findIndex(row => !row.item.disabled)
      this.active = -1
      this.mark(index)
    }

    private indexOf(e: Event) {
      const option = e.target instanceof Element && e.target.closest('[role=option]')
      return option ? Array.prototype.indexOf.call(this.list.children, option) - 1 : -1
    }
    private mark(index: number, manual = false) {
      if (this.rows[index]?.item.disabled) return
      if (manual) this.navigated = true
      if (this.active >= 0) this.list.children[this.active + 1].setAttribute('aria-selected', 'false')
      this.active = index
      this.marker.hidden = index < 0
      if (index < 0) {
        this.input.removeAttribute('aria-activedescendant')
      } else {
        const option = this.list.children[index + 1] as HTMLElement
        option.setAttribute('aria-selected', 'true')
        this.input.setAttribute('aria-activedescendant', option.id)
        this.marker.style.transform = 'translateY(' + option.offsetTop + 'px)'
        if (option.offsetTop < this.list.scrollTop) this.list.scrollTop = option.offsetTop
        const bottom = option.offsetTop + option.offsetHeight - this.list.clientHeight
        if (bottom > this.list.scrollTop) this.list.scrollTop = bottom
      }
      this.complete()
    }

    private alignText() {
      const overlay = this.prompt.parentElement!
      const rect = this.input.getBoundingClientRect()
      const box = overlay.parentElement!.getBoundingClientRect()
      const rtl = getComputedStyle(this).direction === 'rtl'
      overlay.style.insetInlineStart = (rtl ? box.right - rect.right : rect.left - box.left) + 'px'
      overlay.style.width = rect.width + 'px'
      const width = this.prompt.firstElementChild!.getBoundingClientRect().width
      this.prompt.toggleAttribute('data-flow', width > rect.width)
      this.prompt.style.setProperty('--duration', (width + 40) / 44 + 's')
      this.complete()
    }
    private complete() {
      const label = this.rows[this.active]?.item.label
      const value = this.value
      this.hint.hidden = !label || !this.open || !value || value.length >= label.length ||
        this.input.selectionStart !== value.length || this.input.selectionEnd !== value.length ||
        this.input.scrollLeft !== 0 || fold(label.slice(0, value.length)) !== fold(value)
      if (this.hint.hidden) return
      this.hint.firstElementChild!.textContent = value
      this.hint.lastElementChild!.textContent = label.slice(value.length)
    }
    private key(e: KeyboardEvent) {
      if (e.defaultPrevented || this.composing || e.isComposing || e.keyCode === 229 ||
        e.altKey || e.metaKey || e.ctrlKey || e.shiftKey) return
      if (e.key === 'Escape' && (this.value || this.chosen || !this.drops.inert)) {
        e.preventDefault()
        if (this.value) this.clear()
        else if (this.chosen) this.filter(null)
        else this.close()
      } else if (e.key === 'Backspace' && !this.value && this.chosen) {
        e.preventDefault()
        this.filter(null)
      } else if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
        e.preventDefault()
        if (!this.open) return this.show()
        const step = e.key === 'ArrowDown' ? 1 : -1
        for (let i = 1; i <= this.rows.length; i++) {
          const index = (this.active + i * step + this.rows.length) % this.rows.length
          if (!this.rows[index].item.disabled) return this.mark(index, true)
        }
      } else if (e.key === 'Enter' && this.open) {
        e.preventDefault()
        if (!e.repeat) this.pick(this.active)
      } else if ((e.key === 'Tab' || e.key === 'ArrowRight') && this.open) {
        this.complete()
        if (this.hint.hidden) return
        e.preventDefault()
        this.input.value = this.rows[this.active].item.label
        this.input.dispatchEvent(new InputEvent('input', { bubbles: true, composed: true, inputType: 'insertReplacementText' }))
      }
    }
    private pick(index: number) {
      const row = this.rows[index]
      if (!row || row.item.disabled || !this.open) return
      this.close()
      this.dispatchEvent(new CustomEvent('liquid-pick', {
        detail: { item: row.item, layer: row.layer }, bubbles: true, composed: true,
      }))
    }
  }
  customElements.define('liquid-search', Search)
}
