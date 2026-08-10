<template>
  <div class="page-container">
    <AppHeader title="🍱 今晚吃哪家？" hideAuth>
      <template #actions>
        <div class="category-toggle">
          <button
            class="toggle-btn"
            :class="{ active: activeTab === 'restaurants' }"
            @click="activeTab = 'restaurants'"
          >
            餐廳
          </button>
          <button
            class="toggle-btn"
            :class="{ active: activeTab === 'drinks' }"
            @click="activeTab = 'drinks'"
          >
            飲料
          </button>
        </div>
      </template>
    </AppHeader>

    <main id="app-main">
      <div v-if="isLoading" class="grid">
        <RestaurantCard v-for="i in 6" :key="i" loading />
      </div>
      <AppEmptyState v-else-if="errorMessage" title="餐廳資料載入失敗" :message="errorMessage">
        <button class="btn primary" type="button" @click="fetchRestaurants">重新載入</button>
      </AppEmptyState>
      <AppEmptyState v-else-if="!processedItems.length" title="目前沒有店家" message="可以恢復已排除的店家，或新增自己的清單。">
        <button class="btn primary" type="button" @click="managerOpen = true">管理清單</button>
      </AppEmptyState>
      <div v-else class="home-content">
        <section class="decision-panel">
          <button class="btn primary pick-button" type="button" @click="pickRecommendation">幫我選一家</button>
          <button class="btn manage-button" type="button" @click="managerOpen = true">管理清單</button>
        </section>

        <section v-if="recommendation" class="recommendation" aria-live="polite">
          <div>
            <span class="recommendation-label">今晚推薦</span>
            <h2>{{ recommendation.name }}</h2>
          </div>
          <div class="recommendation-actions">
            <button class="btn" type="button" @click="pickRecommendation">換一家</button>
            <NuxtLink :to="recommendation.orderUrl" target="_blank" rel="noopener" class="btn primary">前往訂購</NuxtLink>
          </div>
        </section>

        <section class="list-section">
          <div class="grid">
            <RestaurantCard
              v-for="item in processedItems"
              :key="item.id"
              :restaurant="item"
              :is-drink="activeTab === 'drinks'"
              :favorite="isFavorite(item.id)"
            />
          </div>
        </section>
        <MiniBudget />
      </div>
    </main>
    <RestaurantManager v-model:open="managerOpen" />
  </div>
</template>

<script setup lang="ts">
import { storeToRefs } from 'pinia'

useHead({
  title: '今晚吃哪家？',
  meta: [
    { name: 'theme-color', content: '#05020A' }
  ]
})

const store = useRestaurantsStore()
const { processedItems, isLoading, activeTab, errorMessage, recommendation } = storeToRefs(store)
const { fetchRestaurants, pickRecommendation, isFavorite } = store
const managerOpen = ref(false)
</script>

<style scoped>
.page-container {
  display: flex;
  flex-direction: column;
  gap: 20px;
}

.category-toggle {
  display: flex;
  background: var(--bg-body);
  padding: 4px;
  border-radius: 0;
  border: 1px solid var(--border);
  gap: 4px;
}

.toggle-btn {
  padding: 6px 16px;
  border-radius: 0;
  font-size: 13px;
  font-weight: 600;
  font-family: var(--font-pixel);
  color: var(--ink-light);
  border: none;
  background: transparent;
  cursor: pointer;
  transition: all 0.2s var(--ease-snappy);
}

.toggle-btn.active {
  background: rgba(168, 85, 247, 0.2);
  color: var(--primary-light);
  box-shadow: var(--shadow-glow);
}

.home-content {
  display: flex;
  flex-direction: column;
  gap: 24px;
  animation: fadeIn 0.4s var(--ease-snappy);
}

.decision-panel {
  display: flex;
  align-items: center;
  justify-content: stretch;
  gap: 12px;
  padding: 12px;
  border: 1px solid var(--border);
  background: var(--surface-strong);
}

.pick-button {
  min-height: 42px;
  flex: 1;
}

.manage-button {
  min-height: 42px;
  min-width: 128px;
  border-color: var(--primary-light);
  background: rgba(147, 51, 234, 0.16);
  color: var(--primary-light);
}

.recommendation {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 16px;
  padding: 18px;
  border: 1px solid var(--primary-light);
  background: linear-gradient(135deg, rgba(147, 51, 234, 0.28), var(--surface-strong));
  box-shadow: var(--shadow-glow);
}

.recommendation-label {
  color: var(--primary-light);
  font-family: var(--font-pixel);
  font-size: 11px;
}

.recommendation h2 {
  margin: 3px 0;
  font-size: 22px;
}

.recommendation-actions {
  display: flex;
  gap: 8px;
}

/* ── List Section ──────────────────── */
.section-header {
  display: flex;
  justify-content: space-between;
  align-items: center;
  margin-bottom: 16px;
  padding: 0 4px;
}

.section-title {
  font-family: var(--font-pixel);
  font-size: 16px;
  margin: 0;
}

.pill {
  font-size: 11px;
  padding: 4px 10px;
  background: var(--bg-paper);
  border: 1px solid var(--border);
  border-radius: 0;
  color: var(--ink-light);
}

.grid {
  display: grid;
  grid-template-columns: 1fr;
  gap: 12px;
}

@keyframes fadeIn {
  from { opacity: 0; transform: translateY(10px); }
  to { opacity: 1; transform: translateY(0); }
}

@media (min-width: 721px) {
  .grid {
    grid-template-columns: repeat(auto-fill, minmax(280px, 1fr));
    gap: 20px;
  }
}

@media (max-width: 600px) {
  .decision-panel,
  .recommendation {
    align-items: stretch;
    flex-direction: column;
  }

  .pick-button {
    width: 100%;
  }

  .manage-button {
    width: 100%;
    min-width: 0;
  }

  .recommendation-actions {
    display: grid;
    grid-template-columns: repeat(2, minmax(0, 1fr));
  }
}
</style>
