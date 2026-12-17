'use client'

import { useState } from 'react'
import 'liquid-glass-elements/react'

export default function GlassExample() {
  const [count, setCount] = useState(0)
  const [enabled, setEnabled] = useState(true)
  return (
    <main
      style={{
        padding: 60,
        color: 'white',
        background: 'repeating-linear-gradient(45deg,#18589a 0 18px,#368dba 18px 36px)',
      }}
    >
      <liquid-glass radius={36} strength={enabled ? 24 : 0} blur-amount={2} style={{ padding: 32 }}>
        <h2>计数 {count}</h2>
        <liquid-button onClick={() => setCount((n) => n + 1)}>增加</liquid-button>
        {' 折射 '}
        <liquid-switch
          aria-label="折射"
          checked={enabled}
          onInput={(event) => setEnabled(event.currentTarget.checked)}
        />
      </liquid-glass>
    </main>
  )
}
