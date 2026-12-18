'use client'

import { useEffect, useRef, useState } from 'react'
import 'liquid-glass-elements/react'
import type { LiquidGlassStageElement } from 'liquid-glass-elements'

export default function GlassExample() {
  const stage = useRef<LiquidGlassStageElement>(null)
  const [count, setCount] = useState(0)
  const [enabled, setEnabled] = useState(true)
  useEffect(() => {
    const canvas = document.createElement('canvas')
    canvas.width = 800
    canvas.height = 480
    const ctx = canvas.getContext('2d')!
    for (let x = 0; x < 800; x += 32) {
      ctx.fillStyle = x % 64 ? '#36a8dc' : '#18295c'
      ctx.fillRect(x, 0, 32, 480)
    }
    stage.current!.source = canvas
  }, [])
  return (
    <main
      style={{
        minHeight: '100vh',
        display: 'grid',
        placeItems: 'center',
        color: 'white',
        background: '#0d1a2b',
      }}
    >
      <liquid-glass-stage
        ref={stage}
        style={{ width: 'min(800px,90vw)', height: 500, position: 'relative' }}
      >
        <liquid-glass
          spring="drag"
          tabIndex={0}
          radius={44}
          strength={enabled ? 30 : 0}
          thickness={32}
          blur-radius={3}
          dispersion={3}
          light-angle={315}
          highlight={0.9}
          inner-shadow={0.16}
          outer-shadow={0.06}
          tint="#8acfff"
          tint-opacity={0.04}
          style={{ position: 'absolute', left: 70, top: 80, padding: 32 }}
        >
          <h2>Liquid Glass</h2>
          <p>Canvas 背景 · Next.js</p>
          <liquid-button
            spring="press"
            merge-group="controls"
            merge-distance={12}
            onClick={() => setCount((n) => n + 1)}
          >
            点击 {count}
          </liquid-button>
          <liquid-switch
            merge-group="controls"
            merge-distance={12}
            style={{ marginLeft: 4 }}
            spring="press"
            aria-label="折射"
            checked={enabled}
            onInput={(event) => setEnabled(event.currentTarget.checked)}
          />
        </liquid-glass>
      </liquid-glass-stage>
    </main>
  )
}
