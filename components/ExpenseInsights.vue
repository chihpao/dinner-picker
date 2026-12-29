<template>
  <Teleport to="body">
    <Transition name="fade">
      <div v-if="open" class="insights-overlay" role="dialog" aria-modal="true" aria-labelledby="insights-title" @click.self="close">
        <section ref="dialogRef" class="insights-sheet" tabindex="-1">
          <header class="insights-heading">
            <h2 id="insights-title">本月消費洞察</h2>
            <button class="icon-btn" type="button" aria-label="關閉消費洞察" @click="close"><IconX /></button>
          </header>
          <template v-if="entries.length">
            <p class="insights-date">截至 {{ todayLabel }}</p>
            <div class="insights-grid">
              <article class="insight-card">
                <span>同期變化</span>
                <strong :class="comparisonDifference > 0 ? 'danger' : 'safe'">{{ comparisonText }}</strong>
                <small>本月 {{ formatCurrency(currentSpend) }}／上月同期 {{ formatCurrency(previousSpend) }}</small>
              </article>
              <article class="insight-card">
                <span>最大支出類別</span>
                <strong>{{ topCategoryLabel }}</strong>
                <small>{{ topCategory ? formatCurrency(topCategory.amount) : '本月尚無分類支出' }}</small>
              </article>
            </div>
          </template>
          <p v-else class="insights-date">還沒有記帳紀錄。</p>
        </section>
      </div>
    </Transition>
  </Teleport>
</template>

<script setup lang="ts">
import { storeToRefs } from 'pinia'
import IconX from '~/components/icons/IconX.vue'
import { EXPENSE_CATEGORIES } from '~/stores/expenses'
import { calculateCategoryPersonalSpend, calculatePersonalSpendInRange } from '~/utils/expenseLogic'

const props = defineProps<{ open: boolean }>()
const emit = defineEmits<{ 'update:open': [value: boolean] }>()
const close = () => emit('update:open', false)
const { dialogRef } = useDialogAccessibility(toRef(props, 'open'), close)

const expensesStore = useExpensesStore()
const { entries } = storeToRefs(expensesStore)
const today = new Date()
const currentStart = toISODate(new Date(today.getFullYear(), today.getMonth(), 1))
const currentEnd = toISODate(today)
const previousStartDate = new Date(today.getFullYear(), today.getMonth() - 1, 1)
const previousLastDay = new Date(today.getFullYear(), today.getMonth(), 0).getDate()
const previousEndDate = new Date(today.getFullYear(), today.getMonth() - 1, Math.min(today.getDate(), previousLastDay))
const previousStart = toISODate(previousStartDate)
const previousEnd = toISODate(previousEndDate)
const todayLabel = `${today.getMonth() + 1}/${today.getDate()}`

const currentSpend = computed(() => calculatePersonalSpendInRange(entries.value, currentStart, currentEnd))
const previousSpend = computed(() => calculatePersonalSpendInRange(entries.value, previousStart, previousEnd))
const comparisonDifference = computed(() => currentSpend.value - previousSpend.value)
const comparisonText = computed(() => {
  if (comparisonDifference.value === 0) return '與上月同期相同'
  return `${comparisonDifference.value > 0 ? '多花' : '少花'} ${formatCurrency(Math.abs(comparisonDifference.value))}`
})

const categorySpending = computed(() => calculateCategoryPersonalSpend(entries.value, currentStart, currentEnd))
const topCategory = computed(() => categorySpending.value[0] ?? null)
const topCategoryLabel = computed(() => {
  if (!topCategory.value) return '尚無資料'
  if (topCategory.value.category === 'uncategorized') return '未分類'
  return EXPENSE_CATEGORIES.find(category => category.value === topCategory.value?.category)?.label ?? topCategory.value.category
})
</script>

<style scoped>
.insights-overlay {
  position: fixed;
  inset: 0;
  z-index: 1500;
  display: grid;
  place-items: center;
  padding: 16px;
  background: rgba(0, 0, 0, 0.72);
}

.insights-sheet {
  display: grid;
  gap: 12px;
  width: min(520px, 100%);
  max-height: 100%;
  overflow-y: auto;
  padding: 20px;
  border: 1px solid var(--border);
  background: var(--surface-strong);
  box-shadow: var(--shadow-glow);
}

.insights-heading {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
}

.insights-heading h2,
.insights-date {
  margin: 0;
}

.insights-date {
  color: var(--ink-light);
  font-size: 12px;
}

.insights-grid {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 10px;
}

.insight-card {
  display: grid;
  gap: 5px;
  padding: 14px;
  border: 1px solid var(--glass-border);
  background: var(--glass-bg);
}

.insight-card > span,
.insight-card small {
  color: var(--ink-light);
  font-size: 11px;
}

.insight-card strong {
  font-family: var(--font-pixel);
  font-size: 15px;
}

.danger {
  color: var(--danger);
}

.safe {
  color: var(--success);
}

@media (max-width: 720px) {
  .insights-overlay {
    align-items: end;
    padding: 0;
  }

  .insights-sheet {
    padding-bottom: max(20px, env(safe-area-inset-bottom));
  }

  .insights-grid {
    grid-template-columns: 1fr;
  }
}
</style>
