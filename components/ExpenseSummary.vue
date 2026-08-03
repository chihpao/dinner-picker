<template>
  <section v-if="isOpen" class="summary-section">
    <div class="summary-toolbar">
      <div class="segment-group mode-group">
        <div class="segment-slider" :class="viewMode"></div>
        <button
          v-for="mode in modes"
          :key="mode.value"
          :class="['segment-btn', { active: viewMode === mode.value, disabled: isModeLocked(mode.value) }]"
          @click="viewMode = mode.value"
          type="button"
          :disabled="isModeLocked(mode.value)"
          :aria-pressed="viewMode === mode.value"
        >
          {{ mode.label }}
        </button>
      </div>

      <div class="segment-group filter-group">
        <div class="segment-slider" :class="filterMode"></div>
        <button
          :class="['segment-btn', { active: filterMode === 'all' }]"
          @click="filterMode = 'all'"
          type="button"
          :aria-pressed="filterMode === 'all'"
        >
          現金流
        </button>
        <button
          :class="['segment-btn', { active: filterMode === 'zibao' }]"
          @click="filterMode = 'zibao'"
          type="button"
          :aria-pressed="filterMode === 'zibao'"
        >
          孜保
        </button>
      </div>

      <p v-if="filterMode === 'zibao'" class="summary-hint">
        孜保支出各半、保代墊全額應收；原始支出與結算收入會分開保留
      </p>
    </div>

    <div class="expense-summary-grid" aria-live="polite">
      <article class="summary-card" style="--accent: var(--danger); animation-delay: 0ms;">
        <div class="card-accent"></div>
        <div class="card-inner">
          <p class="summary-label">{{ firstCardLabel }}</p>
          <AppNumberTicker :value="firstCardValue" custom-class="summary-amount danger-text" />
        </div>
      </article>

      <article class="summary-card" style="--accent: var(--success); animation-delay: 60ms;">
        <div class="card-accent"></div>
        <div class="card-inner">
          <p class="summary-label">{{ secondCardLabel }}</p>
          <AppNumberTicker :value="secondCardValue" custom-class="summary-amount success-text" />
        </div>
      </article>

      <article class="summary-card" :class="{ highlight: filterMode === 'zibao' }" :style="{ '--accent': filterMode === 'zibao' ? 'var(--primary)' : 'var(--ink-light)', 'animation-delay': '120ms' }">
        <div class="card-accent"></div>
        <div class="card-inner">
          <p class="summary-label">{{ thirdCardLabel }}</p>
          <AppNumberTicker 
            :value="thirdCardValue"
            :custom-class="['summary-amount', filterMode === 'zibao' ? 'primary-text' : netClass]"
          />
        </div>
      </article>
    </div>
    <p v-if="filterMode === 'all'" class="summary-secondary">{{ averageLabel }}：{{ formatCurrency(viewAverage) }}</p>
  </section>
</template>

<script setup lang="ts">
import { storeToRefs } from 'pinia'
import { vibrate, formatCurrency, startOfWeek, toISODate } from '~/utils'
import { calculateElapsedAverage, calculateZibaoSettlementStatus } from '~/utils/expenseLogic'

const props = withDefaults(defineProps<{
  isOpen?: boolean
}>(), {
  isOpen: true
})

const expensesStore = useExpensesStore()
const { summaries, zibaoSummaries, entries } = storeToRefs(expensesStore)
const viewMode = ref<'week' | 'month' | 'year'>('week')
const filterMode = ref<'all' | 'zibao'>('all')

const modes = [
  { value: 'week', label: '週' },
  { value: 'month', label: '月' },
  { value: 'year', label: '年' },
] as const

const isModeLocked = (mode: 'week' | 'month' | 'year') => {
  return filterMode.value === 'zibao' && mode !== 'week'
}

watch(filterMode, (mode) => {
  vibrate(10)
  if (mode === 'zibao') {
    viewMode.value = 'week'
  }
})

watch(viewMode, () => {
  vibrate(10)
})

const viewLabel = computed(() => {
  if (viewMode.value === 'week') return '本週'
  if (viewMode.value === 'month') return '本月'
  return '今年'
})

const targetSummaries = computed(() => {
  return filterMode.value === 'zibao' ? zibaoSummaries.value : summaries.value
})

const viewExpense = computed(() => {
  if (viewMode.value === 'week') return targetSummaries.value.weekExpense
  if (viewMode.value === 'month') return targetSummaries.value.monthExpense
  return targetSummaries.value.yearExpense
})

const viewIncome = computed(() => {
  if (viewMode.value === 'week') return targetSummaries.value.weekIncome
  if (viewMode.value === 'month') return targetSummaries.value.monthIncome
  return targetSummaries.value.yearIncome
})

const viewAverage = computed(() => {
  return calculateElapsedAverage(viewExpense.value, viewMode.value)
})

const currentWeekEntries = computed(() => {
  const weekStart = startOfWeek(new Date())
  const weekEnd = new Date(weekStart)
  weekEnd.setDate(weekEnd.getDate() + 6)
  const start = toISODate(weekStart)
  const end = toISODate(weekEnd)
  return entries.value.filter(entry => entry.date >= start && entry.date <= end && entry.amount > 0)
})

const settlementStatus = computed(() => calculateZibaoSettlementStatus(currentWeekEntries.value))
const netCashFlow = computed(() => viewIncome.value - viewExpense.value)
const netClass = computed(() => netCashFlow.value >= 0 ? 'success-text' : 'danger-text')
const firstCardLabel = computed(() => filterMode.value === 'zibao' ? '本週孜保支出' : `${viewLabel.value}支出`)
const firstCardValue = computed(() => viewExpense.value)
const secondCardLabel = computed(() => filterMode.value === 'zibao' ? '未結算應收' : `${viewLabel.value}收入`)
const secondCardValue = computed(() => filterMode.value === 'zibao' ? settlementStatus.value.unsettledReceivable : viewIncome.value)
const thirdCardLabel = computed(() => filterMode.value === 'zibao' ? '已結算金額' : `${viewLabel.value}淨現金流`)
const thirdCardValue = computed(() => filterMode.value === 'zibao' ? settlementStatus.value.settledAmount : netCashFlow.value)

const averageLabel = computed(() => {
  if (viewMode.value === 'week') return '截至今日日均'
  if (viewMode.value === 'month') return '截至今日日均'
  return '截至本月月均'
})
</script>

<style scoped>
.danger-text { color: var(--danger); text-shadow: 0 0 8px rgba(229, 62, 62, 0.6); }
.success-text { color: var(--success); text-shadow: 0 0 8px rgba(59, 130, 246, 0.6); }
.primary-text { color: var(--primary-light); text-shadow: var(--text-glow); }

.summary-section {
  width: 100%;
  display: flex;
  flex-direction: column;
  gap: 14px;
  background: var(--surface-strong);
  backdrop-filter: blur(12px) saturate(180%);
  -webkit-backdrop-filter: blur(12px) saturate(180%);
  border: 1px solid var(--border);
  border-radius: 0;
  clip-path: polygon(0 0, 100% 0, 100% calc(100% - 16px), calc(100% - 16px) 100%, 0 100%);
  padding: 16px;
  margin-top: 12px;
}

.summary-toolbar {
  display: flex;
  width: 100%;
  flex-direction: column;
  align-items: flex-start;
  gap: 10px;
  margin-bottom: 10px;
}

.summary-hint {
  margin: 0;
  font-size: 11px;
  color: var(--ink-light);
  font-family: var(--font-sans);
}

.summary-secondary {
  margin: 0;
  color: var(--ink-light);
  font-size: 12px;
  text-align: right;
}

.segment-group {
  position: relative;
  display: grid;
  background: rgba(255, 255, 255, 0.03);
  padding: 4px;
  border-radius: 4px;
  border: 1px solid var(--border);
  gap: 4px;
  width: 100%;
  z-index: 1;
}

.mode-group {
  grid-template-columns: repeat(3, 1fr);
}

.filter-group {
  grid-template-columns: repeat(2, 1fr);
}

.segment-slider {
  position: absolute;
  top: 4px;
  bottom: 4px;
  background: rgba(255, 255, 255, 0.08);
  border: 1px solid var(--primary-light);
  border-radius: 2px;
  box-shadow: var(--shadow-glow);
  transition: transform 0.4s var(--ease-spring);
  z-index: -1;
}

.mode-group .segment-slider { width: calc(33.333% - 5.33px); }
.mode-group .segment-slider.week { transform: translateX(0); }
.mode-group .segment-slider.month { transform: translateX(calc(100% + 4px)); }
.mode-group .segment-slider.year { transform: translateX(calc(200% + 8px)); }

.filter-group .segment-slider { width: calc(50% - 6px); }
.filter-group .segment-slider.all { transform: translateX(2px); }
.filter-group .segment-slider.zibao { transform: translateX(calc(100% + 6px)); }

.segment-btn {
  border: none;
  background: transparent;
  border-radius: 2px;
  font-size: 13px;
  font-weight: 600;
  font-family: var(--font-pixel);
  color: var(--ink-light);
  min-height: 36px;
  padding: 6px 12px;
  cursor: pointer;
  transition: color 0.3s, opacity 0.3s;
  letter-spacing: 0.04em;
}

.segment-btn.active {
  color: #fff;
  text-shadow: var(--text-glow);
}

.segment-btn.disabled {
  opacity: 0.4;
  cursor: not-allowed;
}

.expense-summary-grid {
  display: grid;
  grid-template-columns: repeat(auto-fit, minmax(180px, 1fr));
  gap: 12px;
  width: 100%;
}

.summary-card {
  background: rgba(255, 255, 255, 0.04);
  border: var(--border-width) solid var(--border);
  border-radius: 0;
  clip-path: polygon(0 0, 100% 0, 100% calc(100% - 12px), calc(100% - 12px) 100%, 0 100%);
  display: flex;
  align-items: stretch;
  overflow: hidden;
  position: relative;
  transition: all 0.3s var(--ease-snappy);
  animation: staggerSlideUp var(--duration-normal) var(--spring-smooth) both;
  animation-delay: var(--stagger, 0ms);
}

.summary-card::after {
  content: '';
  position: absolute;
  top: 0;
  left: -100%;
  width: 100%;
  height: 100%;
  background: linear-gradient(90deg, transparent 0%, rgba(147, 51, 234, 0.06) 50%, transparent 100%);
  pointer-events: none;
  z-index: 0;
}

.summary-card:hover::after {
  animation: cardSweep 0.6s ease forwards;
}



.card-accent {
  width: 4px;
  flex-shrink: 0;
  background: var(--accent, var(--primary));
  box-shadow: 0 0 10px var(--accent, var(--primary));
  border-radius: 0;
  opacity: 0.9;
  transition: opacity 0.3s;
  animation: accentPulse 3s infinite;
}

@keyframes accentPulse {
  0%, 100% { box-shadow: 0 0 6px var(--accent, var(--primary)); }
  50% { box-shadow: 0 0 16px var(--accent, var(--primary)), 0 0 24px var(--accent, var(--primary)); }
}

.summary-card:hover .card-accent {
  opacity: 1;
}

.card-inner {
  padding: 16px;
  display: flex;
  flex-direction: column;
  gap: 8px;
  flex: 1;
  position: relative;
  z-index: 1;
}

.summary-card.highlight {
  border-color: var(--primary-light);
  background: rgba(168, 85, 247, 0.15);
  box-shadow: var(--shadow-glow);
  position: relative;
}

.summary-card.highlight::before {
  content: '';
  position: absolute;
  inset: -1px;
  clip-path: inherit;
  padding: 1px;
  background: linear-gradient(90deg, transparent 0%, var(--primary-light) 50%, transparent 100%);
  background-size: 200% 100%;
  -webkit-mask: linear-gradient(#fff 0 0) content-box, linear-gradient(#fff 0 0);
  -webkit-mask-composite: xor;
  mask-composite: exclude;
  animation: cursedEnergyFlow 3s linear infinite;
  pointer-events: none;
  z-index: 2;
}

.summary-label {
  margin: 0;
  font-family: var(--font-pixel);
  font-size: 12px;
  letter-spacing: 0.04em;
  color: var(--ink-light);
}

.summary-amount {
  margin: 0;
  font-size: 22px;
  font-weight: 700;
  line-height: 1.2;
}

@media (max-width: 720px) {
  .expense-summary-grid {
    grid-template-columns: 1fr;
  }

  .summary-card {
    box-shadow: none;
  }
}

@media (min-width: 721px) {
  .summary-toolbar {
    flex-direction: row;
    align-items: center;
    justify-content: space-between;
  }
  
  .segment-group {
    width: auto;
    min-width: 200px;
  }
  
  .mode-group {
    min-width: 280px;
  }
  
  .expense-summary-grid {
    grid-template-columns: repeat(3, 1fr);
  }
}
</style>
