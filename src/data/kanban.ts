// 看板檔期資料：同一面實體看板（新生北路一段，情趣夢天堂樓上）的歷次檔期。
// 陣列順序 = 2D 圖庫網格順序（每三張一列，人像照放每列第一張）。
// 3D 街景（KanbanExplorer）依同一順序換檔。
// 新增檔期：照片放 public/images/all-kanban/，在這裡 push 一筆，
// 再到 kanban-calibration.json 標四角並跑 `npm run prepare:kanban`。

export interface KanbanRun {
  /** 穩定 ID，等於檔名前綴，例如 "kb-18" */
  id: string;
  /** public/images/all-kanban/ 底下的原始照片檔名 */
  file: string;
  /** 對應 src/content/works/<slug>；有才顯示「看案例」 */
  caseSlug?: string;
  /** 聯名對打：另一面看板（其他廠商）的照片，與本檔一起呈現 */
  pair?: { id: string; file: string };
}

const files = [
  // Row 1 — 人像：kb-04
  "kb-04-cambodia.jpg",
  "kb-01-halloween.jpg",
  "kb-02-new-product-gambler.jpg",
  // Row 2
  "kb-03-spring-festival.jpg",
  "kb-05-kai.jpg",
  "kb-08-livestream.png",
  // Row 3 — 人像：kb-07
  "kb-07-election.jpg",
  "kb-10-dogfood-vtuber.jpg",
  "kb-11-vtuber-collab.jpg",
  // Row 4
  "kb-06-skirt-umbrella.jpg",
  "kb-09-tax.jpg",
  "kb-12-illustrator-newyear.jpg",
  // Row 5 — 人像：kb-22
  "kb-22-avidia.jpeg",
  "kb-13-goblin.jpg",
  "kb-16-comment.jpg",
  // Row 6
  "kb-18-ghost-month-2023.jpg",
  "kb-19-ghost-month-2024.jpg",
  "kb-20-ghost-month-2025.png",
  // Row 7 — 人像：kb-26
  "kb-26-adult-cover.jpg",
  "kb-21-618-vtuber.jpg",
  "kb-23-bdsm-pokemon.jpg",
  // Row 8
  // kb-24 + kb-25 是同一檔聯名對打，合併為一件（見 pairs）
  "kb-24-dr-collab-1.jpg",
  "kb-27-google-captcha.jpg",
  // Row 9 — 人像：kb-28
  "kb-28-metoo.jpg",
  "kb-29-sky-illustrator.jpg",
  "kb-30-vtuber-doctor.jpg",
  // Row 10
  "kb-15-shiba.jpg",
  "kb-14-goddess.jpg",
  "kb-17-double11.jpg",
  // Row 11
  "kb-31-vtuber-kulome.jpg",
];

const caseSlugs: Record<string, string> = {
  "kb-10": "single-dogs-food",
  "kb-14": "billboard-goddess",
  "kb-18": "billboard-ghost-month",
  "kb-19": "billboard-ghost-month",
  "kb-20": "billboard-ghost-month",
  "kb-22": "billboard-5080",
  "kb-24": "billboard-april-fools",
  "kb-25": "billboard-april-fools",
};

// 聯名對打：主檔 → 另一面看板的照片
const pairs: Record<string, string> = {
  "kb-24": "kb-25-dr-collab-2.jpg",
};

const idOf = (file: string) => file.match(/^kb-\d+/)![0];

// 不在 3D 中顯示為獨立檔期（kb-15 只有中段看板，改作為預設中段使用）。
// 檔名仍留在上方清單，讓 prepare:kanban 繼續產生它的貼圖。
const hiddenRuns = new Set(["kb-15"]);

export const runs: KanbanRun[] = files.filter((file) => !hiddenRuns.has(idOf(file))).map((file) => {
  const id = idOf(file);
  const pairFile = pairs[id];
  return {
    id,
    file,
    caseSlug: caseSlugs[id],
    pair: pairFile ? { id: idOf(pairFile), file: pairFile } : undefined,
  };
});

/** 沒拍到中段（或中段是招租）時，3D 中段改用這一檔的看板（OOH 28 柴犬「可以色色 請上二樓」） */
export const defaultMidRun = "kb-15";

export const kanbanSrc = (run: { file: string }) => `/images/all-kanban/${run.file}`;
