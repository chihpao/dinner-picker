<template>
  <NuxtLayout>
    <div :style="bgStyle" class="jjk-bg-layer"></div>
    <NuxtPage />
  </NuxtLayout>
</template>

<script setup lang="ts">
import { usePwaInstall } from '~/composables/usePwaInstall'
import { computed } from 'vue'

useHead({
  meta: [
    { name: 'color-scheme', content: 'dark' },
    { name: 'theme-color', content: '#0A0A0F' }
  ],
  htmlAttrs: {
    class: 'dark mappa-theme'
  }
})

const { initPwaListener } = usePwaInstall()

const config = useRuntimeConfig()

const bgStyle = computed(() => {
  const base = config.app.baseURL === '/' ? '' : config.app.baseURL
  const path = `${base}/portrait01.jpg`.replace(/\/\//g, '/')
  return { backgroundImage: `url('${path}')` }
})
</script>

<style>
.jjk-bg-layer {
  position: fixed;
  inset: 0;
  z-index: -1;
  pointer-events: none;
  background-size: cover;
  background-position: center top;
  background-repeat: no-repeat;
  opacity: 0.08;
  mix-blend-mode: luminosity;
  transition: none;
}

@media (min-width: 721px) {
  .jjk-bg-layer {
    display: none;
  }
}
</style>