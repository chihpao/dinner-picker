<template>
  <div>
    <AppHeader title="全消費總覽" :is-expenses="true" :hide-auth="!auth.user" />

    <div v-if="auth.user" class="overview-toolbar" aria-label="總覽工具">
      <div class="overview-tabs">
        <button
          class="btn btn-sm overview-tool"
          @click="activePanel = 'summary'"
          type="button"
          :class="{ active: activePanel === 'summary' }"
          :aria-pressed="activePanel === 'summary'"
        >
          <IconChartLine class="w-4 h-4" />
          <span>統計</span>
        </button>
        <button
          class="btn btn-sm overview-tool"
          @click="activePanel = 'budget'"
          type="button"
          :class="{ active: activePanel === 'budget' }"
          :aria-pressed="activePanel === 'budget'"
        >
          <IconTarget class="w-4 h-4" />
          <span>預算</span>
        </button>
      </div>
      <div class="overview-actions">
        <button class="btn btn-sm overview-tool" type="button" aria-label="匯出記帳資料" @click="dataExportOpen = true">
          <IconDownload class="w-4 h-4" />
          <span>匯出</span>
        </button>
        <button
          class="btn btn-sm overview-tool"
          @click="expenseListRef?.openSettleModal()"
          type="button"
          aria-label="開啟孜保結算"
        >
          <IconSettle class="w-4 h-4" />
          <span>孜保結算</span>
        </button>
        <NuxtLink to="/total/entry?from=/total" class="btn btn-sm primary overview-tool" aria-label="新增記帳紀錄">
          <IconPlus class="w-4 h-4" />
          <span>新增記帳</span>
        </NuxtLink>
      </div>
    </div>

    <section v-if="auth.user" class="dashboard-panel">
      <template v-if="activePanel === 'summary'">
        <ExpenseSummary :is-open="true" />
        <ExpenseInsights />
      </template>
      <BudgetPanel v-show="activePanel === 'budget'" :is-open="true" />
    </section>

    <main class="expense-main">
      <ExpenseList ref="expenseListRef" />
    </main>
    <DataExportModal v-model:open="dataExportOpen" />
  </div>
</template>

<script setup lang="ts">
import IconChartLine from '~/components/icons/IconChartLine.vue'
import IconTarget from '~/components/icons/IconTarget.vue'
import IconPlus from '~/components/icons/IconPlus.vue'
import IconSettle from '~/components/icons/IconSettle.vue'
import IconDownload from '~/components/icons/IconDownload.vue'

const auth = useAuthStore()
const accounts = useAccountsStore()
const expenseListRef = ref<any>(null)
const activePanel = ref<'summary' | 'budget'>('summary')
const dataExportOpen = ref(false)
const PANEL_PREF_KEY = 'dinnerPicker.total.activePanel.v2'

onMounted(() => {
  if (!import.meta.client) return
  // We check the v1 tab key to support users clicking from MiniBudget on home page
  const v1Tab = localStorage.getItem('dinnerPicker.total.dashboard.tab.v1')
  if (v1Tab === 'budget') {
    activePanel.value = 'budget'
    localStorage.removeItem('dinnerPicker.total.dashboard.tab.v1') // clear it so it doesn't always open
  } else {
    const saved = localStorage.getItem(PANEL_PREF_KEY) as any
    if (saved === 'summary' || saved === 'budget') {
      activePanel.value = saved
    }
  }
})

watch(activePanel, (panel) => {
  if (!import.meta.client) return
  localStorage.setItem(PANEL_PREF_KEY, String(panel))
})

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
.icon-btn-content {
  display: flex;
  align-items: center;
  gap: 6px;
}
.w-4 { width: 16px; }
.h-4 { height: 16px; }


.overview-tool.active {
  background: var(--primary-light);
  color: var(--primary);
  border-color: var(--primary);
}

.overview-toolbar {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 10px;
  margin-top: 12px;
}

.overview-tabs,
.overview-actions {
  display: flex;
  gap: 8px;
}

.overview-tool {
  min-height: 42px;
  gap: 7px;
  text-decoration: none;
}

/* ── Dashboard Panel ────────────── */
.dashboard-panel {
  width: 100%;
  display: flex;
  flex-direction: column;
  gap: 12px;
  margin-top: 12px;
}

@media (max-width: 720px) {
  .overview-toolbar {
    align-items: stretch;
    flex-direction: column;
  }

  .overview-tabs,
  .overview-actions {
    display: grid;
  }

  .overview-tabs {
    grid-template-columns: repeat(2, minmax(0, 1fr));
  }

  .overview-actions {
    grid-template-columns: repeat(3, minmax(0, 1fr));
  }

  .overview-tool {
    width: 100%;
    padding-inline: 8px;
  }
}
</style>
