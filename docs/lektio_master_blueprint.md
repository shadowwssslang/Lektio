# Lektio 最终开发总纲（Master Blueprint）

* **状态**：唯一真源开发宪法（已整合 5 份研究报告并完成去芜存菁与冲突裁决）
* **服务规模**：首期稳健支持 **10–20 人**（站长 + 亲友熟人），底层预留无缝扩展至 **100+ 人** 的清晰边界
* **产品形态**：**Lektio 网站**（专注阅读 + 播客/纯听 + 词库/短语库大脑）+ **独立极简视频字幕插件**（直接挂在 YouTube 上，不把视频搬进网站，仅共享词库、短语库与弹药库）
* **技术底座**：Next.js（App Router）+ TypeScript + Tailwind CSS + Supabase（Postgres + Auth + RLS）+ Dexie.js v4，部署于海外 2 GB 无 GPU Linux VPS（Docker + Caddy）

## 一、产品定位、红线与代码铁律

### 1.1 一句话定位

**一座像纸质书一样安静、但后台装着顶尖语言学与 AI 引擎的私人多语种书房。**

### 1.2 六条不可违背的产品红线

1. **零闪卡队列**：永不做内置闪卡复习界面、每日强制复习任务与逾期红字计数器（也不做词汇页“回忆扫读浮层”）。
2. **零游戏化焦虑**：永不做排行榜、XP 积分、归零连胜火焰、断签警告与彩带弹窗。
3. **零语法术语与词典腔**：Layer 1 严禁词性缩写（`n.`/`v.`/`adj.`）、语法术语、斜杠 `/` 堆砌、`he or she`、`(from ...)` 原形补丁。
4. **零双语对照拐杖**：永不做自动展开的整段双语平行翻译，永不做常驻双语字幕（视频字幕拆至独立插件，支持自由切换：一直打开纯外语字幕 / 关掉字幕 / 关字幕按 `C` 键倒退 3 秒亮一下当前句 / 可选自适应关键词字幕）。
5. **零纯黑纯白与视觉污染**：日间暖白哑光棉纸（`#F7F4EC`）配柔和炭灰字（`#2A2723`）；夜间哑光暖炭（`#1C1B19`）配羊皮纸柔白（`#E2DDD3`）；**全站严禁 `#000`/`#FFF`、浅底纯黑块与满屏高饱和荧光高亮**；主强调色统一为编辑部松烟墨绿（`#2B5B52`）。
6. **零右侧固定词典栏**：所有查词必须在阅读画布内原地弹出（桌面端锚定气泡 / 手机端非模态底部抽屉）。

### 1.3 防屎山代码铁律

* **数据保真搬家**：现有内容库、已导入文章、账号与词汇数据通过一次性迁移脚本无损导入新表并校验总数。
* **代码只留一套**：在新 Git 分支中直接以新实现替换旧逻辑，**同步删除被替代的旧函数、旧组件、旧表引用与临时开关**，严禁长期保留“新旧两套并存”的分支代码。

## 二、视觉设计系统与精简交互规范

### 2.1 Design Tokens（直接写入 `globals.css`，兼容 Tailwind v3 / v4）

> 若当前项目为 Tailwind v3，无需强行升级 v4，直接使用下列 CSS Variables 并映射到 `tailwind.config` 即可获得 100% 一致的视觉效果。

```css
:root {
  color-scheme: light;
  /* 4-Tier Warm Matte Cotton Paper */
  --bg-canvas: #F7F4EC;
  --bg-card: #FCFBF7;
  --bg-overlay: #FEFDF9;
  --bg-subtle: #EFEBE1;
  --border-subtle: #E4DDD0;
  --border-strong: #948C7E;

  /* 3-Tier Editorial Ink */
  --text-primary: #2A2723;
  --text-secondary: #59544C;
  --text-muted: #6B655B;

  /* Single Editorial Accent (Botanical Pine Ink) */
  --accent: #2B5B52;
  --accent-hover: #224A42;
  --accent-text: #F9F7F1;
  --accent-soft: #E3EDE9;

  /* Dual-Channel Vocabulary Marking (Low Chroma, No Neon) */
  --vocab-new-line: #466F92;     /* L0 新词：1.5px dashed 虚线 */
  --vocab-new-bg: #EBF0F4;
  --vocab-l1-line: #9A6720;      /* L1 初识：1.75px solid 实线 */
  --vocab-l1-bg: #F3EBD8;
  --vocab-l2-line: #AE813B;      /* L2 渐熟：1.25px solid 淡实线 */
  --vocab-l2-bg: #F6F1E4;
  --vocab-l3-line: #C8B899;      /* L3 临毕业：1px dotted 微痕无底 */
  --vocab-mwe-rail: #787063;     /* MWE 短语底轨（实线连续 / 虚线非连续） */
  --vocab-ff: #9E3B42;           /* 假朋友微标（强制配 ≠ 符号） */
  --vocab-ff-bg: #F6E8E8;

  /* Semantic Status */
  --success: #316348; --success-bg: #E5EFE8;
  --warning: #915C18; --warning-bg: #F5ECDC;
  --danger: #9E3A36;  --danger-bg: #F6E7E6;

  /* Elevation & Motion */
  --shadow-card: 0 1px 2px rgba(42, 39, 35, 0.04);
  --shadow-popover: 0 8px 24px -4px rgba(42, 39, 35, 0.10), 0 2px 6px rgba(42, 39, 35, 0.05);
  --ease-snap: cubic-bezier(0.2, 0, 0, 1);
  --dur-micro: 120ms; --dur-overlay: 180ms; --dur-drawer: 240ms;
}

.dark {
  color-scheme: dark;
  --bg-canvas: #1C1B19;
  --bg-card: #23211E;
  --bg-overlay: #2B2925;
  --bg-subtle: #272521;
  --border-subtle: #36332E;
  --border-strong: #746E64;

  --text-primary: #E2DDD3;
  --text-secondary: #BEB8AD;
  --text-muted: #A49E93;

  --accent: #8AC4B4;
  --accent-hover: #9ED1C3;
  --accent-text: #17221F;
  --accent-soft: #23332E;

  --vocab-new-line: #83ACC9; --vocab-new-bg: #222930;
  --vocab-l1-line: #D0A259;  --vocab-l1-bg: #2C261D;
  --vocab-l2-line: #A68148;  --vocab-l2-bg: #24211B;
  --vocab-l3-line: #665A45;
  --vocab-mwe-rail: #9A9285;
  --vocab-ff: #E58F97;       --vocab-ff-bg: #322325;

  --success: #8BC4A1; --success-bg: #202E26;
  --warning: #E0AF64; --warning-bg: #30281B;
  --danger: #E68D87;  --danger-bg: #332221;
  --shadow-card: none;
  --shadow-popover: 0 12px 32px rgba(10, 10, 9, 0.45), inset 0 1px 0 rgba(226, 221, 211, 0.05);
}
```

### 2.2 排版与双端外壳

* **当前主力聚焦**：优先把**英语 + 西班牙语**做到极致（默认衬线 `'Literata', 'Source Serif 4', Georgia, serif`，可选无衬线 `'Inter', system-ui, sans-serif`，字号默认 `19px`、行高 `1.65`、桌面行宽 `66ch`）；全站使用 CSS 逻辑属性（`ms-*`/`me-*`/`text-start`）为未来扩语种预留兼容。
* **双端外壳（网站不再内嵌视频库）**：桌面端左侧极简栏（220px：今日书房 / 书库 / 纯听 / 词汇，底部锚定弹药库与设置）；移动端底部 Tab Bar（≤5 项，高 `56px + safe-area`）；进入阅读器或闭眼纯听页时**完全卸载主导航**。
* **精简版设置页（面向 10–20 人共享站点）**：
  * 保留 4 个干净分组：① 外观与排版（日/夜/跟随、字体、字号、行高、栏宽、词标样式）；② 学习节奏（当前语种、冲刺/保底目标、西语英语已知词回退开关、自然毕业阈值、认知余温开关）；③ 查词与纯听（默认发音/自动朗读、假朋友与同源提示、弹药库 3–5 槽上限、纯听护眼暗底）；④ 同步与数据主权（同步状态/立即同步、全量导出 CSV/JSON、LingQ 导入入口、危险区二次确认重置）。
  * **砍掉**：普通用户无需配置的 API Key、模型路由、216 MB 词典包手动下载、TTS 引擎选择、快捷键录制器与 `⌘K` 命令面板。
  * **仅管理员账号可见**：轻量「站点管理」面板（生成/停用邀请码、将文章发布至全站共享书库、查看全站与分用户今日 AI 用量）。

### 2.3 统一无冲突快捷键与移动端手势

* **全局**：`Esc` 逐层关闭浮层并返焦；`Shift+P` 打开/关闭弹药库；所有键盘监听必须内置 **输入域隔离 + Safari CJK IME 组合态守卫**（`isComposing || keyCode === 229`）。
* **阅读器**：`H` 循环切换词标（标准 → 仅半熟 → 纯净无痕）；`A` 打开 `Aa` 快速排版浮层；`O` 切换日/夜主题；`←`/`→` 切换相邻词元。
* **查词浮层打开时**：`E` 展开/收起 Layer 2；`R` 重播发音；`K` 标为已掌握（附 10 秒可撤回 Toast）；`1`/`2`/`3` 设 L1–L3；`P` 装入聊天弹药库。
* **独立视频字幕插件（YouTube 端）**：`Space` 播停；`S` 自由切换字幕模式（一直打开纯外语字幕 / 关掉字幕 / 可选自适应关键词字幕）；`C` 倒退 3 秒并临时亮出当前句（播完自动隐去）；`[`/`]` 上下句；点词自动暂停弹出上下文释义，关掉自动续播。
* **纯听模式（网站 & 手机 PWA）**：`Space` 播停；`[`/`]` 上下句；`L` 单句循环；`B` 盲听标记待查；`F` 切入/退出闭眼纯听。
* **手机端核心防坑**：
  * 彻底放弃手指横拖选短语，改为单击首词弹出非模态底部抽屉后，用抽屉顶栏 **`[← 扩左]` `[扩右 →]`** 单手拇指微调边界；词元声明 `-webkit-touch-callout: none; user-select: none`。
  * **彻底禁用滚动自动标白**：仅在正常驻留速度（≤390 WPM）下为已有黄词记一次隐式跳过；新蓝词统一在章末手动一键标白（带 10 秒撤回）。

## 三、查词 3.0 与全站共享预热架构

### 3.1 两层释义结构（V3.0 JSON 契约）

* **Layer 1（默认折叠 · 0.5 秒扫完）**：当前句唯一一句直白人话（`context_meaning`，≤24 汉字或极简英语桥接）+ 一键原生发音 + 条件假朋友微标（`≠`）+ 西语附着代词微注（如 `dímelo` → `告诉我它`）。
* **Layer 2（按需展开）**：
  * `word_type`: `"monosemous"` | `"polysemous"` | `"homonymous"`
  * `monosemous`（单义具体词）：Layer 2 留空，绝不硬编。
  * `polysemous`（多义词）：1 句 `core_image`（核心意象大框架）+ 2–4 条自然 `branches`（高亮当前句命中分支）+ 1–2 个高频 `collocations` + 1 行 ≤4 词 `brothers`（意象/同根兄弟词，用本地词库标出已知旧词 `●`）。
  * `homonymous`（无关同形词，如 `bat`、`llama`）：严禁强行编造伪统一意象，只围绕当前语境义项展开，并在 `other_homonyms` 单行提示其他无关同形词。
* **西语英语已知词库回退网关**：西语查词若计划用英文过桥，必须核对英文释义中的实词均在当前用户英语已掌握（Known）词库内，否则自动无感回退中文。

### 3.2 三级混合低成本路由（全站与字幕插件共用）

1. **Tier 0（浏览器本地 0ms）**：命中 Dexie / 内存缓存立即渲染。
2. **Tier 1（按篇并发预热 + 共享 `schema_l2_cache`）**：
   * **离线静态包**：先在 Windows 本机用便宜模型跑 **200 词小样**人工验收口径，确认无误后再批量预生成 1–2.5 万高频英/西词元灌入全局 `schema_l2_cache`。
   * **新文导入预热**：将本篇 60–100 个目标生词/黄词切分为 **35–40 词/片**（2 路并发），携带 `id`（分片内整数）+ `w`（原表面形）+ 3 句上下文与标题 + Layer 2 分支锚点发给 `LLMProvider`（强制关闭思考模式）；返回后经 **4 规则确定性 TS 校验器**（核验 `id`/`w` 一致、缺漏检查、分支号合法、正则拦截词性缩写与多斜杠堆砌），仅对失败词做极小重试。
3. **Tier 2（服务端只读精简 SQLite 0ms 兜底）**：
   * 未预热、断网或触及用户每日 AI 软上限时，无缝降级至 VPS 全局单例只读精简版 `ecdict_min.sqlite`（英）与 `kaikki_es_min.sqlite`（西），永不报错断流。
   * 英语/西语词形还原：纯 TS + 只读 SQLite（ECDICT `exchange` + Kaikki `form_of` + RAE 西语附着代词三阶剥离规则），**2 GB VPS 严禁运行 Python/spaCy**。

## 四、10–20 人共享 + 可扩容数据底座（Supabase Postgres）

### 4.1 共享本体 vs 个人隔离（防 500 MB 免费库膨胀）

全站表严格分为两层，所有用户私有表强制开启 **RLS（`user_id = auth.uid()`）**：

1. **全站共享层（全员只存 1 份，越多人用越省钱）**
   * `lexemes`：`id`（`{lang}:{canonical}:{homograph_idx}`）、`lang`、`kind`（`lemma` | `mwe_contiguous` | `mwe_discontinuous`）、`canonical_form`、`display_form`、`root_group_id`、`cognate_en_id`、`is_false_friend`、`freq_rank`。
   * `surface_lemma_map`：`(lang, surface_lower, pos_hint)` → `lexeme_id` + `clitic_meta`。
   * `schema_l2_cache`：`lexeme_id`（主键）、`word_type`、`core_image`、`branches`、`collocations`、`other_homonyms`、`brothers`、`cognate_bridge`、`model_ver`。
   * `lookup_cache`：`(lang, lexeme_id, sentence_hash)` → `surface_form`、`branch_id`、`gloss_zh`、`gloss_en`、`clitic_hint`、`source`。
   * `documents`：`id`、`owner_id`（共享书库为 `NULL` 或管理员 ID）、`is_public`（`BOOLEAN`，**共享精选文章全站只存 1 份正文**）、`lang`、`title`、`series_id`、`topic_cluster`、`media_type`（`article | epub_chapter | podcast | audiobook`）、`source_url`、`audio_url`、`audio_r2_key`（预留）、`word_count`、`clean_text`、`sentences_json`、`tokens_json`（紧凑元组数组，TOAST 自动压缩）、`mwe_spans_json`（独立短语坐标覆盖层）、`prewarm_status`。

2. **用户隔离与多人治理层（严格 RLS）**
   * `user_profiles`：`user_id`、`role`（`'admin' | 'member'`）、`invited_by_code`、`daily_prewarm_limit`（默认 5 篇/天）、`daily_ai_lookup_limit`（默认 100 次/天）、`onboarding_done`、`preferences_json`。
   * `invite_codes`：`code`（主键）、`max_uses`、`used_count`、`disabled`、`created_at`。
   * `user_document_progress`：`(user_id, doc_id)` → `progress_sent_idx`、`progress_audio_s`、`last_hook_sentence`、`is_archived`、`last_opened_at`、`completed_at`、`sync_seq`。
   * `user_lexeme_states`：`(user_id, lexeme_id)` → `lang`、`status`（`new | learning | known | ignored`）、FSRS-6 字段（`fsrs_d`, `fsrs_s`, `last_exposure_at`, `last_rating`, `lapses`, `exposures_total`）、`cd_doc_count`、`recent_doc_ids`（限最近 8 篇）、`painless_skip_streak`、`graduation_ready`、`known_surface_forms`、`user_note`、`sync_seq`。
   * `output_pocket_items`：`(user_id, id)` → 3–5 槽位聊天弹药库（`lexeme_id`, `expression`, `gloss`, `source_sentence`, `used_in_chat_at`）。
   * `user_daily_stats`：`(user_id, lang, stat_date)` → `words_read`, `listen_minutes`, `lexemes_graduated`, `forms_graduated`, `mode_used`（`sprint | maintenance | reserve`）。

### 4.2 面向未来 100+ 人的 2 个轻量抽象口子

* **`LLMProvider` 抽象**：集中管理当前 DeepSeek/Gemini 密钥、关闭思考参数、超时熔断与用户每日软限流计数；接口预留 `optionalUserApiKey`，未来开放给更多人时只需开启“自带 Key”选项即可无痛切换。
* **`StorageProvider` 抽象**：音频与媒体读写统一走接口，首期直连原站/外链，未来无缝切至 Cloudflare R2（10 GB 免费、零出站流量费）。

## 五、科学学习闭环与 2 GB VPS 安全运行边界

### 5.1 零闪卡核心机制

* **Token 级真实生词密度**：$\rho_d = N_{\text{new+learning}} / N_{\text{total\_words}}$（剔除纯数字），黄金扩词区 `4.5%–5.5%`，流利度区 `<2.0%`。
* **首页「今日 1+2 推荐位」+ 双档开关**：冲刺档（`+20 Known` · 约 25 分钟）与保底档（`+5 Known` · 约 7 分钟），综合排序融合真实密度（0.35）+ FSRS-6 衰减窗口 $R \in [0.65, 0.88]$ 命中分（0.35）+ 窄读延续（0.18）+ 时长匹配（0.12）。
* **缓降动能环**：14 日 EWMA（$\lambda = 0.85$）+ 每月 2 天休整缓冲，绝不归零。
* **跨会话认知余温条**：半读重开或断更 4 天回归时顶部淡显 2–3 个直白释义词（无考问、滚动即隐，每日最多 1 次）。
* **章末一键落墨标白**：连续跨 3 篇不同文章无痛跳过且 FSRS-6 $S \ge 14$ 天的黄词，章末轻量提示一键标白（可单移出）。
* **新用户 10 秒引导**：注册后 1 步选语种与当前手感（刚起步 / 能读短文 / 能读原版书），立即匹配共享书库起步文章；老玩家一键跳至 LingQ 双通道迁入（保留 9,029 已知词形 + 192 万词历史基线 + 双口径显示）。

### 5.2 2 GB VPS 防爆内存边界（支持 10–20 人并发）

* **浏览器端（Dexie.js v4 + 内存 Map）**：承载 0ms 正文染色、查词、标白、推荐排序与约 180 行单调游标增量同步（多标签 `navigator.locks` 单 Leader + 字段级防覆盖合并）。
* **2 GB VPS（Next.js standalone + Caddy）**：仅做薄网关、全局单例只读 SQLite 兜底、以及**全局并发上限为 2–3 的轻量内存队列**（防多人同时导入预热打爆内存）；配置 `NODE_OPTIONS="--max-old-space-size=512"`、关闭 sourceMaps、严禁在 VPS 本地跑 `next build` 或 Python；每 3 天跑一次 Supabase 防休眠心跳 + 每周 `pg_dump` 备份。
* **Windows 11 本机 CLI**：仅承担离线一次性批任务（LingQ 迁入、SQLite 剪枝、Layer 2 200 词小样与全量预生成、未来音频对齐），随时关机不影响任何在线用户。

## 六、分阶段落地路线（本地新分支先跑通，干净替换零屎山）

### Step 1：视觉换血 + 多人干净底座 + 查词 3.0 预热

1. 切新分支，导入新 Design Tokens（暖棉纸 + 松烟墨绿，清掉全站浅底纯黑块）与精简双端外壳/设置页。
2. 落地新版 Supabase 表结构（含共享 `documents.is_public`、`user_document_progress`、`invite_codes`、`user_profiles` 限流与管理员位、`schema_l2_cache`），执行一次性脚本把现有内容与词库无损迁入，**删除旧查词与旧表死代码**。
3. 落地 `LLMProvider`（并发限流队列 + 按用户每日软限流 + 35–40 词并发 JSON 预热 + 4 规则校验器）与只读精简 SQLite 0ms 兜底。
4. 完成新用户 1 步引导、邀请码注册与 LingQ 9,029 词双通道无损迁入。

### Step 2：Local-First + 科学阅读引擎

1. 上线 `Dexie.js v4` + 内存热 Map + 单调游标增量同步与多端冲突合并。
2. 上线 Token 级真实生词密度筛选、首页「今日 1+2」+ 冲刺/保底开关 + 缓降动能环。
3. 上线 FSRS-6 隐式状态更新、西语 RAE 附着代词剥离 + 英语已知词库回退网关、MWE 短语底轨覆盖层、章末一键标白与 3–5 槽聊天弹药库。

### Step 3：独立极简 YouTube 字幕插件 + 移动端纯听硬化

1. **独立极简浏览器扩展（类似极简版 Language Reactor）**：直接挂在原版 YouTube 上（不把视频搬进网站），自由切换「一直开纯外语字幕 / 关掉字幕 / 关字幕按 `C` 键倒退 3 秒亮一下当前句 / 可选自适应关键词字幕」；点击单词/短语调用 `lektio.top` 上下文查词（自动暂停、关掉续播），**仅共享词库、短语库与聊天弹药库**。
2. 网站端闭眼纯听模式（单 `<audio>` 实例 + 锁屏 MediaSession）+ 手机端非模态底部抽屉 + `[← 扩左] [扩右 →]` 单手短语微调 + 禁滚动自动标白。
3. 按需接入 `StorageProvider`（Cloudflare R2）与有声书强制对齐。

## 七、12 条上线验收门禁（Anti-Clutter Checklist）

1. 静态扫描零 `#000`/`#FFF`/`bg-black`/`bg-white`/`text-black`/`text-white`；全站无浅底纯黑块。
2. 所有词汇淡染彩度极低，默认靠双通道几何形态（虚线/实线/微点/底轨/`≠`）区分，色盲/灰度屏仍可辨识。
3. 全站无闪卡队列、无逾期红字、无 XP/排行榜/归零连胜/彩带弹窗。
4. 桌面阅读器无右侧固定词典栏；查词原地弹出且不遮挡原句。
5. 首页严格仅渲染 `1+2` 推荐卡；弹药库严格锁定 3–5 槽硬上限；手机底栏 ≤5 项。
6. 全部键盘快捷键带输入域隔离与 Safari CJK IME 守卫；所有可逆操作附 10 秒可撤回 Toast。
7. 手机端无横拖选词冲突，且彻底禁用滚动自动标白。
8. 10–20 人共享书库正文仅存 1 份，用户私有表严格 RLS 隔离，邀请码与每日 AI 软限流生效且超额无感降级本地词典。
9. `next build`（本机或 CI）零报错，无残留新旧双轨死代码。
10. 未配置或关闭思考模式（`enable_thinking: false`）已实测通过，Layer 1 无词性缩写与多斜杠。
11. 现有内容库、导入课文与 LingQ 9,029 词资产迁入前后条数 100% 核对一致。
12. 2 GB VPS 峰值内存稳压在 1.1 GB 以下，多用户同时导入排队不 OOM。