<template>
  <aside class="sidebar" :class="{ collapsed: isCollapsed }">
    <div class="sidebar-brand">
      <div class="brand-content" v-if="!isCollapsed">
        <div class="brand-text">Dinner Picker</div>
      </div>
      <button class="toggle-btn" @click="toggleCollapse">
        <span class="arrow" :class="{ flipped: isCollapsed }">◀</span>
      </button>
    </div>
    <nav class="sidebar-nav">
      <div class="nav-group">
        <NuxtLink to="/" class="nav-item" exact-active-class="active">
          <span class="icon"><IconHome /></span>
          <span class="text" v-if="!isCollapsed">首頁</span>
        </NuxtLink>
      </div>
      <div class="nav-group">
        <NuxtLink to="/total/entry" class="nav-item" exact-active-class="active">
          <span class="icon"><IconEdit /></span>
          <span class="text" v-if="!isCollapsed">一般記帳</span>
        </NuxtLink>
        <NuxtLink to="/total" class="nav-item" exact-active-class="active">
          <span class="icon"><IconOverview /></span>
          <span class="text" v-if="!isCollapsed">全消費總覽</span>
        </NuxtLink>
        <NuxtLink to="/total/accounts" class="nav-item" exact-active-class="active">
          <span class="icon"><IconBank /></span>
          <span class="text" v-if="!isCollapsed">帳戶管理</span>
        </NuxtLink>
      </div>
    </nav>
    <div
      class="sidebar-character-slot"
      v-if="!isCollapsed"
      :class="{ 'night-mode': isNight }"
      :style="currentCharacter ? { backgroundImage: `url(${currentCharacter})` } : {}"
    >
      <div class="character-veil"></div>
    </div>
  </aside>
</template>

<script setup lang="ts">
import IconHome from '~/components/icons/IconHome.vue'
import IconEdit from '~/components/icons/IconEdit.vue'
import IconOverview from '~/components/icons/IconOverview.vue'
import IconBank from '~/components/icons/IconBank.vue'
import { ref, computed, onMounted, onUnmounted } from 'vue'
import { useRoute } from 'vue-router'

const { isCollapsed, toggleCollapse } = useSidebar()

const config = useRuntimeConfig()
const base = config.app.baseURL === '/' ? '' : config.app.baseURL.replace(/\/$/, '')

const route = useRoute()

const routeCharacterMap: Record<string, string> = {
  '/': `${base}/01Yuta.webp`,
  '/total/entry': `${base}/02Yuta.webp`,
  '/total': `${base}/01Yuta.webp`,
  '/total/accounts': `${base}/02Yuta.webp`,
}

const currentCharacter = computed(() => routeCharacterMap[route.path] || `${base}/01Yuta.webp`)

const isNight = ref(false)
let nightTimer: ReturnType<typeof setInterval> | null = null

const updateNightMode = () => {
  const h = new Date().getHours()
  isNight.value = h >= 18 || h < 6
}

onMounted(() => {
  updateNightMode()
  nightTimer = setInterval(updateNightMode, 60000)
})
onUnmounted(() => {
  if (nightTimer) clearInterval(nightTimer)
})
</script>

<style scoped>
.sidebar {
  width: 240px;
  background: var(--bg-paper);
  border-right: 1px solid var(--border);
  display: flex;
  flex-direction: column;
  height: 100vh;
  position: sticky;
  top: 0;
  flex-shrink: 0;
  z-index: 50;
  transition: width 0.2s var(--ease-snappy);
}

.sidebar.collapsed { width: 72px; }

.sidebar-brand {
  height: 56px;
  display: flex;
  align-items: center;
  justify-content: space-between;
  padding: 0 16px;
  margin-bottom: 8px;
}

.sidebar.collapsed .sidebar-brand { justify-content: center; padding: 0; }

.brand-text {
  font-family: var(--font-pixel);
  font-weight: 700;
  font-size: 16px;
  letter-spacing: 0.05em;
  color: var(--ink);
}

.toggle-btn {
  background: none;
  border: none;
  cursor: pointer;
  font-size: 10px;
  color: var(--ink-light);
  padding: 8px;
  opacity: 0.6;
  transition: opacity 0.2s;
}
.toggle-btn:hover { opacity: 1; }

.sidebar.collapsed .toggle-btn .arrow {
  display: inline-block;
  transform: rotate(180deg);
}

.sidebar-nav {
  padding: 0 12px;
  display: flex;
  flex-direction: column;
  gap: 4px;
}

.nav-group {
  display: flex;
  flex-direction: column;
  gap: 2px;
}

.nav-item {
  display: flex;
  align-items: center;
  gap: 12px;
  padding: 10px 14px;
  color: var(--ink-light);
  text-decoration: none;
  border-radius: 0;
  transition: all 0.2s cubic-bezier(0.34, 1.56, 0.64, 1);
  font-weight: 500;
  font-size: 14px;
  font-family: var(--font-sans);
  border: 1px solid transparent;
}

.sidebar.collapsed .nav-item {
  justify-content: center;
  padding: 10px;
}

.nav-item:hover {
  background: rgba(168, 85, 247, 0.1);
  color: var(--ink);
}

.nav-item.active {
  background: rgba(168, 85, 247, 0.15);
  color: var(--primary-light);
  font-weight: 600;
  border-color: rgba(168, 85, 247, 0.3);
  border-left: 3px solid var(--primary);
  box-shadow: 0 0 12px rgba(168, 85, 247, 0.2);
  position: relative;
}

.nav-item.active::after {
  content: '';
  position: absolute;
  left: -3px;
  top: 0;
  bottom: 0;
  width: 3px;
  background: linear-gradient(180deg, transparent 0%, var(--primary-light) 50%, transparent 100%);
  background-size: 100% 200%;
  animation: cursedEnergyFlow 2.5s linear infinite;
}

.nav-item:active {
  transform: scale(0.96);
}

.nav-item .icon {
  width: 20px;
  height: 20px;
  color: inherit;
  display: flex;
  align-items: center;
  justify-content: center;
  transition: transform 0.2s cubic-bezier(0.34, 1.56, 0.64, 1);
}

.nav-item:hover .icon {
  transform: scale(1.1);
}

.nav-item.active .icon {
  color: var(--primary);
}

.sidebar-character-slot {
  flex: 1;
  margin-top: auto;
  background-size: contain;
  background-position: bottom center;
  background-repeat: no-repeat;
  mask-image: linear-gradient(to bottom, black 60%, transparent 100%);
  -webkit-mask-image: linear-gradient(to bottom, black 60%, transparent 100%);
  opacity: 0.8;
  pointer-events: none;
  position: relative;
  transition: filter 1s ease;
}

.sidebar-character-slot.night-mode {
  filter: hue-rotate(-40deg) saturate(1.3) brightness(0.85) contrast(1.1);
  opacity: 0.7;
}

.character-veil {
  position: absolute;
  inset: 0;
  pointer-events: none;
  opacity: 0;
  transition: opacity 1s ease;
  background: radial-gradient(ellipse at bottom, rgba(185, 28, 28, 0.25) 0%, transparent 70%);
  mix-blend-mode: overlay;
}

.sidebar-character-slot.night-mode .character-veil {
  opacity: 1;
}
</style>
