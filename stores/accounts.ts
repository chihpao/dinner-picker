import { defineStore } from 'pinia'
import type { OperationResult } from '~/stores/expenses'

export interface AccountEntry {
  id: string
  name: string
  kind: 'bank' | 'cash' | 'card'
  balance: number
  createdAt: number
  user_id: string
}

interface PendingAccountOperation {
  id: string
  user_id: string
  type: 'upsert' | 'delete'
  account?: AccountEntry
  account_id?: string
  createdAt: number
}

export const useAccountsStore = defineStore('accounts', () => {
  const supa = useSupabase()
  const auth = useAuthStore()
  const accounts = ref<AccountEntry[]>([])
  const loading = ref(false)
  const syncing = ref(false)
  const pendingVersion = ref(0)
  const lastSyncError = ref('')
  const STORAGE_KEY = 'dinnerPicker.accounts.v1'
  const PENDING_KEY = 'dinnerPicker.accounts.pending'
  const TABLE = 'accounts'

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

  const loadLocalAccounts = () => readArray(STORAGE_KEY).filter((entry: AccountEntry) => entry.user_id === auth.user?.id) as AccountEntry[]
  const saveLocalAccounts = (values: AccountEntry[]) => writeScoped(STORAGE_KEY, values)

  const loadPending = (): PendingAccountOperation[] => {
    if (!auth.user) return []
    const raw = readArray(PENDING_KEY)
    const operations = raw.filter((item): item is PendingAccountOperation => {
      return Boolean(item && typeof item === 'object' && 'type' in item && 'user_id' in item)
    }).filter(item => item.user_id === auth.user?.id)
    const legacy = raw.filter((item): item is AccountEntry => {
      return Boolean(item && typeof item === 'object' && !('type' in item) && 'id' in item && 'user_id' in item)
    }).filter(item => item.user_id === auth.user?.id)
    legacy.forEach(account => operations.unshift({
      id: generateUUID(),
      user_id: auth.user!.id,
      type: 'upsert',
      account,
      createdAt: Date.now(),
    }))
    return operations
  }

  const savePending = (values: PendingAccountOperation[]) => {
    writeScoped(PENDING_KEY, values)
    pendingVersion.value += 1
  }

  const pendingCount = computed(() => {
    pendingVersion.value
    return loadPending().length
  })

  const applyOperation = (base: AccountEntry[], operation: PendingAccountOperation) => {
    if (operation.type === 'delete') return base.filter(account => account.id !== operation.account_id)
    if (!operation.account) return base
    return [operation.account, ...base.filter(account => account.id !== operation.account?.id)]
  }

  const applyPending = (base: AccountEntry[]) => loadPending().reduce((result, operation) => applyOperation(result, operation), base)

  const executeRemote = async (operation: PendingAccountOperation) => {
    if (!auth.user) throw new Error('請先登入')
    if (operation.type === 'delete') {
      const { error } = await supa.from(TABLE).delete().eq('id', operation.account_id).eq('user_id', auth.user.id)
      if (error) throw error
      return
    }
    if (!operation.account) return
    const account = operation.account
    const { error } = await supa.from(TABLE).upsert({
      id: account.id,
      name: account.name,
      kind: account.kind,
      balance: account.balance,
      created_at: new Date(account.createdAt).toISOString(),
      user_id: auth.user.id,
    }, { onConflict: 'id' })
    if (error) throw error
  }

  const isRetryable = (error: unknown) => {
    if (import.meta.client && navigator.onLine === false) return true
    if (error instanceof TypeError) return true
    const message = error instanceof Error ? error.message : String(error)
    return /fetch|network|offline|connection/i.test(message)
  }

  const commit = async (operation: PendingAccountOperation): Promise<OperationResult> => {
    if (!auth.user) return { ok: false, error: '請先登入' }
    const previous = [...accounts.value]
    accounts.value = applyOperation(accounts.value, operation)
    saveLocalAccounts(accounts.value)
    savePending([...loadPending(), operation])
    try {
      await executeRemote(operation)
      savePending(loadPending().filter(item => item.id !== operation.id))
      lastSyncError.value = ''
      return { ok: true, syncStatus: 'synced', affectedIds: [operation.account_id ?? operation.account!.id] }
    } catch (error) {
      if (isRetryable(error)) {
        lastSyncError.value = '帳戶變更等待同步'
        return { ok: true, syncStatus: 'pending', affectedIds: [operation.account_id ?? operation.account!.id] }
      }
      accounts.value = previous
      saveLocalAccounts(previous)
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
          lastSyncError.value = isRetryable(error) ? '帳戶變更等待同步' : error instanceof Error ? error.message : String(error)
          break
        }
      }
    } finally {
      syncing.value = false
    }
  }

  const fetchRemote = async () => {
    if (!auth.user) return []
    const { data, error } = await supa.from(TABLE).select('*').eq('user_id', auth.user.id).order('created_at', { ascending: false })
    if (error) throw error
    return (data ?? []).map(account => ({
      id: account.id,
      name: account.name,
      kind: account.kind ?? 'bank',
      balance: account.balance ?? 0,
      createdAt: account.created_at ? new Date(account.created_at).getTime() : Date.now(),
      user_id: account.user_id,
    })) as AccountEntry[]
  }

  const loadAccounts = async () => {
    if (!auth.user) {
      accounts.value = []
      return
    }
    loading.value = true
    try {
      await syncPending()
      accounts.value = applyPending(await fetchRemote())
      saveLocalAccounts(accounts.value)
    } catch (error) {
      accounts.value = applyPending(loadLocalAccounts())
      lastSyncError.value = isRetryable(error) ? '目前離線，顯示裝置內的帳戶' : error instanceof Error ? error.message : String(error)
    } finally {
      loading.value = false
    }
  }

  const operation = (type: PendingAccountOperation['type'], value: { account?: AccountEntry, account_id?: string }): PendingAccountOperation => ({
    id: generateUUID(),
    user_id: auth.user!.id,
    type,
    account: value.account,
    account_id: value.account_id,
    createdAt: Date.now(),
  })

  const addAccount = async (account: AccountEntry) => {
    if (!auth.user) return { ok: false, error: '請先登入' } as OperationResult
    return commit(operation('upsert', { account: { ...account, user_id: auth.user.id } }))
  }

  const updateAccount = async (updated: AccountEntry) => {
    if (!auth.user) return { ok: false, error: '請先登入' } as OperationResult
    const original = accounts.value.find(account => account.id === updated.id)
    if (!original) return { ok: false, error: '找不到這個帳戶' }
    return commit(operation('upsert', { account: { ...original, ...updated, user_id: auth.user.id } }))
  }

  const deleteAccount = async (id: string) => {
    if (!auth.user) return { ok: false, error: '請先登入' } as OperationResult
    if (!accounts.value.some(account => account.id === id)) return { ok: false, error: '找不到這個帳戶' }
    return commit(operation('delete', { account_id: id }))
  }

  return {
    accounts,
    loading,
    syncing,
    pendingCount,
    lastSyncError,
    loadAccounts,
    syncPending,
    addAccount,
    updateAccount,
    deleteAccount,
  }
})
