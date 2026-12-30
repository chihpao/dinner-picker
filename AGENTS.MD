# AGENTS.MD - 孜保吃晚餐專案權威指南

> AI agent 與維護者必須先讀本檔。更新日期：2026-12-30。

## 1. 專案定位

- 名稱：孜保吃晚餐
- 產品組合：晚餐／飲料挑選器 + 個人記帳 + 情侶分帳結算
- 技術：Nuxt 4 SPA、Vue 3 Composition API、Pinia、Supabase、TailwindCSS、Vite PWA
- 本機開發：`http://localhost:4211/dinner-picker/`
- 正式部署：GitHub Pages，base path 固定為 `/dinner-picker/`
- 主要裝置：手機優先，桌面保留側欄與寬版資訊架構

預設原則：UI/UX 修改不得改變商業規則、資料模型、同步行為或路由；需要改邏輯時必須先說明影響並取得使用者核准。

## 2. 執行與部署

```bash
npm install
npm run dev
npm test
npm run typecheck
npm run generate
```

- GitHub Actions 使用 Node.js 22。
- push 到 `main` 後，`.github/workflows/deploy.yml` 執行 `npm run generate`，部署 `.output/public`。
- `nuxt.config.ts` 設為 `ssr: false`、`nitro.preset: 'github-pages'`。
- 不要把 `npm run build` 當成 GitHub Pages 的正式驗證；交付前以 `npm run generate` 為準。
- 資料庫 schema 有變更時，先確認並套用 `supabase/migrations/` 內的 migration，再部署前端。

## 3. 真實路由與組成

| 路由 | 頁面 | 主要組件 | 用途 |
|---|---|---|---|
| `/` | `pages/index.vue` | `RestaurantCard`, `RestaurantManager` | 餐廳／飲料清單、收藏／排除管理與隨機推薦 |
| `/total/entry` | `pages/total/entry.vue` | `ExpenseForm` | 支出、收入與帳戶轉帳 |
| `/total` | `pages/total/index.vue` | `ExpenseSummary`, `ExpenseInsights`, `ExpenseList`, `DataExportModal` | 統計、消費洞察彈窗、搜尋、篩選、重複記帳、批次修改／刪除、匯出與結算 |
| `/total/accounts` | `pages/total/accounts.vue` | `AccountPanel` | 帳戶餘額、編輯與刪除 |
| `/total/add-account` | `pages/total/add-account.vue` | 表單頁 | 新增銀行、現金或信用卡帳戶 |

手機底部導覽固定為四項，順序不可改：`首頁 → 記帳 → 總覽 → 帳戶`。

## 4. 架構與職責

### 4.1 Pinia stores

- `stores/auth.ts`：Google OAuth、session 初始化、登出清理。
- `stores/expenses.ts`：記帳 CRUD、轉帳成對操作、孜保結算、摘要、local cache、pending queue、Supabase 同步。
- `stores/accounts.ts`：帳戶 CRUD、local cache、pending queue、Supabase 同步。
- `stores/restaurants.ts`：讀取內建 JSON、管理裝置上的自訂／收藏／排除清單，並避開最近三次推薦。

### 4.2 共用邏輯

- `utils/index.ts`：日期、金額、UUID、震動、轉帳判斷等共用工具。
- `utils/expenseLogic.ts`：孜保半額分配、個人支出、期間平均、結算狀態等可測試純函式。
- `composables/useExpenseFilters.ts`：總覽篩選狀態。
- `composables/useDialogAccessibility.ts`：modal focus trap、Escape 關閉、焦點還原。
- `composables/useSwipeNavigation.ts`：四個主路由的手機左右滑動切頁。
- `composables/useToast.ts`：全域通知；success 預設 1000ms。
- `composables/usePwaInstall.ts`, `usePwaMode.ts`：PWA 安裝與 standalone 判斷。
- `composables/useSupabase.ts`：Supabase singleton。此檔屬高風險邊界，未經要求不得改驗證或連線設定。

### 4.3 全域殼層

- `layouts/default.vue`：啟動 auth、餐廳與支出載入，組合桌面側欄、手機導覽、toast 與同步狀態。保留 `PwaInstallPrompt.vue` 供日後恢復，預設不掛載。
- `AppSyncStatus.vue`：合併支出與帳戶的離線與 pending 狀態，可手動重試。
- `AppSuccessAnimation.vue`：新增記帳成功回饋。
- `plugins/pwa-init.client.ts`：註冊 PWA install listener；不要重複建立第二套 listener。

## 5. 資料流不可破壞

支出與帳戶均採 optimistic local-first 流程：

1. 使用者操作後先更新 Pinia state。
2. 寫入該使用者範圍的 localStorage cache。
3. 寫入 pending operation queue。
4. 嘗試同步 Supabase。
5. 網路錯誤時保留本機結果與 pending queue；永久錯誤則 rollback。
6. 重新連線或手動重試時，由 `AppSyncStatus` 觸發各 store 的 `syncPending()`。

規則：

- 共用商業邏輯留在 store 或 `utils/expenseLogic.ts`，不要搬進 component。
- localStorage 資料必須以 `user_id` 隔離。
- 登出會清除 `sb-` 與 `dinnerPicker.` 開頭的本機資料。
- 不得把「PWA 可開啟」誤寫成「所有 Supabase 資料操作完全離線」；實際行為是本機 cache + pending retry。
- 帳戶刪除後，既有記帳保留並由外鍵 `ON DELETE SET NULL` 轉為未指定帳戶。
- 餐廳自訂資料使用 `dinnerPicker.directory.v1`，目前只保存在裝置 localStorage，不同步 Supabase。

### 5.1 跨帳號資料共享與財務隔離原則

未來若經使用者核准重新開發情侶互動功能：

- 允許規劃共享：
  - 餐廳清單
  - 飲料店清單
  - 雙人投票
  - 推薦結果
  - 使用者明確同意分享的店家資訊
- 禁止跨帳號共享：
  - 個人記帳
  - 財務交易
  - 分帳紀錄
  - 預算
  - 帳戶及餘額
  - 財務統計

所有財務資料必須嚴格維持使用者帳號隔離。

## 6. 記帳與帳戶規則

- `ExpenseEntry.amount > 0` 代表支出，`amount < 0` 代表收入。
- 支出類別只有 `food`, `misc`, `entertainment`, `tobacco`, `saving`；新增類別前需同步評估既有資料、篩選與洞察。
- 轉帳建立一正一負兩筆紀錄，共用 `transfer_group_id`；列表視覺上折疊成一筆交易。
- 轉帳編輯只能改日期與絕對金額，兩筆必須成對更新；刪除也必須成對執行。
- 帳戶餘額由期初值與所有關聯記帳推導；銀行／現金與信用卡使用不同顯示語意。
- 新增記帳支援草稿恢復、上次帳戶偏好、快速金額、快速日期與「儲存後再記一筆」。
- 列表的「再記一次」會帶入原紀錄內容並把日期改為今天；轉帳不提供此動作。
- 批次修改只處理非轉帳、非結算群組的紀錄，避免破壞成對與稽核關係。

## 7. 孜保平分與保代墊權威規範

### 7.1 `sub_type`

`ExpenseEntry.sub_type` 只有四種合法值：

| 值 | 對外名稱 | 規則 |
|---|---|---|
| `'general'` | 一般 | null/undefined 一律回退為此值 |
| `'zibao'` | 孜保平分 | 兩人平分，納入週結算 |
| `'zi'` | 保代墊 | 使用者先代墊，結算時全額應收 |
| `'transfer'` | 轉帳 | 系統建立的帳戶移轉紀錄 |

- 不得新增第五種值。
- 對使用者可見的文案統一使用「保代墊」，內部 schema 保持 `'zi'`。
- 收入固定使用 `'general'`；轉帳固定使用 `'transfer'`。

### 7.2 轉帳判斷

唯一判斷語意：`sub_type === 'transfer'`，或舊資料的 `note` 包含 `[轉帳]`。所有檔案必須共用 `utils/index.ts` 的 `isTransferEntry()` 或保持完全相同的向下相容邏輯。

`'zibao'` 與 `'zi'` 絕對不是轉帳。

### 7.3 表單與列表

- subtype 選項只在支出且非轉帳時顯示：一般／孜保平分／保代墊，使用同列文字選項及選中底線。
- 轉帳模式不顯示 subtype，永遠寫入 `'transfer'`。
- 收入不顯示 subtype，寫入 `'general'`。
- reset 後 subtype 回到 `'general'`。
- 類型判斷優先順序：轉帳 → 孜保 → 保代墊 → 一般。
- 篩選孜保：`entry.sub_type === 'zibao' && !isTransferEntry(entry)`。
- 篩選保代墊：`entry.sub_type === 'zi' && !isTransferEntry(entry)`。
- 已結算紀錄保留原始 subtype 與金額，只顯示結算狀態。

### 7.4 統計與結算

- 一般現金流摘要可看週／月／年，先排除所有轉帳。
- 孜保模式強制鎖定週，不得增加月或年。
- 孜保原始支出全部加總後除以 2 並四捨五入，不是逐筆任意四捨五入，也不是除以天數。
- 奇數餘額依日期、建立時間、id 的固定順序分配，確保結果可重現。
- 洞察的個人支出：一般支出全額 + 孜保個人分攤；保代墊與轉帳不算個人消費。
- 未結算應收：孜保平分後的另一半 + 保代墊全額。
- 結算不得改寫原始支出金額、日期、帳戶或 subtype。
- 結算在原始支出寫入 `settlement_group_id`, `settled_at`, `settled_amount`，並在實際收款日新增負數的一般收入。
- 原始紀錄與新增收入共用 `settlement_group_id`，同批次寫入。
- 撤銷結算必須使用 `undo_expense_settlement()` RPC，在單一資料庫交易內刪除結算收入並還原原始紀錄。

## 8. UI 與 RWD 規範

### 8.1 現行設計系統

現行主題是深色「Jujutsu / MAPPA cursed-energy」視覺，不是舊版淺色 Neo-Pixel：

- 背景：`--bg-body #05020A`
- 表面：紫色透明 `--bg-paper`
- 文字：`--ink #FFFFFF`, `--ink-light #A19BB5`
- 主色：`--primary #9333EA`, `--primary-light #C084FC`
- 輔色：cyan、blue、red、warning
- 字型：標題／數字用 `--font-pixel`，內文與控制項用 `--font-sans`
- 幾何：直角或小圓角、細邊框、紫色 glow；所有 token 以 `assets/css/main.css` 為準

不要在文件或新元件重新引入舊的白底、12px 大圓角、`#4f46e5` 主色規格。

#### 最高優先級視覺與品牌定位

本專案的核心視覺定位為：

「咒術迴戰 × MAPPA 動畫美學 × 咒力能量 × 深色沉浸式生活管理 App」

- 必須保留：
  - 咒術迴戰主題
  - 乙骨憂太及既有角色素材
  - 深黑色背景與紫色咒力光效
  - 青藍色、血紅色等既有輔助色
  - 領域展開、咒力、術式等視覺語言
  - 原有手機背景與桌面角色側欄
  - 既有 Design System 與品牌辨識度
- 允許優化範圍：可改善排版、資訊架構、操作流程、RWD、效能、可讀性及動畫細節，但必須延續原有世界觀與美術方向。
- 禁止事項：「提升商業產品完成度」不代表允許更換品牌風格。未經使用者明確要求，不得擅自全面換膚、移除角色素材或重新定義品牌定位。

### 8.2 斷點與導覽

- 主要斷點：`<=720px` 手機；`>=721px` 桌面。
- 手機顯示固定底部四項導覽並保留 safe-area padding。
- 桌面顯示 240px 可收合側欄，收合後 72px；不得同時顯示手機導覽。
- 360px 寬不得出現頁面水平捲動。
- 控制項與 icon action 要有可辨識的 accessible name；點擊區域維持可觸控。

### 8.3 核心元件

- `ExpenseList.vue` 桌面為 8 欄：勾選、日期、金額、類型、類別、帳戶、備註、動作；不常駐顯示「目前篩選收支」卡片。
- 手機列表壓成單列摘要，保留勾選、日期、類型、類別、結算狀態、備註、金額與編輯入口。
- 單筆刪除放在編輯 modal；批次刪除由浮動 `selection-bar` 進入確認 modal。開啟列表彈窗（單筆編輯、批次修改、批次刪除、孜保結算）時隱藏浮動 `.selection-bar`。
- `ExpenseForm.vue` 桌面雙欄語意、手機單欄；主要 input 高度約 44–48px。
- `ExpenseSummary.vue` 在 `/total` 預設收合，點按展開；桌面三卡，手機單欄。
- `AccountPanel.vue` 桌面卡片網格，手機單欄；編輯與刪除永遠可見。
- modal 必須使用 `useDialogAccessibility` 維持 focus trap、Escape 與焦點還原；`.bottom-sheet-overlay` 採 `z-index: 1500`（高於 `MobileNav`、`selection-bar` 與 `AppSyncStatus`），`.bottom-sheet` 支援 `max-height: calc(100dvh - 24px)` 與內部捲動，`AppHeader.vue` 的 `.hero` 不設 `overflow: hidden` 以免裁切帳號下拉選單。

## 9. Icon、程式與編輯規範

1. action 優先使用 icon button，圖示放在 `components/icons/`。
2. 每個 icon SFC 的 SVG 必須包在 `<template>`。
3. layout-heavy 修改優先使用 scoped CSS；共用 token 才放 `assets/css/main.css`。
4. 避免 magic number；先找現有 CSS variable。
5. 保持 route path、底部導覽順序、Supabase table 與 localStorage key 穩定。
6. 不新增 `//`、`/* */`、`<!-- -->` 程式註解；既有註解可在修改相鄰程式時移除或改成自我說明命名。
7. 保留使用者未提交的變更，不得回復無關檔案。
8. UI 修正採最小影響面，不做無關的全檔重寫。
9. 刪除功能時，要一併移除 UI、排序／計算、資料載入與殘留文案。

### 9.1 強制文件同步

- **每次修改都要更新相關的 Markdown 文件，這是交付必要條件，不是選用步驟。**
- 修改程式、UI、商業規則、設定、依賴、migration、部署流程、素材或測試時，必須在同一個工作中同步更新受影響的 `README.md`、`AGENTS.MD`、`Skill.MD`、`TODO-IMAGES.md` 或其他相關 `.md`。
- `AGENTS.MD` 是每次任務必讀的權威入口；若新規則需要長期約束後續 agent，必須寫入本檔。
- `README.md` 負責使用者可見功能、安裝、資料庫與部署方式；`Skill.MD` 負責維護流程；`TODO-IMAGES.md` 負責素材待辦與規格。
- 交付前要用實際程式核對文件，不能只更新程式不更新說明，也不能留下描述已不存在功能的過期文件。
- 若檢查後認定某一份核心文件不需要內容變更，交付結果仍要明確寫出「已檢查、無需更新」及原因。

## 10. 變更核准界線

- 掃描、診斷、文件更新可以直接進行。
- 創意功能、資料模型變更、新依賴、新服務、資料庫 migration 與既有商業邏輯修改，必須先提出方案並取得使用者明確核准。
- 提案要包含：解決的問題、實際操作流程、影響檔案／資料、工作量、風險、驗收方式。
- 未核准的 idea 不得先做 UI、schema、PoC 或「順手改善」。

## 11. QA 最低標準

交付程式變更前至少執行：

```bash
npm test
npm run typecheck
npm run generate
```

並依改動範圍人工檢查：

- `/` 餐廳／飲料切換、隨機推薦、外部訂購連結。
- `/total/entry` 支出／收入／轉帳切換、草稿、快速輸入、連續記帳。
- `/total` 統計、消費洞察開關、搜尋、快速篩選、排序、編輯、批次刪除、孜保結算。
- `/total/accounts` 銀行／現金／信用卡語意、刪除影響提示、未指定帳戶。
- 360px 無水平溢出，底部導覽不遮住最後內容。
- 721px 上方只有桌面側欄，手機導覽隱藏。
- modal 可用 Escape 關閉、Tab 不離開、關閉後焦點還原。
- 離線操作出現等待同步狀態，恢復連線後能重試。

若某項無法驗證，交付時必須明確說明，不得用推測冒充已驗證。

文件同步檢查與程式驗證同等必要；相關 Markdown 尚未更新時，不得宣告工作完成。

## 12. 已知現況與技術債

- 自動測試目前覆蓋核心結算／洞察純函式與 CSV 匯出，尚未涵蓋 store sync、元件互動與完整 E2E。
- `useSupabase.ts` 目前直接包含 project URL 與 anon key；這不是 secret key，但未來若要多環境部署應另案改為 runtime config。
- `public/profile.json` 與 `utils/index.ts` 的 `haversine()` 是已移除距離功能的殘留，未取得清理核准前不要擅自刪除。
- `TODO-IMAGES.md` 記錄側欄角色圖與手機背景素材的待替換項目。
- `vue-router` 需維持與 Nuxt 相容的 v5；降回 v4 會讓 typecheck 出現 Volar route block plugin 警告。

## 13. 歷史決策紀錄：未採用的改版分支

- Repository：`chihpao/dinner-picker`
- 正式分支：`main`（原始版本 Commit：`af673ac`）
- 未採用的改版分支：`redesign/daily-life`（最終 Commit：`19c9709`）
- 分支狀態：由 Codex Cloud 建立，目前僅確認保存在雲端工作區，尚未推送至 GitHub。地端找不到該分支時，不需要重新建立或重做。

### 13.1 改版五階段歷史（全部不採用）

1. `db76e57` — 全站 UI/UX 重新設計、推薦歷史、快速記帳。
2. `f2c61fb` — 多條件推薦、餐廳連動記帳。
3. `e6a46f2` — 同機雙人投票、共同週報、財務趨勢圖表。
4. `d5463aa` — 跨裝置投票、餐廳及飲料店共享。
5. `19c9709` — 本機 Supabase 雙帳號整合測試及財務隔離驗證。

### 13.2 最終決定與禁令

上述五個階段的改版全部不採用，僅保留歷史紀錄與技術參考價值。主要否決原因是該改版移除了原有的咒術迴戰視覺特色，改採暖棕色、杏桃色及餐飲插畫風格，嚴重偏離本專案的品牌定位。

嚴格禁止自行執行以下操作：

- 合併 `redesign/daily-life` 至 `main`。
- Cherry-pick 上述任一改版 Commit。
- 套用該分支的 SQL migration。
- 將該分支視為最新正式版本。
- 自行恢復或重新實作被否決的改版。
- 刪除該分支的歷史紀錄。

未來若有值得參考的功能，可先提出建議，經使用者明確核准後，再基於 `main` 正式版本並沿用既有設計系統重新設計與實作。
