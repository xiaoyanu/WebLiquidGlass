<script setup lang="ts">
import { ref } from 'vue'
import type { LiquidSwitchElement } from 'liquid-glass-elements'
const count = ref(0)
const enabled = ref(true)
function toggle(event: Event) {
  enabled.value = (event.target as LiquidSwitchElement).checked
}
</script>
<template>
  <main>
    <liquid-glass radius="36" :strength="enabled ? 24 : 0" blur-amount="2" style="padding: 32px">
      <h2>计数 {{ count }}</h2>
      <liquid-button @click="count++">增加</liquid-button>
      折射 <liquid-switch aria-label="折射" :checked="enabled" @change="toggle" />
    </liquid-glass>
  </main>
</template>
<style scoped>
main {
  padding: 60px;
  color: white;
  background: repeating-linear-gradient(45deg, #18589a 0 18px, #368dba 18px 36px);
}
</style>
