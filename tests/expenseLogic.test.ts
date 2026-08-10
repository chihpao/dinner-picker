import { describe, expect, it } from 'vitest'
import {
  applySettlementUndo,
  allocateHalfShares,
  calculateElapsedAverage,
  calculateCategoryPersonalSpend,
  calculatePersonalSpend,
  calculatePersonalSpendInRange,
  calculateZibaoSettlementStatus,
  visibleSelectionIds,
} from '../utils/expenseLogic'

const entry = (id: string, amount: number, subType = 'general') => ({
  id,
  date: '2026-08-03',
  amount,
  createdAt: Number(id.replace(/\D/g, '')) || 0,
  sub_type: subType,
  note: '',
})

describe('allocateHalfShares', () => {
  it('rounds the total once for odd entries', () => {
    const shares = allocateHalfShares([entry('1', 1, 'zibao'), entry('2', 1, 'zibao')])
    expect([...shares.values()].reduce((sum, value) => sum + value, 0)).toBe(1)
  })

  it('allocates a deterministic remainder', () => {
    const shares = allocateHalfShares([entry('2', 5, 'zibao'), entry('1', 5, 'zibao')])
    expect(shares.get('1')).toBe(3)
    expect(shares.get('2')).toBe(2)
  })
})

describe('calculatePersonalSpend', () => {
  it('counts general expenses, half of zibao, and excludes zi and transfers', () => {
    const total = calculatePersonalSpend([
      entry('1', 100),
      entry('2', 101, 'zibao'),
      entry('3', 80, 'zi'),
      { ...entry('4', 500, 'transfer'), note: '[轉帳] 轉至現金' },
      entry('5', -20),
    ])
    expect(total).toBe(151)
  })
})

describe('period spending insights', () => {
  it('calculates personal spend within the requested date range', () => {
    const values = [
      { ...entry('1', 100), date: '2026-08-01' },
      { ...entry('2', 101, 'zibao'), date: '2026-08-02' },
      { ...entry('3', 999), date: '2026-07-31' },
    ]
    expect(calculatePersonalSpendInRange(values, '2026-08-01', '2026-08-31')).toBe(151)
  })

  it('ranks categories by personal spend', () => {
    const values = [
      { ...entry('1', 100), category: 'food' },
      { ...entry('2', 300), category: 'misc' },
      { ...entry('3', 101, 'zibao'), category: 'food' },
    ]
    const result = calculateCategoryPersonalSpend(values, '2026-08-01', '2026-08-31')
    expect(result[0]).toEqual({ category: 'misc', amount: 300 })
    expect(result[1]).toEqual({ category: 'food', amount: 151 })
  })
})

describe('visibleSelectionIds', () => {
  it('contains only currently visible rows', () => {
    expect([...visibleSelectionIds([{ id: 'shown' }])]).toEqual(['shown'])
  })
})

describe('calculateElapsedAverage', () => {
  it('uses elapsed days for the current week and month', () => {
    const monday = new Date(2026, 7, 3)
    expect(calculateElapsedAverage(300, 'week', monday)).toBe(300)
    expect(calculateElapsedAverage(300, 'month', monday)).toBe(100)
  })

  it('uses elapsed months for yearly monthly average', () => {
    expect(calculateElapsedAverage(800, 'year', new Date(2026, 7, 3))).toBe(100)
  })
})

describe('calculateZibaoSettlementStatus', () => {
  it('combines half of unsettled zibao and all unsettled advances', () => {
    const status = calculateZibaoSettlementStatus([
      entry('1', 101, 'zibao'),
      entry('2', 80, 'zi'),
      { ...entry('3', 50, 'zibao'), settled_at: '2026-08-03T12:00:00Z', settled_amount: 25 },
    ])
    expect(status.unsettledReceivable).toBe(131)
    expect(status.settledAmount).toBe(25)
  })

  it('excludes transfer-like records', () => {
    const status = calculateZibaoSettlementStatus([
      { ...entry('1', 100, 'zibao'), note: '[轉帳] 舊紀錄' },
    ])
    expect(status.unsettledReceivable).toBe(0)
  })
})

describe('applySettlementUndo', () => {
  it('restores originals and removes reimbursement entries in one group', () => {
    const values = [
      { ...entry('1', 101, 'zibao'), settlement_group_id: 'group-1', settled_at: '2026-08-10T10:00:00Z', settled_amount: 51 },
      { ...entry('2', -51), settlement_group_id: 'group-1', settled_at: '2026-08-10T10:00:00Z', settled_amount: 51 },
      { ...entry('3', 80, 'zi'), settlement_group_id: 'group-2', settled_at: '2026-08-10T10:00:00Z', settled_amount: 80 },
    ]
    const restored = applySettlementUndo(values, 'group-1')
    expect(restored).toHaveLength(2)
    expect(restored.find(item => item.id === '1')).toMatchObject({ settlement_group_id: null, settled_at: null, settled_amount: null })
    expect(restored.find(item => item.id === '3')?.settlement_group_id).toBe('group-2')
  })
})
