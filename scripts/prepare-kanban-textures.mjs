// 看板貼圖前處理（離線執行：npm run prepare:kanban）
//
// 讀 src/data/kanban.ts 的檔案清單 + src/data/kanban-calibration.json 的四角標定，
// 把每檔期照片中的看板做透視校正（homography + bilinear），輸出成平面 WebP 貼圖：
//   public/images/kanban-textures/<id>.webp
// 並寫出 3D 場景使用的 src/data/kanban-textures.json。
//
// calibration 格式：
//   { "<id>": { "slot": "top"|"mid"|"legacy", "corners": [[x,y]×4], "aspect"?: number, "note"?: string } }
//   舊版面（不用上方大看板）：
//   { "<id>": { "slot": "custom", "hideTop": true, "panels": [
//       { "position": "upper-banner", "corners": [[x,y]×4], "aspect": w/h,
//         "widthRatio": 看板寬 / 立面寬, "lift": 看板中心高於藍色招牌頂端的公尺數（立面寬以 11 m 計） } ] } }
//   → 輸出 <id>-a.webp、<id>-b.webp…，manifest 寫 { slot, hideTop, panels: [{ position, texture, aspect, widthRatio, lift }] }
//   任何檔期都可另加中段橫幅：
//   "mid": { "corners": [[x,y]×4], "aspect"?: number }（預設 MID_ASPECT）
//   → 輸出 <id>-mid.webp（1024 寬），manifest 寫 runs[id].mid = { texture, aspect }
//   聯名對打（兩面看板並排）："partner": { "run": "<另一檔期 id>", "label"?: string }
//   → manifest 寫 runs[id].partner = { texture, aspect, label }；對方檔期可寫 "pairOf": "<id>"
//   corners = TL, TR, BR, BL，座標為「EXIF 轉正後」影像的 0–1 正規化座標
//   （可略超出 0–1，例如看板頂端被照片裁掉時；超出部分以邊緣像素延伸）。
//   legacy 沒有 corners 時，直接輸出整張照片（保留原比例）。
//
// 只依賴 sharp（已在 dependencies），不另裝套件。

import fs from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";
import sharp from "sharp";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const SRC_DIR = path.join(ROOT, "public/images/all-kanban");
const OUT_DIR = path.join(ROOT, "public/images/kanban-textures");
const CALIBRATION = path.join(ROOT, "src/data/kanban-calibration.json");
const KANBAN_TS = path.join(ROOT, "src/data/kanban.ts");
const MANIFEST = path.join(ROOT, "src/data/kanban-textures.json");
const PUBLIC_PREFIX = "/images/kanban-textures";

// 實體比例（寬/高）。由較正面的照片量測（四角像素距離 + 消失點估焦距兩法互相比對）：
//   上方大看板：kb-01 0.849、kb-02 0.849、kb-03 0.848、kb-05 0.847、kb-09 0.851、
//               kb-16 0.846、kb-18 0.850、kb-26 0.849、kb-27 0.851 → 0.85
//   中段橫幅：kb-01 2.76、kb-27 2.74 → 2.75
// 同 slot 的檔期共用同一比例，換檔時看板尺寸才不會跳動。
// 例外：calibration 可對單一檔期寫 "aspect"（看板實體尺寸確實不同時，例如 kb-24、kb-31
// 量到約 0.95–0.98），此時輸出該比例並寫進 manifest 的 runs[id].aspect。
const TOP_ASPECT = 0.85;
const MID_ASPECT = 2.75;

const SLOT = {
  top: { aspect: TOP_ASPECT, width: 1024, quality: 85 },
  mid: { aspect: MID_ASPECT, width: 1024, quality: 85 },
};
const LEGACY = { maxWidth: 1024, quality: 85 };
// custom 版面的看板片：來源多為低解析舊照，768 寬已高於有效解析度
const PANEL = { width: 768, quality: 85 };
const SUPERSAMPLE = 2; // 先以 2× 取樣，再用 lanczos 縮小，避免鋸齒

/** 解 8×8 線性系統：把單位正方形 (u,v) 映到四角 → 3×3 homography（h33 = 1） */
function solveHomography(corners) {
  const uv = [
    [0, 0],
    [1, 0],
    [1, 1],
    [0, 1],
  ];
  const A = [];
  const b = [];
  for (let i = 0; i < 4; i++) {
    const [u, v] = uv[i];
    const [x, y] = corners[i];
    A.push([u, v, 1, 0, 0, 0, -u * x, -v * x]);
    b.push(x);
    A.push([0, 0, 0, u, v, 1, -u * y, -v * y]);
    b.push(y);
  }
  // Gaussian elimination with partial pivoting
  const n = 8;
  for (let c = 0; c < n; c++) {
    let p = c;
    for (let r = c + 1; r < n; r++) if (Math.abs(A[r][c]) > Math.abs(A[p][c])) p = r;
    if (Math.abs(A[p][c]) < 1e-12) throw new Error("degenerate corners (homography is singular)");
    [A[c], A[p]] = [A[p], A[c]];
    [b[c], b[p]] = [b[p], b[c]];
    for (let r = c + 1; r < n; r++) {
      const f = A[r][c] / A[c][c];
      for (let k = c; k < n; k++) A[r][k] -= f * A[c][k];
      b[r] -= f * b[c];
    }
  }
  const h = new Array(n).fill(0);
  for (let r = n - 1; r >= 0; r--) {
    let s = b[r];
    for (let k = r + 1; k < n; k++) s -= A[r][k] * h[k];
    h[r] = s / A[r][r];
  }
  return [...h, 1];
}

/** 四角需為凸四邊形且順時針（TL→TR→BR→BL，影像座標 y 向下） */
function validateCorners(id, corners) {
  if (!Array.isArray(corners) || corners.length !== 4) throw new Error(`${id}: corners must have 4 points`);
  for (const p of corners) {
    if (!Array.isArray(p) || p.length !== 2 || !p.every(Number.isFinite)) throw new Error(`${id}: bad corner ${JSON.stringify(p)}`);
    if (p.some((v) => v < -0.25 || v > 1.25)) throw new Error(`${id}: corner out of range ${JSON.stringify(p)}`);
  }
  for (let i = 0; i < 4; i++) {
    const [a, b, c] = [corners[i], corners[(i + 1) % 4], corners[(i + 2) % 4]];
    const cross = (b[0] - a[0]) * (c[1] - b[1]) - (b[1] - a[1]) * (c[0] - b[0]);
    if (cross <= 0) throw new Error(`${id}: corners not convex / not in TL,TR,BR,BL order`);
  }
}

/** inverse mapping + bilinear 取樣；超出來源範圍時夾到邊緣 */
function warp(src, sw, sh, corners, ow, oh) {
  const pix = corners.map(([x, y]) => [x * sw, y * sh]);
  const [a, b, c, d, e, f, g, h] = solveHomography(pix);
  const out = Buffer.alloc(ow * oh * 3);
  const maxX = sw - 1;
  const maxY = sh - 1;
  for (let j = 0; j < oh; j++) {
    const v = (j + 0.5) / oh;
    for (let i = 0; i < ow; i++) {
      const u = (i + 0.5) / ow;
      const w = g * u + h * v + 1;
      let x = (a * u + b * v + c) / w - 0.5;
      let y = (d * u + e * v + f) / w - 0.5;
      x = x < 0 ? 0 : x > maxX ? maxX : x;
      y = y < 0 ? 0 : y > maxY ? maxY : y;
      const x0 = Math.floor(x);
      const y0 = Math.floor(y);
      const x1 = x0 < maxX ? x0 + 1 : x0;
      const y1 = y0 < maxY ? y0 + 1 : y0;
      const fx = x - x0;
      const fy = y - y0;
      const i00 = (y0 * sw + x0) * 3;
      const i10 = (y0 * sw + x1) * 3;
      const i01 = (y1 * sw + x0) * 3;
      const i11 = (y1 * sw + x1) * 3;
      const o = (j * ow + i) * 3;
      for (let k = 0; k < 3; k++) {
        const top = src[i00 + k] + (src[i10 + k] - src[i00 + k]) * fx;
        const bot = src[i01 + k] + (src[i11 + k] - src[i01 + k]) * fx;
        out[o + k] = Math.round(top + (bot - top) * fy);
      }
    }
  }
  return out;
}

async function readRunFiles() {
  const ts = await fs.readFile(KANBAN_TS, "utf8");
  const files = [...ts.matchAll(/"(kb-\d+[^"]*\.(?:jpe?g|png|webp))"/gi)].map((m) => m[1]);
  if (files.length === 0) throw new Error("no run files found in src/data/kanban.ts");
  return files.map((file) => ({ id: file.match(/^kb-\d+/)[0], file }));
}

async function main() {
  const calibration = JSON.parse(await fs.readFile(CALIBRATION, "utf8"));
  const runs = await readRunFiles();
  await fs.mkdir(OUT_DIR, { recursive: true });

  const manifest = { aspect: TOP_ASPECT, midAspect: MID_ASPECT, runs: {} };
  let totalBytes = 0;
  const missing = runs.filter((r) => !calibration[r.id]).map((r) => r.id);
  if (missing.length) throw new Error(`missing calibration for: ${missing.join(", ")}`);

  // 依 id 排序，讓 manifest 穩定
  runs.sort((p, q) => Number(p.id.slice(3)) - Number(q.id.slice(3)));

  const written = new Set();

  /** 把照片中一個四邊形校正成 width × width/aspect 的 WebP */
  async function rectify(id, src, corners, aspect, width, quality, outName) {
    validateCorners(id, corners);
    const ow = width;
    const oh = Math.round(ow / aspect);
    const warped = warp(src.data, src.info.width, src.info.height, corners, ow * SUPERSAMPLE, oh * SUPERSAMPLE);
    const outFile = path.join(OUT_DIR, `${outName}.webp`);
    await sharp(warped, { raw: { width: ow * SUPERSAMPLE, height: oh * SUPERSAMPLE, channels: 3 } })
      .resize(ow, oh, { kernel: "lanczos3" })
      .webp({ quality })
      .toFile(outFile);
    written.add(`${outName}.webp`);
    totalBytes += (await fs.stat(outFile)).size;
    // 診斷：以照片像素估算的「表觀」比例（未校正透視，僅供比對）
    const [tl, tr, br, bl] = corners.map(([x, y]) => [x * src.info.width, y * src.info.height]);
    const dist = (p, q) => Math.hypot(p[0] - q[0], p[1] - q[1]);
    const apparent = (dist(tl, tr) + dist(bl, br)) / (dist(tl, bl) + dist(tr, br));
    console.log(`${outName.padEnd(8)} src ${src.info.width}×${src.info.height}  out ${ow}×${oh}  apparent w/h ${apparent.toFixed(3)}`);
    return { texture: `${PUBLIC_PREFIX}/${outName}.webp`, apparent };
  }

  for (const { id, file } of runs) {
    const cal = calibration[id];
    const input = sharp(path.join(SRC_DIR, file)).rotate().flatten({ background: "#000" }).removeAlpha();

    if (cal.slot === "custom") {
      // 舊版面：不使用上方大看板，改為 1–N 片自訂位置的看板（panels）
      if (!Array.isArray(cal.panels) || cal.panels.length === 0) throw new Error(`${id}: custom slot needs panels`);
      const src = await input.raw().toBuffer({ resolveWithObject: true });
      const panels = [];
      for (const [i, panel] of cal.panels.entries()) {
        for (const key of ["position", "aspect", "widthRatio", "lift"]) {
          if (panel[key] === undefined) throw new Error(`${id}: panel ${i} missing "${key}"`);
        }
        const suffix = String.fromCharCode(97 + i); // a, b, c…
        const { texture } = await rectify(id, src, panel.corners, panel.aspect, PANEL.width, PANEL.quality, `${id}-${suffix}`);
        panels.push({ position: panel.position, texture, aspect: panel.aspect, widthRatio: panel.widthRatio, lift: panel.lift });
      }
      manifest.runs[id] = { slot: "custom", hideTop: cal.hideTop !== false, panels };
    } else if (cal.slot === "legacy" && !cal.corners) {
      const outFile = path.join(OUT_DIR, `${id}.webp`);
      const { data, info } = await input.clone().jpeg({ quality: 100 }).toBuffer({ resolveWithObject: true });
      const w = Math.min(LEGACY.maxWidth, info.width);
      const h = Math.round((w * info.height) / info.width);
      await sharp(data).resize(w, h, { kernel: "lanczos3" }).webp({ quality: LEGACY.quality }).toFile(outFile);
      written.add(`${id}.webp`);
      totalBytes += (await fs.stat(outFile)).size;
      manifest.runs[id] = { slot: "legacy", texture: `${PUBLIC_PREFIX}/${id}.webp`, aspect: +(info.width / info.height).toFixed(4) };
    } else {
      const spec = SLOT[cal.slot] ?? (cal.slot === "legacy" ? SLOT.top : null);
      if (!spec) throw new Error(`${id}: unknown slot "${cal.slot}"`);
      const src = await input.raw().toBuffer({ resolveWithObject: true });
      const aspect = Number.isFinite(cal.aspect) ? cal.aspect : spec.aspect;
      const { texture, apparent } = await rectify(id, src, cal.corners, aspect, spec.width, spec.quality, id);
      const entry = { slot: cal.slot, texture };
      if (Number.isFinite(cal.aspect)) entry.aspect = cal.aspect;
      else if (cal.slot === "legacy") entry.aspect = +apparent.toFixed(4);
      if (cal.note) entry.note = cal.note;
      manifest.runs[id] = entry;
    }

    // 中段橫幅（藍色招牌上方那條）：每檔期各自校正，輸出 <id>-mid.webp
    if (cal.mid) {
      const src = await input.clone().raw().toBuffer({ resolveWithObject: true });
      const aspect = Number.isFinite(cal.mid.aspect) ? cal.mid.aspect : MID_ASPECT;
      const { texture } = await rectify(`${id}-mid`, src, cal.mid.corners, aspect, SLOT.mid.width, SLOT.mid.quality, `${id}-mid`);
      manifest.runs[id].mid = { texture, aspect };
    }
  }

  // 聯名對打：partner 指向另一檔期，取用它的貼圖與比例（3D 中並排顯示在第二面看板）
  for (const [id, cal] of Object.entries(calibration)) {
    if (!manifest.runs[id]) continue;
    if (cal.partner) {
      const other = manifest.runs[cal.partner.run];
      if (!other?.texture) throw new Error(`${id}: partner run "${cal.partner.run}" has no texture`);
      manifest.runs[id].partner = {
        texture: other.texture,
        aspect: other.aspect ?? (other.slot === "mid" ? MID_ASPECT : TOP_ASPECT),
        ...(cal.partner.label ? { label: cal.partner.label } : {}),
      };
    }
    if (cal.pairOf) manifest.runs[id].pairOf = cal.pairOf;
  }

  // 清掉這次沒有產出的舊貼圖（例如 slot 改成 custom 後留下的 <id>.webp）
  for (const name of await fs.readdir(OUT_DIR)) {
    if (name.endsWith(".webp") && !written.has(name)) {
      await fs.unlink(path.join(OUT_DIR, name));
      console.log(`removed stale ${name}`);
    }
  }

  await fs.writeFile(MANIFEST, JSON.stringify(manifest, null, 2) + "\n");
  console.log(`\n${written.size} textures → ${path.relative(ROOT, OUT_DIR)} (${(totalBytes / 1024 / 1024).toFixed(2)} MB)`);
  console.log(`manifest → ${path.relative(ROOT, MANIFEST)}`);
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
