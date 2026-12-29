<template>
  <section class="panel entry-panel" :class="{ 'entry-panel--compact': compact }">
    <div v-if="user" class="today-bar">
      <span class="today-label">今日已花</span>
      <AppNumberTicker :value="todayExpense" custom-class="today-amount" />
    </div>

    <div v-if="!user" class="auth-gate panel">
      <p>請先登入再開始記帳</p>
      <button @click="signInWithGoogle(signInRedirect)" class="btn btn-google" type="button">
        <svg viewBox="0 0 24 24"><path d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92c-.26 1.37-1.04 2.53-2.21 3.31v2.77h3.57c2.08-1.92 3.28-4.74 3.28-8.09z" fill="#4285F4"/><path d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.77c-.98.66-2.23 1.06-3.71 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84C3.99 20.53 7.7 23 12 23z" fill="#34A853"/><path d="M5.84 14.09c-.22-.66-.35-1.36-.35-2.09s.13-1.43.35-2.09V7.07H2.18C1.43 8.55 1 10.22 1 12s.43 3.45 1.18 4.93l2.85-2.22.81-.62z" fill="#FBBC05"/><path d="M12 5.38c1.62 0 3.06.56 4.21 1.64l3.15-3.15C17.45 2.09 14.97 1 12 1 7.7 1 3.47 2.18 7.07l3.66 2.84c.87-2.6 3.3-4.53 6.16-4.53z" fill="#EA4335"/></svg>
        登入
      </button>
    </div>

    <form v-else @submit.prevent="handleSubmit" class="expense-form">
      <div v-if="draftRestored" class="draft-notice" role="status">
        <span>已恢復未完成的記帳內容</span>
        <button type="button" @click="clearDraft">清除草稿</button>
      </div>
      <div class="type-toggle-wrapper">
        <div class="type-toggle" role="group" aria-label="記帳類型">
          <div class="toggle-slider" :class="form.type"></div>
          <button
            type="button"
            :class="['btn-toggle', { active: form.type === 'expense' }]"
            :aria-pressed="form.type === 'expense'"
            @click="form.type = 'expense'"
          >
            支出
          </button>
          <button
            type="button"
            :class="['btn-toggle', { active: form.type === 'income' }]"
            :aria-pressed="form.type === 'income'"
            @click="form.type = 'income'"
          >
            收入
          </button>
          <button
            type="button"
            :class="['btn-toggle', { active: form.type === 'transfer' }]"
            :aria-pressed="form.type === 'transfer'"
            @click="form.type = 'transfer'"
          >
            轉帳
          </button>
        </div>
      </div>

      <div class="amount-section">
        <label for="entry-amount" class="entry-amount-label">{{ submitBtnText }}金額 <span>新臺幣</span></label>
        <div class="amount-wrapper">
          <span class="prefix">NT$</span>
          <input
            id="entry-amount"
            ref="amountInputRef"
            class="amount-input"
            type="number"
            v-model.number="form.amount"
            min="0"
            step="1"
            required
            placeholder="0"
            inputmode="numeric"
          >
        </div>
        <div class="quick-amounts">
          <button v-for="amt in quickAmounts" :key="amt" type="button" class="amt-chip" :aria-pressed="form.amount === amt" @click="setAmount(amt)">
            {{ amt }}
          </button>
        </div>
      </div>

      <div v-if="form.type === 'expense'" class="subtype-toggle-row">
        <button
          v-for="option in subTypeOptions"
          :key="option.value"
          type="button"
          class="subtype-pill"
          :class="{ active: form.sub_type === option.value }"
          @click="form.sub_type = option.value"
        >
          <span class="subtype-pill-indicator"></span>
          <span class="subtype-pill-label">{{ option.label }}</span>
          <small>{{ option.hint }}</small>
        </button>
      </div>

      <div class="date-row">
        <input aria-label="記帳日期" class="input date-input" type="date" v-model="form.date" required>
        <div class="quick-date">
          <button
            v-for="d in dateChips"
            :key="d.days"
            class="chip"
            :class="{ active: isDateActive(d.days) }"
            type="button"
            @click="setDaysAgo(d.days)"
          >
            {{ d.label }}
          </button>
        </div>
      </div>

      <div v-if="form.type !== 'transfer'" class="inline-selects">
        <label class="form-field">
          <span class="label-text">帳戶</span>
          <select class="input select" v-model="form.account_id">
            <option value="">未指定</option>
            <option v-for="account in accounts" :key="account.id" :value="account.id">
              {{ account.name }}
            </option>
          </select>
        </label>

        <label v-if="form.type === 'expense'" class="form-field">
          <span class="label-text">類別</span>
          <select class="input select" v-model="form.category">
            <option value="">未指定</option>
            <option v-for="cat in EXPENSE_CATEGORIES" :key="cat.value" :value="cat.value">
              {{ cat.label }}
            </option>
          </select>
        </label>
      </div>

      <template v-if="form.type === 'transfer'">
        <div v-if="accounts.length < 2" class="transfer-notice" role="status">
          <span>轉帳需要至少兩個帳戶。</span>
          <NuxtLink to="/total/add-account">新增帳戶</NuxtLink>
        </div>
        <div class="transfer-flow">
          <label class="form-field transfer-step">
            <span class="step-label">從哪個帳戶</span>
            <select class="input select" v-model="form.from_account_id" required>
              <option value="" disabled>請選擇</option>
              <option v-for="a in accounts" :key="a.id" :value="a.id">{{ a.name }}</option>
            </select>
          </label>
          <div class="transfer-arrow">
            <svg viewBox="0 0 24 24" width="24" height="24" fill="none" stroke="currentColor" stroke-width="2.5">
              <path d="M7 13l5 5 5-5M7 6l5 5 5-5"/>
            </svg>
          </div>
          <label class="form-field transfer-step">
            <span class="step-label">存入哪個帳戶</span>
            <select class="input select" v-model="form.to_account_id" required>
              <option value="" disabled>請選擇</option>
              <option v-for="a in accounts" :key="a.id" :value="a.id">{{ a.name }}</option>
            </select>
          </label>
        </div>
      </template>

      <div class="note-row">
        <input aria-label="記帳備註" class="input note-input" type="text" v-model="form.note" :placeholder="notePlaceholder">
      </div>

      <div class="form-actions">
        <button
          :class="['btn-submit', submitBtnClass]"
          type="submit"
          :disabled="submitting || transferUnavailable"
          @click="submitIntent = 'return'"
        >
          {{ submitting ? '儲存中...' : `儲存${submitBtnText}` }}
        </button>
        <button
          class="btn-submit secondary"
          type="submit"
          :disabled="submitting || transferUnavailable"
          @click="submitIntent = 'continue'"
        >
          儲存後再記一筆
        </button>
      </div>
    </form>

    <AppSuccessAnimation
      ref="successAnimRef"
      :amount="successAmount"
      :label="successLabel"
      :duration="400"
      @complete="onSuccessComplete"
    />
  </section>
</template>

<script setup lang="ts">
import { storeToRefs } from 'pinia'
import { EXPENSE_CATEGORIES, type ExpenseSubType } from '~/stores/expenses'
import { toISODate, vibrate } from '~/utils'
import { useToast } from '~/composables/useToast'
import AppSuccessAnimation from '~/components/AppSuccessAnimation.vue'

const props = withDefaults(defineProps<{
  defaultRedirect?: string
  signInRedirectTo?: string
  compact?: boolean
}>(), {
  defaultRedirect: '/total',
  signInRedirectTo: '/total/entry',
  compact: false,
})

const route = useRoute()
const router = useRouter()

const authStore = useAuthStore()
const { user } = storeToRefs(authStore)
const { signInWithGoogle } = authStore

const accountsStore = useAccountsStore()
const { accounts } = storeToRefs(accountsStore)

const expensesStore = useExpensesStore()
const { summaries, entries } = storeToRefs(expensesStore)
const { addEntries } = expensesStore

const { success, danger, info } = useToast()

const successAnimRef = ref<InstanceType<typeof AppSuccessAnimation> | null>(null)
const amountInputRef = ref<HTMLInputElement | null>(null)
const successAmount = ref(0)
const successLabel = ref('')
const submitIntent = ref<'return' | 'continue'>('return')
const draftRestored = ref(false)
const repeatAppliedId = ref('')

const onSuccessComplete = () => {
  success(successLabel.value)
  if (submitIntent.value === 'return' && redirectPath.value) {
    router.push(redirectPath.value)
  } else {
    nextTick(() => amountInputRef.value?.focus())
  }
}

const submitting = ref(false)
const signInRedirect = computed(() => props.signInRedirectTo)
const redirectPath = computed(() => {
  const from = typeof route.query.from === 'string' ? route.query.from : ''
  return from?.startsWith('/') ? from : props.defaultRedirect
})
const notePlaceholder = computed(() => form.type === 'transfer' ? '轉帳備註...' : '午餐、晚餐、交通...')
const todayExpense = computed(() => summaries.value.todayExpense)

const quickAmounts = [50, 100, 150, 200, 300, 500]
const dateChips = [
  { days: 0, label: '今天' },
  { days: 1, label: '昨天' },
  { days: 2, label: '前天' },
]
const subTypeOptions: { value: Exclude<ExpenseSubType, 'transfer'>, label: string, hint: string }[] = [
  { value: 'general', label: '一般', hint: '自己負擔' },
  { value: 'zibao', label: '孜保平分', hint: '兩人各半' },
  { value: 'zi', label: '保代墊', hint: '全額應收' },
]

const form = reactive({
  date: toISODate(new Date()),
  amount: undefined as number | undefined,
  note: '',
  account_id: '',
  from_account_id: '',
  to_account_id: '',
  type: 'expense' as 'expense' | 'income' | 'transfer',
  sub_type: 'general' as Exclude<ExpenseSubType, 'transfer'>,
  category: '',
})

const draftKey = computed(() => user.value ? `dinnerPicker.expenseDraft.${user.value.id}` : '')
const accountPreferenceKey = computed(() => user.value ? `dinnerPicker.lastAccount.${user.value.id}` : '')
const transferUnavailable = computed(() => form.type === 'transfer' && accounts.value.length < 2)

const typeConfig = {
  expense: { text: '支出', class: 'danger' },
  income: { text: '收入', class: 'success' },
  transfer: { text: '轉帳', class: 'primary' },
}

const submitBtnText = computed(() => typeConfig[form.type].text)
const submitBtnClass = computed(() => typeConfig[form.type].class)

watch(accounts, (list) => {
  if (!list.length) return
  const preferredAccount = import.meta.client && accountPreferenceKey.value
    ? localStorage.getItem(accountPreferenceKey.value)
    : ''
  if (!form.account_id) form.account_id = list.find(account => account.id === preferredAccount)?.id ?? list[0]?.id ?? ''
  if (!form.from_account_id) form.from_account_id = list[0]?.id ?? ''
  if (!form.to_account_id && list.length > 1) form.to_account_id = list[1]?.id ?? ''
}, { immediate: true })

watch(() => form.account_id, (accountId) => {
  if (!import.meta.client || !accountPreferenceKey.value || !accountId) return
  localStorage.setItem(accountPreferenceKey.value, accountId)
})

watch(form, (value) => {
  if (!import.meta.client || !draftKey.value) return
  localStorage.setItem(draftKey.value, JSON.stringify(value))
}, { deep: true })

watch(user, () => {
  if (!import.meta.client || !draftKey.value) return
  try {
    const saved = JSON.parse(localStorage.getItem(draftKey.value) || 'null')
    if (!saved || typeof saved !== 'object') return
    if (saved.type === 'expense' || saved.type === 'income' || saved.type === 'transfer') form.type = saved.type
    if (typeof saved.amount === 'number' && saved.amount > 0) form.amount = saved.amount
    if (typeof saved.note === 'string') form.note = saved.note
    if (typeof saved.date === 'string') form.date = saved.date
    if (typeof saved.account_id === 'string') form.account_id = saved.account_id
    if (typeof saved.from_account_id === 'string') form.from_account_id = saved.from_account_id
    if (typeof saved.to_account_id === 'string') form.to_account_id = saved.to_account_id
    if (saved.sub_type === 'general' || saved.sub_type === 'zibao' || saved.sub_type === 'zi') form.sub_type = saved.sub_type
    if (typeof saved.category === 'string') form.category = saved.category
    draftRestored.value = true
  } catch {
    localStorage.removeItem(draftKey.value)
  }
}, { immediate: true })

watch([entries, user], ([currentEntries, currentUser]) => {
  const repeatId = typeof route.query.repeat === 'string' ? route.query.repeat : ''
  if (!currentUser || !repeatId || repeatAppliedId.value === repeatId) return
  const source = currentEntries.find(entry => entry.id === repeatId)
  if (!source || source.sub_type === 'transfer' || source.note.includes('[轉帳]')) return
  repeatAppliedId.value = repeatId
  form.date = toISODate(new Date())
  form.amount = Math.abs(source.amount)
  form.note = source.note ?? ''
  form.account_id = source.account_id ?? ''
  form.type = source.amount < 0 ? 'income' : 'expense'
  form.sub_type = source.amount < 0 ? 'general' : (source.sub_type === 'zibao' || source.sub_type === 'zi' ? source.sub_type : 'general')
  form.category = source.amount < 0 ? '' : (source.category ?? '')
  draftRestored.value = false
  info('已帶入上一筆內容，日期已改為今天')
  const nextQuery = { ...route.query }
  delete nextQuery.repeat
  router.replace({ query: nextQuery })
}, { immediate: true })

watch(user, async (currentUser) => {
  if (!currentUser || !import.meta.client || !window.matchMedia('(min-width: 721px)').matches) return
  await nextTick()
  amountInputRef.value?.focus()
}, { immediate: true })

const clearDraft = () => {
  if (import.meta.client && draftKey.value) localStorage.removeItem(draftKey.value)
  draftRestored.value = false
  resetForm()
}

const setDaysAgo = (days: number) => {
  const target = new Date()
  target.setDate(target.getDate() - days)
  form.date = toISODate(target)
  vibrate(5)
}

const isDateActive = (days: number) => {
  const target = new Date()
  target.setDate(target.getDate() - days)
  return form.date === toISODate(target)
}

const setAmount = (amt: number) => {
  form.amount = amt
  vibrate(5)
}

const resetForm = () => {
  form.amount = undefined
  form.note = ''
  form.sub_type = 'general'
  form.type = 'expense'
  form.date = toISODate(new Date())
  form.category = ''
}

watch(() => form.type, () => {
  if (form.type !== 'expense') form.sub_type = 'general'
  vibrate(10)
})
watch(() => form.sub_type, () => vibrate(10))

const handleSubmit = async () => {
  if (!user.value || submitting.value) return

  if (!form.amount || form.amount <= 0) {
    danger('請輸入正確金額')
    return
  }

  submitting.value = true
  try {
    const timestamp = Date.now()
    const userId = user.value.id
    let result

    if (form.type === 'transfer') {
      if (!form.from_account_id || !form.to_account_id) {
        danger('請選擇轉出與轉入帳戶')
        return
      }
      if (form.from_account_id === form.to_account_id) {
        danger('轉出和轉入帳戶不能相同')
        return
      }

      const fromName = accounts.value.find(a => a.id === form.from_account_id)?.name || '未知帳戶'
      const toName = accounts.value.find(a => a.id === form.to_account_id)?.name || '未知帳戶'
      const amount = Math.round(Math.abs(form.amount))
      const transferGroupId = generateUUID()

      result = await addEntries([
        {
          id: generateUUID(),
          date: form.date,
          amount,
          note: `[轉帳] 轉至 ${toName}${form.note ? ` (${form.note})` : ''}`,
          createdAt: timestamp,
          user_id: userId,
          account_id: form.from_account_id,
          sub_type: 'transfer',
          transfer_group_id: transferGroupId,
        },
        {
          id: generateUUID(),
          date: form.date,
          amount: -amount,
          note: `[轉帳] 來自 ${fromName}${form.note ? ` (${form.note})` : ''}`,
          createdAt: timestamp + 1,
          user_id: userId,
          account_id: form.to_account_id,
          sub_type: 'transfer',
          transfer_group_id: transferGroupId,
        },
      ])
    } else {
      const isIncome = form.type === 'income'
      const finalAmount = isIncome ? -Math.abs(form.amount) : Math.abs(form.amount)
      result = await addEntries([{
        id: generateUUID(),
        date: form.date,
        amount: Math.round(finalAmount),
        note: form.note,
        createdAt: timestamp,
        user_id: userId,
        account_id: form.account_id || null,
        sub_type: form.sub_type,
        category: form.type === 'expense' ? (form.category || null) : null,
      }])
    }

    if (!result?.ok) {
      danger(`儲存失敗：${result?.error || '請稍後再試'}`)
      return
    }

    vibrate([10, 50, 20])
    const submittedLabel = result.syncStatus === 'pending'
      ? '已儲存在本機，等待同步'
      : `成功儲存${submitBtnText.value}`
    const submittedAmount = Math.round(Math.abs(form.amount || 0))
    if (import.meta.client && draftKey.value) localStorage.removeItem(draftKey.value)
    draftRestored.value = false
    resetForm()
    successAmount.value = submittedAmount
    successLabel.value = submittedLabel
    if (successAnimRef.value) {
      successAnimRef.value.show()
    } else {
      success(submittedLabel)
      if (submitIntent.value === 'return' && redirectPath.value) {
        router.push(redirectPath.value)
      } else {
        nextTick(() => amountInputRef.value?.focus())
      }
    }
  } catch (err) {
    danger(`儲存失敗：${(err as Error).message}`)
  } finally {
    submitting.value = false
  }
}

</script>

<style scoped>
.today-bar {
  display: flex;
  align-items: center;
  justify-content: space-between;
  padding: 10px 14px;
  background: linear-gradient(135deg, rgba(147, 51, 234, 0.1) 0%, rgba(147, 51, 234, 0.05) 100%);
  border: 1px solid var(--border);
  border-radius: 0;
  margin-bottom: 4px;
}

.today-label {
  font-size: 12px;
  color: var(--ink-light);
  font-family: var(--font-pixel);
  letter-spacing: 0.04em;
}

.today-amount {
  font-family: var(--font-pixel);
  font-size: 16px;
  font-weight: 700;
  color: var(--ink);
}

.entry-panel {
  position: relative;
  width: 100%;
  max-width: 720px;
  margin: 0 auto;
  padding: 16px 14px 14px;
  border: 1px solid var(--border);
  border-radius: var(--radius);
  background: var(--surface-strong);
  box-shadow: var(--shadow-md);
}

.entry-panel::before {
  content: '';
  position: absolute;
  top: -1px;
  left: -1px;
  right: -1px;
  height: 5px;
  border-radius: var(--radius) var(--radius) 0 0;
  background: var(--mappa-grad);
  opacity: 0.75;
}

.entry-panel--compact {
  max-width: 100%;
}

.expense-form {
  display: flex;
  flex-direction: column;
  gap: 12px;
}

.draft-notice,
.transfer-notice {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
  padding: 10px 12px;
  border: 1px solid rgba(34, 211, 238, 0.45);
  background: rgba(34, 211, 238, 0.08);
  color: var(--ink-light);
  font-size: 12px;
}

.draft-notice button,
.transfer-notice a {
  border: 0;
  background: transparent;
  color: var(--cursed-cyan);
  font: inherit;
  font-weight: 700;
  text-decoration: none;
  white-space: nowrap;
}

.subtype-toggle-row {
  display: grid;
  grid-template-columns: repeat(3, minmax(0, 1fr));
  gap: 8px;
}

.subtype-pill {
  display: inline-flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  gap: 3px;
  min-height: 40px;
  padding: 6px 10px;
  border: 1px solid var(--border);
  border-radius: var(--radius);
  background: rgba(255, 255, 255, 0.05);
  cursor: pointer;
  transition: all 0.25s cubic-bezier(0.34, 1.56, 0.64, 1);
  font-family: var(--font-pixel);
  font-size: 13px;
  font-weight: 600;
  color: var(--ink-light);
  letter-spacing: 0.04em;
}

.subtype-pill small {
  color: var(--ink-light);
  font-family: var(--font-sans);
  font-size: 10px;
  font-weight: 500;
  letter-spacing: 0;
}

.subtype-pill:hover {
  border-color: rgba(147, 51, 234, 0.3);
  background: rgba(255, 255, 255, 0.1);
}

.subtype-pill.active {
  border-color: var(--primary-light);
  background: rgba(88, 28, 135, 0.2);
  color: var(--primary-light);
  box-shadow: 0 2px 8px rgba(147, 51, 234, 0.25);
}

.subtype-pill-indicator {
  display: block;
  width: 18px;
  height: 18px;
  border-radius: var(--radius-sm);
  background: var(--border);
  transition: all 0.3s cubic-bezier(0.34, 1.56, 0.64, 1);
  flex-shrink: 0;
}

.subtype-pill.active .subtype-pill-indicator {
  background: var(--primary-light);
  box-shadow: 0 0 0 3px rgba(147, 51, 234, 0.2);
}

.type-toggle-wrapper {
  margin-bottom: 8px;
}

.type-toggle {
  position: relative;
  display: grid;
  grid-template-columns: repeat(3, 1fr);
  background: rgba(0, 0, 0, 0.4);
  padding: 4px;
  border-radius: var(--radius);
  gap: 4px;
  z-index: 1;
}

.toggle-slider {
  position: absolute;
  top: 4px;
  bottom: 4px;
  width: calc(33.333% - 5.33px);
  background: var(--bg-paper);
  border-radius: var(--radius-sm);
  box-shadow: 0 0 12px rgba(147, 51, 234, 0.3), 0 1px 2px rgba(0, 0, 0, 0.1);
  transition: transform 0.45s var(--ease-spring);
  z-index: -1;
}

.toggle-slider.expense { transform: translateX(0); }
.toggle-slider.income { transform: translateX(calc(100% + 4px)); }
.toggle-slider.transfer { transform: translateX(calc(200% + 8px)); }

.btn-toggle {
  border: none;
  background: transparent;
  border-radius: var(--radius-sm);
  font-size: 14px;
  font-weight: 600;
  font-family: var(--font-pixel);
  color: var(--ink-light);
  min-height: 42px;
  padding: 8px 6px;
  cursor: pointer;
  transition: color 0.3s;
  letter-spacing: 0.05em;
}

.btn-toggle.active {
  color: var(--ink);
}

.type-toggle:has(.toggle-slider.expense) .btn-toggle:nth-child(2).active { color: var(--danger); }
.type-toggle:has(.toggle-slider.income) .btn-toggle:nth-child(3).active { color: var(--success); }
.type-toggle:has(.toggle-slider.transfer) .btn-toggle:nth-child(4).active { color: var(--primary); }

.amount-section {
  display: flex;
  flex-direction: column;
  gap: 12px;
  margin-bottom: 8px;
}

.amount-wrapper {
  position: relative;
  background: rgba(0, 0, 0, 0.3);
  border-radius: var(--radius);
  border: 1px solid var(--border);
  box-shadow: inset 0 2px 5px rgba(0, 0, 0, 0.2);
  transition: all 0.25s cubic-bezier(0.34, 1.56, 0.64, 1);
  padding: 8px 16px;
}

.amount-wrapper:focus-within {
  background: var(--bg-paper);
  border-color: var(--border-focus);
  box-shadow: 0 0 20px rgba(147, 51, 234, 0.3), inset 0 1px 3px rgba(147, 51, 234, 0.1);
  transform: translateY(-2px);
}

.amount-wrapper:focus-within::after {
  content: '';
  position: absolute;
  inset: -1px;
  border-radius: inherit;
  padding: 1px;
  background: linear-gradient(90deg, transparent 0%, var(--primary-light) 50%, transparent 100%);
  background-size: 200% 100%;
  -webkit-mask: linear-gradient(#fff 0 0) content-box, linear-gradient(#fff 0 0);
  -webkit-mask-composite: xor;
  mask-composite: exclude;
  animation: none;
  pointer-events: none;
  z-index: 1;
}

.amount-input {
  width: 100%;
  border: none;
  background: transparent;
  font-size: 38px !important;
  height: 64px !important;
  font-weight: 800;
  color: var(--ink);
  text-align: right;
  padding: 0;
  font-family: var(--font-pixel);
  letter-spacing: 0.02em;
}

.amount-input:focus {
  outline: none;
}

.amount-input::placeholder {
  color: rgba(255,255,255,0.2);
}

.prefix {
  position: absolute;
  left: 20px;
  top: 50%;
  transform: translateY(-50%);
  font-size: 15px;
  font-weight: 400;
  color: var(--ink-light);
  font-family: var(--font-pixel);
  pointer-events: none;
  opacity: 0.45;
  transition: all 0.3s var(--ease-snappy);
}

.amount-wrapper:focus-within .prefix {
  opacity: 0.7;
  transform: translateY(-50%) translateX(-2px);
}

.quick-amounts {
  display: grid;
  grid-template-columns: repeat(6, 1fr);
  gap: 8px;
}

.amt-chip {
  border: 1px solid var(--border);
  background: var(--bg-paper);
  border-radius: var(--radius);
  min-height: 40px;
  display: flex;
  align-items: center;
  justify-content: center;
  font-family: var(--font-pixel);
  font-size: 13px;
  color: var(--ink);
  cursor: pointer;
  transition: all 0.2s var(--ease-snappy);
  box-shadow: 0 1px 2px rgba(0,0,0,0.02);
}

.amt-chip:hover {
  border-color: rgba(147, 51, 234, 0.3);
  color: var(--primary);
  transform: translateY(-1px);
  box-shadow: 0 4px 8px rgba(147, 51, 234, 0.08);
}

.amt-chip:active {
  transform: scale(0.92);
  background: var(--primary);
  color: #ffffff;
  border-color: var(--primary);
  box-shadow: none;
}

.date-row {
  display: flex;
  align-items: center;
  gap: 8px;
}

.date-input {
  width: auto;
  min-width: 0;
  flex: 1;
  height: 40px;
  font-size: 13px;
}

.quick-date {
  display: flex;
  gap: 4px;
  flex-shrink: 0;
}

.chip {
  border: 1px solid var(--border);
  background: var(--bg-paper);
  border-radius: 0;
  min-height: 40px;
  padding: 6px 10px;
  font-size: 11px;
  font-family: var(--font-pixel);
  color: var(--ink-light);
  cursor: pointer;
  transition: all 0.1s;
  white-space: nowrap;
}

.chip:hover, .chip.active {
  border-color: var(--primary);
  color: var(--primary-light);
  background: rgba(147, 51, 234, 0.15);
}

.inline-selects {
  display: flex;
  gap: 10px;
}

.inline-selects .form-field {
  flex: 1;
}

.form-field {
  display: flex;
  flex-direction: column;
  gap: 4px;
}

.label-text {
  font-size: 11px;
  font-weight: 600;
  color: var(--ink-light);
}

.input {
  height: 44px;
  border: 1px solid var(--border);
  border-radius: 0;
  padding: 0 12px;
  width: 100%;
  font-size: 14px;
  background: var(--bg-paper);
}

.input:focus {
  outline: none;
  border-color: var(--primary);
  box-shadow: 0 0 0 3px rgba(147, 51, 234, 0.2);
}

.note-row {
  display: flex;
}

.note-input {
  height: 44px;
  font-size: 14px;
}

.form-actions {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 8px;
}

.btn-submit {
  width: 100%;
  height: 50px;
  border: none;
  border-radius: 0;
  clip-path: polygon(0 0, 100% 0, 100% calc(100% - 8px), calc(100% - 8px) 100%, 0 100%);
  color: #fff;
  font-size: 16px;
  font-family: var(--font-pixel);
  letter-spacing: 0.05em;
  cursor: pointer;
  transition: all 0.1s var(--ease-snappy);
}

.btn-submit:active {
  transform: scale(0.98);
}

.btn-submit:disabled {
  opacity: 0.6;
  cursor: not-allowed;
}

.btn-submit.danger { background: var(--danger); }
.btn-submit.success { background: var(--success); }
.btn-submit.primary {
  background: var(--mappa-grad);
  box-shadow: var(--shadow-glow);
}

.btn-submit.secondary {
  border: 1px solid var(--border);
  background: var(--surface-strong);
  color: var(--ink);
  box-shadow: none;
}

.auth-gate {
  text-align: center;
  padding: 32px;
  border: 1px solid var(--border);
  border-radius: var(--radius);
  background: var(--surface-strong);
}

.btn-google {
  margin-top: 12px;
  display: inline-flex;
  align-items: center;
  gap: 8px;
}

.btn-google svg {
  width: 18px;
  height: 18px;
}

.transfer-flow {
  display: flex;
  flex-direction: column;
  gap: 8px;
  background: rgba(147, 51, 234, 0.03);
  padding: 12px;
  border-radius: 0;
  border: 1px dashed rgba(147, 51, 234, 0.2);
}

.transfer-step {
  flex: 1;
}

.step-label {
  font-size: 11px;
  font-weight: 700;
  color: var(--primary);
  margin-bottom: 4px;
  font-family: var(--font-pixel);
}

.transfer-arrow {
  display: flex;
  justify-content: center;
  align-items: center;
  color: var(--primary);
  opacity: 0.5;
  padding: 2px 0;
}

@media (max-width: 720px) {
  .entry-panel {
    border-radius: 0;
    padding: 16px 12px 20px;
    border: none;
    box-shadow: 0 4px 20px rgba(0,0,0,0.04);
  }

  .form-actions {
    position: sticky;
    bottom: calc(var(--mobile-nav-height) + 12px);
    margin: 16px -12px -20px;
    padding: 12px 12px;
    background: rgba(10, 10, 15, 0.85);
    backdrop-filter: blur(12px) saturate(180%);
    -webkit-backdrop-filter: blur(12px) saturate(180%);
    border-top: 1px solid var(--border);
    z-index: 10;
  }

  .btn-submit {
    box-shadow: var(--shadow-glow);
    transform: translateZ(0);
  }

  .quick-amounts {
    grid-template-columns: repeat(6, 1fr);
    gap: 6px;
  }

  .amt-chip {
    padding: 6px 0;
    font-size: 12px;
    min-height: 40px;
    border-radius: 0;
  }
}

@media (max-width: 360px) {
  .quick-amounts {
    grid-template-columns: repeat(3, 1fr);
  }

  .inline-selects {
    flex-direction: column;
  }

  .form-actions {
    grid-template-columns: 1fr;
  }
}

@media (min-width: 721px) {
  .entry-panel {
    max-width: 540px;
    margin: 0 auto;
    padding: 24px;
    box-shadow: var(--shadow-sm);
  }

  .date-row {
    gap: 12px;
  }

  .amount-input {
    font-size: 42px !important;
    height: 72px !important;
  }

  .form-actions {
    margin-top: 16px;
  }
}
.entry-amount-label { display: flex; align-items: center; justify-content: space-between; gap: 8px; font-size: 0.88rem; font-weight: 700; letter-spacing: .08em; color: var(--ink); margin: 0 0 8px; }
.entry-amount-label span { color: var(--ink-light); font-size: .72rem; font-weight: 500; }
.amt-chip[aria-pressed="true"] { outline: 1px solid var(--primary-light); color: var(--primary-light); background: rgba(147,51,234,.2); }
.amt-chip:focus-visible,.btn-toggle:focus-visible { outline: 2px solid var(--primary-light); outline-offset: 3px; }
@media (max-width: 360px) {
  .entry-panel,.expense-form,.amount-wrapper,.amount-input,.inline-selects,.date-input { min-width: 0; max-width: 100%; }
  .date-row { flex-direction: column; align-items: stretch; }
  .date-input,.quick-date { width: 100%; }
}
@media (prefers-reduced-motion: reduce) { .toggle-slider,.btn-toggle,.amt-chip,.amount-wrapper { transition: none !important; } .amount-wrapper:focus-within::after { animation: none; } }
</style>
