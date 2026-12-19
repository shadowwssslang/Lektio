# Antigravity 交接清单（Lektio V4 上线与内容扩充）

- **代码仓库**：`C:\Users\Lenovo\Documents\Lektio_Code`
- **当前分支**：`feat/clean-v4`（生产 `main` 分支保持不动，随时可回滚）
- **已完成并验证通过的功能**：
  - V3.4 查词与 ES/IT 引擎（Known 英文桥接、缩合词拆分、`[≠ ...]` 假朋友提醒、零语法术语、默认 1.0x 发音）
  - Step 2 科学引擎（Dexie 本地库、FSRS-6、`Today 1+2` 首页推荐、Output Pocket）
  - 6 语言全量 i18n（`en` / `zh-CN` / `zh-TW` / `es` / `it` / `ja`）
  - 精准逐句音频对齐链路（`scripts/align_audio.py` + `scripts/align_curated_audio.py` + `/api/audio/align`）
  - LingQ 同款划词体验（自动补全词边界、松手直出译文、连续蓝框短语胶囊、双条骨架屏加载态）
  - 新用户 10 秒引导弹窗（`OnboardingCard` 已接入 `LibraryView` + 持久化 `onboarding_done`）与阅读器首次轻引导条（6 语言，`localStorage` 永久关闭）

## 硬性架构红线（Antigravity 执行期间严禁违反）

1. **严禁**合并 `wip/v4-parts-bin`，严禁恢复 `Warm Paper (#F7F4EC)` / `Botanical Pine Ink (#2B5B52)` 旧 token。
2. Next.js 16.5.2 已启用 `cacheComponents`：**严禁**在任何 API 路由添加 `export const dynamic = "force-dynamic"`。
3. 严禁修改、删除或强推生产 `main` 分支，直到 Vercel 预览域名完整验收通过。
4. Windows 11 PowerShell 5.1 命令统一使用 `;` 分隔与 `npm.cmd` / `npx.cmd`，文本统一 UTF-8 无 BOM；严禁打印或提交 `.env` 密钥。

## 待 Antigravity 接手执行的任务（按顺序）

### 1. 搬书与搬播客入库（扩充精选内容库）
- **优先读 `docs/CURATED_INPUT_LIBRARY_2026_VERIFIED.md`**（已从 Google Drive 同步，含 **9 档已核验原生 XML RSS 直链**：西语 4 档、英语 5 档，及西语 239 册 / 英语 234 册分级清单）。
- 首批先导入 9 档已核验免费播客 RSS（尤其是带官方逐字稿的 `Intermediate Spanish Podcast`、`This American Life`），再按 `docs/CURATED_INPUT_LIBRARY.md` 与 `docs/CURATED_LIBRARY_3X_IDEA.md` 扩充 `data/curated-courses/`（保留合法 MP3 `audioUrl` 与干净正文并去重）。
- **避坑**：部分西语 YouTube 频道（如 `Luisito Comunica`）已开启自动配音（`Dubbed`），抓音轨或观看时须切回原生西班牙语。

### 2. 精选音频批量精准预对齐（上线 Vercel 前执行）
- Vercel 无本地 Python/Whisper 环境，需在本地提前生成时间戳缓存：
  ```powershell
  cd "C:\Users\Lenovo\Documents\Lektio_Code"; python scripts/align_curated_audio.py --all
  ```
- 对齐结果会自动写入 `data/audio-timestamps/<sha256>.json`（`_last_error.log` 已在 `.gitignore` 中排除），完成后随分支提交。

### 3. Supabase 数据库升级与 Vercel 免费版部署
- 在 Supabase SQL Editor 执行 `supabase/migrations/20261218_v4_master_upgrade.sql`（升级 V4 表结构、RLS 与 `user_profiles.onboarding_done`）。
- 运行 `npm.cmd run build` 确认 0 报错后，将 `feat/clean-v4` 推送至 GitHub 远端。
- 在 Vercel 免费版导入仓库、配置环境变量（Supabase URL/Anon Key、DeepSeek/Gemini Key 等），先用 Preview URL 实测登录、查词、划词、音频对齐与 ES/IT 课文。
- 实测无误后，再将 `lektio.top` DNS 切至 Vercel（保留 Contabo VPS 备份 `C:\Users\Lenovo\Desktop\Lektio_VPS_Backup\` 至少 7 天）。

### 4. 导入 LingQ 历史活跃与学习记录
- 将用户在 LingQ 上的历史活跃统计、每日学习记录与已有词汇导出数据，无损导入到当前 Lektio 账户对应的统计表与词库（核对总已知词数与历史阅读词数前后一致）。

### 5. 主站稳定后的扩展联调
- 独立 YouTube 实时字幕插件（`extension/youtube-subtitle-overlay.js`）初版已写好并注册至 `manifest.json`（1.4.0）；主站切到 `https://lektio.top` 后，实测点击查词、划词翻译与 `S/C/[/]` 快捷键，并接通「加入生词队列」批量同步回 Lektio 云端词库的 API。
