<script setup lang="ts">
import { onMounted, ref } from 'vue'
import type {
  LiquidGlassStageElement,
  LiquidSwitchElement,
  LiquidSliderElement,
  LiquidSegmentedElement,
  LiquidTabBarElement,
} from 'liquid-glass-elements'
const stage = ref<LiquidGlassStageElement>()
const enabled = ref(true)
const strength = ref(30)
const blur = ref('3')
const info = ref('scene')
const count = ref(0)
onMounted(() => {
  const canvas = document.createElement('canvas')
  canvas.width = 800
  canvas.height = 480
  const ctx = canvas.getContext('2d')!
  for (let x = 0; x < 800; x += 32) {
    ctx.fillStyle = x % 64 ? '#36a8dc' : '#18295c'
    ctx.fillRect(x, 0, 32, 480)
  }
  stage.value!.source = canvas
})
</script>
<template>
  <main>
    <liquid-glass-stage ref="stage">
      <liquid-glass
        spring="drag"
        tabindex="0"
        radius="44"
        :strength="enabled ? strength : 0"
        thickness="32"
        :blur-radius="blur"
        dispersion="3"
        light-angle="315"
        highlight="0.9"
        inner-shadow="0.16"
        outer-shadow="0.06"
        tint="#8acfff"
        tint-opacity="0.04"
      >
        <h2>Liquid Glass</h2>
        <p id="scene" role="tabpanel" aria-labelledby="scene-tab" :hidden="info !== 'scene'">
          Canvas 背景 · Vue 3
        </p>
        <p id="values" role="tabpanel" aria-labelledby="values-tab" :hidden="info !== 'values'">
          折射 {{ enabled ? strength : 0 }} px · 模糊 {{ blur }} px
        </p>
        <liquid-button spring="press" merge-group="controls" merge-distance="12" @click="count++"
          >点击 {{ count }}</liquid-button
        >
        <liquid-switch
          merge-group="controls"
          merge-distance="12"
          spring="press"
          aria-label="折射"
          flick
          :checked="enabled"
          @input="enabled = ($event.currentTarget as LiquidSwitchElement).checked"
        />
        <liquid-slider
          aria-label="折射强度"
          :max="60"
          :value="strength"
          :disabled="!enabled"
          @input="strength = ($event.currentTarget as LiquidSliderElement).value"
        />
        <liquid-segmented
          aria-label="模糊程度"
          active-color="#b8faff"
          :value="blur"
          @input="blur = ($event.currentTarget as LiquidSegmentedElement).value"
        >
          <liquid-segment value="0">清透</liquid-segment>
          <liquid-segment value="3">柔和</liquid-segment>
          <liquid-segment value="8">雾面</liquid-segment>
        </liquid-segmented>
      </liquid-glass>
      <liquid-tab-bar
        aria-label="透镜信息"
        active-color="#b8faff"
        :value="info"
        @input="info = ($event.currentTarget as LiquidTabBarElement).value"
      >
        <liquid-tab id="scene-tab" value="scene" aria-controls="scene">场景</liquid-tab>
        <liquid-tab id="values-tab" value="values" aria-controls="values">实时参数</liquid-tab>
      </liquid-tab-bar>
    </liquid-glass-stage>
  </main>
</template>
<style scoped>
main {
  min-height: 100vh;
  display: grid;
  place-items: center;
  color: white;
  background: #0d1a2b;
}
liquid-glass-stage {
  display: block;
  width: min(800px, 90vw);
  height: 500px;
  position: relative;
}
liquid-glass {
  position: absolute;
  left: min(70px, 3vw);
  top: 48px;
  padding: 24px;
}
liquid-slider {
  display: block;
  margin: 16px 0;
}
liquid-segmented {
  width: 220px;
}
liquid-switch {
  margin-left: 4px;
}
liquid-tab-bar {
  position: absolute;
  left: 50%;
  translate: -50%;
  bottom: 24px;
  width: 240px;
}
</style>
