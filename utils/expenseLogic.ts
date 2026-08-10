export interface ExpenseLogicEntry {
  id: string
  date: string
  amount: number
  createdAt?: number
  sub_type?: string | null
  note?: string | null
  category?: string | null
  settled_at?: string | null
  settled_amount?: number | null
  settlement_group_id?: string | null
}

export const isTransferLike = (entry: Pick<ExpenseLogicEntry, 'sub_type' | 'note'>) => {
  if (entry.sub_type === 'transfer') return true
  return Boolean(entry.note?.includes('[轉帳]'))
}

export const allocateHalfShares = <T extends ExpenseLogicEntry>(entries: T[]) => {
  const eligible = entries
    .filter(entry => entry.amount > 0)
    .sort((a, b) => {
      const dateOrder = a.date.localeCompare(b.date)
      if (dateOrder !== 0) return dateOrder
      const createdOrder = (a.createdAt ?? 0) - (b.createdAt ?? 0)
      if (createdOrder !== 0) return createdOrder
      return a.id.localeCompare(b.id)
    })

  const target = Math.round(eligible.reduce((sum, entry) => sum + entry.amount, 0) / 2)
  const shares = new Map<string, number>()
  let allocated = 0

  eligible.forEach((entry) => {
    const share = Math.floor(entry.amount / 2)
    shares.set(entry.id, share)
    allocated += share
  })

  let remainder = target - allocated
  for (const entry of eligible) {
    if (remainder <= 0) break
    shares.set(entry.id, (shares.get(entry.id) ?? 0) + 1)
    remainder -= 1
  }

  return shares
}

export const calculatePersonalSpend = <T extends ExpenseLogicEntry>(entries: T[]) => {
  const expenses = entries.filter(entry => entry.amount > 0 && !isTransferLike(entry))
  const zibaoEntries = expenses.filter(entry => entry.sub_type === 'zibao')
  const zibaoShares = allocateHalfShares(zibaoEntries)

  return expenses.reduce((sum, entry) => {
    if (entry.sub_type === 'zi') return sum
    if (entry.sub_type === 'zibao') return sum + (zibaoShares.get(entry.id) ?? 0)
    return sum + entry.amount
  }, 0)
}

export const calculatePersonalSpendInRange = <T extends ExpenseLogicEntry>(entries: T[], startDate: string, endDate: string) => {
  return calculatePersonalSpend(entries.filter(entry => entry.date >= startDate && entry.date <= endDate))
}

export const calculateCategoryPersonalSpend = <T extends ExpenseLogicEntry>(entries: T[], startDate: string, endDate: string) => {
  const inRange = entries.filter(entry => entry.date >= startDate && entry.date <= endDate)
  const categories = new Set(inRange.map(entry => entry.category ?? 'uncategorized'))
  return [...categories].map(category => ({
    category,
    amount: calculatePersonalSpend(inRange.filter(entry => (entry.category ?? 'uncategorized') === category)),
  })).filter(item => item.amount > 0).sort((a, b) => b.amount - a.amount)
}

export const visibleSelectionIds = <T extends { id: string }>(visibleEntries: T[]) => {
  return new Set(visibleEntries.map(entry => entry.id))
}

const dateAtStartOfDay = (date: Date) => new Date(date.getFullYear(), date.getMonth(), date.getDate())

const mondayStart = (date: Date) => {
  const result = dateAtStartOfDay(date)
  result.setDate(result.getDate() - ((result.getDay() + 6) % 7))
  return result
}

export const calculateElapsedAverage = (
  amount: number,
  mode: 'week' | 'month' | 'year',
  today = new Date()
) => {
  const current = dateAtStartOfDay(today)
  if (mode === 'week') {
    const elapsedDays = Math.min(7, Math.floor((current.getTime() - mondayStart(current).getTime()) / 86400000) + 1)
    return Math.round(amount / Math.max(1, elapsedDays))
  }
  if (mode === 'month') {
    return Math.round(amount / Math.max(1, current.getDate()))
  }
  return Math.round(amount / Math.max(1, current.getMonth() + 1))
}

export const calculateZibaoSettlementStatus = (entries: ExpenseLogicEntry[]) => {
  const unsettledZibao = entries.filter(entry => entry.sub_type === 'zibao' && !entry.settled_at && !isTransferLike(entry) && entry.amount > 0)
  const unsettledZi = entries.filter(entry => entry.sub_type === 'zi' && !entry.settled_at && !isTransferLike(entry) && entry.amount > 0)
  const zibaoReceivable = [...allocateHalfShares(unsettledZibao).values()].reduce((sum, amount) => sum + amount, 0)
  const ziReceivable = unsettledZi.reduce((sum, entry) => sum + entry.amount, 0)
  const settledAmount = entries
    .filter(entry => (entry.sub_type === 'zibao' || entry.sub_type === 'zi') && Boolean(entry.settled_at) && !isTransferLike(entry))
    .reduce((sum, entry) => sum + (entry.settled_amount ?? 0), 0)

  return {
    unsettledReceivable: zibaoReceivable + ziReceivable,
    settledAmount,
  }
}

export const applySettlementUndo = <T extends ExpenseLogicEntry>(entries: T[], groupId: string) => {
  return entries.reduce<T[]>((result, entry) => {
    if (entry.settlement_group_id !== groupId) {
      result.push(entry)
      return result
    }
    if (entry.amount < 0 && entry.sub_type === 'general') return result
    if (entry.amount > 0 && (entry.sub_type === 'zibao' || entry.sub_type === 'zi')) {
      result.push({
        ...entry,
        settlement_group_id: null,
        settled_at: null,
        settled_amount: null,
      })
      return result
    }
    result.push(entry)
    return result
  }, [])
}
