# 待補圖片清單

更新日期：2026-08-10。這份文件只追蹤素材替換，不代表已核准更換現有視覺。

## 側邊欄角色圖

`components/AppSidebar.vue` 的 `routeCharacterMap` 目前重複使用兩張 Yuta WebP：

| 路由 | 現有素材 | 建議替換檔名 |
|---|---|---|
| `/` | `01Yuta.webp` | `char-home.webp` |
| `/total/entry` | `02Yuta.webp` | `char-entry.webp` |
| `/total` | `01Yuta.webp` | `char-total.webp` |
| `/total/accounts` | `02Yuta.webp` | `char-accounts.webp` |

建議規格：

- WebP 透明背景。
- 約 240px 寬、400–600px 高的直向單人立繪。
- 主體置中偏下，允許底部被漸層裁切。
- 四張角色在色彩、光源與線條密度上保持一致。
- 放在 `public/`，檔名不要有空白。

替換時同步檢查：

- 240px 展開側欄不裁掉臉部與主要識別特徵。
- 72px 收合側欄不顯示角色圖。
- 日間／夜間的 veil 不會讓角色完全不可見。
- GitHub Pages `/dinner-picker/` base path 下可正常載入。

## 行動裝置背景圖

`app.vue` 目前在 mounted 後從 `portrait01.jpg`、`portrait02.jpg`、`portrait03.jpg` 中隨機選一張，僅在 `<=720px` 顯示，搭配低 opacity 與 luminosity blend。

若要替換：

- 使用相同的 `portrait01.jpg`～`portrait03.jpg` 檔名可避免改程式。
- 建議提供直向手機構圖，而不是舊文件所寫的 1920×1080 橫圖。
- 建議尺寸至少 1080×1920，JPG 或同名可載入格式。
- 主體不要壓在頂部標題、表單輸入區與底部導覽的高對比文字後方。
- 三張圖的明暗與對比需接近，避免隨機到某一張時可讀性明顯下降。

## 目前不在素材範圍內

- PWA icon、favicon、apple touch icon 已存在，不需因角色圖替換而一起更動。
- 餐廳卡片目前以 emoji 呈現，若要改成照片或品牌圖，需另案確認資料來源、授權、載入效能與 fallback。
- 未經使用者審核，不新增或替換任何可能有著作權疑慮的角色素材。
