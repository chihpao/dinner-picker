<template>
  <section class="panel">
    <AppEmptyState v-if="!user" title="請先登入" message="登入後才能查看餘額、編輯帳戶與同步記帳資料。">
      <button class="btn primary" type="button" @click="signInWithGoogle('/total/accounts')">使用 Google 登入</button>
    </AppEmptyState>

    <template v-else>
      <div v-if="loading" class="account-list" aria-label="正在載入帳戶">
        <div v-for="index in 4" :key="index" class="account-card account-skeleton" aria-hidden="true">
          <span class="skeleton-line skeleton-title"></span>
          <span class="skeleton-line"></span>
          <span class="skeleton-line skeleton-short"></span>
        </div>
      </div>

      <AppEmptyState 
        v-else-if="!accounts.length"
        title="開一個來管管錢" 
        message="設定帳戶，讓每一筆花費都有它的歸屬。"
      >
        <template #icon>
          <IconEmptyWallet style="color: #c7c6f7" />
        </template>
        <NuxtLink to="/total/add-account" class="btn primary">
          前往新增帳戶
        </NuxtLink>
      </AppEmptyState>
      
      <div v-else class="account-list">
        <article v-for="account in accounts" :key="account.id" class="account-card" :class="{ 'editing': editingId === account.id }">
          <template v-if="editingId === account.id">
            <div class="edit-mode-layout">
              <div class="edit-header">
                <h3>編輯帳戶</h3>
              </div>
              
              <div class="edit-grid">
                <label class="input-group">
                  <span class="label-text">帳戶名稱</span>
                  <input v-model="editForm.name" type="text" placeholder="例如：台新銀行" required class="form-input">
                </label>
                
                <label class="input-group">
                  <span class="label-text">類型</span>
                  <div class="type-select-wrapper">
                    <select v-model="editForm.kind" class="form-select">
                      <option value="bank">銀行帳戶</option>
                      <option value="card">信用卡</option>
                      <option value="cash">現金 / 錢包</option>
                    </select>
                    <span class="select-arrow">▼</span>
                  </div>
                </label>

                <label class="input-group full-width">
                  <span class="label-text">{{ editForm.kind === 'card' ? '期初應付金額' : '初始餘額' }}</span>
                  <div class="amount-input-wrapper">
                    <span class="currency-symbol">NT$</span>
                    <input v-model.number="editForm.balance" type="number" class="form-input amount-input" required>
                  </div>
                </label>
              </div>

              <div class="edit-actions">
                <button class="btn btn-sm" type="button" @click="cancelEdit">取消</button>
                <button class="btn btn-sm primary" type="button" @click="saveEdit(account.id)">儲存變更</button>
              </div>
            </div>
          </template>

          <template v-else>
            <div class="card-top">
              <div class="account-info">
                <h3>{{ account.name }}</h3>
                <span class="kind-tag" :class="account.kind">{{ accountKindLabel(account.kind) }}</span>
              </div>
              <div class="card-actions">
                 <button class="icon-btn" @click="startEdit(account)" title="編輯" :aria-label="`編輯${account.name}`">
                  <IconEdit />
                 </button>
                 <button class="icon-btn danger" @click="requestDelete(account.id)" title="刪除" :aria-label="`刪除${account.name}`">
                  <IconTrash />
                 </button>
              </div>
            </div>

            <div class="card-stats">
              <div class="stat-row">
                 <span class="stat-label">{{ account.kind === 'card' ? '期初應付' : '初始' }}</span>
                 <span class="stat-value">{{ formatCurrency(account.balance || 0) }}</span>
              </div>
              <div class="stat-row">
                 <span class="stat-label">{{ account.kind === 'card' ? '繳款／退款' : '收入' }}</span>
                 <span class="stat-value income">{{ account.kind === 'card' ? '-' : '+' }}{{ formatCurrency(accountStats.get(account.id)?.income || 0) }}</span>
              </div>
              <div class="stat-row">
                 <span class="stat-label">{{ account.kind === 'card' ? '新增消費' : '支出' }}</span>
                 <span class="stat-value expense">{{ account.kind === 'card' ? '+' : '-' }}{{ formatCurrency(accountStats.get(account.id)?.expense || 0) }}</span>
              </div>
            </div>

            <div class="card-balance">
              <span class="balance-label">{{ account.kind === 'card' ? '目前應付' : '目前餘額' }}</span>
              <AppNumberTicker 
                :value="accountCurrentBalance(account.id, account.balance, account.kind)"
                :custom-class="['balance-amount', account.kind !== 'card' && accountCurrentBalance(account.id, account.balance, account.kind) < 0 ? 'negative' : '']"
              />
              <span class="last-activity">{{ accountLastActivity(account.id) }}</span>
            </div>
          </template>
        </article>

        <article v-if="unassignedStats.count > 0" class="account-card ghost">
          <div class="card-top">
            <div class="account-info">
              <h3>未指定帳戶</h3>
              <span class="kind-tag other">其他</span>
            </div>
          </div>
          <div class="card-stats">
             <div class="stat-row">
                 <span class="stat-label">收入</span>
                 <span class="stat-value income">+{{ formatCurrency(unassignedStats.income) }}</span>
              </div>
              <div class="stat-row">
                 <span class="stat-label">支出</span>
                 <span class="stat-value expense">-{{ formatCurrency(unassignedStats.expense) }}</span>
              </div>
          </div>
          <div class="card-balance">
             <span class="balance-label">淨支出</span>
             <AppNumberTicker :value="unassignedStats.net" custom-class="balance-amount" />
          </div>
        </article>
      </div>
    </template>

    <Teleport to="body">
       <transition name="fade">
         <div v-if="deleteModal.open" class="bottom-sheet-overlay" @click.self="cancelDelete" role="dialog" aria-modal="true" aria-labelledby="delete-account-title">
           <div ref="deleteDialogRef" class="bottom-sheet" tabindex="-1">
             <div class="bottom-sheet-handle"></div>
             <div class="modal-header">
               <h3 id="delete-account-title">刪除帳戶</h3>
             </div>
             <div class="modal-content">
               <p>確定要刪除「{{ targetAccountName }}」嗎？</p>
               <p class="impact-text">此帳戶共有 {{ deleteImpactCount }} 筆記帳紀錄。</p>
               <p class="warning-text">相關的記帳紀錄即使刪除帳戶後仍會保留，但會變成「未指定帳戶」。</p>
             </div>
             <div class="modal-actions">
               <button class="btn" @click="cancelDelete">取消</button>
               <button class="btn danger" @click="confirmDelete" :disabled="deletingAccount">
                 {{ deletingAccount ? '刪除中...' : '確認刪除' }}
               </button>
             </div>
           </div>
         </div>
       </transition>
    </Teleport>
  </section>
</template>

<script setup lang="ts">
import { storeToRefs } from 'pinia'
import IconEdit from '~/components/icons/IconEdit.vue'
import IconTrash from '~/components/icons/IconTrash.vue'
import IconEmptyWallet from '~/components/icons/IconEmptyWallet.vue'
import { useToast } from '~/composables/useToast'
import { vibrate } from '~/utils'

const authStore = useAuthStore()
const { user } = storeToRefs(authStore)
const { signInWithGoogle } = authStore

const accountsStore = useAccountsStore()
const { accounts, loading } = storeToRefs(accountsStore)
const { updateAccount, deleteAccount } = accountsStore

const expensesStore = useExpensesStore()
const { entries } = storeToRefs(expensesStore)

const { success, danger } = useToast()

const editingId = ref<string | null>(null)
const deletingAccount = ref(false)
const editForm = reactive({
  name: '',
  kind: 'bank' as 'bank' | 'cash' | 'card',
  balance: 0
})

const deleteModal = reactive({
  open: false,
  targetId: null as string | null
})

watch(() => deleteModal.open, (open) => {
  if (open) vibrate(15)
})

const targetAccountName = computed(() => {
  if (!deleteModal.targetId) return '此帳戶'
  return accounts.value.find(account => account.id === deleteModal.targetId)?.name || '此帳戶'
})

const deleteImpactCount = computed(() => {
  if (!deleteModal.targetId) return 0
  return entries.value.filter(entry => entry.account_id === deleteModal.targetId).length
})

const accountCurrentBalance = (accountId: string, balance: number, kind: 'bank' | 'cash' | 'card') => {
  const net = accountStats.value.get(accountId)?.net || 0
  return kind === 'card' ? (balance || 0) + net : (balance || 0) - net
}

const accountStats = computed(() => {
  const map = new Map<string, { income: number; expense: number; net: number }>()
  entries.value.forEach((entry) => {
    if (!entry.account_id) return
    const current = map.get(entry.account_id) || { income: 0, expense: 0, net: 0 }
    if (entry.amount < 0) {
      current.income += Math.abs(entry.amount)
    } else {
      current.expense += entry.amount
    }
    current.net += entry.amount
    map.set(entry.account_id, current)
  })
  return map
})

const unassignedStats = computed(() => {
  return entries.value.reduce((acc, entry) => {
    if (entry.account_id) return acc
    if (entry.amount < 0) {
      acc.income += Math.abs(entry.amount)
    } else {
      acc.expense += entry.amount
    }
    acc.net += entry.amount
    acc.count++
    return acc
  }, { income: 0, expense: 0, net: 0, count: 0 })
})

const accountKindLabel = (kind: string) => {
  const labels: Record<string, string> = { cash: '現金', card: '信用卡' }
  return labels[kind] || '銀行'
}

const accountLastActivity = (accountId: string) => {
  const latest = entries.value
    .filter(entry => entry.account_id === accountId)
    .sort((a, b) => b.date.localeCompare(a.date) || b.createdAt - a.createdAt)[0]
  return latest ? `最近異動 ${formatDate(latest.date)}` : '尚無記帳異動'
}

const requestDelete = (id: string) => {
  deleteModal.targetId = id
  deleteModal.open = true
}

const cancelDelete = () => {
  deleteModal.open = false
  deleteModal.targetId = null
}
const { dialogRef: deleteDialogRef } = useDialogAccessibility(toRef(deleteModal, 'open'), cancelDelete)

const confirmDelete = async () => {
  if (!deleteModal.targetId || deletingAccount.value) return
  deletingAccount.value = true
  try {
    const result = await deleteAccount(deleteModal.targetId)
    if (!result.ok) {
      danger(`刪除失敗：${result.error || '請稍後再試'}`)
      return
    }
    deleteModal.open = false
    deleteModal.targetId = null
    success(result.syncStatus === 'pending' ? '已在本機刪除帳戶，等待同步' : '帳戶已刪除')
  } catch (err) {
    danger(`刪除失敗：${(err as Error).message}`)
  } finally {
    deletingAccount.value = false
  }
}

const startEdit = (account: { id: string; name: string; kind: 'bank' | 'cash' | 'card'; balance: number }) => {
  editingId.value = account.id
  editForm.name = account.name
  editForm.kind = account.kind
  editForm.balance = account.balance ?? 0
}

const cancelEdit = () => {
  editingId.value = null
}

const saveEdit = async (id: string) => {
  if (!user.value) return
  const target = accounts.value.find(account => account.id === id)
  if (!target) {
    editingId.value = null
    return
  }
  if (!editForm.name.trim()) {
    danger('請輸入帳戶名稱')
    return
  }
  if (editForm.balance < 0) {
    danger('請輸入正確的初始金額')
    return
  }
  const result = await updateAccount({
    ...target,
    name: editForm.name.trim(),
    kind: editForm.kind,
    balance: Math.round(editForm.balance),
  })
  if (!result.ok) {
    danger(`更新失敗：${result.error || '請稍後再試'}`)
    return
  }
  success(result.syncStatus === 'pending' ? '已在本機更新帳戶，等待同步' : '帳戶已更新')
  editingId.value = null
}
</script>

<style scoped>
.panel {
  display: flex;
  flex-direction: column;
  gap: 14px;
  max-width: 800px;
  margin: 0 auto;
}

.panel-header {
  display: flex;
  justify-content: space-between;
  align-items: center;
  gap: 8px;
  flex-wrap: wrap;
  padding: 0 2px;
}

.pill {
  background: var(--bg-paper);
  border: 1px solid var(--border);
  color: var(--ink-light);
  font-size: 11px;
  padding: 4px 10px;
  border-radius: 0;
  font-family: var(--font-pixel);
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
  max-width: 320px;
  z-index: 1;
}

.sort-group {
  grid-template-columns: repeat(3, 1fr);
}

.segment-slider {
  position: absolute;
  top: 4px;
  bottom: 4px;
  width: calc(33.333% - 5.33px);
  background: rgba(255, 255, 255, 0.08);
  border: 1px solid var(--primary-light);
  border-radius: 2px;
  box-shadow: var(--shadow-glow);
  transition: transform 0.35s cubic-bezier(0.34, 1.56, 0.64, 1);
  z-index: -1;
}

.segment-slider.balanceDesc { transform: translateX(0); }
.segment-slider.balanceAsc { transform: translateX(calc(100% + 4px)); }
.segment-slider.name { transform: translateX(calc(200% + 8px)); }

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

.empty-state {
  display: grid;
  justify-items: center;
  gap: 10px;
  padding: 22px 14px;
  border: 1px dashed var(--border);
  border-radius: var(--radius);
  background: var(--bg-paper);
  text-align: center;
  color: var(--ink-light);
}

.empty-state p {
  margin: 0;
}

.account-list {
  display: grid;
  grid-template-columns: 1fr;
  gap: 12px;
}

@media (min-width: 640px) {
  .account-list {
    grid-template-columns: repeat(auto-fill, minmax(320px, 1fr));
  }
}

.account-card {
  background: var(--surface-strong);
  border: 1px solid var(--border);
  border-radius: 0;
  clip-path: polygon(0 0, 100% 0, 100% calc(100% - 12px), calc(100% - 12px) 100%, 0 100%);
  padding: 18px;
  backdrop-filter: blur(8px);
  -webkit-backdrop-filter: blur(8px);
  display: flex;
  flex-direction: column;
  gap: 16px;
  transition: transform 0.2s cubic-bezier(0.2, 0, 0, 1), box-shadow 0.2s, border-color 0.2s;
  position: relative;
  overflow: hidden;
}
.account-skeleton {
  min-height: 210px;
  justify-content: center;
}

.skeleton-line {
  display: block;
  width: 100%;
  height: 16px;
  border-radius: var(--radius-sm);
  background: linear-gradient(90deg, var(--bg-body) 25%, var(--border) 50%, var(--bg-body) 75%);
  background-size: 200% 100%;
  animation: accountSkeleton 1.2s ease-in-out infinite;
}

.skeleton-title {
  width: 55%;
  height: 24px;
}

.skeleton-short {
  width: 72%;
}

@keyframes accountSkeleton {
  from { background-position: 200% 0; }
  to { background-position: -200% 0; }
}

.account-card:hover {
  transform: translateY(-2px);
  border-color: var(--primary-light);
  box-shadow: var(--shadow-glow);
}

.account-card:hover::after {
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
  animation: cursedEnergyFlow 2.5s linear infinite;
  pointer-events: none;
  z-index: 1;
}

.account-card.ghost {
  background: transparent;
  border-style: dashed;
  opacity: 0.8;
}

.card-top {
  display: flex;
  justify-content: space-between;
  align-items: flex-start;
}

.account-info {
  display: flex;
  align-items: center;
  gap: 10px;
  flex-wrap: wrap;
}

.account-info h3 {
  font-size: 18px;
  margin: 0;
  color: var(--ink);
  font-weight: 700;
  line-height: 1.2;
}

.kind-tag {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  font-size: 12px;
  padding: 3px 10px;
  border-radius: 0;
  font-family: var(--font-sans);
  font-weight: 600;
  letter-spacing: 0.02em;
}
.kind-tag.bank { background: rgba(59, 130, 246, 0.15); color: #60A5FA; border: 1px solid rgba(59, 130, 246, 0.3); }
.kind-tag.card { background: rgba(168, 85, 247, 0.15); color: #C084FC; border: 1px solid rgba(168, 85, 247, 0.3); }
.kind-tag.cash { background: rgba(16, 185, 129, 0.15); color: #34D399; border: 1px solid rgba(16, 185, 129, 0.3); }
.kind-tag.other { background: rgba(156, 163, 175, 0.15); color: #9CA3AF; border: 1px solid rgba(156, 163, 175, 0.3); }

.card-actions {
  display: flex;
  gap: 6px;
  opacity: 0.8;
  transition: opacity 0.2s;
}

.icon-btn {
  width: 40px;
  height: 40px;
  border: 1px solid transparent;
  background: rgba(255, 255, 255, 0.05);
  color: var(--ink-light);
  cursor: pointer;
  border-radius: 4px;
  display: flex;
  align-items: center;
  justify-content: center;
  transition: all 0.2s;
}
.icon-btn:hover { background: rgba(255, 255, 255, 0.1); color: var(--ink); border-color: var(--border); }
.icon-btn.danger:hover { background: rgba(229, 62, 62, 0.1); color: var(--danger); border-color: rgba(229, 62, 62, 0.4); box-shadow: 0 0 8px rgba(229, 62, 62, 0.3); }
.icon-btn :deep(svg) { width: 18px; height: 18px; }

.card-stats {
  display: flex;
  flex-direction: column;
  gap: 10px;
  padding: 14px 0;
  border-top: 1px solid var(--border);
  border-bottom: 1px solid var(--border);
}

.stat-row {
  display: flex;
  justify-content: space-between;
  align-items: center;
  font-size: 14px;
}
.stat-label { 
  color: var(--ink-light); 
  font-weight: 500;
}
.stat-value { 
  font-family: var(--font-pixel); 
  font-weight: 500; 
  font-size: 15px;
}
.stat-value.income { color: var(--success); }
.stat-value.expense { color: var(--danger); opacity: 0.9; }

.card-balance {
  display: flex;
  flex-direction: column;
  align-items: flex-end;
  gap: 4px;
}
.balance-label {
  font-size: 13px;
  color: var(--ink-light);
  font-weight: 500;
}
.balance-amount {
  font-size: 30px;
  font-family: var(--font-pixel);
  font-weight: 700;
  color: var(--ink);
  line-height: 1;
  letter-spacing: -0.03em;
}
.balance-amount.negative { color: var(--danger); }

.last-activity {
  margin-top: 4px;
  color: var(--ink-light);
  font-size: 10px;
}

.edit-mode-layout {
  display: flex;
  flex-direction: column;
  gap: 16px;
}
.edit-header h3 {
  font-size: 16px;
  color: var(--ink);
  margin: 0;
}
.edit-grid {
  display: grid;
  grid-template-columns: 1fr;
  gap: 12px;
}

@media (min-width: 640px) {
  .edit-grid {
    grid-template-columns: 1fr 1fr;
  }
}
.input-group {
  display: flex;
  flex-direction: column;
  gap: 6px;
}
.input-group.full-width { grid-column: 1 / -1; }

.label-text {
  font-size: 11px;
  font-weight: 600;
  color: var(--ink-light);
  text-transform: uppercase;
}

.form-input, .form-select {
  width: 100%;
  height: 44px;
  border: 1px solid var(--border);
  border-radius: 4px;
  padding: 0 12px;
  font-family: var(--font-sans);
  font-size: 14px;
  color: var(--ink);
  transition: all 0.2s;
  background: rgba(0, 0, 0, 0.2);
}
.form-input:focus, .form-select:focus {
  outline: none;
  border-color: var(--primary-light);
  box-shadow: var(--shadow-glow);
}

.type-select-wrapper { position: relative; }
.select-arrow {
  position: absolute;
  right: 12px;
  top: 50%;
  transform: translateY(-50%);
  font-size: 10px;
  color: var(--ink-light);
  pointer-events: none;
}
.form-select { appearance: none; }

.form-select option {
  background-color: #1a1025;
  color: #f0e6ff;
}
.form-select option:checked {
  background-color: #4c1d95;
  color: #ffffff;
}

.amount-input-wrapper {
  position: relative;
}
.currency-symbol {
  position: absolute;
  left: 12px;
  top: 50%;
  transform: translateY(-50%);
  color: var(--ink-light);
  font-size: 13px;
  font-family: var(--font-pixel);
}
.amount-input {
  padding-left: 44px;
  font-family: var(--font-pixel);
  font-weight: 600;
}

.edit-actions {
  display: flex;
  justify-content: flex-end;
  gap: 8px;
  margin-top: 8px;
}

.modal-header h3 {
  margin: 0;
  font-size: 18px;
  color: var(--danger);
}

.modal-content {
  font-size: 14px;
  color: var(--ink);
  line-height: 1.5;
}

.impact-text {
  margin-top: 8px;
  font-size: 13px;
  color: var(--ink);
}

.warning-text {
  margin-top: 8px;
  font-size: 13px;
  color: var(--ink-light);
  background: rgba(229, 62, 62, 0.1);
  padding: 8px 12px;
  border-radius: 0;
  border: 1px solid rgba(229, 62, 62, 0.3);
}

.modal-actions {
  display: flex;
  gap: 12px;
  margin-top: 8px;
}
.modal-actions .btn { flex: 1; }
.modal-actions .btn:disabled {
  opacity: 0.65;
  cursor: not-allowed;
}

.fade-enter-active, .fade-leave-active { transition: opacity 0.3s ease; }
.fade-enter-from, .fade-leave-to { opacity: 0; }

@media (max-width: 720px) {
  .panel {
    gap: 12px;
  }

  .account-card:hover {
    transform: none;
    box-shadow: none;
  }

  .segment-group {
    max-width: none;
  }

  .account-card {
    padding: 14px 12px;
    gap: 14px;
  }

  .card-actions {
    opacity: 1;
  }

  .icon-btn {
    width: 42px;
    height: 42px;
  }

  .balance-amount {
    font-size: 24px;
  }

  .edit-actions {
    display: grid;
    grid-template-columns: 1fr 1fr;
    gap: 8px;
  }
}
</style>
