'use client'

import { useEffect, useRef, useState } from 'react'
import 'liquid-glass-elements/react'
import type { LiquidGlassStageElement } from 'liquid-glass-elements'

export default function GlassExample() {
  const stage = useRef<LiquidGlassStageElement>(null)
  const [count, setCount] = useState(0)
  const [enabled, setEnabled] = useState(true)
  const [strength, setStrength] = useState(30)
  const [blur, setBlur] = useState(3)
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
          strength={enabled ? strength : 0}
          thickness={32}
          blur-radius={blur}
          dispersion={3}
          light-angle={315}
          highlight={0.9}
          inner-shadow={0.16}
          outer-shadow={0.06}
          tint="#8acfff"
          tint-opacity={0.04}
          style={{ position: 'absolute', left: 'min(70px, 3vw)', top: 48, padding: 24 }}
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
          <liquid-slider
            aria-label="折射强度"
            max={60}
            value={strength}
            disabled={!enabled}
            style={{ display: 'block', margin: '16px 0' }}
            onInput={(event) => setStrength(event.currentTarget.value)}
          />
          <liquid-segmented
            aria-label="模糊程度"
            value={String(blur)}
            style={{ width: 220 }}
            onInput={(event) => setBlur(Number(event.currentTarget.value))}
          >
            <liquid-segment value="0">清透</liquid-segment>
            <liquid-segment value="3">柔和</liquid-segment>
            <liquid-segment value="8">雾面</liquid-segment>
          </liquid-segmented>
        </liquid-glass>
      </liquid-glass-stage>
    </main>
  )
}
