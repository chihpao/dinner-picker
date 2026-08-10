import { describe, expect, it } from 'vitest'
import { buildExpenseCsv } from '../utils/dataExport'

describe('buildExpenseCsv', () => {
  it('exports account names and safely quotes notes', () => {
    const csv = buildExpenseCsv([{
      id: 'expense-1',
      date: '2026-08-10',
      amount: 120,
      note: '晚餐, "加飯"',
      createdAt: Date.UTC(2026, 7, 10),
      user_id: 'user-1',
      account_id: 'account-1',
      sub_type: 'general',
      category: 'food',
    }], [{
      id: 'account-1',
      name: '現金',
      kind: 'cash',
      balance: 500,
      createdAt: 1,
      user_id: 'user-1',
    }])
    expect(csv).toContain('現金')
    expect(csv).toContain('"晚餐, ""加飯"""')
  })
})
