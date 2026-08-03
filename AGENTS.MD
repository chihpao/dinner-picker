# AGENTS.MD - Project Context & Working Rules

> For AI agents: read this file first. Prioritize UI quality and do not break data flow.

## 1. Project Snapshot
- Name: 孜保吃晚餐 (Dinner Picker + Expense Ledger)
- Stack: Nuxt 4 (SPA `ssr: false`), Vue 3 Composition API, TailwindCSS, Supabase, `@vite-pwa/nuxt`, Pinia
- Dev server: `http://localhost:4211`
- Deployment shape: GitHub Pages base path `/dinner-picker/`
- Default rule: UI/UX tasks must not change business logic unless explicitly requested

## 2. Real Project Structure
- `pages/`
  - `index.vue` - 餐廳卡片首頁
  - `total/index.vue` - 全消費總覽（列表 + 統計 toggle）
  - `total/entry.vue` - 記帳頁（`ExpenseForm`）
  - `total/accounts.vue` - 帳戶管理（`AccountPanel`）
  - `total/add-account.vue` - 新增帳戶
- `components/`
  - Layout/Nav: `AppHeader.vue`, `AppSidebar.vue`, `MobileNav.vue`, `PwaInstallPrompt.vue`
  - Expense domain: `ExpenseForm.vue`, `ExpenseList.vue`, `ExpenseSummary.vue`, `AccountPanel.vue`
  - Restaurant domain: `RestaurantCard.vue`
  - Budget: `BudgetPanel.vue`
  - Icons: `components/icons/*.vue`
- `stores/`
  - `auth.ts` - Google OAuth + session state (useAuthStore)
  - `expenses.ts` - 核心記帳資料流 (useExpensesStore)
  - `accounts.ts` - 帳戶 CRUD + pending sync (useAccountsStore)
  - `budget.ts` - 預算設定與進度追蹤 (useBudgetStore)
  - `restaurants.ts` - 餐廳與隨機推薦 (useRestaurantsStore)
- `composables/`
  - `useSupabase.ts` - Supabase client
  - `useSwipeNavigation.ts` - 手勢切頁
  - `usePwaInstall.ts`, `usePwaMode.ts` - PWA 安裝與模式
  - `useToast.ts` - 吐司訊息
  - `useExpenseFilters.ts` - 記帳篩選邏輯
- `assets/css/main.css` - design tokens source of truth
- `plugins/pwa-init.client.ts` - 啟動 PWA install listener

## 3. Routes & Navigation
- `/` 首頁
- `/total/entry` 記帳
- `/total` 全消費總覽
- `/total/accounts` 帳戶管理
- `/total/add-account` 新增帳戶

Mobile bottom nav is fixed 4 items in this order:
`首頁 -> 記帳 -> 總覽 -> 帳戶`

## 4. Data & Logic Boundaries
- Do not move business rules into components.
- Use Pinia stores for all shared data operations.
- Expense/account sync uses:
  - local storage cache
  - pending queue retry
  - Supabase as remote source
- Keep logic consolidated in stores to maintain cross-component consistency.
- If editing auth/supabase logic, treat as high risk and change only when asked.

## 5. Design System: Neo-Pixel Refined
Philosophy: Dieter Rams (order) + Linear (precision) + Pixel art identity.

Use CSS vars from `assets/css/main.css`:
- Typography:
  - Heading/number/badge: `--font-pixel` (`DotGothic16`)
  - Body/input/button: `--font-sans` (`Inter`, `Noto Sans TC`)
- Colors:
  - `--bg-body #f7f7f8`
  - `--bg-paper #ffffff`
  - `--ink #111827`
  - `--ink-light #6b7280`
  - `--border #e2e4e7`
  - `--primary #4f46e5`
- Geometry:
  - `--border-width 1px`
  - `--radius 12px`, `--radius-sm 8px`
  - `--shadow-sm`, `--shadow-md`
  - `--mobile-nav-height 76px`

## 6. UI Rules (RWD)
### `AppHeader.vue`
- Desktop: hero-like sticky top section.
- Mobile (`<=720px`): stacked layout; summary content in `bottom` slot.

### `ExpenseList.vue`
- Desktop: fixed 7-column list:
  `[Checkbox] [Date] [Amount] [Type] [Account] [Note] [Actions]`
- Mobile: single-line compact row per entry:
  checkbox + compact text + amount + edit.
- **Deletion Logic**:
  - Individual deletion is available via the **Delete button inside the Edit Modal**.
  - Bulk deletion is triggered by selecting entries; a **floating Selection Bar** appears at the bottom with a Delete button (immediate action).
- Keep checkbox and edit action tappable.

### `AppToast.vue`
- Success toasts (e.g., "成功儲存支出") should display for **1 second** (1000ms) to ensure a fast user experience.
- Toast can be manually dismissed by clicking.

### `ExpenseSummary.vue`
- Desktop grid cards; mobile single-column stack.

### `ExpenseForm.vue`
- 2-column desktop / 1-column mobile.
- Input tap targets around 44-48px height.

### `AccountPanel.vue`
- Desktop card grid; mobile single column.
- Edit/delete actions must stay visible on small screens.

### `MobileNav.vue`
- Keep 4 items.
- Preserve safe-area bottom padding.

## 7. Icon Rules
- Prefer icon-only action buttons over text.
- New icons must be Vue components under `components/icons/`.
- Every icon SFC must wrap SVG inside `<template>`.

## 8. Coding Conventions
1. Scoped CSS first for layout-heavy changes.
2. Avoid magic numbers; reuse tokens in `main.css`.
3. Keep templates clean; move presentation rules to scoped style.
4. Minimize side effects in pages/components.
5. Keep existing route paths and nav order stable.
6. **No comments allowed**: Do not write any comments (e.g., //, /* */, <!-- -->) inside the code files. The code should be self-documenting through clear naming and structure.

## 9. Fast QA Checklist
- `/total` list remains compact and tappable on 360px width.
- `統計` toggle in `/total` does not overflow header on mobile.
- `/total/entry` form is usable one-handed on narrow screens.
- `/total/accounts` cards and action buttons remain accessible.
- Bottom nav still has 4 items with proper safe-area spacing.
- Desktop sidebar + mobile nav do not appear at the same time.

## 10. Notes for AI Edits
- This repo may already contain user in-progress changes. Do not revert unrelated modifications.
- Prefer incremental UI edits over broad rewrites.
- If a task asks for architecture understanding first, summarize current folders/composables before coding.

## 11. 孜保平分（Zibao Split）— 完整邏輯規範

> **⚠️ 此章節是「孜保平分」功能的權威文件。修改任何與 `zibao`、`sub_type`、`孜保平分` 相關的程式碼前，必須先讀此章節。**

### 11.1 資料模型

`ExpenseEntry.sub_type` 欄位只有四種有效值：

| 值 | 意義 | 建立場景 |
|---|---|---|
| `'general'` | 一般記帳（預設值） | 新增支出/收入時 |
| `'zibao'` | 孜保平分 | 使用者在類型下拉選擇「孜保平分」 |
| `'zi'` | 保代墊 | 使用者在類型下拉選擇「保代墊」 |
| `'transfer'` | 轉帳 | 轉帳功能自動寫入 |

- 當 `sub_type` 為 `null`/`undefined` 時，一律回退為 `'general'`（`entry.sub_type ?? 'general'`）。
- **不要新增其他 sub_type 值。**
- 新建立的轉帳兩筆紀錄必須共用 `transfer_group_id`，新增、編輯與刪除必須成對執行。
- 結算使用 `settlement_group_id`、`settled_at`、`settled_amount` 保存狀態，不以改寫原始金額代表結算。

### 11.2 轉帳判斷函式 `isTransferEntry()`

```ts
const isTransferEntry = (entry: { sub_type?: string, note?: string | null }) => {
  if (entry.sub_type === 'transfer') return true
  return Boolean(entry.note && entry.note.includes('[轉帳]'))  // 向下相容舊紀錄
}
```

- 此函式存在於 `utils/index.ts`（推薦）、`stores/expenses.ts` 和 `ExpenseList.vue` 等處，**邏輯必須一致**。
- `sub_type === 'zibao'` 和 `sub_type === 'zi'` **不是**轉帳。

### 11.3 ExpenseForm.vue — 新增記帳

- 類型下拉（`一般` / `孜保平分` / `孜`）**僅在支出且非轉帳模式下顯示**（`form.type === 'expense'`）。
- 轉帳模式固定寫入 `sub_type: 'transfer'`，不顯示此下拉。
- 提交後 `resetForm()` 將 `sub_type` 重置為 `'general'`。

### 11.4 ExpenseList.vue — 列表顯示與篩選

**類型徽章**（判斷優先順序：轉帳 > 孜保 > 孜 > 一般）：
- `type-general`：灰底灰字，文字「一般」
- `type-zibao`：淺紫底紫字（`var(--primary)`），文字「孜保」
- `type-zi`：淺紅底紅字，文字「孜」
- `type-transfer`：淺藍底藍字，文字「轉帳」

**篩選邏輯**：
- 選「孜保」篩選時：`entry.sub_type === 'zibao' && !isTransferEntry(entry)`
- 選「孜」篩選時：`entry.sub_type === 'zi' && !isTransferEntry(entry)`

**編輯表單規則**：
- 轉帳紀錄的 sub_type **不可修改**，顯示為唯讀「轉帳」。
- 只有「支出」類型且非轉帳時，才能選擇「一般 / 孜保平分 / 孜」。
- 收入類型時，不顯示 sub_type 選單。
- 儲存時：轉帳紀錄永遠保持 `sub_type: 'transfer'`。

### 11.5 ExpenseSummary.vue — 統計摘要

**資料來源**（`stores/expenses.ts`）：
```ts
const zibaoSummaries = computed(() => calculateSummaries((e) => e.sub_type === 'zibao'))
```
- `calculateSummaries` 內部先排除所有轉帳紀錄，再套用 filter。

**孜保模式行為**：

| 行為 | 說明 |
|---|---|
| 時間維度鎖定 | 強制 `viewMode = 'week'`，禁用月/年切換 |
| 第一張卡片 | 顯示本週孜保原始支出 |
| 第二張卡片 | 顯示未結算應收，包含孜保平分的一半與保代墊全額 |
| 第三張卡片 | 顯示本週已結算金額，來源為原始紀錄的 `settled_amount` |
| 提示文字 | 說明孜保各半、保代墊全額與原始支出保留原則 |
| 視覺 | `.highlight` 樣式：淺紫邊框 `#c7c6f7` + 漸層背景，金額文字紫色 |

**孜模式行為**：

| 行為 | 說明 |
|---|---|
| 記帳語意 | 使用者先幫女朋友出的支出 |
| 統計摘要 | 不納入孜保平均，只作為一般支出進入總覽，直到結算 |
| 結算 | 原始金額與 `sub_type` 保持不變，寫入結算欄位，並在實際收款日新增一筆一般收入 |
| 應收預覽 | 結算 modal 需把孜保平分的一半加上保代墊全額，顯示為本次應向女朋友收 |

**結算共通規則**：
- 原始支出不可因結算而改寫，避免歷史月份、預算與帳戶現金流被事後改變。
- 孜保應收先加總全部符合範圍的孜保金額後除以 2 並四捨五入，再以固定順序分配奇數餘額。
- 結算收入日期使用實際收款日期，帳戶沿用原始支出的帳戶。
- 原始紀錄與新增收入共用 `settlement_group_id`，同批次原子寫入。

### 11.6 Supabase 同步

所有讀寫 Supabase 時都帶上 `sub_type`，null 回退為 `'general'`。
資料表：`total_expenses`，欄位：`sub_type`（text）。

### 11.7 不可違反的規則

1. `sub_type` 只有四種值：`'general'`、`'zibao'`、`'zi'`、`'transfer'`，不要新增。
2. 轉帳紀錄永遠是 `sub_type: 'transfer'`，不可改為其他值。
3. 孜保平均是**除以 2**（兩人平分），不是除以天數。
4. 孜保模式只看**週**，不可擴展到月或年。
5. 統計計算順序：排除轉帳 → 再篩選孜保，順序不可反。
6. 類型下拉只在支出（非轉帳）時顯示。
7. 編輯轉帳紀錄時 sub_type、方向、帳戶與備註是唯讀的，日期與金額必須成對更新。
8. `isTransferEntry()` 在所有檔案中邏輯必須一致。
9. 結算不得改寫原始支出金額，必須新增實際收款日的結算收入。
