<template>
  <div class="bottom-sheet-overlay" @click.self="cancelEdit" role="dialog" aria-modal="true" aria-labelledby="edit-expense-title">
    <div ref="dialogRef" class="bottom-sheet" tabindex="-1">
      <div class="bottom-sheet-handle"></div>
      <div class="modal-header">
        <h3 id="edit-expense-title">編輯紀錄</h3>
      </div>
      <div class="edit-form-layout">
        <div v-if="!isEditingTransfer" class="edit-group type-group">
          <div class="type-toggle">
            <button 
              type="button" 
              :class="['btn btn-sm', editForm.type === 'expense' ? 'danger' : 'outline']"
              @click="editForm.type = 'expense'"
            >
              支出
            </button>
            <button 
              type="button" 
              :class="['btn btn-sm', editForm.type === 'income' ? 'success' : 'outline']"
              @click="editForm.type = 'income'"
            >
              收入
            </button>
          </div>
        </div>
        <p v-else class="transfer-pair-hint">轉帳會成對更新日期與金額；帳戶、方向與備註不可單獨修改。</p>

        <div class="edit-group date-group">
          <label class="input-label">
            <span>日期</span>
            <input type="date" v-model="editForm.date">
          </label>
          <div class="quick-tags">
            <button class="tag-btn" type="button" @click="setToday">今天</button>
            <button class="tag-btn" type="button" @click="setYesterday">昨天</button>
          </div>
        </div>

        <div class="edit-group amount-group">
          <label class="input-label">
            <span>金額</span>
            <input type="number" v-model.number="editForm.amount" min="0" step="1">
          </label>
          <div class="quick-tags scrollable">
            <button class="tag-btn" type="button" @click="adjustAmount(10)">+10</button>
            <button class="tag-btn" type="button" @click="adjustAmount(50)">+50</button>
            <button class="tag-btn" type="button" @click="adjustAmount(100)">+100</button>
          </div>
        </div>

        <div class="edit-group detail-group">
          <label class="input-label">
            <span>帳戶</span>
            <select v-model="editForm.account_id" :disabled="isEditingTransfer">
              <option value="">未指定</option>
              <option v-for="account in accounts" :key="account.id" :value="account.id">
                {{ account.name }}
              </option>
            </select>
          </label>
          
          <label class="input-label" v-if="editForm.type === 'expense' && !isEditingTransfer">
            <span>類型</span>
            <select v-model="editForm.sub_type">
              <option value="general">一般</option>
              <option value="zibao">孜保平分</option>
              <option value="zi">保代墊</option>
            </select>
          </label>
          <label class="input-label" v-else-if="isEditingTransfer">
            <span>類型</span>
            <input type="text" value="轉帳" readonly>
          </label>

          <label class="input-label" v-if="editForm.type === 'expense' && !isEditingTransfer">
            <span>類別</span>
            <select v-model="editForm.category">
              <option value="">未指定</option>
              <option v-for="cat in EXPENSE_CATEGORIES" :key="cat.value" :value="cat.value">
                {{ cat.label }}
              </option>
            </select>
          </label>

          <label class="input-label flex-grow">
            <span>備註</span>
            <input type="text" v-model="editForm.note" placeholder="備註..." :readonly="isEditingTransfer">
          </label>
        </div>

        <div class="edit-actions">
          <button :class="['btn', editForm.type === 'income' ? 'success' : 'primary']" @click="saveEdit" type="button" :disabled="saving || deleting">{{ saving ? '儲存中...' : '儲存' }}</button>
          <button class="btn danger" @click="deleteFromEdit" type="button" :disabled="saving || deleting">{{ deleting ? '刪除中...' : isEditingTransfer ? '刪除整筆轉帳' : '刪除' }}</button>
          <button class="btn" @click="cancelEdit" type="button">取消</button>
        </div>
      </div>
    </div>
  </div>
</template>

<script setup lang="ts">
import { reactive, computed, watch, onMounted } from 'vue'
import { storeToRefs } from 'pinia'
import type { ExpenseEntry } from '~/stores/expenses'
import { EXPENSE_CATEGORIES, useExpensesStore, type ExpenseSubType } from '~/stores/expenses'
import { useAccountsStore } from '~/stores/accounts'
import { useToast } from '~/composables/useToast'
import { isTransferEntry, toISODate, vibrate } from '~/utils'

const props = defineProps<{
  entry: ExpenseEntry | null
}>()

const emit = defineEmits<{
  close: []
  deleted: [id: string]
}>()

const accountsStore = useAccountsStore()
const { accounts } = storeToRefs(accountsStore)

const expensesStore = useExpensesStore()
const { updateEntry, deleteEntry } = expensesStore

const { success, danger } = useToast()
const saving = ref(false)
const deleting = ref(false)
const dialogOpen = ref(true)

const editForm = reactive({
  date: '',
  amount: 0,
  note: '',
  account_id: '',
  type: 'expense' as 'expense' | 'income',
  sub_type: 'general' as ExpenseSubType,
  category: '',
})

const isEditingTransfer = computed(() => props.entry ? isTransferEntry(props.entry) : false)

const syncForm = () => {
  if (!props.entry) return
  editForm.date = props.entry.date
  editForm.amount = Math.abs(props.entry.amount)
  editForm.note = props.entry.note ?? ''
  editForm.account_id = props.entry.account_id ?? ''
  editForm.type = props.entry.amount < 0 ? 'income' : 'expense'
  editForm.sub_type = isTransferEntry(props.entry) ? 'transfer' : (props.entry.sub_type ?? 'general')
  editForm.category = props.entry.category ?? ''
}

onMounted(() => {
  syncForm()
  vibrate(10)
})

watch(() => props.entry, syncForm)

const cancelEdit = () => {
  dialogOpen.value = false
  emit('close')
}
const { dialogRef } = useDialogAccessibility(dialogOpen, cancelEdit)

const saveEdit = async () => {
  if (!props.entry || saving.value) return
  if (!editForm.date) return danger('請選擇日期')
  if (!editForm.amount || editForm.amount <= 0) return danger('請輸入正確金額')
  
  const finalAmount = editForm.type === 'income' ? -Math.abs(editForm.amount) : Math.abs(editForm.amount)
  const nextSubType = isEditingTransfer.value ? 'transfer' : (editForm.type === 'expense' ? editForm.sub_type : 'general')

  saving.value = true
  try {
    const result = await updateEntry({
      ...props.entry,
      date: editForm.date,
      amount: Math.round(finalAmount),
      note: editForm.note ?? '',
      account_id: editForm.account_id || null,
      sub_type: nextSubType,
      category: editForm.type === 'expense' ? (editForm.category || null) : null,
    })
    if (!result.ok) return danger(`更新失敗：${result.error || '請稍後再試'}`)
    success(result.syncStatus === 'pending' ? '已在本機更新，等待同步' : isEditingTransfer.value ? '轉帳已成對更新' : '紀錄已更新')
    cancelEdit()
  } finally {
    saving.value = false
  }
}

const deleteFromEdit = async () => {
  if (!props.entry || deleting.value) return
  const id = props.entry.id
  deleting.value = true
  try {
    const result = await deleteEntry(id)
    if (!result.ok) return danger(`刪除失敗：${result.error || '請稍後再試'}`)
    vibrate(40)
    success(result.syncStatus === 'pending' ? '已在本機刪除，等待同步' : isEditingTransfer.value ? '整筆轉帳已刪除' : '紀錄已刪除')
    emit('deleted', id)
    cancelEdit()
  } finally {
    deleting.value = false
  }
}

const adjustAmount = (delta: number) => {
  editForm.amount = Math.max(0, Math.round((editForm.amount || 0) + delta))
}

const setToday = () => editForm.date = toISODate(new Date())
const setYesterday = () => {
  const d = new Date()
  d.setDate(d.getDate() - 1)
  editForm.date = toISODate(d)
}
</script>

<style scoped>
.transfer-pair-hint {
  margin: 0;
  padding: 10px 12px;
  border: 1px solid var(--primary);
  color: var(--ink-light);
  font-size: 13px;
  line-height: 1.5;
}

.modal-header h3 {
  font-size: 18px;
  text-align: center;
  margin-bottom: 16px;
  margin-top: 0;
  font-family: var(--font-pixel);
  text-shadow: var(--text-glow);
  letter-spacing: 0.05em;
}
.modal-header h3::before {
  content: '術';
  display: inline-block;
  font-size: 10px;
  color: var(--talisman-red);
  border: 1px solid var(--talisman-red);
  padding: 0 3px;
  margin-right: 6px;
  opacity: 0.5;
  transform: rotate(-8deg);
  vertical-align: middle;
}
.edit-form-layout {
  display: flex;
  flex-direction: column;
  gap: 16px;
}
.edit-group {
  display: flex;
  flex-direction: column;
  gap: 6px;
}
.input-label {
  font-size: 12px;
  font-weight: 600;
  color: var(--ink-light);
  display: flex;
  flex-direction: column;
  gap: 4px;
}
.input-label input, .input-label select {
  height: 38px;
  border: 1px solid var(--border);
  border-radius: 0px;
  padding: 0 12px;
  font-family: var(--font-sans);
  background: var(--bg-paper);
  color: var(--ink);
}
.input-label input:focus, .input-label select:focus {
  outline: none;
  border-color: var(--border-focus);
  box-shadow: 0 0 0 2px rgba(147, 51, 234, 0.2);
}
.input-label select option {
  background-color: #1a1025;
  color: #f0e6ff;
}
.input-label select option:checked {
  background-color: #4c1d95;
  color: #ffffff;
}
.type-toggle {
  display: flex;
  gap: 8px;
  background: rgba(0, 0, 0, 0.2);
  padding: 4px;
  border-radius: 0px;
}
.btn-sm {
  flex: 1;
  font-size: 12px;
  height: 32px;
  border: none;
  border-radius: 0px;
  cursor: pointer;
  font-family: var(--font-pixel);
}
.btn-sm.outline {
  background: transparent;
  box-shadow: none;
  color: var(--ink-light);
}
.btn-sm.danger {
  background: var(--danger);
  color: #fff;
  box-shadow: 0 1px 2px rgba(0,0,0,0.1);
}
.btn-sm.success {
  background: var(--success);
  color: #fff;
  box-shadow: 0 1px 2px rgba(0,0,0,0.1);
}
.quick-tags {
  display: flex;
  gap: 8px;
  overflow-x: auto;
  padding-bottom: 2px;
}
.tag-btn {
  border: 1px solid var(--border);
  background: var(--bg-paper);
  color: var(--ink);
  padding: 4px 8px;
  border-radius: 4px;
  font-size: 11px;
  cursor: pointer;
  transition: all 0.1s;
  white-space: nowrap;
}
.tag-btn:hover {
  border-color: var(--primary);
  color: var(--primary);
}
.edit-actions {
  display: flex;
  gap: 8px;
  margin-top: 8px;
}
.edit-actions .btn {
  flex: 1;
}
</style>
