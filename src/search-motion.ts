import { quick } from './tempo.js'
import { Motion } from './action-motion.js'
import { inputFields } from './input.js'
import { contactAt, type Lens } from './renderer.js'
import { Axis } from './spring.js'

export const searchFields = new WeakMap<Element, SearchMotion>()

export const dropStep = 56 // 48px glass + 8px of air at rest

function smooth(value: number) {
  const t = Math.min(1, Math.max(0, value))
  return t * t * (3 - 2 * t)
}

export class SearchMotion extends Motion {
  private split = new Axis()
  private buds = [new Axis(), new Axis(), new Axis(), new Axis()]
  private depth = new Axis()
  private pressure = new Axis()
  private elapsed = 0

  constructor(private field: HTMLElement, private panel: HTMLElement, private drops: HTMLElement) {
    super()
  }

  draw(box: Lens, lenses: Lens[], rtl: boolean, time: number, reduced: boolean, schedule: () => void) {
    const advance = this.frame(time, reduced, schedule)
    const body = this.field.parentElement!
    const fast = quick((this.field.getRootNode() as ShadowRoot).host)
    const count = this.drops.childElementCount
    const apart = !this.drops.inert && count > 0
    const input = inputFields.get(this.field)
    const light = advance(this.pressure, Number(!!input?.pressed && !reduced), 28, .78)
    // Retract the end cap before growing down. Keep the current height and
    // velocity when a provider changes the list or an edit reverses the motion.
    const split = advance(this.split, Number(apart), fast ? apart ? 25 : 42 : apart ? 12 : 32, apart ? .66 : 1)
    const target = !this.panel.inert && split < .24 ? this.panel.offsetHeight : 0
    advance(this.depth, target / 48, fast ? target ? 32 : 42 : target ? 23 : 29, target ? .88 : 1)
    const depth = Math.max(0, this.depth.value * 48)
    const room = Math.max(0, Math.min(box.width - 120, count * dropStep * this.split.value))
    body.style.setProperty('--pull', room + 'px')
    body.style.setProperty('--depth', depth + 'px')
    // A rectangular focus shadow cuts across the optical bridge as it joins.
    body.toggleAttribute('data-joining', room > .5 && split < .99)
    this.panel.style.setProperty('--reveal', String(smooth(depth / 72)))

    const group = '\0search-' + lenses.length
    const merge = split > 0 && split < 1 ? 13 : 0
    const width = box.width - room
    const height = box.height + depth
    lenses.push({
      ...box, group, merge, width, height, radius: Math.min(24, box.radius),
      x: box.x + (rtl ? room : 0),
      interaction: contactAt(input?.point, width / 2, height / 2, width, height, light),
    })

    // The first bud grows on the retreating cap. Each following bud emerges
    // from the chain, then its icon and hit area settle on the same centre.
    this.elapsed = apart ? this.elapsed + this.dt : 0
    for (let i = 0; i < count; i++) {
      const button = this.drops.children[i] as HTMLElement
      const out = apart && (reduced || this.elapsed >= .09 + (i ? .04 + .02 * (i - 1) : 0))
      if (apart && !out) schedule()
      const bud = this.buds[i]
      const progress = advance(bud, Number(out), fast ? out ? 26 : 42 : out ? 15 : 32, out ? .74 : 1)
      const icon = smooth((progress - .62) / .36)
      const offset = i * dropStep * .5 * (1 - Math.min(1.06, bud.value))
      button.style.setProperty('--icon', String(icon))
      button.style.setProperty('--shift', (rtl ? offset : -offset) + 'px')
      button.toggleAttribute('data-ready', icon > 0)
      if (!progress) continue
      const size = box.height * (.35 + .65 * smooth(progress / (.55 + .05 * i)))
      const end = (count - i - 1) * dropStep + box.height / 2 + offset
      const x = rtl ? end : box.width - end
      const soft = 13 * smooth(progress / .15) * smooth((1 - progress) / .2)
      lenses.push({
        ...box, group, merge: soft, width: size, height: size, radius: size / 2,
        x: box.x + x - size / 2, y: box.y + (box.height - size) / 2,
      })
    }
  }
}
