<template>
  <div>
    <AppHeader title="全消費總覽" :is-expenses="true" :hide-auth="!auth.user" />

    <div v-if="auth.user" class="overview-toolbar" role="group" aria-label="總覽工具">
      <button class="btn btn-sm overview-tool" type="button" aria-label="匯出記帳資料" aria-haspopup="dialog" @click="dataExportOpen = true">
        <IconDownload class="w-4 h-4" />
        <span>匯出</span>
      </button>
      <button
        class="btn btn-sm overview-tool"
        @click="expenseListRef?.openSettleModal()"
        type="button"
        aria-label="開啟孜保結算"
        aria-haspopup="dialog"
      >
        <IconSettle class="w-4 h-4" />
        <span>孜保結算</span>
      </button>
      <button class="btn btn-sm overview-tool" type="button" aria-haspopup="dialog" @click="insightsOpen = true">
        <IconChartLine class="w-4 h-4" />
        <span>消費洞察</span>
      </button>
      <NuxtLink to="/total/entry?from=/total" class="btn btn-sm primary overview-tool" aria-label="新增記帳紀錄">
        <IconPlus class="w-4 h-4" />
        <span>新增記帳</span>
      </NuxtLink>
    </div>

    <section v-if="auth.user" class="dashboard-panel">
      <button
        class="summary-toggle"
        type="button"
        :aria-expanded="summaryOpen"
        aria-controls="overview-summary-panel"
        @click="summaryOpen = !summaryOpen"
      >
        <span class="summary-toggle-label">週／月／年統計</span>
        <span class="summary-toggle-state">{{ summaryOpen ? '收合' : '展開' }}</span>
      </button>
      <ExpenseSummary id="overview-summary-panel" :is-open="summaryOpen" />
    </section>

    <main class="expense-main">
      <ExpenseList ref="expenseListRef" />
    </main>
    <DataExportModal v-model:open="dataExportOpen" />
    <ExpenseInsights v-model:open="insightsOpen" />
  </div>
</template>

<script setup lang="ts">
import IconChartLine from '~/components/icons/IconChartLine.vue'
import IconPlus from '~/components/icons/IconPlus.vue'
import IconSettle from '~/components/icons/IconSettle.vue'
import IconDownload from '~/components/icons/IconDownload.vue'

const auth = useAuthStore()
const accounts = useAccountsStore()
const expenseListRef = ref<any>(null)
const dataExportOpen = ref(false)
const insightsOpen = ref(false)
const summaryOpen = ref(false)

useHead({
  title: '全消費總覽｜今晚吃哪家？',
  meta: [
    { name: 'theme-color', content: '#1b1b1b' }
  ]
})

watch(() => auth.user, () => {
  if (auth.user) {
    accounts.loadAccounts()
  }
}, { immediate: true })
</script>

<style scoped>
.overview-toolbar {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 8px;
  margin-top: 12px;
}

.overview-tool {
  min-height: 44px;
  gap: 6px;
  text-decoration: none;
  white-space: nowrap;
}

.overview-tool.primary {
  margin-inline-start: auto;
}

.dashboard-panel {
  margin-top: 12px;
}

.summary-toggle {
  width: 100%;
  min-height: 44px;
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
  padding: 10px 14px;
  border: 1px solid var(--border);
  border-radius: 0;
  clip-path: polygon(0 0, 100% 0, 100% calc(100% - 10px), calc(100% - 10px) 100%, 0 100%);
  background: var(--surface-strong);
  color: var(--ink);
  font-family: var(--font-pixel);
  font-size: 13px;
  letter-spacing: 0.04em;
  cursor: pointer;
  transition: border-color 0.2s var(--ease-snappy), box-shadow 0.2s var(--ease-snappy);
}

.summary-toggle:hover {
  border-color: var(--primary-light);
  box-shadow: var(--shadow-glow);
}

.summary-toggle-state {
  font-size: 12px;
  color: var(--primary-light);
}

@media (max-width: 720px) {
  .overview-toolbar {
    display: grid;
    grid-template-columns: repeat(4, minmax(0, 1fr));
    gap: 6px;
  }

  .overview-tool,
  .overview-tool.primary {
    width: 100%;
    margin: 0;
    padding-inline: 4px;
  }
}

@media (max-width: 440px) {
  .overview-tool svg {
    display: none;
  }
}
</style>
