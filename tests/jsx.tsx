import 'liquid-glass-elements/react'
import { createRef } from 'react'
const ref = createRef<HTMLElementTagNameMap['liquid-switch']>()
const card = (
  <liquid-glass radius={32} strength="16" blur-amount={4}>
    <liquid-button disabled onClick={() => ref.current?.click()}>
      保存
    </liquid-button>
    <liquid-switch ref={ref} aria-label="通知" checked />
  </liquid-glass>
)
// @ts-expect-error a radius is numeric
const invalid = <liquid-glass radius={false} />
