// Only opt-in groups own visibility. Preserve the author's original hidden
// attribute (including hidden="until-found") across reassignment and teardown.
export class SelectionPanels {
  private original = new Map<HTMLElement, string | null>()
  private observer: MutationObserver
  private ids = new Map<string, Element | null>()

  constructor(private host: HTMLElement, private root: Document | ShadowRoot, refresh: () => void) {
    this.observer = new MutationObserver(() => {
      // Panels may mount after the group, or be replaced by a framework.
      for (const [id, panel] of this.ids) {
        if (root.getElementById(id) !== panel) {
          refresh()
          break
        }
      }
    })
    this.observer.observe(root, { subtree: true, childList: true, attributeFilter: ['id'] })
  }

  sync(items: HTMLElement[], selected?: HTMLElement) {
    const panels = new Set<HTMLElement>()
    this.ids.clear()
    let current: HTMLElement | undefined
    for (const item of items) {
      const id = item.getAttribute('aria-controls')?.trim()
      if (!id || /\s/.test(id)) continue
      const panel = this.root.getElementById(id)
      this.ids.set(id, panel)
      if (!(panel instanceof HTMLElement) || panel.contains(this.host) || this.host.contains(panel)) continue
      if (!this.original.has(panel)) this.original.set(panel, panel.getAttribute('hidden'))
      panels.add(panel)
      if (item === selected) current = panel
    }
    for (const panel of this.original.keys()) if (!panels.has(panel)) this.restore(panel)
    const focus = this.root.activeElement
    const moveFocus = focus && focus !== selected && (items.includes(focus as HTMLElement) ||
      [...panels].some(panel => panel !== current && panel.contains(focus)))
    for (const panel of panels) {
      if (panel.hidden !== (panel !== current)) panel.hidden = panel !== current
    }
    if (moveFocus && selected?.tabIndex === 0) selected.focus({ preventScroll: true })
  }

  private restore(panel: HTMLElement) {
    const value = this.original.get(panel)
    if (value == null) panel.removeAttribute('hidden')
    else panel.setAttribute('hidden', value)
    this.original.delete(panel)
  }

  disconnect() {
    this.observer.disconnect()
    for (const panel of this.original.keys()) this.restore(panel)
  }
}
