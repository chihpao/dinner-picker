import { describe, expect, it } from 'vitest'
import {
  compareCashflow, signedDeltaWidth, applySettlementUndo,
  allocateHalfShares,
  calculateElapsedAverage,
  calculateCategoryPersonalSpend,
  calculatePersonalSpend,
  calculateVisibleCashflow, getCashflowNet,
  calculateSelectedCashflow,
  matchesAccountFilter,
  parseAmountRange,
  matchesAmountRange,
  matchesTransactionSearch, dateRangeIsValid, shiftDateRange,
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


describe('visible cash flow', () => {
  it('totals actual expense and income separately, excluding both transfer representations', () => {
    expect(calculateVisibleCashflow([
      entry('1', 120), entry('2', -70), entry('3', 50, 'zibao'),
      entry('4', 300, 'transfer'), entry('5', -300, 'transfer'),
      { ...entry('6', 999), note: '[轉帳] old' }
    ])).toEqual({ expense: 170, income: 70 })
  })
  it('returns zero amounts for an empty filtered list', () => {
    expect(calculateVisibleCashflow([])).toEqual({ expense: 0, income: 0 })
  })
})

describe('account filter', () => {
  it('selects exactly one account even when names overlap', () => {
    expect(matchesAccountFilter('a','id:a',['a','a-copy'])).toBe(true)
    expect(matchesAccountFilter('a-copy','id:a',['a','a-copy'])).toBe(false)
  })
  it('includes missing or removed accounts only under unassigned or all', () => {
    expect(matchesAccountFilter(null,'unassigned',['a'])).toBe(true)
    expect(matchesAccountFilter('removed','unassigned',['a'])).toBe(true)
    expect(matchesAccountFilter('a','unassigned',['a'])).toBe(false)
    expect(matchesAccountFilter('removed','id:removed',['a'])).toBe(false)
    expect(matchesAccountFilter(null,'all',[])).toBe(true)
  })
})


describe('selected visible cashflow', () => {
  it('intersects selection with visible results and excludes transfers', () => {
    expect(calculateSelectedCashflow([
      entry('expense', 120), entry('income', -70), entry('not-selected', 999),
      entry('transfer', 1000, 'transfer'),
    ], new Set(['expense', 'income', 'transfer', 'hidden']))).toEqual({ expense: 120, income: 70 })
  })
  it('returns zero for a cleared selection', () => {
    expect(calculateSelectedCashflow([entry('1', 120)], new Set())).toEqual({ expense: 0, income: 0 })
  })
})

describe('absolute transaction amount range', () => {
  it('includes both boundaries including income', () => {
    const range = parseAmountRange('100', '500')
    expect([99,100,500,501,-500].filter(amount => matchesAmountRange(amount,range))).toEqual([100,500,-500])
  })
  it('accepts zero and open endpoints', () => {
    expect(matchesAmountRange(0,parseAmountRange('','0'))).toBe(true)
    expect(matchesAmountRange(-100,parseAmountRange('100',''))).toBe(true)
    expect(matchesAmountRange(50,parseAmountRange('100',''))).toBe(false)
  })
  it('invalid syntax or reversed bounds never broadens results', () => {
    for (const bounds of [['500','100'],['-5',''],['1e3',''],['1.999',''],['abc',''],['999999999999999999','']]) {
      const range = parseAmountRange(bounds[0]!,bounds[1]!)
      expect(range.valid).toBe(false)
      expect(matchesAmountRange(100,range)).toBe(false)
    }
  })
})


describe('net cash flow', () => {
  it('uses income less expense and preserves negative values', () => {
    expect(getCashflowNet({ expense: 820, income: 1000 })).toBe(180)
    expect(getCashflowNet({ expense: 700, income: 0 })).toBe(-700)
    expect(getCashflowNet({ expense: 0, income: 0 })).toBe(0)
  })
})

describe('compound transaction search', () => {
  const fields = ['午餐', '現金', '2026-12-27', '260', '支出']
  it('matches terms across separate fields and normalized full-width digits', () => {
    expect(matchesTransactionSearch('午餐 ２６０', fields)).toBe(true)
    expect(matchesTransactionSearch('260 現金', fields)).toBe(true)
  })
  it('requires every term and accepts an ISO date', () => {
    expect(matchesTransactionSearch('午餐 收入', fields)).toBe(false)
    expect(matchesTransactionSearch('2026-12-27 午餐', fields)).toBe(true)
  })
  it('handles whitespace and case consistently', () => {
    expect(matchesTransactionSearch('  ', fields)).toBe(true)
    expect(matchesTransactionSearch('ＣＡＦＥ   260', ['Cafe', '260'])).toBe(true)
  })
})

describe('calendar interval navigation', () => {
  it('shifts inclusive ranges without dropping or overlapping days', () => {
    expect(shiftDateRange('2026-12-23','2026-12-25',1)).toEqual({start:'2026-12-26',end:'2026-12-28'})
    expect(shiftDateRange('2026-12-23','2026-12-25',-1)).toEqual({start:'2026-12-20',end:'2026-12-22'})
  })
  it('handles year boundaries and leap dates', () => {
    expect(shiftDateRange('2026-12-31','2026-12-31',1)).toEqual({start:'2027-01-01',end:'2027-01-01'})
    expect(shiftDateRange('2028-02-28','2028-02-28',1)).toEqual({start:'2028-02-29',end:'2028-02-29'})
  })
  it('rejects reversed and impossible dates; permits open-ended filters but not shifts', () => {
    expect(dateRangeIsValid('2026-12-25','2026-12-23')).toBe(false)
    expect(dateRangeIsValid('2026-02-30','')).toBe(false)
    expect(dateRangeIsValid('2026-12-25','')).toBe(true)
    expect(shiftDateRange('2026-12-25','',1)).toBeNull()
  })
})

describe('compareCashflow', () => {
  it('calculates current less prior per metric and preserves sign of net flow', () => {
    expect(compareCashflow({expense:700,income:0},{expense:0,income:1000}).map(x=>x.delta)).toEqual([700,-1000,-1700])
  })
  it('handles empty prior and transfers without dividing by zero', () => {
    const current = calculateVisibleCashflow([entry('1',500,'transfer'), entry('2',110)])
    expect(compareCashflow(current,{expense:0,income:0}).map(x=>x.delta)).toEqual([110,0,-110])
  })
})

describe('signedDeltaWidth', () => {
  it('uses equal scale for positive and negative differences', () => {
    expect(signedDeltaWidth(-1700,[700,-1000,-1700])).toBe(50)
    expect(signedDeltaWidth(700,[700,-1000,-1700])).toBeCloseTo(20.588,2)
    expect(signedDeltaWidth(0,[0,0])).toBe(0)
    expect(signedDeltaWidth(NaN,[10])).toBe(0)
  })
})
