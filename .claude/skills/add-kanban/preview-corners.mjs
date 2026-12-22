// 把 kanban-calibration.json 的四角畫在原始照片上，用來目視檢查。
// 用法（repo 根目錄）：node .claude/skills/add-kanban/preview-corners.mjs kb-32 /tmp/out.jpg
import fs from "node:fs";
import sharp from "sharp";

const [id, out] = process.argv.slice(2);
if (!/^kb-\d+$/.test(id ?? "") || !out) {
  console.error("usage: preview-corners.mjs <kb-id> <output.jpg>");
  process.exit(1);
}
const dir = "public/images/all-kanban";
const file = fs.readdirSync(dir).find((f) => f.startsWith(`${id}-`) || f.startsWith(`${id}.`));
const cal = JSON.parse(fs.readFileSync("src/data/kanban-calibration.json", "utf8"))[id];
if (!file || !cal) {
  console.error(`${id}: ${file ? "no calibration entry" : `no photo in ${dir}`}`);
  process.exit(1);
}

const quads = [
  [cal.corners, "red"],
  [cal.mid?.corners, "cyan"],
  ...(cal.panels ?? []).map((p) => [p.corners, "yellow"]),
].filter(([corners]) => corners);

const { data, info } = await sharp(`${dir}/${file}`).rotate().flatten({ background: "#000" }).png().toBuffer({ resolveWithObject: true });
const { width: w, height: h } = info;
const line = Math.max(2, w / 400);
const shapes = quads.map(([corners, color]) => {
  const pts = corners.map(([x, y]) => [x * w, y * h]);
  const labels = pts.map(([x, y], i) => `<text x="${x}" y="${y}" fill="${color}" stroke="black" stroke-width="${line / 2}" paint-order="stroke" font-family="sans-serif" font-weight="bold" font-size="${w / 25}">${i + 1}</text>`);
  return `<polygon points="${pts.join(" ")}" fill="none" stroke="${color}" stroke-width="${line}"/>${labels.join("")}`;
});
const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${h}">${shapes.join("")}</svg>`;
await sharp(data).composite([{ input: Buffer.from(svg) }]).jpeg({ quality: 88 }).toFile(out);
console.log(`${file} ${w}×${h} → ${out}`);
