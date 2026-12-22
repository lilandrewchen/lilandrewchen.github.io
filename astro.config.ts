import { defineConfig } from "astro/config";
import tailwindcss from "@tailwindcss/vite";

// 部署到 GitHub Pages — 主站（user root）配置：
//   repo 名稱必須是 <username>.github.io
//   網址：https://lilandrewchen.github.io/
// 預覽站（另一個 repo，例如 portfolio-preview）在 CI 設定 SITE_URL / BASE_PATH，
// 沒設定時一律回到主站的值，main 的部署不受影響。
// 不為了型別多裝 @types/node，直接從 globalThis 讀環境變數。
const env =
  (globalThis as { process?: { env: Record<string, string | undefined> } })
    .process?.env ?? {};

export default defineConfig({
  site: env.SITE_URL || "https://lilandrewchen.github.io",
  base: env.BASE_PATH || "/",
  output: "static",
  trailingSlash: "ignore",
  vite: {
    // @tailwindcss/vite 的 Plugin 型別與 Astro 內建的 Vite 版本略有差異，
    // 執行期完全相容，這裡以 cast 跳過 type-check。
    plugins: [tailwindcss() as unknown as never],
  },
});
