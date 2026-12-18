import 'liquid-glass-elements/react'
import { createRef } from 'react'
const stage = createRef<HTMLElementTagNameMap['liquid-glass-stage']>()
const ref = createRef<HTMLElementTagNameMap['liquid-switch']>()
const scene = (
  <liquid-glass-stage ref={stage} src="/scene.jpg" dpr={1.5}>
    <liquid-glass radius={32} strength="16" thickness={24}>
      <liquid-button disabled onClick={() => ref.current?.click()}>
        保存
      </liquid-button>
      <liquid-switch ref={ref} aria-label="通知" checked />
    </liquid-glass>
  </liquid-glass-stage>
)
stage.current?.invalidate()
// @ts-expect-error only image, video or canvas can be uploaded
if (stage.current) stage.current.source = document.body
// @ts-expect-error a radius is numeric
const invalid = <liquid-glass radius={false} />
