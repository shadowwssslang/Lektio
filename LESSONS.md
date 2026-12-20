# Lektio LESSONS（踩坑与硬规则速查）

开工前先读一遍；每次修完易复发 bug 后追加 1 行：`- [日期] 问题 → 以后怎么做`。

- [2026-12-19] Windows PowerShell 5.1 不支持 `&&` 且易遇脚本策略拦截 → Node 命令用 `npm.cmd`/`npx.cmd`，串联命令用 `;`，文本文件一律 UTF-8 无 BOM。
- [2026-12-19] Next.js 16.5.2 开启了 `cacheComponents` → 所有 API 路由禁止写 `export const dynamic = "force-dynamic"`。
- [2026-12-19] 废弃分支与旧配色风险 → 严禁合并 `wip/v4-parts-bin`（`0ae5c57`），严禁引入 Warm Paper（`#F7F4EC`）、Botanical Pine Ink（`#2B5B52`）或 `bg-pine`/`bg-paper` token。
- [2026-12-19] UI 文案与跨语种桥接 → 界面和提示词禁止出现语法术语及内部标签（`大框架`/`Core Concept`）；ES/IT→EN 动态桥接仅检查 Known（`status = 5`）。
