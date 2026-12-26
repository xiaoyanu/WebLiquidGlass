import { configure, defineLiquidGlass, reset, type LiquidGlassConfig } from 'liquid-glass-elements/react'
import type {
  LiquidCheckboxElement,
  LiquidTabBarElement,
  LiquidTabElement,
} from 'liquid-glass-elements'
import { createRef } from 'react'
const material: LiquidGlassConfig = { blurRadius: 4, strength: 0, tint: '#abc', restFrost: 0.32 }
defineLiquidGlass(material)
configure({ blurRadius: null, highlight: 0.8 })
reset()
// @ts-expect-error numeric values are required in JS
configure({ strength: '12' })
// @ts-expect-error HTML attributes are hyphenated, JS keys are camel case
configure({ 'blur-radius': 3 })
const stage = createRef<HTMLElementTagNameMap['liquid-glass-stage']>()
const ref = createRef<HTMLElementTagNameMap['liquid-switch']>()
const checkbox = createRef<LiquidCheckboxElement>()
const bar = createRef<LiquidTabBarElement>()
const first = createRef<LiquidTabElement>()
const components = (
  <liquid-glass-stage tempo="quick">
    <liquid-button spring="none"><liquid-swap>Save</liquid-swap></liquid-button>
    <liquid-reveal keep shown><span slot="icon">+</span>Add</liquid-reveal>
    <liquid-lens value="a"><button value="a">A</button></liquid-lens>
    <liquid-dropdown-menu placement="left-end" tempo="quick" />
    <liquid-dialog inline />
    <liquid-select search="Find" empty="None"><liquid-option value="a" group="Letters">A</liquid-option></liquid-select>
    <liquid-card />
  </liquid-glass-stage>
)
const scene = (
  <liquid-glass-stage ref={stage} src="/scene.jpg" dpr={1.5} blur-radius={3} strength={12} rest-frost={0.32}>
    <liquid-badge speed=".4" tint="#2475dc" paused={false}>放映中</liquid-badge>
    <liquid-wheel name="scene" value="lake" loop aria-label="风景" ref={el => { el?.form?.reset() }}>
      <liquid-option value="lake">湖泊</liquid-option>
    </liquid-wheel>
    <liquid-date-reel mode="datetime" minute-step="5" hour-cycle={24} name="when" value="2028-02-29T08:35"
      min="2026-01-01" max="2030-12-31" ref={el => { if (el) el.readOnly = false }} />
    <liquid-counter follow value={3.5} locale="zh-CN" format={{ minimumFractionDigits: 1 }}
      ref={el => { el?.formatted.toString() }} />
    <liquid-input size="lg" blur-radius={3.5} no-clear={false} clear-label="清除密码"
      show-label="显示密码" hide-label="隐藏密码" ref={el => { el?.input?.select() }}
      onInput={e => e.currentTarget.value.toUpperCase()}>
      <input type="password" name="password" autoComplete="current-password" required />
    </liquid-input>
    <liquid-search label="查找照片" placeholder="输入关键词" layers-after={500} limit={10}
      layers={[{ value: 'hills', label: '山景', items: [{ value: 'snow', label: '雪山' }] },
        { value: 'notes', label: '手记', search: async (q, signal) =>
          signal.aborted ? [] : [{ value: 'n', label: q }] }]}
      ref={el => { el?.input.select() }} onInput={e => e.currentTarget.value.trim()}
      onliquid-pick={e => e.detail.layer.label + e.detail.item.value} />
    <liquid-button-group aria-label="编辑" orientation="horizontal" size="lg" disabled={false}
      ref={el => { if (el) el.orientation = 'vertical' }} blur-radius={3.5}>
      <button type="button" data-reveal aria-label="旋转">↻</button><hr />
      <button type="button">重置</button>
    </liquid-button-group>
    <liquid-carousel index={1} aria-label="相册" ref={el => { el?.next() }}>
      <div>山</div><div>湖</div>
    </liquid-carousel>
    <liquid-carousel orientation="vertical" interval={6000} playing ref={el => { el?.pause() }} />
    <liquid-accordion multiple variant="tiles" values={['a','b']} />
    <liquid-dialog alert ref={el => { void el?.confirm() }} />
    <liquid-accordion value="lake" ref={el => { if (el) el.value = 'lake' }}>
      <liquid-accordion-item value="lake" disabled={false} blur-radius={3.5}>
        <span slot="label">湖泊</span>日落
      </liquid-accordion-item>
    </liquid-accordion>
    <liquid-action-button action={async () => {}} pending-label="保存中" reset-after={2000} spring="press">保存</liquid-action-button>
    <liquid-button size="xl">Large</liquid-button>
    <liquid-action-button size="sm">Save</liquid-action-button>
    <liquid-slide-confirm size="lg" no-hint mirror no-fill action={() => {}} threshold={0.9} active-tint="#36afff" ref={el => { el?.reset() }}>确认</liquid-slide-confirm>
    <liquid-toast duration={3500} ref={el => { el?.show() }}>已保存</liquid-toast>
    <liquid-toaster duration={4000} max-visible={3} ripple side="top" align="end"
      ref={el => {
        el?.show('已收藏', { type: 'success', action: { label: '撤销', onAction: () => el.clear() } })
        el?.promise(Promise.resolve(3), { loading: '准备中', success: n => n.toFixed(), error: '失败' })
      }} />
    <liquid-card radius={28} blur-radius={12}>
      <liquid-popover placement="bottom-end" aria-label="Info">
        <button slot="trigger">Info</button>
        <button data-close>Close</button>
      </liquid-popover>
      <liquid-select name="format" aria-label="Format" value="jpg" onInput={e => e.currentTarget.form?.reset()}>
        <liquid-option value="jpg">JPEG</liquid-option>
      </liquid-select>
      <liquid-dialog open={false} ref={el => { el?.close() }} />
      <liquid-menu opening="grow" placement="top-start"><button slot="trigger">Menu</button></liquid-menu>
    </liquid-card>
    <liquid-glass
      radius={32}
      strength="16"
      thickness={24}
      blur-radius={2.5}
      dispersion={3}
      light-angle={315}
      highlight="0.9"
      inner-shadow={0.2}
      outer-shadow={0.4}
      tint="#007aff"
      tint-opacity={0.08}
      spring="drag"
      reflection={0.8}
      pressure="0.6"
      merge-distance={48}
      merge-group="toolbar"
      press-scale={0.95}
      spring-stiffness={320}
      spring-damping="0.56"
      spring-stretch={0.06}
    >
      <liquid-button
        merge-distance="24"
        merge-group="actions"
        spring="press"
        hover-scale="1.08"
        highlight={0.8}
        blur-radius="3"
        dispersion="1.5"
        disabled
        loading={false}
        icon-only={false}
        onClick={() => ref.current?.click()}
      >
        保存
      </liquid-button>
      <liquid-switch
        name="notifications"
        value="yes"
        form="settings"
        spring="press"
        ref={ref}
        aria-label="通知"
        checked
        flick
        knob-bounce={0.3}
        rest-frost={0.9}
        magnification={0.25}
        active-tint="#00cc66"
        blur-radius={0}
        dispersion={0}
        tint="#fff"
      />
      <liquid-checkbox
        ref={checkbox}
        name="remember"
        value="yes"
        form="settings"
        checked
        disabled={false}
        spring="press"
        active-tint="#08f"
        onInput={(event) => event.currentTarget.form?.reset()}
      />
      <liquid-slider
        name="exposure"
        form="settings"
        min={-1}
        max="1"
        step={0.1}
        ticks={10}
        show-value
        value={0.2}
        spring="press"
        active-tint="#36afff"
        rest-frost={0.85}
        magnification="0.4"
        aria-label="曝光"
        onInput={(event) => event.currentTarget.value.toFixed(1)}
      />
      <liquid-segmented
        name="photo"
        form="settings"
        value="lake"
        aria-label="照片"
        orientation="vertical"
        sizing="content"
        indicator="content"
        panels
        active-color="#aff"
        onInput={(event) => event.currentTarget.value.toUpperCase()}
      >
        <liquid-segment value="lake">
          <b>湖泊</b>
        </liquid-segment>
        <liquid-segment value="peak" disabled>
          山峰
        </liquid-segment>
      </liquid-segmented>
    </liquid-glass>
    <liquid-tab-bar
      ref={bar}
      value="photos"
      aria-label="相册"
      orientation="horizontal"
      sizing="equal"
      indicator="cell"
      panels={false}
      active-color="#7aefff"
      blur-radius={8}
      onInput={(event) => event.currentTarget.value.toUpperCase()}
    >
      <liquid-tab ref={first} value="photos" aria-controls="photos">
        <span slot="icon" aria-hidden="true" />
        照片
      </liquid-tab>
      <liquid-tab value="saved" disabled>收藏</liquid-tab>
    </liquid-tab-bar>
  </liquid-glass-stage>
)
stage.current?.invalidate()
stage.current?.renderCount.toFixed()
stage.current?.sweepTo(document.createElement('canvas'), {
  from: document.body, to: document.body, direction: 'bottom', duration: 440,
})
if (checkbox.current) checkbox.current.checked = false
// @ts-expect-error checkboxes accept a boolean checked state
const invalidCheckbox = <liquid-checkbox checked="no" />
// @ts-expect-error only image, video or canvas can be uploaded
if (stage.current) stage.current.source = document.body
// @ts-expect-error a radius is numeric
const invalid = <liquid-glass radius={false} />
// @ts-expect-error blur is expressed in CSS pixels
const invalidBlur = <liquid-glass blur-radius="frosted" />
// @ts-expect-error dispersion is numeric
const invalidDispersion = <liquid-glass dispersion="high" />
// @ts-expect-error light intensity is numeric
const invalidHighlight = <liquid-glass highlight="bright" />
// @ts-expect-error colour needs a hex prefix
const invalidTint = <liquid-glass tint="blue" />
// @ts-expect-error controls must remain clickable in place
const invalidControl = <liquid-button spring="drag" />
// @ts-expect-error stiffness is numeric
const invalidSpring = <liquid-glass spring-stiffness="fast" />
// @ts-expect-error merge distance is in CSS pixels
const invalidMerge = <liquid-glass merge-distance="large" />
// @ts-expect-error slider values are numeric
const invalidSlider = <liquid-slider value="loud" />
// @ts-expect-error each segment needs an explicit value
const invalidSegment = <liquid-segment>空</liquid-segment>
// @ts-expect-error tabs require string values
const invalidTab = <liquid-tab value={1} />
// @ts-expect-error invalid tab bar orientation
const invalidBar = <liquid-tab-bar orientation="diagonal" />
// @ts-expect-error indicator geometry must be cell or content
const invalidIndicator = <liquid-segmented indicator="stretch" />
// @ts-expect-error button groups only stack vertically or horizontally
const invalidGroup = <liquid-button-group orientation="diagonal" />
// @ts-expect-error native field attributes belong to the slotted input
const invalidInput = <liquid-input type="password" />
// @ts-expect-error each result needs an identifier inside its layer
const invalidLayer = <liquid-search layers={[{ value: 'a', label: '山', items: [{ label: '山' }] }]} />
// @ts-expect-error placement must have a supported anchor edge
const invalidPlacement = <liquid-popover placement="diagonal" />


const mobileControls = (
  <liquid-glass-stage>
    <liquid-sheet snap="half" handle-label="Resize route" ref={el => { if (el) el.expand() }}>
      <p>Route details</p>
    </liquid-sheet>
    <liquid-dock aria-label="Stops">
      <button type="button" aria-current="true">Lake</button>
      <button type="button">Forest</button>
    </liquid-dock>
    <liquid-fab open={false} aria-label="Quick actions">
      <button slot="action" type="button">Save</button>
    </liquid-fab>
  </liquid-glass-stage>
)
