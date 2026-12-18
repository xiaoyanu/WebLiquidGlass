<script setup lang="ts">
import { onMounted, ref } from 'vue'
import type { LiquidGlassStageElement, LiquidSwitchElement } from 'liquid-glass-elements'
const stage = ref<LiquidGlassStageElement>()
const enabled = ref(true)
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
        :strength="enabled ? 30 : 0"
        thickness="32"
        blur-radius="3"
        dispersion="3"
        light-angle="315"
        highlight="0.9"
        inner-shadow="0.16"
        outer-shadow="0.06"
        tint="#8acfff"
        tint-opacity="0.04"
      >
        <h2>Liquid Glass</h2>
        <p>Canvas 背景 · Vue 3</p>
        <liquid-button spring="press" merge-group="controls" merge-distance="12" @click="count++"
          >点击 {{ count }}</liquid-button
        >
        <liquid-switch
          merge-group="controls"
          merge-distance="12"
          spring="press"
          aria-label="折射"
          :checked="enabled"
          @input="enabled = ($event.currentTarget as LiquidSwitchElement).checked"
        />
      </liquid-glass>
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
  left: 70px;
  top: 80px;
  padding: 32px;
}
liquid-switch {
  margin-left: 4px;
}
</style>
