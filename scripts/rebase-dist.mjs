// 預覽站專用：網站部署在子路徑（例如 /portfolio-preview/）時，
// 把 dist/ 裡寫死的根路徑（content 裡的 "/images/..."、"/works/..."）補上 BASE_PATH。
// 主站 BASE_PATH 是 "/"，這支腳本什麼都不做。
// 用法：BASE_PATH=/portfolio-preview node scripts/rebase-dist.mjs
import fs from "node:fs/promises";
import path from "node:path";

const base = (process.env.BASE_PATH || "/").replace(/\/$/, "");
if (!base) {
  console.log("BASE_PATH is root, nothing to rebase");
  process.exit(0);
}

const dist = path.resolve("dist");
const attr = /\b(src|href|data-src|data-full|poster)=(["'])\/(?!\/)/g;
const cssUrl = /url\((["']?)\/(?!\/)/g;
const already = (s, i) => s.startsWith(base.slice(1) + "/", i) || s.startsWith(base.slice(1) + '"', i);

async function* walk(dir) {
  for (const entry of await fs.readdir(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) yield* walk(full);
    else if (/\.(html|css)$/.test(entry.name)) yield full;
  }
}

let files = 0, edits = 0;
for await (const file of walk(dist)) {
  const text = await fs.readFile(file, "utf8");
  const rewrite = (match, ...groups) => {
    const offset = groups.at(-2), whole = groups.at(-1);
    if (already(whole, offset + match.length)) return match;
    edits++;
    return match.slice(0, -1) + base + "/";
  };
  const next = text.replace(attr, rewrite).replace(cssUrl, rewrite);
  if (next !== text) {
    files++;
    await fs.writeFile(file, next);
  }
}
console.log(`rebased ${edits} paths in ${files} files under ${base}/`);
