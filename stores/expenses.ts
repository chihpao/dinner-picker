import { defineStore } from 'pinia'
import { allocateHalfShares, applySettlementUndo } from '~/utils/expenseLogic'
import { isTransferEntry } from '~/utils'

export const EXPENSE_CATEGORIES = [
  { value: 'food', label: '飲食' },
  { value: 'misc', label: '雜費' },
  { value: 'entertainment', label: '娛樂' },
  { value: 'tobacco', label: '菸' },
  { value: 'saving', label: '存款' },
] as const

export type ExpenseCategory = typeof EXPENSE_CATEGORIES[number]['value']
export type ExpenseSubType = 'general' | 'zibao' | 'zi' | 'transfer'
export type SyncStatus = 'synced' | 'pending'

export interface OperationResult {
  ok: boolean
  syncStatus?: SyncStatus
  error?: string
  affectedIds?: string[]
}

export interface ExpenseEntry {
  id: string
  date: string
  amount: number
  note: string
  createdAt: number
  user_id: string
  account_id?: string | null
  sub_type?: ExpenseSubType
  category?: string | null
  transfer_group_id?: string | null
  settlement_group_id?: string | null
  settled_at?: string | null
  settled_amount?: number | null
}

interface PendingExpenseOperation {
  id: string
  user_id: string
  type: 'upsert' | 'delete' | 'undo-settlement'
  entries?: ExpenseEntry[]
  ids?: string[]
  settlement_group_id?: string
  createdAt: number
}

export const useExpensesStore = defineStore('expenses', () => {
  const supa = useSupabase()
  const auth = useAuthStore()
  const entries = ref<ExpenseEntry[]>([])
  const loading = ref(false)
  const syncing = ref(false)
  const lastSyncError = ref('')
  const pendingVersion = ref(0)
  const STORAGE_KEY = 'dinnerPicker.total.expenses.v1'
  const PENDING_KEY = 'dinnerPicker.total.expenses.pending'
  const TABLE = 'total_expenses'

  const readArray = (key: string) => {
    if (!import.meta.client) return []
    try {
      const parsed = JSON.parse(localStorage.getItem(key) || '[]')
      return Array.isArray(parsed) ? parsed : []
    } catch {
      return []
    }
  }

  const writeUserScoped = <T extends { user_id: string }>(key: string, values: T[]) => {
    if (!import.meta.client || !auth.user) return
    const others = readArray(key).filter((item: T) => item.user_id !== auth.user?.id)
    localStorage.setItem(key, JSON.stringify([...others, ...values]))
  }

  const loadLocalEntries = () => {
    return readArray(STORAGE_KEY).filter((entry: ExpenseEntry) => entry.user_id === auth.user?.id) as ExpenseEntry[]
  }

  const saveLocalEntries = (values: ExpenseEntry[]) => writeUserScoped(STORAGE_KEY, values)

  const normalizePending = (raw: unknown[]): PendingExpenseOperation[] => {
    if (!auth.user) return []
    const operations = raw.filter((item): item is PendingExpenseOperation => {
      return Boolean(item && typeof item === 'object' && 'type' in item && 'user_id' in item)
    }).filter(item => item.user_id === auth.user?.id)
    const legacyEntries = raw.filter((item): item is ExpenseEntry => {
      return Boolean(item && typeof item === 'object' && !('type' in item) && 'id' in item && 'user_id' in item)
    }).filter(item => item.user_id === auth.user?.id)
    if (legacyEntries.length) {
      operations.unshift({
        id: generateUUID(),
        user_id: auth.user.id,
        type: 'upsert',
        entries: legacyEntries,
        createdAt: Date.now(),
      })
    }
    return operations
  }

  const loadPendingOperations = () => normalizePending(readArray(PENDING_KEY))
  const savePendingOperations = (values: PendingExpenseOperation[]) => {
    writeUserScoped(PENDING_KEY, values)
    pendingVersion.value += 1
  }
  const pendingCount = computed(() => {
    pendingVersion.value
    return loadPendingOperations().length
  })

  const sortEntries = (values: ExpenseEntry[]) => values.sort((a, b) => {
    const dateOrder = b.date.localeCompare(a.date)
    return dateOrder || b.createdAt - a.createdAt
  })

  const applyOperation = (base: ExpenseEntry[], operation: PendingExpenseOperation) => {
    if (operation.type === 'undo-settlement') {
      return sortEntries(applySettlementUndo(base, operation.settlement_group_id ?? ''))
    }
    if (operation.type === 'delete') {
      const deleted = new Set(operation.ids ?? [])
      return base.filter(entry => !deleted.has(entry.id))
    }
    const incoming = operation.entries ?? []
    const incomingIds = new Set(incoming.map(entry => entry.id))
    return sortEntries([...incoming, ...base.filter(entry => !incomingIds.has(entry.id))])
  }

  const applyPending = (base: ExpenseEntry[]) => {
    return loadPendingOperations().reduce((result, operation) => applyOperation(result, operation), base)
  }

  const toPayload = (entry: ExpenseEntry) => ({
    id: entry.id,
    date: entry.date,
    amount: entry.amount,
    note: entry.note ?? '',
    created_at: new Date(entry.createdAt).toISOString(),
    user_id: auth.user!.id,
    account_id: entry.account_id ?? null,
    sub_type: entry.sub_type ?? 'general',
    category: entry.category ?? null,
    transfer_group_id: entry.transfer_group_id ?? null,
    settlement_group_id: entry.settlement_group_id ?? null,
    settled_at: entry.settled_at ?? null,
    settled_amount: entry.settled_amount ?? null,
  })

  const executeRemote = async (operation: PendingExpenseOperation) => {
    if (!auth.user) throw new Error('請先登入')
    if (operation.type === 'undo-settlement') {
      const { error } = await supa.rpc('undo_expense_settlement', {
        p_group_id: operation.settlement_group_id,
      })
      if (error) throw error
      return
    }
    if (operation.type === 'delete') {
      const ids = operation.ids ?? []
      if (!ids.length) return
      const { error } = await supa.from(TABLE).delete().in('id', ids).eq('user_id', auth.user.id)
      if (error) throw error
      return
    }
    const payloads = (operation.entries ?? []).map(toPayload)
    if (!payloads.length) return
    const { error } = await supa.from(TABLE).upsert(payloads, { onConflict: 'id' })
    if (error) throw error
  }

  const isRetryable = (error: unknown) => {
    if (import.meta.client && navigator.onLine === false) return true
    if (error instanceof TypeError) return true
    const message = error instanceof Error ? error.message : String(error)
    return /fetch|network|offline|connection/i.test(message)
  }

  const commitOperation = async (operation: PendingExpenseOperation): Promise<OperationResult> => {
    if (!auth.user) return { ok: false, error: '請先登入' }
    const previous = [...entries.value]
    entries.value = applyOperation(entries.value, operation)
    saveLocalEntries(entries.value)
    savePendingOperations([...loadPendingOperations(), operation])
    try {
      await executeRemote(operation)
      savePendingOperations(loadPendingOperations().filter(item => item.id !== operation.id))
      lastSyncError.value = ''
      return { ok: true, syncStatus: 'synced', affectedIds: operation.ids ?? operation.entries?.map(entry => entry.id) }
    } catch (error) {
      if (isRetryable(error)) {
        lastSyncError.value = '目前離線，資料將在連線後同步'
        return { ok: true, syncStatus: 'pending', affectedIds: operation.ids ?? operation.entries?.map(entry => entry.id) }
      }
      entries.value = previous
      saveLocalEntries(previous)
      savePendingOperations(loadPendingOperations().filter(item => item.id !== operation.id))
      const message = error instanceof Error ? error.message : String(error)
      lastSyncError.value = message
      return { ok: false, error: message }
    }
  }

  const syncPending = async () => {
    if (!auth.user || syncing.value) return
    syncing.value = true
    try {
      for (const operation of loadPendingOperations()) {
        try {
          await executeRemote(operation)
          savePendingOperations(loadPendingOperations().filter(item => item.id !== operation.id))
          lastSyncError.value = ''
        } catch (error) {
          lastSyncError.value = isRetryable(error)
            ? '目前離線，資料將在連線後同步'
            : error instanceof Error ? error.message : String(error)
          break
        }
      }
    } finally {
      syncing.value = false
    }
  }

  const fetchEntriesFromSupabase = async () => {
    if (!auth.user) return []
    const { data, error } = await supa
      .from(TABLE)
      .select('*')
      .eq('user_id', auth.user.id)
      .order('date', { ascending: false })
      .order('created_at', { ascending: false })
    if (error) throw error
    return (data ?? []).map(entry => ({
      id: entry.id,
      date: entry.date,
      amount: entry.amount,
      note: entry.note ?? '',
      createdAt: entry.created_at ? new Date(entry.created_at).getTime() : Date.now(),
      user_id: entry.user_id,
      account_id: entry.account_id ?? null,
      sub_type: entry.sub_type ?? 'general',
      category: entry.category ?? null,
      transfer_group_id: entry.transfer_group_id ?? null,
      settlement_group_id: entry.settlement_group_id ?? null,
      settled_at: entry.settled_at ?? null,
      settled_amount: entry.settled_amount ?? null,
    })) as ExpenseEntry[]
  }

  const loadEntries = async () => {
    if (!auth.user) {
      entries.value = []
      return
    }
    loading.value = true
    try {
      await syncPending()
      const remote = await fetchEntriesFromSupabase()
      entries.value = applyPending(remote)
      saveLocalEntries(entries.value)
    } catch (error) {
      entries.value = applyPending(loadLocalEntries())
      lastSyncError.value = isRetryable(error)
        ? '目前離線，顯示裝置內的資料'
        : error instanceof Error ? error.message : String(error)
    } finally {
      loading.value = false
    }
  }

  const createOperation = (
    type: PendingExpenseOperation['type'],
    values: { entries?: ExpenseEntry[], ids?: string[], settlement_group_id?: string }
  ): PendingExpenseOperation => ({
    id: generateUUID(),
    user_id: auth.user!.id,
    type,
    entries: values.entries,
    ids: values.ids,
    settlement_group_id: values.settlement_group_id,
    createdAt: Date.now(),
  })

  const addEntries = async (newEntries: ExpenseEntry[]) => {
    if (!auth.user) return { ok: false, error: '請先登入' } as OperationResult
    const normalized = newEntries.map(entry => ({ ...entry, user_id: auth.user!.id }))
    return commitOperation(createOperation('upsert', { entries: normalized }))
  }

  const addEntry = async (entry: ExpenseEntry) => addEntries([entry])

  const updateEntries = async (updates: ExpenseEntry[]) => {
    if (!auth.user) return { ok: false, error: '請先登入' } as OperationResult
    const normalized = updates.flatMap((update) => {
      const original = entries.value.find(entry => entry.id === update.id)
      if (!original || isTransferEntry(original)) return []
      return [{ ...original, ...update, user_id: auth.user!.id }]
    })
    if (!normalized.length) return { ok: false, error: '沒有可更新的紀錄' }
    return commitOperation(createOperation('upsert', { entries: normalized }))
  }

  const transferGroupEntries = (entry: ExpenseEntry) => {
    if (entry.transfer_group_id) {
      return entries.value.filter(candidate => candidate.transfer_group_id === entry.transfer_group_id)
    }
    const candidates = entries.value.filter(candidate => {
      return candidate.id !== entry.id &&
        isTransferEntry(candidate) &&
        candidate.date === entry.date &&
        Math.abs(candidate.amount) === Math.abs(entry.amount) &&
        Math.sign(candidate.amount) !== Math.sign(entry.amount) &&
        Math.abs(candidate.createdAt - entry.createdAt) <= 5000
    })
    return candidates.length ? [entry, candidates[0]!] : [entry]
  }

  const deleteEntry = async (id: string) => {
    if (!auth.user) return { ok: false, error: '請先登入' } as OperationResult
    const target = entries.value.find(entry => entry.id === id)
    if (!target) return { ok: false, error: '找不到這筆紀錄' }
    const targets = isTransferEntry(target) ? transferGroupEntries(target) : [target]
    return commitOperation(createOperation('delete', { ids: targets.map(entry => entry.id) }))
  }

  const deleteEntries = async (ids: string[]) => {
    if (!auth.user) return { ok: false, error: '請先登入' } as OperationResult
    const targetIds = new Set<string>()
    ids.forEach((id) => {
      const target = entries.value.find(entry => entry.id === id)
      if (!target) return
      const targets = isTransferEntry(target) ? transferGroupEntries(target) : [target]
      targets.forEach(entry => targetIds.add(entry.id))
    })
    if (!targetIds.size) return { ok: false, error: '找不到要刪除的紀錄' }
    return commitOperation(createOperation('delete', { ids: [...targetIds] }))
  }

  const updateEntry = async (updated: ExpenseEntry) => {
    if (!auth.user) return { ok: false, error: '請先登入' } as OperationResult
    const original = entries.value.find(entry => entry.id === updated.id)
    if (!original) return { ok: false, error: '找不到這筆紀錄' }
    if (isTransferEntry(original)) {
      const groupId = original.transfer_group_id ?? generateUUID()
      const paired = transferGroupEntries(original).map(entry => ({
        ...entry,
        date: updated.date,
        amount: entry.amount < 0 ? -Math.abs(updated.amount) : Math.abs(updated.amount),
        transfer_group_id: groupId,
        sub_type: 'transfer' as const,
        user_id: auth.user!.id,
      }))
      return commitOperation(createOperation('upsert', { entries: paired }))
    }
    const merged = { ...original, ...updated, user_id: auth.user.id }
    return commitOperation(createOperation('upsert', { entries: [merged] }))
  }

  const settleEntries = async (targets: ExpenseEntry[], settlementDate: string): Promise<OperationResult> => {
    if (!auth.user) return { ok: false, error: '請先登入' }
    const eligible = targets.filter(entry => !entry.settled_at && entry.amount > 0 && (entry.sub_type === 'zibao' || entry.sub_type === 'zi'))
    if (!eligible.length) return { ok: false, error: '沒有需要結算的紀錄' }
    const groupId = generateUUID()
    const settledAt = new Date().toISOString()
    const shares = allocateHalfShares(eligible.filter(entry => entry.sub_type === 'zibao'))
    const baseTime = Date.now()
    const originals = eligible.map(entry => ({
      ...entry,
      settlement_group_id: groupId,
      settled_at: settledAt,
      settled_amount: entry.sub_type === 'zi' ? entry.amount : shares.get(entry.id) ?? 0,
      user_id: auth.user!.id,
    }))
    const reimbursements = originals
      .filter(entry => (entry.settled_amount ?? 0) > 0)
      .map((entry, index): ExpenseEntry => ({
        id: generateUUID(),
        date: settlementDate,
        amount: -(entry.settled_amount ?? 0),
        note: `孜保結算收款｜原紀錄 ${entry.date}${entry.note ? `｜${entry.note}` : ''}`,
        createdAt: baseTime + index,
        user_id: auth.user!.id,
        account_id: entry.account_id ?? null,
        sub_type: 'general',
        category: null,
        settlement_group_id: groupId,
        settled_at: settledAt,
        settled_amount: entry.settled_amount ?? 0,
      }))
    return commitOperation(createOperation('upsert', { entries: [...originals, ...reimbursements] }))
  }

  const undoSettlement = async (groupId: string): Promise<OperationResult> => {
    if (!auth.user) return { ok: false, error: '請先登入' }
    const originals = entries.value.filter(entry => entry.settlement_group_id === groupId && entry.amount > 0 && (entry.sub_type === 'zibao' || entry.sub_type === 'zi'))
    if (!originals.length) return { ok: false, error: '找不到這批結算紀錄' }
    return commitOperation(createOperation('undo-settlement', { settlement_group_id: groupId }))
  }

  const clearAll = async () => {
    if (!auth.user) return { ok: false, error: '請先登入' } as OperationResult
    return commitOperation(createOperation('delete', { ids: entries.value.map(entry => entry.id) }))
  }

  const calculateSummaries = (filterFn?: (entry: ExpenseEntry) => boolean) => {
    const today = new Date()
    const weekStart = startOfWeek(today)
    const weekEnd = new Date(weekStart)
    weekEnd.setDate(weekEnd.getDate() + 7)
    const monthStart = new Date(today.getFullYear(), today.getMonth(), 1)
    const monthEnd = new Date(today.getFullYear(), today.getMonth() + 1, 1)
    const yearStart = new Date(today.getFullYear(), 0, 1)
    const yearEnd = new Date(today.getFullYear() + 1, 0, 1)
    const initial = {
      today: 0, todayExpense: 0, todayIncome: 0,
      week: 0, weekExpense: 0, weekIncome: 0,
      month: 0, monthExpense: 0, monthIncome: 0,
      year: 0, yearExpense: 0, yearIncome: 0,
    }
    return entries.value.reduce((acc, entry) => {
      if (isTransferEntry(entry) || (filterFn && !filterFn(entry))) return acc
      const entryDate = parseISODate(entry.date)
      const isIncome = entry.amount < 0
      const absoluteAmount = Math.abs(entry.amount)
      const updatePeriod = (period: 'today' | 'week' | 'month' | 'year') => {
        acc[period] += entry.amount
        if (isIncome) acc[`${period}Income`] += absoluteAmount
        else acc[`${period}Expense`] += absoluteAmount
      }
      if (isSameDay(entryDate, today)) updatePeriod('today')
      if (entryDate >= weekStart && entryDate < weekEnd) updatePeriod('week')
      if (entryDate >= monthStart && entryDate < monthEnd) updatePeriod('month')
      if (entryDate >= yearStart && entryDate < yearEnd) updatePeriod('year')
      return acc
    }, initial)
  }

  const summaries = computed(() => calculateSummaries())
  const zibaoSummaries = computed(() => calculateSummaries(entry => entry.sub_type === 'zibao'))

  return {
    entries,
    loading,
    syncing,
    pendingCount,
    lastSyncError,
    summaries,
    zibaoSummaries,
    loadEntries,
    syncPending,
    addEntry,
    addEntries,
    updateEntries,
    deleteEntry,
    deleteEntries,
    updateEntry,
    settleEntries,
    undoSettlement,
    clearAll,
  }
})
