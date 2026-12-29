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
      <ExpenseSummary :is-open="true" />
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
