<template>
  <section v-if="entries.length" class="insights-section" aria-labelledby="insights-title">
    <div class="insights-heading">
      <div>
        <p>Insights</p>
        <h3 id="insights-title">本月消費洞察</h3>
      </div>
      <span>截至 {{ todayLabel }}</span>
    </div>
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
      <article class="insight-card">
        <span>最吃緊預算</span>
        <strong :class="budgetRisk?.progress.status">{{ budgetRiskText }}</strong>
        <small>{{ budgetRiskDetail }}</small>
      </article>
    </div>
  </section>
</template>

<script setup lang="ts">
import { storeToRefs } from 'pinia'
import { EXPENSE_CATEGORIES } from '~/stores/expenses'
import { calculateCategoryPersonalSpend, calculatePersonalSpendInRange } from '~/utils/expenseLogic'

const expensesStore = useExpensesStore()
const { entries } = storeToRefs(expensesStore)
const budgetStore = useBudgetStore()
const { activeBudgets } = storeToRefs(budgetStore)
const { getRuleProgress } = budgetStore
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

const budgetRisk = computed(() => activeBudgets.value.map(rule => ({ rule, progress: getRuleProgress(rule) })).sort((a, b) => b.progress.rawPercent - a.progress.rawPercent)[0] ?? null)
const budgetRiskText = computed(() => {
  if (!budgetRisk.value) return '尚未設定預算'
  const label = budgetRisk.value.rule.category === 'all'
    ? '全部類別'
    : EXPENSE_CATEGORIES.find(category => category.value === budgetRisk.value?.rule.category)?.label ?? budgetRisk.value.rule.category
  return `${label} ${budgetRisk.value.progress.rawPercent}%`
})
const budgetRiskDetail = computed(() => {
  if (!budgetRisk.value) return '設定預算後會顯示最需要注意的項目'
  const progress = budgetRisk.value.progress
  return progress.remaining >= 0
    ? `剩餘 ${formatCurrency(progress.remaining)}，每天可花 ${formatCurrency(progress.dailyPace)}`
    : `已超支 ${formatCurrency(Math.abs(progress.remaining))}`
})
</script>

<style scoped>
.insights-section {
  display: grid;
  gap: 10px;
}

.insights-heading {
  display: flex;
  align-items: end;
  justify-content: space-between;
  gap: 12px;
}

.insights-heading p,
.insights-heading h3 {
  margin: 0;
}

.insights-heading p {
  color: var(--primary-light);
  font-family: var(--font-pixel);
  font-size: 10px;
}

.insights-heading h3 {
  font-size: 15px;
}

.insights-heading > span {
  color: var(--ink-light);
  font-size: 11px;
}

.insights-grid {
  display: grid;
  grid-template-columns: repeat(3, minmax(0, 1fr));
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

.safe,
.success {
  color: var(--success);
}

.warning {
  color: var(--warning);
}

@media (max-width: 720px) {
  .insights-grid {
    grid-template-columns: 1fr;
  }
}
</style>
