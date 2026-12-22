---
name: add-kanban
description: Use when 要在這個 portfolio repo 新增、替換或重新校正看板照片，讓它出現在 3D 街景（走進街角）與 2D 看板作品集。觸發語：「新增看板」「加一檔看板」「新的街景」「看板歪掉」「重標四角」「add billboard」「kb-32」。
---

# add-kanban：新增一檔看板到 3D 街景

街景是同一棟樓（新生北路一段 7 號）換不同檔期的看板。新增一檔 = 一張照片 + 四角座標，**不用改 `src/scripts/kanban/` 的 3D 程式**。
換成另一棟樓或另一個街角不在這個流程內，那要改 3D 程式，先問使用者。

## 需要使用者提供

- **照片**（必要）：看板四角都看得到，越正面越好。
- **短名**：英文小寫加連字號，例如 `summer-sale`。沒給就依看板內容取。
- **案例**（選填）：對應的 `src/content/works/<slug>.md`。沒有就不顯示「看案例」。

## 流程

以下用 `kb-32-summer-sale` 示範，所有指令都在 repo 根目錄跑。沒有 `node_modules` 時先跑 `npm ci`。

### 1. 取編號，放照片

編號 = 現有最大號 + 1：

```bash
ls public/images/all-kanban | sort -V | tail -1
```

用這行匯入。它會轉正方向、縮到長邊 1600，並移除 EXIF（手機照片可能含 GPS，網站是公開的）：

```bash
node -e 'require("sharp")(process.argv[1]).rotate().resize(1600,1600,{fit:"inside",withoutEnlargement:true}).jpeg({quality:88}).toFile(process.argv[2]).then(i=>console.log(i.width,i.height))' "<原始照片路徑>" public/images/all-kanban/kb-32-summer-sale.jpg
```

sharp 讀不了 HEIC 時，先用 `sips -s format jpeg in.heic --out out.jpg` 轉檔（macOS）。

### 2. 登記檔名（兩個地方）

1. `src/data/kanban.ts` 的 `files`：3D 的換檔順序。
2. `src/pages/works/kanban-gallery.astro` 的 `images`：2D 圖庫。

預設都加在最後。有案例時，在 `kanban.ts` 的 `caseSlugs` 加 `"kb-32": "<slug>"`。

### 3. 標四角

打開照片，在 `src/data/kanban-calibration.json` 加一筆：

```json
"kb-32": {
  "slot": "top",
  "corners": [[0.281, 0.035], [0.745, 0.033], [0.744, 0.441], [0.287, 0.448]],
  "mid": { "corners": [[0.299, 0.568], [0.741, 0.565], [0.741, 0.686], [0.300, 0.687]] }
}
```

- 座標是 0–1 的比例（x ÷ 寬、y ÷ 高），順序固定為**左上、右上、右下、左下**。
- `corners` 是上方大看板，`mid` 是藍色招牌上方的橫幅。
- 標看板畫面的邊緣，不含鐵架和牆面。

依照片情況調整：

| 照片裡看到 | 怎麼寫 |
|---|---|
| 大看板 + 中段橫幅 | 照上面範例 |
| 沒拍到中段，或中段是招租 | 省略 `mid`，3D 會自動用預設的柴犬橫幅 |
| 貼圖看起來被壓扁或拉長 | 加 `"aspect": 寬/高`（大看板預設 0.85，`mid` 預設 2.75） |
| 兩面看板聯名 | 照抄 `kb-24`、`kb-25`，並在 `kanban.ts` 的 `pairs` 登記 |
| 沒有上方大看板的舊版面 | 照抄 `kb-14`（`slot: "custom"`） |

### 4. 檢查四角

```bash
node .claude/skills/add-kanban/preview-corners.mjs kb-32 /tmp/kb-32-corners.jpg
```

**打開輸出的圖看**：紅框要貼齊大看板、青框要貼齊橫幅，數字 1 在左上角。沒貼齊就改座標再跑一次。

### 5. 產生貼圖

```bash
npm run prepare:kanban
git status --short
```

打開 `public/images/kanban-textures/kb-32.webp`（和 `kb-32-mid.webp`）：畫面要方正、文字不歪、四邊沒有露出牆面。

`git status` 的貼圖應該只多出新看板的檔案。若既有 `kb-*.webp` 也變了，停下來查原因（常見是 sharp 版本不同），不要一起 commit。
`kanban-textures.json` 由腳本產生，不要手改。

### 6. Build 並實際看一次

```bash
npm run build
npm run dev
```

打開 `http://localhost:4321/works/kanban-gallery/#street-3d`，把檔期滑桿拉到新的那一檔：

- 看板貼在正確位置，沒有歪斜或變形。
- 「看實拍」開的是新照片；有案例時「看案例」連到正確頁面。
- 前一檔、後一檔仍正常，console 沒有錯誤。
- `/works/kanban-gallery` 看得到新照片。

### 7. 回報

給使用者：新編號、改了哪些檔案、3D 截圖、有沒有不確定的地方（例如四角被擋住）。
使用者說要 commit 或上線時，照 `agent/skills/commit_push.md` 做。push 到主站 `main` 會直接上線。

## 錯誤對照

| 訊息或現象 | 原因 |
|---|---|
| `missing calibration for: kb-32` | 步驟 3 還沒加，或 ID 打錯 |
| `corners not convex / not in TL,TR,BR,BL order` | 四角順序錯 |
| `corner out of range` | 填了像素值，要換成 0–1 比例 |
| 3D 有、2D 圖庫沒有 | 漏了 `kanban-gallery.astro` |
| 腳本沒處理新照片 | 檔名不是 `kb-<數字>` 開頭，或沒登記在 `files` |
