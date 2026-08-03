import { defineStore } from 'pinia'
import type { OperationResult } from '~/stores/expenses'
import { calculatePersonalSpend } from '~/utils/expenseLogic'

export interface BudgetRule {
  id: string
  user_id: string
  category: string
  amount: number
  start_date: string
  end_date: string
  created_at: number
}

interface PendingBudgetOperation {
  id: string
  user_id: string
  type: 'upsert' | 'delete'
  rule?: BudgetRule
  rule_id?: string
  createdAt: number
}

export const useBudgetStore = defineStore('budget', () => {
  const supa = useSupabase()
  const auth = useAuthStore()
  const expenses = useExpensesStore()
  const TABLE = 'budget_rules'
  const STORAGE_KEY = 'dinnerPicker.budgetRules.v1'
  const PENDING_KEY = 'dinnerPicker.budgetRules.pending'
  const budgetRules = ref<BudgetRule[]>([])
  const loading = ref(false)
  const syncing = ref(false)
  const pendingVersion = ref(0)
  const lastSyncError = ref('')

  const readArray = (key: string) => {
    if (!import.meta.client) return []
    try {
      const parsed = JSON.parse(localStorage.getItem(key) || '[]')
      return Array.isArray(parsed) ? parsed : []
    } catch {
      return []
    }
  }

  const writeScoped = <T extends { user_id: string }>(key: string, values: T[]) => {
    if (!import.meta.client || !auth.user) return
    const others = readArray(key).filter((item: T) => item.user_id !== auth.user?.id)
    localStorage.setItem(key, JSON.stringify([...others, ...values]))
  }

  const loadLocal = () => readArray(STORAGE_KEY).filter((rule: BudgetRule) => rule.user_id === auth.user?.id) as BudgetRule[]
  const saveLocal = (values: BudgetRule[]) => writeScoped(STORAGE_KEY, values)
  const loadPending = () => readArray(PENDING_KEY).filter((item: PendingBudgetOperation) => item.user_id === auth.user?.id) as PendingBudgetOperation[]
  const savePending = (values: PendingBudgetOperation[]) => {
    writeScoped(PENDING_KEY, values)
    pendingVersion.value += 1
  }
  const pendingCount = computed(() => {
    pendingVersion.value
    return loadPending().length
  })

  const applyOperation = (base: BudgetRule[], operation: PendingBudgetOperation) => {
    if (operation.type === 'delete') return base.filter(rule => rule.id !== operation.rule_id)
    if (!operation.rule) return base
    return [operation.rule, ...base.filter(rule => rule.id !== operation.rule?.id)]
  }
  const applyPending = (base: BudgetRule[]) => loadPending().reduce((result, operation) => applyOperation(result, operation), base)

  const executeRemote = async (operation: PendingBudgetOperation) => {
    if (!auth.user) throw new Error('請先登入')
    if (operation.type === 'delete') {
      const { error } = await supa.from(TABLE).delete().eq('id', operation.rule_id).eq('user_id', auth.user.id)
      if (error) throw error
      return
    }
    if (!operation.rule) return
    const rule = operation.rule
    const { error } = await supa.from(TABLE).upsert({
      id: rule.id,
      user_id: auth.user.id,
      category: rule.category,
      amount: rule.amount,
      start_date: rule.start_date,
      end_date: rule.end_date,
      created_at: new Date(rule.created_at).toISOString(),
    }, { onConflict: 'id' })
    if (error) throw error
  }

  const isRetryable = (error: unknown) => {
    if (import.meta.client && navigator.onLine === false) return true
    if (error instanceof TypeError) return true
    const message = error instanceof Error ? error.message : String(error)
    return /fetch|network|offline|connection/i.test(message)
  }

  const commit = async (operation: PendingBudgetOperation): Promise<OperationResult> => {
    if (!auth.user) return { ok: false, error: '請先登入' }
    const previous = [...budgetRules.value]
    budgetRules.value = applyOperation(budgetRules.value, operation)
    saveLocal(budgetRules.value)
    savePending([...loadPending(), operation])
    try {
      await executeRemote(operation)
      savePending(loadPending().filter(item => item.id !== operation.id))
      lastSyncError.value = ''
      return { ok: true, syncStatus: 'synced', affectedIds: [operation.rule_id ?? operation.rule!.id] }
    } catch (error) {
      if (isRetryable(error)) {
        lastSyncError.value = '預算變更等待同步'
        return { ok: true, syncStatus: 'pending', affectedIds: [operation.rule_id ?? operation.rule!.id] }
      }
      budgetRules.value = previous
      saveLocal(previous)
      savePending(loadPending().filter(item => item.id !== operation.id))
      const message = error instanceof Error ? error.message : String(error)
      lastSyncError.value = message
      return { ok: false, error: message }
    }
  }

  const syncPending = async () => {
    if (!auth.user || syncing.value) return
    syncing.value = true
    try {
      for (const operation of loadPending()) {
        try {
          await executeRemote(operation)
          savePending(loadPending().filter(item => item.id !== operation.id))
          lastSyncError.value = ''
        } catch (error) {
          lastSyncError.value = isRetryable(error) ? '預算變更等待同步' : error instanceof Error ? error.message : String(error)
          break
        }
      }
    } finally {
      syncing.value = false
    }
  }

  const fetchRemote = async () => {
    if (!auth.user) return []
    const { data, error } = await supa.from(TABLE).select('*').eq('user_id', auth.user.id).order('start_date', { ascending: false })
    if (error) throw error
    return (data ?? []).map(rule => ({
      id: rule.id,
      user_id: rule.user_id,
      category: rule.category,
      amount: rule.amount,
      start_date: rule.start_date,
      end_date: rule.end_date,
      created_at: rule.created_at ? new Date(rule.created_at).getTime() : Date.now(),
    })) as BudgetRule[]
  }

  const loadBudgetRules = async () => {
    if (!auth.user) {
      budgetRules.value = []
      return
    }
    loading.value = true
    try {
      await syncPending()
      budgetRules.value = applyPending(await fetchRemote())
      saveLocal(budgetRules.value)
    } catch (error) {
      budgetRules.value = applyPending(loadLocal())
      lastSyncError.value = isRetryable(error) ? '目前離線，顯示裝置內的預算' : error instanceof Error ? error.message : String(error)
    } finally {
      loading.value = false
    }
  }

  const operation = (type: PendingBudgetOperation['type'], values: { rule?: BudgetRule, rule_id?: string }): PendingBudgetOperation => ({
    id: generateUUID(),
    user_id: auth.user!.id,
    type,
    rule: values.rule,
    rule_id: values.rule_id,
    createdAt: Date.now(),
  })

  const addBudgetRule = async (rule: Omit<BudgetRule, 'id' | 'user_id' | 'created_at'>) => {
    if (!auth.user) return { ok: false, error: '請先登入' } as OperationResult
    const next: BudgetRule = { ...rule, id: generateUUID(), user_id: auth.user.id, created_at: Date.now() }
    return commit(operation('upsert', { rule: next }))
  }

  const updateBudgetRule = async (id: string, updates: Partial<Pick<BudgetRule, 'category' | 'amount' | 'start_date' | 'end_date'>>) => {
    if (!auth.user) return { ok: false, error: '請先登入' } as OperationResult
    const original = budgetRules.value.find(rule => rule.id === id)
    if (!original) return { ok: false, error: '找不到這筆預算' }
    return commit(operation('upsert', { rule: { ...original, ...updates, user_id: auth.user.id } }))
  }

  const deleteBudgetRule = async (id: string) => {
    if (!auth.user) return { ok: false, error: '請先登入' } as OperationResult
    return commit(operation('delete', { rule_id: id }))
  }

  const activeBudgets = computed(() => {
    const today = toISODate(new Date())
    return budgetRules.value.filter(rule => rule.start_date <= today && rule.end_date >= today)
  })

  const getCategorySpent = (category: string, startDate: string, endDate: string) => {
    const relevant = expenses.entries.filter(entry => {
      if (entry.date < startDate || entry.date > endDate) return false
      return category === 'all' || (entry.category ?? null) === category
    })
    return calculatePersonalSpend(relevant)
  }

  const getRuleProgress = (rule: BudgetRule) => {
    const spent = getCategorySpent(rule.category, rule.start_date, rule.end_date)
    const remaining = rule.amount - spent
    const rawPercent = rule.amount > 0 ? Math.round((spent / rule.amount) * 100) : 0
    const percent = Math.min(100, rawPercent)
    const today = new Date()
    const endDate = parseISODate(rule.end_date)
    const diffMs = endDate.getTime() - today.getTime()
    const daysLeft = Math.max(1, Math.ceil(diffMs / 86400000) + 1)
    const dailyPace = remaining > 0 ? Math.round(remaining / daysLeft) : 0
    const status = rawPercent >= 100 ? 'danger' : rawPercent >= 75 ? 'warning' : 'safe'
    return { spent, remaining, percent, rawPercent, status, dailyPace, daysLeft }
  }

  const hasBudget = computed(() => budgetRules.value.length > 0)

  return {
    budgetRules,
    loading,
    syncing,
    pendingCount,
    lastSyncError,
    activeBudgets,
    hasBudget,
    loadBudgetRules,
    syncPending,
    addBudgetRule,
    updateBudgetRule,
    deleteBudgetRule,
    getCategorySpent,
    getRuleProgress,
  }
})
