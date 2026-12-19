export interface LiquidFormField extends HTMLElement {
  name: string
  readonly form: HTMLFormElement | null
  readonly labels: NodeList | null
}

// Replay properties set while the custom element was waiting for registration.
export function upgrade(el: HTMLElement, keys: string[]) {
  for (const key of keys) {
    if (!Object.hasOwn(el, key)) continue
    const value = Reflect.get(el, key)
    Reflect.deleteProperty(el, key)
    Reflect.set(el, key, value)
  }
}

type Constructor = new (...args: any[]) => HTMLElement
interface Field extends LiquidFormField {
  connectField(): void
  resetField(): void
  setFormValue(value: string | null): void
}

// The browser handles form ownership, repeated names and disabled fieldsets.
// Keep this inside the element factories so importing the package is SSR-safe.
export function formControl<T extends Constructor>(
  Base: T,
  attribute: 'checked' | 'value',
): T & (new (...args: any[]) => Field) {
  return class extends Base implements LiquidFormField {
    static formAssociated = true
    #internals = (this.constructor as typeof Base & { formAssociated: boolean }).formAssociated
      ? this.attachInternals()
      : undefined
    #initial?: string | null

    get name() {
      return this.getAttribute('name') ?? ''
    }
    set name(value: string) {
      this.setAttribute('name', value)
    }
    get form(): HTMLFormElement | null {
      return this.#internals?.form ?? null
    }
    // Frameworks can bind the form ID as a DOM property instead of an attribute.
    set form(id: string | null) {
      if (id == null) this.removeAttribute('form')
      else this.setAttribute('form', id)
    }
    get labels() {
      return this.#internals?.labels ?? null
    }
    connectField() {
      if (!this.#internals) return
      upgrade(this, ['name', 'form'])
      // The public attributes reflect live edits. Capture once, after upgrade,
      // so reconnecting a moved control cannot change its reset target.
      if (this.#initial === undefined) this.#initial = this.getAttribute(attribute)
    }
    resetField() {
      if (this.#initial == null) this.removeAttribute(attribute)
      else this.setAttribute(attribute, this.#initial)
    }
    setFormValue(value: string | null) {
      this.#internals?.setFormValue(value)
    }
  }
}
