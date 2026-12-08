# 孜保吃晚餐

「孜保吃晚餐」是一個手機優先的個人 Web App，把晚餐／飲料挑選、日常記帳、預算管理、帳戶餘額與情侶分帳結算放在同一個 PWA。

## 現有功能

### 晚餐與飲料

- 從本機 JSON 清單顯示店家與訂購連結。
- 在餐廳／飲料之間切換。
- 「幫我選一家」隨機推薦，連續抽選時會優先避開上一家。
- 可新增自訂店家、收藏、暫時排除與恢復；隨機推薦會避開最近三次抽中的項目。
- 自訂清單目前保存在此裝置，不會同步到其他裝置。

### 記帳

- 支出、收入與帳戶間轉帳。
- 快速金額、今天／昨天／前天、備註與支出類別。
- 自動記住上次帳戶與未完成草稿。
- 支援「儲存」及「儲存後再記一筆」。
- 從交易列表選擇「再記一次」，會帶入內容並把日期改為今天。
- 轉帳以成對紀錄保存，列表折疊成一筆，編輯與刪除會成對處理。

### 孜保平分與保代墊

- 孜保平分：兩人共同支出，依總額平分。
- 保代墊：使用者先支付，結算時全額列為應收。
- 結算不改寫原始支出；系統保留原紀錄，並在實際收款日新增一般收入。
- 可查看結算批次歷史並撤銷整批結算。
- 孜保摘要固定為週視圖，顯示原始支出、未結算應收與已結算金額。

### 總覽、預算與帳戶

- 週／月／年支出、收入、淨現金流與截至目前平均。
- 搜尋、日期、類型、類別、未結算快速篩選與欄位排序。
- 單筆編輯／刪除與多筆選取刪除。
- 批次變更帳戶或支出類別，並自動跳過轉帳與已結算紀錄。
- 本月同期變化、最大支出類別與最吃緊預算洞察。
- 可下載完整 JSON 備份或 Excel／Google Sheets 可讀的交易 CSV。
- 自訂期間與類別預算，顯示剩餘、超支、百分比與每日可花金額。
- 銀行、現金、信用卡帳戶及未指定帳戶統計。

### PWA 與同步

- 可安裝至手機主畫面，支援 PWA shortcuts。已安裝或由 Service Worker 接管的 App 可離線讀取內建餐廳與飲料清單並進行抽選；開啟外部訂購頁仍需網路。
- 支出、帳戶與預算使用 Pinia + localStorage cache + pending queue。
- 離線或網路中斷時先保留本機操作，恢復連線後可重新同步 Supabase。
- Google OAuth 登入；各使用者的本機資料以 `user_id` 隔離。

## 技術架構

- Nuxt 4、Vue 3、TypeScript、Pinia
- TailwindCSS + scoped CSS + `assets/css/main.css` design tokens
- Supabase Auth / Database
- `@vite-pwa/nuxt`
- Vitest
- GitHub Pages / GitHub Actions

本專案是 SPA：`ssr: false`，GitHub Pages 預設 base path 為 `/dinner-picker/`。自有網域預覽可用 `DINNER_PICKER_BASE_URL=/dinnerpicker/ npm run generate` 產生對應的路徑版本。上傳 `.output/public` 前先排除舊版 `profile.json`（GitHub Pages 工作流程會自動排除）；不得用來源路徑的版本直接代理。靜態主機須在該前綴提供產物、保留查詢參數並支援子路由重新整理；主網域路由須先配置 Supabase OAuth 允許的回跳網址。

## 主要路由

| 路由 | 功能 |
|---|---|
| `/` | 餐廳／飲料挑選 |
| `/total/entry` | 新增支出、收入或轉帳 |
| `/total` | 統計、預算與交易列表 |
| `/total/accounts` | 帳戶管理 |
| `/total/add-account` | 新增帳戶 |

## 開發環境

建議使用 Node.js 22.18 以上；GitHub Actions 使用 Node.js 22 最新版。

```bash
npm install
npm run dev
```

本機網址：<http://localhost:4211/dinner-picker/>

## 驗證

```bash
npm test
npm run typecheck
npm run generate
```

- `npm test`：執行核心記帳與孜保計算測試。
- `npm run typecheck`：執行 Nuxt/Vue TypeScript 檢查。
- `npm run generate`：建立 GitHub Pages 使用的 `.output/public`，也是部署前的正式產出驗證。

## Supabase

目前使用的資料表：

- `total_expenses`：支出、收入、轉帳與結算 metadata。
- `accounts`：銀行、現金、信用卡帳戶。
- `budget_rules`：自訂期間與類別預算。

部署支援轉帳與結算 metadata 的版本前，先套用：

```text
supabase/migrations/202608030001_expense_transaction_metadata.sql
supabase/migrations/202608100001_undo_expense_settlement.sql
```

這些 migrations 會：

- 新增 `transfer_group_id`, `settlement_group_id`, `settled_at`, `settled_amount`。
- 限制 `sub_type` 只能是 `general`, `zibao`, `zi`, `transfer`。
- 讓帳戶被刪除後，舊記帳保留並將 `account_id` 設為 null。
- 建立只能操作登入者資料的 `undo_expense_settlement()` RPC，讓撤銷結算在單一資料庫交易內完成。

Supabase project URL 與 anon key 目前由 `composables/useSupabase.ts` 建立 singleton。anon key 必須搭配正確的 RLS policy；不得在前端放置 service-role key。

## 部署

push 到 `main` 後，`.github/workflows/deploy.yml` 會：

1. 使用 Node.js 22 安裝依賴。
2. 執行 `npm run generate`，並從 Pages 產物移除未使用的舊版定位檔。
3. 上傳 `.output/public`。
4. 發布到 GitHub Pages。

若只在本機預覽正式產出，可在 `npm run generate` 後使用靜態檔案伺服器開啟 `.output/public`。

## 維護文件

- `AGENTS.MD`：架構、資料流、孜保規則、UI 規範與核准界線的權威文件。
- `Skill.MD`：AI agent 掃描、提案、實作與驗證流程。
- `TODO-IMAGES.md`：尚待替換的側欄角色與手機背景素材。

任何程式、UI、設定、依賴、資料庫、部署、素材或測試修改，都必須在同一個工作中同步更新相關 Markdown。需要長期約束後續維護者或 AI agent 的規則，統一寫入每次必讀的 `AGENTS.MD`。

所有新功能先提出實際流程、影響範圍與驗收方式，經使用者核准後才實作。
