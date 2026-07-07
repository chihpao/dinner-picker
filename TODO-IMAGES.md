# 待補圖片清單

## 側邊欄角色圖（Phase J-2）

目前 `components/AppSidebar.vue` 的 `routeCharacterMap` 使用 Yuta 佔位圖：
```ts
const routeCharacterMap: Record<string, string> = {
  '/': `${base}/01Yuta.webp`,
  '/total/entry': `${base}/02Yuta.webp`,
  '/total': `${base}/01Yuta.webp`,
  '/total/accounts': `${base}/02Yuta.webp`,
}
```

### 需要的圖片

| 路由 | 建議檔名 | 角色 |
|---|---|---|
| `/` 首頁 | `char-home.webp` | 待替換 |
| `/total/entry` 記帳 | `char-entry.webp` | 待替換 |
| `/total` 總覽 | `char-total.webp` | 待替換 |
| `/total/accounts` 帳戶 | `char-accounts.webp` | 待替換 |

### 規格

- 格式：WebP（透明背景）
- 尺寸：寬 240px × 高 400–600px（直向立繪）
- 放置位置：`public/` 目錄下
- 風格：單人角色立繪，下半身可被裁切（mask 漸層淡出）

### 替換步驟

1. 把圖片放進 `public/`
2. 更新 `AppSidebar.vue` 的 `routeCharacterMap`，把 `01Yuta.webp` / `02Yuta.webp` 換成新檔名
3. 完成

---

## 行動裝置背景圖（可選）

目前 `app.vue` 的 `.jjk-bg-layer` 使用 `portrait01.jpg` ~ `portrait03.jpg` 作為隨機背景（opacity 0.15，mix-blend-mode: luminosity）。

若要替換：
- 格式：JPG
- 尺寸：1920×1080（橫向風景）
- 放置位置：`public/`
- 更新 `app.vue` 的 `bgImages` 陣列
