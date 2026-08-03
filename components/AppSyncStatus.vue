<template>
  <Transition name="sync-status">
    <div v-if="user && visible" class="sync-status" :class="{ danger: hasPermanentError, offline: !isOnline }" role="status" aria-live="polite">
      <span class="sync-indicator"></span>
      <span>{{ message }}</span>
      <button v-if="combinedPendingCount > 0 && !isSyncing" class="sync-action" type="button" @click="retry">重新同步</button>
    </div>
  </Transition>
</template>

<script setup lang="ts">
import { storeToRefs } from 'pinia'

const authStore = useAuthStore()
const { user } = storeToRefs(authStore)
const expensesStore = useExpensesStore()
const { pendingCount, syncing, lastSyncError } = storeToRefs(expensesStore)
const { syncPending } = expensesStore
const accountsStore = useAccountsStore()
const { pendingCount: accountPendingCount, syncing: accountsSyncing, lastSyncError: accountSyncError } = storeToRefs(accountsStore)
const { syncPending: syncPendingAccounts } = accountsStore
const budgetStore = useBudgetStore()
const { pendingCount: budgetPendingCount, syncing: budgetSyncing, lastSyncError: budgetSyncError } = storeToRefs(budgetStore)
const { syncPending: syncPendingBudgets } = budgetStore

const combinedPendingCount = computed(() => pendingCount.value + accountPendingCount.value + budgetPendingCount.value)
const isOnline = ref(true)
const isSyncing = computed(() => syncing.value || accountsSyncing.value || budgetSyncing.value)
const combinedError = computed(() => lastSyncError.value || accountSyncError.value || budgetSyncError.value)
const visible = computed(() => !isOnline.value || isSyncing.value || combinedPendingCount.value > 0 || Boolean(combinedError.value))
const hasPermanentError = computed(() => Boolean(combinedError.value) && combinedPendingCount.value === 0)
const message = computed(() => {
  if (!isOnline.value) return combinedPendingCount.value > 0 ? `目前離線，${combinedPendingCount.value} 組變更等待同步` : '目前離線，仍可繼續記帳'
  if (isSyncing.value) return '正在同步財務資料'
  if (combinedPendingCount.value > 0) return `${combinedPendingCount.value} 組變更等待同步`
  return combinedError.value
})

const retry = async () => {
  await Promise.all([syncPending(), syncPendingAccounts(), syncPendingBudgets()])
}

const handleOnline = () => {
  isOnline.value = true
  retry()
}
const handleOffline = () => {
  isOnline.value = false
}

onMounted(() => {
  isOnline.value = navigator.onLine
  window.addEventListener('online', handleOnline)
  window.addEventListener('offline', handleOffline)
})
onUnmounted(() => {
  window.removeEventListener('online', handleOnline)
  window.removeEventListener('offline', handleOffline)
})
</script>

<style scoped>
.sync-status {
  position: fixed;
  top: 12px;
  left: 50%;
  z-index: 1400;
  display: flex;
  align-items: center;
  gap: 8px;
  max-width: calc(100vw - 24px);
  padding: 9px 12px;
  border: 1px solid var(--warning);
  background: var(--bg-paper);
  color: var(--ink);
  box-shadow: var(--shadow-md);
  font-size: 12px;
  transform: translateX(-50%);
}

.sync-status.danger {
  border-color: var(--danger);
}

.sync-status.offline {
  border-color: var(--cursed-cyan);
}

.offline .sync-indicator {
  background: var(--cursed-cyan);
}

.sync-indicator {
  width: 8px;
  height: 8px;
  flex: none;
  border-radius: 50%;
  background: var(--warning);
}

.danger .sync-indicator {
  background: var(--danger);
}

.sync-action {
  border: 0;
  background: transparent;
  color: var(--primary-light);
  font: inherit;
  font-weight: 700;
}

.sync-status-enter-active,
.sync-status-leave-active {
  transition: opacity 0.2s ease, transform 0.2s ease;
}

.sync-status-enter-from,
.sync-status-leave-to {
  opacity: 0;
  transform: translate(-50%, -8px);
}
</style>
