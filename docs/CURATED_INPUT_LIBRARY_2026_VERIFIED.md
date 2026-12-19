# Lektio 沉浸式阅读器双语内容库总清单：西班牙语零基础起飞与英语中高级跃迁（2026 核验版）

- **文档日期**：2026-12-19
- **来源**：Google Drive《2026-12-19｜Lektio 西英双语分级内容库总清单（2026 核验版）》
- **用途**：Lektio 第一梯队（`es` + `en`）六级分级内容入库与排程真源

## 一、盘子总览

- **西班牙语（`es`）**：核心 **239 册**（另含 60+ 册警探/衍生扩展储备）+ **19 档核心播客** + **16 个 YouTube 频道**。重心铺在 **Beg 1 → Int 1（162 册）**，平滑穿越零基础到原生读物断层，在 **Beg 2 → Int 2** 释放英语同源词红利。
- **英语（`en`）**：核心 **234 册**（另含 240+ 册超长篇扩展储备）+ **20 档核心播客** + **19 个 YouTube 频道**（另含 2 个子频道）。**68%（159 册）**集中在 **Int 1 → Adv 1**，匹配 B1+→B2 起点直冲 C1。

## 二、已核验原生 XML RSS 直链（共 9 档，可直接接入 Lektio）

### 西班牙语（4 档）
1. **Chill Spanish Listening Practice**（Pre-Beg 1，355+ 集，免费音频，无官方全量逐字稿）：`https://anchor.fm/s/51d84fcc/podcast/rss`
2. **Español con Juan**（Int 1，周更海量库存）：`https://1001reasonstolearnspanish.com/feed/podcast/`（镜像：`https://espanolconjuan.blubrry.net/feed/podcast/`）
3. **Intermediate Spanish Podcast – Español Intermedio**（Int 1，**免费官网完整逐字稿**）：`https://media.rss.com/spanishwithcesar/feed.xml`
4. **How to Spanish Podcast**（Int 2，432+ 集，墨西哥口音）：`https://anchor.fm/s/10594f934/podcast/rss`

### 英语（5 档）
1. **99% Invisible**（Int 2，1,464 条，建筑/设计冷知识）：`https://feeds.simplecast.com/BqbsxVfO`
2. **This American Life**（Adv 1，**官网全集免费精准逐字稿**）：`https://www.thisamericanlife.org/podcast/rss.xml`
3. **The Rest Is History**（Adv 1，榜首历史八卦）：`https://feeds.megaphone.fm/GLT4787413333`
4. **Search Engine**（Adv 1，现代科技与生活奇问）：`https://feeds.megaphone.fm/search-engine`
5. **In Our Time**（Adv 1，BBC Radio 4 深度圆桌）：`https://podcasts.files.bbci.co.uk/b006qykl.rss`

## 三、双语错峰起跑路线

- **第 1–3 个月**：
  - 西语：`Pre-Beg 1 → Beg 1`（Dreaming Spanish / Fabulaudit 白板视频 70% + Policán / Wayside L1 + ¡Cuéntame!）
  - 英语：`Int 1 热身 → Int 2 破冰`（Diary of a Wimpy Kid 2–3 册提速 → Murderbot Diaries 前 4 部中篇（首部仅 160 页）+ 99% Invisible / Tom Scott）
- **第 4–9 个月**：
  - 西语：`Beg 2 → Int 1`（Perro Apestoso → Anna Kadabra 17 册 → Amanda Black 15 册全套配音 + Intermediate Spanish Podcast；全面开启边听边读补齐 28% 纯听力同源词盲区）
  - 英语：`Int 2 深耕`（Thursday Murder Club 5 册 + Jack Reacher 31 册窄读 + Darknet Diaries / Kurzgesagt / Practical Engineering）
- **第 10–18 个月**：
  - 西语：`Int 2`（同作者跳级 Universo Reina Roja 8 册 + CuriosaMente / Un Mundo Inmenso + How to Spanish）
  - 英语：`Adv 1 脱字幕`（Slough House 9 册 + The Expanse 9 册 + Mary Roach / Bill Bryson + This American Life / The Rest Is History；逐步关闭 L2 字幕）
- **第 18 个月起**：
  - 西语：`Adv 1`（Eduardo Mendoza + 遗忘书之墓 + Radio Ambulante / El Hilo 官方逐字稿精听，再启用 Petra Delicado & Bevilacqua y Chamorro 警探扩展池）
  - 英语：启用 Harry Bosch 26 册 / Discworld 41 册 + No Such Thing As A Fish / Acquired / LEMMiNO

## 四、核心核验提醒与缺口

1. **版权边界**：商业畅销书、漫画与出版社分级读物仅限个人合规购买或图书馆借阅（OverDrive/Libby）后本地导入 Lektio。
2. **YouTube 自动配音避坑**：部分西语顶流频道（如 Luisito Comunica）已开启自动配音（`Dubbed`），观看或拉取音轨时须手动切回原生西班牙语音轨。
3. **缺逐字稿播客补齐**：未开放免费逐字稿的播客与商业有声书，当前可用现有 `scripts/align_audio.py`（Whisper）；后续长音频批量对齐可评估 **Qwen3-ASR + Qwen3-ForcedAligner-0.6B**（短句 42.9 ms / 300s 音频 52.9 ms 偏移）。
4. **西语 C1 核心定额偏薄（15 册）**：读到 C1 时直接启用 Petra Delicado 与 Bevilacqua y Chamorro 两大警探扩展宇宙（各 10+ 册）。
5. **YouTube 架构印证**：报告确认服务端 `yt-dlp` 易触发 PO Token/IP 封锁，最优解正是「分级外链卡片 + 本地浏览器插件（`extension/youtube-subtitle-overlay.js`）按需拉取字幕」。
