# Skill.MD - Dinner Picker Project Maintainer

## Skill Name

`dinner-picker-project-maintainer`

## Goal

在保留 Nuxt／Pinia／Supabase local-first 資料流與孜保結算規則的前提下，安全地理解、診斷、設計、修改與驗證「孜保吃晚餐」專案。

## Use This Skill When

- 需要先掃描專案再提出 UI/UX 或功能建議。
- 修改餐廳推薦、記帳、預算、帳戶、PWA 或導覽。
- 調整 `ExpenseForm`, `ExpenseList`, `ExpenseSummary`, `BudgetPanel`, `AccountPanel`。
- 觸及 `sub_type`, `zibao`, `zi`, `transfer`, settlement 或帳戶餘額。
- 排查 localStorage、pending queue、Supabase 同步或 GitHub Pages 部署。
- 更新本專案的架構與維護文件。

## Authority Order

1. 使用者本輪明確指示。
2. `AGENTS.MD` 的商業規則、資料流與核准界線。
3. 現行程式與 migration 的可驗證行為。
4. `README.md` 的使用與開發說明。

文件與程式衝突時，不要猜：先指出差異。若牽涉商業規則，以 `AGENTS.MD` 為準；若只是文件落後，以現行程式修正文檔。

## Required Read Order

1. `AGENTS.MD`
2. `git status --short`
3. `package.json`, `nuxt.config.ts`, `.github/workflows/deploy.yml`
4. `layouts/default.vue` 與目標 page
5. 目標 component
6. 相關 Pinia store
7. `utils/expenseLogic.ts`, `utils/index.ts` 與相關 tests
8. 若碰 Supabase metadata，再讀 `supabase/migrations/`

## Project Map

- UI shell：`app.vue`, `layouts/default.vue`, `AppHeader`, `AppSidebar`, `MobileNav`
- Restaurant：`pages/index.vue`, `RestaurantCard.vue`, `RestaurantManager.vue`, `stores/restaurants.ts`, `public/restaurants.json`, `public/drinks.json`
- Entry：`pages/total/entry.vue`, `ExpenseForm.vue`, `stores/expenses.ts`
- Overview：`pages/total/index.vue`, `ExpenseSummary.vue`, `ExpenseInsights.vue`, `ExpenseList.vue`, `ExpenseEditModal.vue`, `DataExportModal.vue`
- Budget：`BudgetPanel.vue`, `MiniBudget.vue`, `stores/budget.ts`
- Accounts：`pages/total/accounts.vue`, `pages/total/add-account.vue`, `AccountPanel.vue`, `stores/accounts.ts`
- Sync：`AppSyncStatus.vue`, expenses/accounts/budget pending queues, `useSupabase.ts`
- PWA：`nuxt.config.ts`, `PwaInstallPrompt.vue`, `usePwaInstall.ts`, `pwa-init.client.ts`

## Non-Negotiable Invariants

1. `sub_type` 只允許 `general`, `zibao`, `zi`, `transfer`。
2. 可見文案使用「保代墊」，內部值保持 `zi`。
3. 轉帳兩筆共用 `transfer_group_id`，新增／編輯／刪除成對。
4. 轉帳先排除，再做一般或孜保統計。
5. 孜保是兩人平分且只看週；總額除以 2 後再按固定順序分配餘額。
6. 保代墊結算時全額應收。
7. 結算保留原始支出，另加實際收款日的一般收入。
8. shared operation 放 store，純計算放 utils，不放 component。
9. optimistic local cache、pending retry、rollback 語意不能被 UI 改動破壞。
10. 手機 nav 固定四項，GitHub Pages 預設 base path 為 `/dinner-picker/`；自有網域版本使用 `/dinnerpicker/`，兩者不能共用同一份建置產物。
11. 每次修改都要在同一個工作中更新所有相關 Markdown；`AGENTS.MD` 的長期規則、`README.md` 的功能／部署說明與其他專題文件不得落後於程式。

## Workflow

### A. Scan or Diagnose

1. 確認工作樹，不覆蓋使用者變更。
2. 從 route → component → store → utils → migration 追完整資料流。
3. 搜尋同一概念的所有出現位置，尤其可見文案與 legacy fallback。
4. 以 360px 與桌面實際路由確認畫面，不只看 CSS。
5. 把既有問題、技術債、新功能 idea 分開，避免混成一包。

### B. Propose

每個 idea 必須提供：

- 問題與受益情境。
- 使用者實際操作流程。
- 最小可行範圍。
- 影響層：UI、store、schema、PWA 或外部服務。
- 工作量：小／中／大。
- 風險與不做的代價。
- 可客觀驗收的條件。

未取得核准前停止在提案階段，不建立功能分支、不改程式、不做 schema migration。

### C. Implement After Approval

1. 只實作核准範圍。
2. UI 先沿用 `assets/css/main.css` token 與現有元件。
3. 商業邏輯補進 store 或 `utils/expenseLogic.ts`，同步補 test。
4. 若 schema 改變，加入可重跑的 migration 並更新 README 與 AGENTS。
5. 刪除功能時清掉 UI、運算、資料載入、排序、儲存與文案殘留。
6. 依變更範圍同步更新相關 `.md`；需要約束未來 agent 的規則一定寫入 `AGENTS.MD`。

### D. Verify

```bash
npm test
npm run typecheck
npm run generate
```

再針對受影響路由做 360px 與桌面人工測試；modal 需檢查 Escape、Tab 與焦點還原；同步修改需檢查 pending、retry 與 rollback。

完成前逐一核對 `README.md`、`AGENTS.MD`、`Skill.MD` 與專題 Markdown。需要更新就同批修改；無需更新則在交付中說明檢查結果與理由。

## Output Format

1. 先給可用結果或診斷結論。
2. 列出實際修改檔案。
3. 列出驗證結果與仍存在的警告。
4. 列出同步更新的 Markdown，或說明哪些文件已檢查但無需更新。
5. 明確區分「已完成」「待核准」「未驗證」。
6. 不用模糊的「應該可以」代替測試證據。

## Stop Conditions

- 使用者尚未核准創意功能。
- 需要新增 schema／依賴／外部服務，但沒有明確授權。
- 工作樹的使用者修改與目標檔案重疊，無法安全保留。
- 無法判定某筆資料應遵循哪一種結算或轉帳規則。

遇到以上情況，先交付已完成的掃描或方案，清楚指出需要使用者決定的項目。
