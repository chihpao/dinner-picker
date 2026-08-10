import type { ExpenseEntry } from '~/stores/expenses'
import type { AccountEntry } from '~/stores/accounts'

const csvCell = (value: unknown) => {
  const text = value === null || value === undefined ? '' : String(value)
  return /[",\n\r]/.test(text) ? `"${text.replace(/"/g, '""')}"` : text
}

export const buildExpenseCsv = (entries: ExpenseEntry[], accounts: AccountEntry[]) => {
  const accountNames = new Map(accounts.map(account => [account.id, account.name]))
  const headers = [
    'id', 'date', 'direction', 'amount', 'sub_type', 'category', 'account', 'note',
    'settled_at', 'settled_amount', 'transfer_group_id', 'settlement_group_id', 'created_at'
  ]
  const rows = entries.map(entry => [
    entry.id,
    entry.date,
    entry.amount < 0 ? 'income' : 'expense',
    Math.abs(entry.amount),
    entry.sub_type ?? 'general',
    entry.category ?? '',
    entry.account_id ? accountNames.get(entry.account_id) ?? '未指定' : '未指定',
    entry.note ?? '',
    entry.settled_at ?? '',
    entry.settled_amount ?? '',
    entry.transfer_group_id ?? '',
    entry.settlement_group_id ?? '',
    new Date(entry.createdAt).toISOString(),
  ])
  return [headers, ...rows].map(row => row.map(csvCell).join(',')).join('\r\n')
}
