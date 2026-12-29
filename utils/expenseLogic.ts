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

/** Cash-flow totals for visible transactions, not personal share or account balance. */
export const calculateVisibleCashflow = <T extends ExpenseLogicEntry>(entries: T[]) =>
  entries.reduce((totals, entry) => {
    if (isTransferLike(entry)) return totals
    if (entry.amount > 0) totals.expense += entry.amount
    if (entry.amount < 0) totals.income += Math.abs(entry.amount)
    return totals
  }, { expense: 0, income: 0 })

export const getCashflowNet = (totals: {expense: number; income: number}) => totals.income - totals.expense

/** Actual cash flow from selected visible transactions only. */
export const calculateSelectedCashflow = <T extends ExpenseLogicEntry>(visible: T[], selected: ReadonlySet<string>) =>
  calculateVisibleCashflow(visible.filter(entry => selected.has(entry.id)))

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

/** Filter by exact account identity, including records whose account is missing. */
export const matchesAccountFilter = (accountId: string | null | undefined, filter: string, knownIds: readonly string[]) =>
  filter === 'all' || (filter === 'unassigned' ? !accountId || !knownIds.includes(accountId) : filter === 'id:' + accountId && knownIds.includes(accountId || ''))

/** Inclusive absolute amount bounds, with blank endpoints open; invalid input never broadens results. */
export const parseAmountRange = (minimum: string, maximum: string) => {
  const parse = (value: string) => value.trim() === '' ? null : /^\d+(?:\.\d{1,2})?$/.test(value.trim()) && Number.isFinite(Number(value)) && Number(value) <= Number.MAX_SAFE_INTEGER ? Number(value) : NaN
  const min = parse(minimum)
  const max = parse(maximum)
  const valid = !Number.isNaN(min) && !Number.isNaN(max) && (min === null || max === null || min <= max)
  return { min, max, valid }
}
export const matchesAmountRange = (amount: number, range: ReturnType<typeof parseAmountRange>) =>
  range.valid && Number.isFinite(amount) && (range.min === null || Math.abs(amount) >= range.min) && (range.max === null || Math.abs(amount) <= range.max)

/** Each space-separated term must occur in at least one visible transaction field. */
export const matchesTransactionSearch = (query: string, fields: readonly string[]) => {
  const normalize = (value: string) => value.normalize('NFKC').toLocaleLowerCase()
  const terms = normalize(query).trim().split(/\s+/u).filter(Boolean)
  const searchable = fields.map(normalize)
  return terms.every(term => searchable.some(field => field.includes(term)))
}

/** Shift an inclusive calendar-date interval without daylight-saving or timezone drift. */
export const dateRangeIsValid = (start: string, end: string) => {
  const validDate = (value: string) => !value || (/^\d{4}-\d{2}-\d{2}$/.test(value) && Number.isFinite(Date.parse(value)) && new Date(value).toISOString().slice(0, 10) === value)
  return validDate(start) && validDate(end) && (!start || !end || start <= end)
}
export const shiftDateRange = (start: string, end: string, direction: -1 | 1) => {
  if (!start || !end || !dateRangeIsValid(start,end)) return null
  const day = 86400000
  const offset = (Date.parse(end) - Date.parse(start) + day) * direction
  const shifted = [start,end].map(value => new Date(Date.parse(value) + offset).toISOString().slice(0,10))
  if (!dateRangeIsValid(shifted[0]!, shifted[1]!)) return null
  return { start: shifted[0]!, end: shifted[1]! }
}

/** Difference is current minus previous, without claiming a change percentage when prior is zero. */
export const compareCashflow = (current: { expense: number; income: number }, prior: { expense: number; income: number }) =>
  ([{ key:'expense', label:'支出', current:current.expense, prior:prior.expense },
    { key:'income', label:'收入', current:current.income, prior:prior.income },
    { key:'net', label:'淨流量', current:getCashflowNet(current), prior:getCashflowNet(prior) }])
    .map(row => ({...row, delta:row.current-row.prior}))

/** Common signed difference scale; no divide-by-zero or misleading per-row scaling. */
export const signedDeltaWidth = (delta: number, deltas: readonly number[]) => {
  const max = Math.max(0, ...deltas.map(value => Math.abs(value)))
  return max > 0 && Number.isFinite(max) && Number.isFinite(delta)
    ? Math.min(50, Math.abs(delta) / max * 50) : 0
}
