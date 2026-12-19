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
  const [highlight, setHighlight] = useState(true)
  const [submitted, setSubmitted] = useState('')
  const [info, setInfo] = useState('scene')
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
        style={{ width: 'min(800px,90vw)', height: 590, position: 'relative' }}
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
          highlight={highlight ? 0.9 : 0}
          inner-shadow={0.16}
          outer-shadow={0.06}
          tint="#8acfff"
          tint-opacity={0.04}
          style={{ position: 'absolute', left: 'min(70px, 3vw)', top: 48, padding: 24 }}
        >
          <h2>Liquid Glass</h2>
          <p id="scene" role="tabpanel" aria-labelledby="scene-tab" hidden={info !== 'scene'}>
            Canvas 背景 · Next.js
          </p>
          <p id="values" role="tabpanel" aria-labelledby="values-tab" hidden={info !== 'values'}>
            折射 {enabled ? strength : 0} px · 模糊 {blur} px
          </p>
          <liquid-button
            spring="press"
            merge-group="controls"
            merge-distance={12}
            onClick={() => setCount((n) => n + 1)}
          >
            点击 {count}
          </liquid-button>
          <liquid-switch
            name="enabled"
            form="settings"
            merge-group="controls"
            merge-distance={12}
            style={{ marginLeft: 4 }}
            spring="press"
            aria-label="折射"
            flick
            checked={enabled}
            onInput={(event) => setEnabled(event.currentTarget.checked)}
          />
          <liquid-slider
            name="strength"
            form="settings"
            aria-label="折射强度"
            max={60}
            value={strength}
            disabled={!enabled}
            style={{ display: 'block', margin: '16px 0' }}
            onInput={(event) => setStrength(event.currentTarget.value)}
          />
          <liquid-segmented
            name="blur"
            form="settings"
            aria-label="模糊程度"
            active-color="#b8faff"
            value={String(blur)}
            style={{ width: 220 }}
            onInput={(event) => setBlur(Number(event.currentTarget.value))}
          >
            <liquid-segment value="0">清透</liquid-segment>
            <liquid-segment value="3">柔和</liquid-segment>
            <liquid-segment value="8">雾面</liquid-segment>
          </liquid-segmented>
          <form
            id="settings"
            style={{ width: 220, marginTop: 16 }}
            onSubmit={(event) => {
              event.preventDefault()
              const data = new FormData(event.currentTarget)
              const params = new URLSearchParams()
              data.forEach((value, key) => params.append(key, String(value)))
              setSubmitted(params.toString())
            }}
            onReset={() => {
              setEnabled(true)
              setStrength(30)
              setBlur(3)
              setHighlight(true)
              setSubmitted('')
            }}
          >
            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
              <label>
                <liquid-checkbox
                  name="highlight"
                  aria-label="高光"
                  spring="press"
                  checked={highlight}
                  onInput={(event) => setHighlight(event.currentTarget.checked)}
                />{' '}
                高光
              </label>
              <button type="submit">提交</button>
              <button type="reset">重置</button>
            </div>
            <output
              style={{
                display: 'block',
                marginTop: 12,
                height: 36,
                fontSize: 12,
                overflowWrap: 'anywhere',
              }}
            >
              {submitted}
            </output>
          </form>
        </liquid-glass>
        <liquid-tab-bar
          aria-label="透镜信息"
          active-color="#b8faff"
          value={info}
          onInput={(event) => setInfo(event.currentTarget.value)}
          style={{ position: 'absolute', left: '50%', translate: '-50%', bottom: 24, width: 240 }}
        >
          <liquid-tab id="scene-tab" value="scene" aria-controls="scene">场景</liquid-tab>
          <liquid-tab id="values-tab" value="values" aria-controls="values">实时参数</liquid-tab>
        </liquid-tab-bar>
      </liquid-glass-stage>
    </main>
  )
}
