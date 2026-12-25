import type { UILocale } from "./types";

export const LINEAGE_LINKS = {
  shawney: "https://space.bilibili.com/323794482",
  steveKaufmann: "https://www.youtube.com/c/Thelinguist/videos",
  lingq: "https://www.lingq.com/zh-tw/learn-languages-like-steve-kaufmann/",
  krashen:
    "https://www.sdkrashen.com/content/books/principles_and_practice.pdf",
  paulNation:
    "https://www.wgtn.ac.nz/lals/resources/paul-nations-resources/paul-nations-publications/publications/documents/my-ideal-vocabulary-teaching-course.pdf",
  huNation2000:
    "https://www.wgtn.ac.nz/lals/resources/paul-nations-resources/paul-nations-publications/publications/documents/2000-hu-density-and-comprehension.pdf",
  uchihara2019:
    "https://www.semanticscholar.org/paper/The-Effects-of-Repetition-on-Incidental-Vocabulary-Uchihara-Webb/2e6da523facae1bcc05a58b404af52ed1c7a618c",
  webbChang2012: "https://utppublishing.com/doi/abs/10.3138/cmlr.1204.1",
  nation2014: "https://files.eric.ed.gov/fulltext/EJ1044345.pdf",
  cepeda2006: "https://pubmed.ncbi.nlm.nih.gov/16719566/",
  roedigerKarpicke2006: "https://pubmed.ncbi.nlm.nih.gov/16507066/",
  bakerParadox1987:
    "https://www.researchgate.net/publication/232495107_Putting_names_to_faces",
  qianDepth2002:
    "https://www.researchgate.net/publication/249870139_Evaluation_of_an_in-depth_vocabulary_knowledge_measure_for_assessing_reading_performance",
  nationKnowingWord2004:
    "https://www.wgtn.ac.nz/lals/resources/paul-nations-resources/paul-nations-publications/publications/documents/2004-intensive-reading.pdf",
} as const;

export interface LineageLinkItem {
  label: string;
  href: string;
  meta: string;
  paras: string[];
}

export interface LineageReasonItem {
  question: string;
  answer: string;
}

export interface LineageExperimentItem {
  kicker: string;
  title: string;
  href: string;
  meta: string;
  story: string;
  inLektio: string;
}

export interface LineageStrings {
  navLabel: string;
  backHome: string;
  kicker: string;
  title: string;
  subtitle: string;
  openingParas: string[];
  guidesHeading: string;
  guidesIntro: string;
  guides: LineageLinkItem[];
  lingqHeading: string;
  lingqParas: string[];
  lingqLinkLabel: string;
  lingqLinkMeta: string;
  designHeading: string;
  designIntro: string;
  reasons: LineageReasonItem[];
  researchHeading: string;
  researchIntro: string;
  inLektioLabel: string;
  experiments: LineageExperimentItem[];
  scholarsHeading: string;
  scholarsIntro: string;
  scholars: LineageLinkItem[];
  empiricalNote: string;
  boundaryNote: string;
  colophon: string;
}

const ZH_CN_LINEAGE: LineageStrings = {
  navLabel: "致谢与谱系",
  backHome: "返回首页",
  kicker: "COLOPHON & LINEAGE · 后记",
  title: "致谢与谱系",
  subtitle: "一个好用的语言阅读空间，从来不是凭空长出来的。",
  openingParas: [
    "最开始学外语的时候，我也和绝大多数人一样，老老实实背单词、记语法。可背了就忘，尤其是背多了以后，每天打开软件待复习的数字越滚越大，前面刚背过的词，一放到真实文章里还是像陌生人一样。那种“明明每天都在花时间，却好像一直在原地打转”的感觉，真的让人非常焦虑。",
    "后来实在受不了了，我就跑去网上到处找别的方法，想知道是不是自己哪里学错了。就是那时候，我刷到了罗肖尼。听他把二语习得和“可理解输入”用特别实在的话讲出来，我才突然松了一口气——原来不是我记性差，是孤立背词和抠语法这条路，本来就很容易把人卡死。",
    "Lektio 不是什么“独家学习黑科技”，背后也没有什么秘密算法。它只是我走出那个焦虑循环之后，顺着罗肖尼、Steve Kaufmann 和 LingQ 的光，回头给自己搭的一个现代、顺手又好玩的外语阅读空间。这一页就像书末的长后记，想把一路帮过我的人、工具和几篇特别打动我的实证研究，老老实实地记下来。",
  ],
  guidesHeading: "先说引路人",
  guidesIntro:
    "在真正敢放下题海、直接去读整本外语书之前，我其实挺心虚的——总怕“不背单词不刷语法，真的不会耽误事吗？”是下面这两位分享者，用各自很多年的亲身经历，帮我把心放回了肚子里。",
  guides: [
    {
      label: "罗肖尼（Shawney）",
      href: LINEAGE_LINKS.shawney,
      meta: "Bilibili 频道",
      paras: [
        "中文互联网上聊语言学习的视频很多，但罗肖尼让我印象特别深的一点是“清醒”和“不贩卖焦虑”。他很少用夸张的标题党许诺你“三十天速成”，反而是很坦诚地把我们从小习惯的那一套——先背完词、再啃透语法、最后才敢开口或阅读——一层层拆开来看为什么往往走不通。",
        "很多二语习得的常识本来并不玄乎，只是平时被太多应试话术盖住了。是他的视频，让我第一次理直气壮地相信：读自己感兴趣的东西、听懂个大概就继续往下走，本来就是学语言最正经、也最省力气的路。",
      ],
    },
    {
      label: "Steve Kaufmann",
      href: LINEAGE_LINKS.steveKaufmann,
      meta: "YouTube · Thelinguist",
      paras: [
        "如果说罗肖尼帮我理清了道理，那 Steve Kaufmann 就是那个活生生的例证。一个用几十年时间学了二十多门语言的老人，在镜头前总是笑呵呵地重复同一句话：你不需要等到“准备好了”才开始，也不用把今天忘了几个词看得那么重。",
        "听他聊怎么从一本历史书、一段播客开始啃一门陌生语言，你会突然松一口气——原来学语言不用那么苦大仇深。真正带来复利的，从来不是咬牙切齿的自律，而是你对那个世界还有好奇心，明天还愿意坐下来再读几页。",
      ],
    },
  ],
  lingqHeading: "致谢 LingQ",
  lingqParas: [
    "写下 Lektio 第一行代码之前，我一直是 LingQ 的长期重度用户，到现在也依然非常感谢它。正是在 LingQ 里，我第一次真切尝到了“把生词留在真实句子里、读完一本又一本原版材料”的甜头——那些以前靠背词表死活记不住的表达，在故事里撞见个三五次，某天突然就不用查、直接顺眼滑过去了。",
    "用得越久，我也慢慢长出了一点自己的小执念：我想要一个更现代、更轻快也更好玩的阅读器——可以按心情切换多套主题，查词弹窗轻到只给当前语境里最核心的 2 到 8 个字，不塞满无关的例句和词源术语，听和读之间的切换再顺手一点。",
    "所以 Lektio 从来不是为了替代谁，更不敢自比前辈。它只是带着对 LingQ 的感激，按我自己的阅读审美搭出来的个人阅读空间。如果你正在找一个成熟、稳定、覆盖数十种语言、拥有庞大书库和学习社区的平台，我真心建议你直接去用 LingQ。",
  ],
  lingqLinkLabel: "前往 LingQ 了解 Steve Kaufmann 的沉浸式方法",
  lingqLinkMeta: "lingq.com",
  designHeading: "Lektio 里的几个“故意不做”",
  designIntro:
    "做这个产品的时候，很多功能其实不是做不出来，而是想了一圈之后决定砍掉。这些取舍听起来有点拧巴，但每次真坐下来读半小时，就会觉得它们刚刚好：",
  reasons: [
    {
      question: "为什么不放双语对照",
      answer:
        "这件事几乎所有人都试过：左边英文、右边中文，眼睛只要 0.5 秒就会自动抄近路去扫母语译文，最后看似“读完了一篇”，其实外语本身只是背景板。把译文收起来、只留目标语和轻点即查的词义，逼着眼睛多停那一瞬间，大脑才会真正把词形和意思焊在一起。",
    },
    {
      question: "为什么砍掉花哨配图",
      answer:
        "和正文无关的插画、弹跳动效、五颜六色的卡片，刚打开时挺热闹，读到第三段就只剩吵闹。真正读进去的状态其实很脆弱，界面越安静，你越容易忘记自己“正在学外语”，只顾着看下一段写了什么。",
    },
    {
      question: "为什么不设打卡红点",
      answer:
        "连胜数字和红点最擅长把一件本来挺有意思的事变成“今天又得完成任务”。一旦你开始为了保住那朵小火苗而随便点开一篇文章凑数，理解就停下了。我们更希望你哪天不想读就安心歇着，哪天突然想知道下一章怎么发展了，再推开门回来。",
    },
    {
      question: "为什么坚持边听边读",
      answer:
        "很多人默读觉得自己认识一堆词，一听原声播客却全糊成一团。声音和文字一起进耳朵、进眼睛，脑子里建立的就不再是哑巴拼写，而是带着重音、连读和情绪的活语言。你听得多顺，读得通常就有多顺。",
    },
  ],
  researchHeading: "这些直觉背后，真有人做过实验",
  researchIntro:
    "当然，光靠“我觉得这样挺舒服”还不够。下面挑出 8 项我觉得最有启发、也最能解释 Lektio 核心设计的研究。我不打算把这页写成学术论文，只把研究者当年怎么测的、测出了什么有意思的结果、以及它怎么落到了这个阅读器里，老老实实讲清楚——每篇都留了原文链接，想核对随时点开看。",
  inLektioLabel: "落到 Lektio 里",
  experiments: [
    {
      kicker: "生词到底能有多少",
      title: "Hu & Nation (2000) — 已知词覆盖率与阅读理解",
      href: LINEAGE_LINKS.huNation2000,
      meta: "Victoria University of Wellington · 公开 PDF · 2000",
      story:
        "Marcella Hu 和 Paul Nation 找来 66 名大学生读一篇约 600 多词的故事，用伪词精准控制了 80%、90%、95% 和 100% 四档已知词比例。很多人直觉觉得“能看懂 95% 就挺轻松了吧”，结果实验挺打脸：即便认识 95% 的词，17 名受试者里仍有 11 人没达到足够理解的门槛。回归推算下来，想在不查字典的情况下顺畅读懂一篇故事，已知词覆盖率大概要到 98%——也就是每 50 个词里最多只有 1 个生词。",
      inLektio:
        "所以阅读器顶栏用 200-RLU 滑动窗口温和提示“流畅 / 甜点 / 挑战”（有音频时稍微放宽），但绝不把任何文章锁起来。看到生词多，不是你笨，只是密度超了——你可以换一篇更顺的，也可以开着音频慢慢啃。",
    },
    {
      kicker: "一个词要见几次才熟",
      title: "Uchihara, Webb & Yanagisawa (2019) — 重复遇见的元分析",
      href: LINEAGE_LINKS.uchihara2019,
      meta: "Language Learning 69(3): 559–599 · 2019",
      story:
        "这三位研究者没有只做一次小实验，而是把过去 26 项关于“阅读或聆听中顺带学单词”的研究、45 组效应量（共 1,918 名学习者）汇总到了一起。结果很实在：你遇见一个词的次数越多，就越可能顺带学会它（中等相关系数 r = .34）；而且如果这几次相遇是分散在不同时间里发生的，或者你对当前内容有兴趣、有互动，效果还会更明显。",
      inLektio:
        "查过一次的词转头就忘，太正常了。这也是为什么 Lektio 不催你第一次就记住，而是用 1 / 2 / 3 / 4 / ✓ 的浅深变化，陪着这个词在你读过的一篇又一篇文章里自然露脸，直到有一天它彻底退成透明。",
    },
    {
      kicker: "为什么边听边读更赚",
      title: "Webb & Chang (2012) — 边听边读的辅助重复阅读",
      href: LINEAGE_LINKS.webbChang2012,
      meta: "Canadian Modern Language Review 68(3) · 2012",
      story:
        "Stuart Webb 和 Anna Chang 把学习者分成两组做重复阅读：一组只是默读文字，另一组一边听着音频一边读。实验结束后，两组都有进步，但“边听边读”那一组的词汇知识增长明显更高。声音不是陪衬，它帮你把拼写、发音和停顿节奏同时钉在了记忆里。",
      inLektio:
        "所以同步音频条一直安静地待在阅读器底部，点句就能播、还能单句重听；哪怕是文章里单个生词或拖选出来的短语，也统一走自然流畅的神经语音，不让你听机械的“机器人拼读”。",
    },
    {
      kicker: "到底得读多少量",
      title: "Paul Nation (2014) — 习得高频 9,000 词需要多少输入",
      href: LINEAGE_LINKS.nation2014,
      meta: "Reading in a Foreign Language 26(2) · 2014",
      story:
        "很多人低估了“海量输入”里的“海量”二字。Nation 用小说语料库算了一笔很接地气的账：想把第 2 个一千词（中高频核心词）平均遇上 12 次以上，大约需要读 17 万词（差不多两本普通小说）；想到第 5 个一千词，大约需要 100 万词；如果想把前 9,000 个高频词族都撞见足够多次、真正达到能顺畅读原著的水平，总量大约在 300 万词左右——听起来吓人，其实摊到几年里，也就每天二十来分钟的持续阅读。",
      inLektio:
        "这个数字挺治焦虑的：读完三篇文章没觉得自己突飞猛进，本来就正常；别拿一两天的得失折磨自己，把书桌收拾舒服，让阅读变成每天能轻松续上的习惯，量自己会慢慢长出来。",
    },
    {
      kicker: "为什么不靠熬夜突击",
      title: "Cepeda 等人 (2006) — 间隔效应大规模元分析",
      href: LINEAGE_LINKS.cepeda2006,
      meta: "Psychological Bulletin 132(3): 354–380 · 2006",
      story:
        "认知心理学界对“突击背诵”和“分散复习”争论了上百年。Cepeda 和同事干脆把 184 篇论文、317 项实验、839 组数据全部拉在一起算总账：集中突击只在 1 分钟以内的超短回忆上占点便宜；只要测试间隔拉长到 1 天以上，分散开来的间隔练习，长期回忆率就会稳稳甩开熬夜硬背。",
      inLektio:
        "与其一晚上死磕 200 个毫无感情的孤立单词，不如每天读一点自己真正关心的内容。词会在不同的文章、不同的日子里一次次回到你眼前——这本身就是最不枯燥的间隔复习。",
    },
    {
      kicker: "为什么不直接铺满释义",
      title: "Roediger & Karpicke (2006) — 测试效应与主动回忆",
      href: LINEAGE_LINKS.roedigerKarpicke2006,
      meta: "Psychological Science 17(3): 249–255 · 2006",
      story:
        "两位研究者让学生读短文后分成两组：一组安安稳稳再读一遍，另一组合上文章、试着自己回忆刚读的内容。5 分钟后立刻考，再读组分数更高（81% 对 75%），很容易让人产生“再看一遍最有效”的错觉；可到了 2 天后的延迟测试，成绩直接反转——主动回忆过的那一组记住 68%，而安稳再读组只剩 54%（1 周后优势依旧在）。",
      inLektio:
        "这就是为什么 Lektio 宁可让你“在句子里先认半秒，真想不起来再点开看 2–8 字核心释义”。这一点点极轻的回忆摩擦，换来的才是真正能留过夜、留过月的记忆。",
    },
    {
      kicker: "为什么孤立背词总像记陌生人名字",
      title: "McWeeny 等人 (1987) — Baker / baker 悖论与联想网络",
      href: LINEAGE_LINKS.bakerParadox1987,
      meta: "British Journal of Psychology 78(2): 143–149 · 1987",
      story:
        "研究者给受试者看 16 张陌生面孔，分别告诉他们这个人的姓氏和职业。最妙的对照组是同一只词两种身份：告诉一组“他姓 Baker”，告诉另一组“他是面包师（a baker）”。结果几乎一边倒——大家记住职业 baker 的概率远高于记住姓氏 Baker。原因很朴素：姓氏 Baker 只是贴在脸上的一张孤立标签，没有画面也没有钩子；而职业 baker 瞬间会拽出一整张网：面包、烤炉、面粉、围裙、凌晨四点揉面的香气。单词不是一颗颗塞进脑子里的珠子，而是靠画面、声音、情感和上下文编织出来的网络。",
      inLektio:
        "脱离句子背词表，就像强行往脑子里塞几百个陌生人的姓氏；在真实文章和音频里遇见一个词，就是在帮它织网。这也是 Lektio 坚持保留完整语境、不把生词抽成孤立闪卡的根本原因。",
    },
    {
      kicker: "“认识一个词”不是非黑即白的开关",
      title: "Qian (1999, 2002) & Nation (2001) — 词汇的广度与深度",
      href: LINEAGE_LINKS.qianDepth2002,
      meta: "David D. Qian · Paul Nation · 词汇知识维度",
      story:
        "我们总爱把背单词想成“认识 / 不认识”两个格子，但词汇研究早就把这件事拆成两层：广度（breadth）是指你大概见过多少个词的表面意思；深度（depth）是指你到底有多懂它——怎么读、怎么写、在不同语境里有哪些细微意思、常和哪些词搭着出现、什么时候用才自然（Paul Nation 把它归纳为词形 Form、词义 Meaning、用法 Use 三个层面）。Qian（2002）在 217 名国际学生身上的实测发现，词汇深度本身就解释了学术阅读理解成绩接近 60% 的方差——很多时候你“认识每个词却读不懂整句话”，差的不是广度，而是深度。",
      inLektio:
        "一次背单词最多蹭到词义表层的一个角；真正把深度慢慢织厚的，是在不同故事、不同搭档词里一次次重逢。Lektio 的 1 / 2 / 3 / 4 / ✓ 五级渐隐，就是陪着一个词从“眼熟”慢慢长到“真懂”。",
    },
  ],
  scholarsHeading: "如果想读一手原著，先翻这两本",
  scholarsIntro:
    "上面那些实验各自回答了一个具体的“为什么”，而下面这两份公开资料，则把整张地图画在了一起。我反复翻过很多遍，现在也留在这里供你随时下载：",
  scholars: [
    {
      label: "Stephen Krashen — Principles and Practice in Second Language Acquisition",
      href: LINEAGE_LINKS.krashen,
      meta: "公开 PDF · 1982",
      paras: [
        "这本 1982 年的经典小书，哪怕放到今天读依然一点不过时。可理解输入假说（i+1）和情感过滤假说就是从这里系统阐明的——说白了，语言不是你紧张兮兮地“学进去”的，而是在轻松、有兴趣、大部分听得懂的语境里，不知不觉长出来的。",
      ],
    },
    {
      label: "Paul Nation — My Ideal Vocabulary Teaching Course",
      href: LINEAGE_LINKS.paulNation,
      meta: "公开 PDF · Victoria University of Wellington",
      paras: [
        "Nation 提出了特别实用的“四股平衡”框架：意义输入、意义输出、语言聚焦和流利度训练各占四分之一。它帮我们把“只靠沉浸”和“死抠细节”之间的分寸拿捏得很稳——既不神化某种单一方法，也给了普通人一把清楚的尺子。",
      ],
    },
  ],
  empiricalNote:
    "除了上面提到的名字，这条路上还有无数把严谨证据带给普通学习者的二语习得与认知心理学研究者。正是有他们一次次耐心地做实验、算数据、写报告，我们今天才能在打开一本书的时候，少一点盲目焦虑，多一点踏实底气。",
  boundaryNote:
    "边界声明：Lektio 为独立、非商业的个人项目。本页所提及的个人、频道、平台、文献与研究机构均为作者学习道路上的启发与致谢对象，Lektio 与上述各方之间不存在任何隶属、商业合作、授权代理或官方背书关系。",
  colophon: "写于 Lektio · 谨记来路",
};

const ZH_TW_LINEAGE: LineageStrings = {
  navLabel: "致謝與譜系",
  backHome: "返回首頁",
  kicker: "COLOPHON & LINEAGE · 後記",
  title: "致謝與譜系",
  subtitle: "一個好用的語言閱讀空間，從來不是憑空長出來的。",
  openingParas: [
    "最開始學外語的時候，我也和絕大多數人一樣，老老實實背單字、記文法。可背了就忘，尤其是背多了以後，每天打開軟體待複習的數字越滾越大，前面剛背過的詞，一放到真實文章裡還是像陌生人一樣。那種「明明每天都在花時間，卻好像一直在原地打轉」的感覺，真的讓人非常焦慮。",
    "後來實在受不了了，我就跑去網上到處找別的方法，想知道是不是自己哪裡學錯了。就是那時候，我刷到了羅肖尼。聽他把二語習得和「可理解輸入」用特別實在的話講出來，我才突然鬆了一口氣——原來不是我記性差，是孤立背詞和摳文法這條路，本來就很容易把人卡死。",
    "Lektio 不是什麼「獨家學習黑科技」，背後也沒有什麼秘密演算法。它只是我走出那個焦慮循環之後，順著羅肖尼、Steve Kaufmann 和 LingQ 的光，回頭給自己搭的一個現代、順手又好玩的外語閱讀空間。這一頁就像書末的長後記，想把一路幫過我的人、工具和幾篇特別打動我的實證研究，老老實實地記下來。",
  ],
  guidesHeading: "先說引路人",
  guidesIntro:
    "在真正敢放下題海、直接去讀整本外語書之前，我其實挺心虛的——總怕「不背單字不刷文法，真的不會耽誤事嗎？」是下面這兩位分享者，用各自很多年的親身經歷，幫我把心放回了肚子裡。",
  guides: [
    {
      label: "羅肖尼（Shawney）",
      href: LINEAGE_LINKS.shawney,
      meta: "Bilibili 頻道",
      paras: [
        "中文網路上聊語言學習的影片很多，但羅肖尼讓我印象特別深的一點是「清醒」和「不販賣焦慮」。他很少用誇張的標題黨許諾你「三十天速成」，反而是很坦誠地把我們從小習慣的那一套——先背完詞、再啃透文法、最後才敢開口或閱讀——一層層拆開來看為什麼往往走不通。",
        "很多二語習得的常識本來並不玄乎，只是平時被太多應試話術蓋住了。是他的影片，讓我第一次理直氣壯地相信：讀自己感興趣的東西、聽懂個大概就繼續往下走，本來就是學語言最正經、也最省力氣的路。",
      ],
    },
    {
      label: "Steve Kaufmann",
      href: LINEAGE_LINKS.steveKaufmann,
      meta: "YouTube · Thelinguist",
      paras: [
        "如果說羅肖尼幫我理清了道理，那 Steve Kaufmann 就是那個活生生的例證。一個用幾十年時間學了二十多門語言的老人，在鏡頭前總是笑呵呵地重複同一句話：你不需要等到「準備好了」才開始，也不用把今天忘了幾個詞看得那麼重。",
        "聽他聊怎麼從一本歷史書、一段 Podcast 開始啃一門陌生語言，你會突然鬆一口氣——原來學語言不用那麼苦大仇深。真正帶來複利的，從來不是咬牙切齒的自律，而是你對那個世界還有好奇心，明天還願意坐下來再讀幾頁。",
      ],
    },
  ],
  lingqHeading: "致謝 LingQ",
  lingqParas: [
    "寫下 Lektio 第一行程式碼之前，我一直是 LingQ 的長期重度使用者，到現在也依然非常感謝它。正是在 LingQ 裡，我第一次真切嘗到了「把生詞留在真實句子裡、讀完一本又一本原版材料」的甜頭——那些以前靠背詞表死活記不住的表達，在故事裡撞見個三五次，某天突然就不用查、直接順眼滑過去了。",
    "用得越久，我也慢慢長出了一點自己的小執念：我想要一個更現代、更輕快也更好玩的閱讀器——可以按心情切換多套主題，查詞彈窗輕到只給當前語境裡最核心的 2 到 8 個字，不塞滿無關的例句和詞源術語，聽和讀之間的切換再順手一點。",
    "所以 Lektio 從來不是為了替代誰，更不敢自比前輩。它只是帶著對 LingQ 的感激，按我自己的閱讀審美搭出來的個人閱讀空間。如果你正在找一個成熟、穩定、覆蓋數十種語言、擁有龐大書庫和學習社群的平台，我真心建議你直接去用 LingQ。",
  ],
  lingqLinkLabel: "前往 LingQ 了解 Steve Kaufmann 的沉浸式方法",
  lingqLinkMeta: "lingq.com",
  designHeading: "Lektio 裡的幾個「故意不做」",
  designIntro:
    "做這個產品的時候，很多功能其實不是做不出來，而是想了一圈之後決定砍掉。這些取捨聽起來有點擰巴，但每次真坐下來讀半小時，就會覺得它們剛剛好：",
  reasons: [
    {
      question: "為什麼不放雙語對照",
      answer:
        "這件事幾乎所有人都試過：左邊英文、右邊中文，眼睛只要 0.5 秒就會自動抄近路去掃母語譯文，最後看似「讀完了一篇」，其實外語本身只是背景板。把譯文收起來、只留目標語和輕點即查的詞義，逼著眼睛多停那一瞬間，大腦才會真正把詞形和意思焊在一起。",
    },
    {
      question: "為什麼砍掉花哨配圖",
      answer:
        "和正文無關的插畫、彈跳動效、五顏六色的卡片，剛打開時挺熱鬧，讀到第三段就只剩吵鬧。真正讀進去的狀態其實很脆弱，介面越安靜，你越容易忘記自己「正在學外語」，只顧著看下一段寫了什麼。",
    },
    {
      question: "為什麼不設打卡紅點",
      answer:
        "連勝數字和紅點最擅長把一件本來挺有意思的事變成「今天又得完成任務」。一旦你開始為了保住那朵小火苗而隨便點開一篇文章湊數，理解就停下了。我們更希望你哪天不想讀就安心歇著，哪天突然想知道下一章怎麼發展了，再推開門回來。",
    },
    {
      question: "為什麼堅持邊聽邊讀",
      answer:
        "很多人默讀覺得自己認識一堆詞，一聽原聲 Podcast 卻全糊成一團。聲音和文字一起進耳朵、進眼睛，腦子裡建立的就不再是啞巴拼寫，而是帶著重音、連讀和情緒的活語言。你聽得多順，讀得通常就有多順。",
    },
  ],
  researchHeading: "這些直覺背後，真有人做過實驗",
  researchIntro:
    "當然，光靠「我覺得這樣挺舒服」還不夠。下面挑出 8 項我覺得最有啟發、也最能解釋 Lektio 核心設計的研究。我不打算把這頁寫成學術論文，只把研究者當年怎麼測的、測出了什麼有意思的結果、以及它怎麼落到了這個閱讀器裡，老老實實講清楚——每篇都留了原文連結，想核對隨時點開看。",
  inLektioLabel: "落到 Lektio 裡",
  experiments: [
    {
      kicker: "生詞到底能有多少",
      title: "Hu & Nation (2000) — 已知詞覆蓋率與閱讀理解",
      href: LINEAGE_LINKS.huNation2000,
      meta: "Victoria University of Wellington · 公開 PDF · 2000",
      story:
        "Marcella Hu 和 Paul Nation 找來 66 名大學生讀一篇約 600 多詞的故事，用偽詞精準控制了 80%、90%、95% 和 100% 四檔已知詞比例。很多人直覺覺得「能看懂 95% 就挺輕鬆了吧」，結果實驗挺打臉：即便認識 95% 的詞，17 名受試者裡仍有 11 人沒達到足夠理解的門檻。迴歸推算下來，想在不查字典的情況下順暢讀懂一篇故事，已知詞覆蓋率大概要到 98%——也就是每 50 個詞裡最多只有 1 個生詞。",
      inLektio:
        "所以閱讀器頂欄用 200-RLU 滑動視窗溫和提示「流暢 / 甜點 / 挑戰」（有音訊時稍微放寬），但絕不把任何文章鎖起來。看到生詞多，不是你笨，只是密度超了——你可以換一篇更順的，也可以開著音訊慢慢啃。",
    },
    {
      kicker: "一個詞要見幾次才熟",
      title: "Uchihara, Webb & Yanagisawa (2019) — 重複遇見的後設分析",
      href: LINEAGE_LINKS.uchihara2019,
      meta: "Language Learning 69(3): 559–599 · 2019",
      story:
        "這三位研究者沒有只做一次小實驗，而是把過去 26 項關於「閱讀或聆聽中順帶學單字」的研究、45 組效應量（共 1,918 名學習者）彙總到了一起。結果很實在：你遇見一個詞的次數越多，就越可能順帶學會它（中等相關係數 r = .34）；而且如果這幾次相遇是分散在不同時間裡發生的，或者你對當前內容有興趣、有互動，效果還會更明顯。",
      inLektio:
        "查過一次的詞轉頭就忘，太正常了。這也是為什麼 Lektio 不催你第一次就記住，而是用 1 / 2 / 3 / 4 / ✓ 的淺深變化，陪著這個詞在你讀過的一篇又一篇文章裡自然露臉，直到有一天它徹底退成透明。",
    },
    {
      kicker: "為什麼邊聽邊讀更賺",
      title: "Webb & Chang (2012) — 邊聽邊讀的輔助重複閱讀",
      href: LINEAGE_LINKS.webbChang2012,
      meta: "Canadian Modern Language Review 68(3) · 2012",
      story:
        "Stuart Webb 和 Anna Chang 把學習者分成兩組做重複閱讀：一組只是默讀文字，另一組一邊聽著音訊一邊讀。實驗結束後，兩組都有進步，但「邊聽邊讀」那一組的詞彙知識增長明顯更高。聲音不是陪襯，它幫你把拼寫、發音和停頓節奏同時釘在了記憶裡。",
      inLektio:
        "所以同步音訊條一直安靜地待在閱讀器底部，點句就能播、還能單句重聽；哪怕是文章裡單個生詞或拖選出來的片語，也統一走自然流暢的神經語音，不讓你聽機械的「機器人拼讀」。",
    },
    {
      kicker: "到底得讀多少量",
      title: "Paul Nation (2014) — 習得高頻 9,000 詞需要多少輸入",
      href: LINEAGE_LINKS.nation2014,
      meta: "Reading in a Foreign Language 26(2) · 2014",
      story:
        "很多人低估了「海量輸入」裡的「海量」二字。Nation 用小說語料庫算了一筆很接地氣的帳：想把第 2 個一千詞（中高頻核心詞）平均遇上 12 次以上，大約需要讀 17 萬詞（差不多兩本普通小說）；想到第 5 個一千詞，大約需要 100 萬詞；如果想把前 9,000 個高頻詞族都撞見足夠多次、真正達到能順暢讀原著的水平，總量大約在 300 萬詞左右——聽起來嚇人，其實攤到幾年裡，也就每天二十來分鐘的持續閱讀。",
      inLektio:
        "這個數字挺治焦慮的：讀完三篇文章沒覺得自己突飛猛進，本來就正常；別拿一兩天的得失折磨自己，把書桌收拾舒服，讓閱讀變成每天能輕鬆續上的習慣，量自己會慢慢長出來。",
    },
    {
      kicker: "為什麼不靠熬夜突擊",
      title: "Cepeda 等人 (2006) — 間隔效應大規模後設分析",
      href: LINEAGE_LINKS.cepeda2006,
      meta: "Psychological Bulletin 132(3): 354–380 · 2006",
      story:
        "認知心理學界對「突擊背誦」和「分散複習」爭論了上百年。Cepeda 和同事乾脆把 184 篇論文、317 項實驗、839 組數據全部拉在一起算總帳：集中突擊只在 1 分鐘以內的超短回憶上佔點便宜；只要測試間隔拉長到 1 天以上，分散開來的間隔練習，長期回憶率就會穩穩甩開熬夜硬背。",
      inLektio:
        "與其一晚上死磕 200 個毫無感情的孤立單字，不如每天讀一點自己真正關心的內容。詞會在不同的文章、不同的日子裡一次次回到你眼前——這本身就是最不枯燥的間隔複習。",
    },
    {
      kicker: "為什麼不直接鋪滿釋義",
      title: "Roediger & Karpicke (2006) — 測試效應與主動回憶",
      href: LINEAGE_LINKS.roedigerKarpicke2006,
      meta: "Psychological Science 17(3): 249–255 · 2006",
      story:
        "兩位研究者讓學生讀短文後分成兩組：一組安安穩穩再讀一遍，另一組合上文章、試著自己回憶剛讀的內容。5 分鐘後立刻考，再讀組分數更高（81% 對 75%），很容易讓人產生「再看一遍最有效」的錯覺；可到了 2 天後的延遲測試，成績直接反轉——主動回憶過的那一組記住 68%，而安穩再讀組只剩 54%（1 週後優勢依舊在）。",
      inLektio:
        "這就是為什麼 Lektio 寧可讓你「在句子裡先認半秒，真想不起來再點開看 2–8 字核心釋義」。這一點點極輕的回憶摩擦，換來的才是真正能留過夜、留過月的記憶。",
    },
    {
      kicker: "為什麼孤立背詞總像記陌生人名字",
      title: "McWeeny 等人 (1987) — Baker / baker 悖論與聯想網絡",
      href: LINEAGE_LINKS.bakerParadox1987,
      meta: "British Journal of Psychology 78(2): 143–149 · 1987",
      story:
        "研究者給受試者看 16 張陌生面孔，分別告訴他們這個人的姓氏和職業。最妙的對照組是同一個詞兩種身份：告訴一組「他姓 Baker」，告訴另一組「他是麵包師（a baker）」。結果幾乎一邊倒——大家記住職業 baker 的機率遠高於記住姓氏 Baker。原因很樸素：姓氏 Baker 只是貼在臉上的一張孤立標籤，沒有畫面也沒有鉤子；而職業 baker 瞬間會拽出一整張網：麵包、烤爐、麵粉、圍裙、凌晨四點揉麵的香氣。單字不是一顆顆塞進腦子裡的珠子，而是靠畫面、聲音、情感和上下文編織出來的網絡。",
      inLektio:
        "脫離句子背詞表，就像強行往腦子裡塞幾百個陌生人的姓氏；在真實文章和音訊裡遇見一個詞，就是在幫它織網。這也是 Lektio 堅持保留完整語境、不把生詞抽成孤立閃卡的根本原因。",
    },
    {
      kicker: "「認識一個詞」不是非黑即白的開關",
      title: "Qian (1999, 2002) & Nation (2001) — 詞彙的廣度與深度",
      href: LINEAGE_LINKS.qianDepth2002,
      meta: "David D. Qian · Paul Nation · 詞彙知識維度",
      story:
        "我們總愛把背單字想成「認識 / 不認識」兩個格子，但詞彙研究早就把這件事拆成兩層：廣度（breadth）是指你大概見過多少個詞的表面意思；深度（depth）是指你到底有多懂它——怎麼讀、怎麼寫、在不同語境裡有哪些細微意思、常和哪些詞搭著出現、什麼時候用才自然（Paul Nation 把它歸納為詞形 Form、詞義 Meaning、用法 Use 三個層面）。Qian（2002）在 217 名國際學生身上的實測發現，詞彙深度本身就解釋了學術閱讀理解成績接近 60% 的變異量——很多時候你「認識每個詞卻讀不懂整句話」，差的不是廣度，而是深度。",
      inLektio:
        "一次背單字最多蹭到詞義表層的一個角；真正把深度慢慢織厚的，是在不同故事、不同搭檔詞裡一次次重逢。Lektio 的 1 / 2 / 3 / 4 / ✓ 五級漸隱，就是陪著一個詞從「眼熟」慢慢長到「真懂」。",
    },
  ],
  scholarsHeading: "如果想讀一手原著，先翻這兩本",
  scholarsIntro:
    "上面那些實驗各自回答了一個具體的「為什麼」，而下面這兩份公開資料，則把整張地圖畫在了一起。我反覆翻過很多遍，現在也留在這裡供你隨時下載：",
  scholars: [
    {
      label: "Stephen Krashen — Principles and Practice in Second Language Acquisition",
      href: LINEAGE_LINKS.krashen,
      meta: "公開 PDF · 1982",
      paras: [
        "這本 1982 年的經典小書，哪怕放到今天讀依然一點不過時。可理解輸入假說（i+1）和情感過濾假說就是從這裡系統闡明的——說白了，語言不是你緊張兮兮地「學進去」的，而是在輕鬆、有興趣、大部分聽得懂的語境裡，不知不覺長出來的。",
      ],
    },
    {
      label: "Paul Nation — My Ideal Vocabulary Teaching Course",
      href: LINEAGE_LINKS.paulNation,
      meta: "公開 PDF · Victoria University of Wellington",
      paras: [
        "Nation 提出了特別實用的「四股平衡」框架：意義輸入、意義輸出、語言聚焦和流利度訓練各佔四分之一。它幫我們把「只靠沉浸」和「死摳細節」之間的分寸拿捏得很穩——既不神化某種單一方法，也給了普通人一把清楚的尺子。",
      ],
    },
  ],
  empiricalNote:
    "除了上面提到的名字，這條路上還有無數把嚴謹證據帶給普通學習者的二語習得與認知心理學研究者。正是有他們一次次耐心地做實驗、算數據、寫報告，我們今天才能在打開一本書的時候，少一點盲目焦慮，多一點踏實底氣。",
  boundaryNote:
    "邊界聲明：Lektio 為獨立、非商業的個人專案。本頁所提及的個人、頻道、平台、文獻與研究機構均為作者學習道路上的啟發與致謝對象，Lektio 與上述各方之間不存在任何隸屬、商業合作、授權代理或官方背書關係。",
  colophon: "寫於 Lektio · 謹記來路",
};

const EN_LINEAGE: LineageStrings = {
  navLabel: "Lineage",
  backHome: "Back to Home",
  kicker: "COLOPHON & LINEAGE",
  title: "Acknowledgements & Lineage",
  subtitle: "A great language reading space is never built out of thin air.",
  openingParas: [
    "At the very beginning, I did what almost everyone does: memorized word lists and drilled grammar rules. The trouble was forgetting them right after—especially once the pile grew huge. Every day the review queue climbed higher, yet words I had just drilled still looked like strangers inside a real article. Putting in the hours while feeling stuck in place was genuinely anxious.",
    "Eventually I went searching online to figure out what I was doing wrong. That is when I found Shawney (罗肖尼). Hearing him explain second-language acquisition and comprehensible input in plain, honest language felt like a weight lifting: my memory wasn't broken—isolated cramming was simply the wrong road.",
    "Lektio is not an “exclusive learning hack,” and there is no secret algorithm under the hood. It is simply a modern, lively reading space I built after stepping out of that loop, guided by Shawney, Steve Kaufmann, and LingQ. Consider this page a full afterword recording the people, library, and empirical studies that lit the way.",
  ],
  guidesHeading: "First, the Guides",
  guidesIntro:
    "Before I dared set aside grammar drills and jump straight into full-length texts, I carried a quiet nagging doubt: am I falling behind if I stop memorizing word lists? Two generous teachers, across years of patient practice, helped put that doubt to rest.",
  guides: [
    {
      label: "罗肖尼 (Shawney)",
      href: LINEAGE_LINKS.shawney,
      meta: "Bilibili Channel",
      paras: [
        "There is no shortage of language-learning advice online, but what stood out about Shawney was how level-headed and anxiety-free his framing was. Instead of promising fluency in thirty days, he calmly unpacked the familiar sequence most of us grew up with—memorize words first, master grammar second, dare to read or speak last—and showed plainly why it keeps stalling.",
        "Most principles of second-language acquisition are not esoteric; they just get buried under test-prep habits. His videos gave me permission to believe that reading things you care about, understanding the gist, and simply turning the page is not a shortcut—it is the natural way.",
      ],
    },
    {
      label: "Steve Kaufmann",
      href: LINEAGE_LINKS.steveKaufmann,
      meta: "YouTube · Thelinguist",
      paras: [
        "If Shawney clarified the logic, Steve Kaufmann was the living proof. Having learned more than twenty languages over decades, he keeps repeating the same disarming message with a smile: you do not need to wait until you feel ready, and forgetting a word today is not a tragedy.",
        "Listening to him talk about entering a new language through a history book or an everyday podcast brings immediate relief. The real compounding force is rarely grim willpower—it is staying curious enough to want to sit back down with the next chapter tomorrow.",
      ],
    },
  ],
  lingqHeading: "Thanking LingQ",
  lingqParas: [
    "Before writing a single line of code for Lektio, I was a longtime, devoted LingQ user—and I remain genuinely grateful for it. LingQ was where I first felt the quiet magic of keeping unfamiliar words inside real sentences and finishing book after book. Expressions that refused to stick on flashcards suddenly became transparent after crossing my path four or five times inside a story.",
    "Over time, a few personal preferences grew sharper: I wanted a fresher, more enjoyable reader—switchable themes that fit your mood, popups pared down to the core 2–8 character meaning for the exact context, and effortless switching between reading and listening.",
    "So Lektio was never built to replace anyone. Think of it as a personal reading space built with gratitude for LingQ's example. If you want a mature, time-tested platform with a massive library and community across dozens of languages, I genuinely encourage you to use LingQ.",
  ],
  lingqLinkLabel: "Explore LingQ and Steve Kaufmann's approach",
  lingqLinkMeta: "lingq.com",
  designHeading: "A Few Things Lektio Leaves Out on Purpose",
  designIntro:
    "Most of what is missing in Lektio could have been built easily. It was left out after actually sitting down to read for half an hour at a time:",
  reasons: [
    {
      question: "Why no side-by-side bilingual translations",
      answer:
        "We have all tried it: English on the left, native language on the right. In half a second, the eye takes the shortcut and turns the target language into scenery. Hiding the translation—while keeping one-tap lookup right under your finger—lets your brain linger just long enough to tie form and meaning together directly.",
    },
    {
      question: "Why we stripped away decorative imagery",
      answer:
        "Unrelated illustrations, bouncing animations, and busy cards feel lively for the first ten seconds and distracting by paragraph three. Deep reading is fragile; the quieter the room, the faster you forget you are “studying” and just follow the story.",
    },
    {
      question: "Why no streak badges or red dots",
      answer:
        "Streaks and notification dots are remarkably good at turning curiosity into an obligation. The moment you open a lesson just to keep a flame alive, real comprehension stops. Take a day off when you need one—come back when you want the next chapter.",
    },
    {
      question: "Why we insist on reading while listening",
      answer:
        "Many readers recognize plenty of words silently on the page, only for spoken audio to blur into noise. Taking sound and text in together anchors spelling, stress, and natural rhythm as one living memory.",
    },
  ],
  researchHeading: "Behind the Intuition: Eight Studies Worth Knowing",
  researchIntro:
    "“It feels better this way” is a decent start, but not the whole story. Below are eight studies that directly shaped Lektio—written plainly so you do not have to wade through journal jargon, with direct links whenever you want to inspect the original papers yourself.",
  inLektioLabel: "In Lektio",
  experiments: [
    {
      kicker: "How many unknown words is too many",
      title: "Hu & Nation (2000) — Lexical Coverage & Comprehension",
      href: LINEAGE_LINKS.huNation2000,
      meta: "Victoria University of Wellington · Open PDF · 2000",
      story:
        "Marcella Hu and Paul Nation gave 66 university learners a ~600-word narrative altered with pseudowords to hit 80%, 90%, 95%, and 100% known-word coverage. Knowing 95% of a text sounds comfortable—until you see the result: even at 95%, 11 of 17 readers fell short of adequate comprehension. Their regression estimated that unassisted, comfortable reading sits closer to 98% coverage—roughly one unknown word in fifty.",
      inLektio:
        "That is why the reader uses a gentle 200-RLU window to flag Flow, Sweet Spot, or Stretch (widened slightly when audio is present), without ever hard-locking a book.",
    },
    {
      kicker: "How many encounters it actually takes",
      title: "Uchihara, Webb & Yanagisawa (2019) — Repetition Meta-Analysis",
      href: LINEAGE_LINKS.uchihara2019,
      meta: "Language Learning 69(3): 559–599 · 2019",
      story:
        "Rather than relying on one small classroom sample, these researchers synthesized 45 effect sizes across 26 studies (1,918 learners) on incidental vocabulary learning. The takeaway is reassuring: repeated encounters reliably correlate with learning (r = .34), especially when encounters are spaced over time and paired with genuine attention or engagement.",
      inLektio:
        "Forgetting a word after looking it up once is completely normal. Lektio's 1 / 2 / 3 / 4 / ✓ familiarity ladder simply lets words fade gradually across multiple texts until they become transparent.",
    },
    {
      kicker: "Why audio changes the curve",
      title: "Webb & Chang (2012) — Reading While Listening",
      href: LINEAGE_LINKS.webbChang2012,
      meta: "Canadian Modern Language Review 68(3) · 2012",
      story:
        "Stuart Webb and Anna Chang compared two repeated-reading conditions: silent reading alone versus assisted repeated reading with synchronized audio. Both grew vocabulary, but reading while listening produced significantly stronger gains than unassisted reading.",
      inLektio:
        "Synchronized audio stays anchored along the bottom bar with sentence replay, and individual word or phrase clicks route through natural neural TTS.",
    },
    {
      kicker: "How much reading it really takes",
      title: "Paul Nation (2014) — Input Needed for 9,000 Word Families",
      href: LINEAGE_LINKS.nation2014,
      meta: "Reading in a Foreign Language 26(2) · 2014",
      story:
        "Using a corpus of novels, Nation estimated how much reading it takes to meet words around 12+ times: roughly 170,000 tokens (~2 novels) for the 2nd 1,000 word families, ~1 million tokens for the 5th 1,000, and around 3 million tokens (~25 novels) across the most frequent 9,000 word families.",
      inLektio:
        "Those numbers are weirdly comforting. Feeling unchanged after three short articles is completely expected—consistency over calm daily sessions does the heavy lifting.",
    },
    {
      kicker: "Why spacing beats cramming",
      title: "Cepeda et al. (2006) — Distributed Practice Meta-Analysis",
      href: LINEAGE_LINKS.cepeda2006,
      meta: "Psychological Bulletin 132(3): 354–380 · 2006",
      story:
        "Pulling together 839 assessments across 317 experiments in 184 articles, Cepeda and colleagues settled a century-old debate: massed cramming only briefly wins when you are tested less than a minute later. Once retention spans a day or longer, spaced practice decisively outperforms cramming.",
      inLektio:
        "Instead of grinding 200 isolated flashcards in a single night, reading articles you care about brings words back organically across different days and contexts.",
    },
    {
      kicker: "Why meanings stay tucked away",
      title: "Roediger & Karpicke (2006) — The Testing Effect",
      href: LINEAGE_LINKS.roedigerKarpicke2006,
      meta: "Psychological Science 17(3): 249–255 · 2006",
      story:
        "Students read a passage and either restudied it or tried recalling what they had read. Five minutes later, restudying won (81% vs. 75%), making it feel superior. Two days later, the result flipped dramatically: the recall-tested group remembered 68%, while the restudy group dropped to 54% (keeping the edge at 1 week).",
      inLektio:
        "That is why Lektio keeps glosses tucked away until you tap. A half-second of light retrieval friction in context pays off far better than plastering translations over every line.",
    },
    {
      kicker: "Why isolated words feel like strangers' names",
      title: "McWeeny et al. (1987) — The Baker/baker Paradox",
      href: LINEAGE_LINKS.bakerParadox1987,
      meta: "British Journal of Psychology 78(2): 143–149 · 1987",
      story:
        "Participants learned a surname and an occupation for 16 unfamiliar faces—including ambiguous words that work as both, like Baker. Even when the exact same word was used, people remembered the occupation (“a baker”) far better than the surname (“Mr. Baker”). A surname is just an arbitrary label with nothing to grab onto; “baker” immediately pulls up a rich web of bread, ovens, flour, aprons, and 4 a.m. mornings. Words are not beads stacked in a box—they are woven into associative networks.",
      inLektio:
        "Memorizing isolated word lists is like forcing yourself to remember hundreds of strangers' surnames. Meeting a word inside real stories and voices weaves it into a lasting network—that is why Lektio never turns vocabulary into detached flashcard drills.",
    },
    {
      kicker: "Knowing a word is not a binary switch",
      title: "Qian (1999, 2002) & Nation (2001) — Breadth & Depth",
      href: LINEAGE_LINKS.qianDepth2002,
      meta: "David D. Qian · Paul Nation · Dimensions of Word Knowledge",
      story:
        "Vocabulary knowledge has at least two dimensions: breadth (how many words you vaguely recognize) and depth (how well you actually know them—pronunciation, spelling, subtle senses, collocations, and natural register, organized by Paul Nation as Form, Meaning, and Use). In Qian's (2002) study of 217 international students, depth alone explained close to 60% of the variance in academic reading comprehension.",
      inLektio:
        "A single flashcard only brushes one thin corner of a word. Repeated encounters across real texts slowly build depth—and Lektio's 1 / 2 / 3 / 4 / ✓ familiarity ladder tracks that gradual shift from recognition to genuine ownership.",
    },
  ],
  scholarsHeading: "Two Primary Texts Worth Opening",
  scholarsIntro:
    "Each study above answers one concrete question; these two open-access works draw the wider map. I return to them often and keep them linked here:",
  scholars: [
    {
      label: "Stephen Krashen — Principles and Practice in Second Language Acquisition",
      href: LINEAGE_LINKS.krashen,
      meta: "Open PDF · 1982",
      paras: [
        "Decades later, this 1982 book still reads with remarkable clarity. It lays out the comprehensible input (i+1) and affective filter hypotheses: language grows naturally when you are relaxed, interested, and mostly understanding what you hear and read.",
      ],
    },
    {
      label: "Paul Nation — My Ideal Vocabulary Teaching Course",
      href: LINEAGE_LINKS.paulNation,
      meta: "Open PDF · Victoria University of Wellington",
      paras: [
        "Nation's Four Strands framework—meaning-focused input, meaning-focused output, language-focused learning, and fluency development—gives everyday learners a balanced, practical proportion without turning any single method into dogma.",
      ],
    },
  ],
  empiricalNote:
    "Beyond the names above, this quiet reading room owes a great deal to the many second-language acquisition and cognitive-psychology researchers who keep turning intuition into clear, testable evidence.",
  boundaryNote:
    "Boundary notice: Lektio is an independent, non-commercial personal project. The individuals, channels, platforms, publications, and institutions named on this page are cited purely as sources of inspiration and gratitude. Lektio has no affiliation, commercial partnership, sponsorship, or official endorsement from any of them.",
  colophon: "Written in the Lektio reading room · In gratitude",
};

export function getLineageStrings(locale: UILocale | string): LineageStrings {
  if (locale === "zh-TW") return ZH_TW_LINEAGE;
  if (locale.startsWith("zh")) return ZH_CN_LINEAGE;
  return EN_LINEAGE;
}

export function getLineageNavLabel(locale: UILocale | string): string {
  return getLineageStrings(locale).navLabel;
}
