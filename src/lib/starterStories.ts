import { getLanguageConfig } from "./languages";

export interface StarterStory {
  num: string;
  title: string;
  level: "Beginner 1" | "Beginner 2" | "Intermediate 1" | "Intermediate 2" | "Advanced 1" | "Advanced 2";
  shortLevel: string;
  likes: number;
  content: string;
}

const STORIES_BY_LANG: Record<string, StarterStory[]> = {
  en: [
    {
      num: "01",
      title: "01 - Morning Coffee & Shadowing",
      level: "Beginner 1",
      shortLevel: "Beg 1",
      likes: 915,
      content:
        "Every morning, I brew a fresh cup of coffee and listen to a short story in a new language. At first, the sentences sound fast and unfamiliar. However, when I read along sentence by sentence and repeat out loud, the rhythm begins to feel natural. Small daily habits quietly build real fluency.",
    },
    {
      num: "02",
      title: "02 - Mara and Emily Exercise",
      level: "Beginner 1",
      shortLevel: "Beg 1",
      likes: 827,
      content:
        "Mara wants to feel healthier, so she invites her friend Emily to go for a walk in the park. They meet early in the morning while the air is cool and quiet. After twenty minutes, they stop at a small bakery to drink warm tea and talk about their week. Exercising with a friend makes every morning easier.",
    },
    {
      num: "03",
      title: "03 - A More Exciting Job",
      level: "Beginner 2",
      shortLevel: "Beg 2",
      likes: 896,
      content:
        "David worked in a quiet office for five years, answering the same emails every afternoon. One day, he noticed a small bookshop near the train station looking for a manager. He applied immediately because he had always loved stories and meeting curious travelers. A month later, every workday felt like a new chapter.",
    },
    {
      num: "04",
      title: "04 - On the Highway at Dusk",
      level: "Intermediate 1",
      shortLevel: "Int 1",
      likes: 812,
      content:
        "As the sun dipped behind the mountains, traffic on the coastal highway slowed to a gentle crawl. Claire rolled down the window and listened to the distant waves crashing against the rocks. Instead of feeling impatient, she turned up her podcast and practiced repeating each phrase in rhythm with the narrator.",
    },
    {
      num: "05",
      title: "05 - The Art of Quiet Focus",
      level: "Intermediate 2",
      shortLevel: "Int 2",
      likes: 643,
      content:
        "Modern life surrounds us with constant notifications, yet deep comprehension only emerges when the mind settles into a single page. Linguists often observe that learners acquire vocabulary far more reliably through compelling stories than through isolated word lists. Context supplies emotion, imagery, and natural phrasing all at once.",
    },
    {
      num: "06",
      title: "06 - Letters from a Distant Harbor",
      level: "Advanced 1",
      shortLevel: "Adv 1",
      likes: 518,
      content:
        "In the weathered wooden chest tucked beneath the attic eaves lay thirty-seven envelopes bound with faded twine. Each letter chronicled a voyage across unfamiliar seas, written with the unhurried cadence of an era when correspondence traveled at the speed of wind and steam.",
    },
  ],
  ja: [
    {
      num: "01",
      title: "01 - 静かな朝の散歩",
      level: "Beginner 1",
      shortLevel: "Beg 1",
      likes: 842,
      content:
        "毎朝、公園を散歩しながら日本語の音声を聞いています。最初は少し速く感じましたが、一文ずつ声に出して真似をすると、自然な発音とリズムが少しずつ身についてきます。毎日続けることが一番大切です。",
    },
    {
      num: "02",
      title: "02 - 駅前の小さな喫茶店",
      level: "Beginner 2",
      shortLevel: "Beg 2",
      likes: 731,
      content:
        "雨の日の午後、駅前の古い喫茶店に入りました。温かいコーヒーの香りと静かな音楽が流れていて、とても落ち着きます。窓際の席で本を開き、知らない言葉を一つずつ調べながらゆっくり読みました。",
    },
    {
      num: "03",
      title: "03 - 京都への週末旅行",
      level: "Intermediate 1",
      shortLevel: "Int 1",
      likes: 689,
      content:
        "先週末、新幹線に乗って京都へ出かけました。朝早くお寺を訪れると、観光客もまだ少なく、木々の間から差し込む光がとてもきれいでした。地元の人と少し会話ができたのが一番嬉しい思い出です。",
    },
    {
      num: "04",
      title: "04 - 言葉とリズムの記憶",
      level: "Intermediate 2",
      shortLevel: "Int 2",
      likes: 540,
      content:
        "新しい言語を学ぶとき、単語の意味だけを暗記しても実際の会話ではすぐに出てきません。物語の中で何度も同じ表現に出会い、ネイティブの音声を真似して声に出すことで、言葉は自然と体に染み込んでいきます。",
    },
  ],
  "ar-MA": [
    {
      num: "01",
      title: "01 - قهوة الصباح في المغرب",
      level: "Beginner 1",
      shortLevel: "Beg 1",
      likes: 620,
      content:
        "كل صباح كنشرب كاس ديال القهوة وكنسمع لجمل قصيرة بالدارجة المغربية. ملي كنعاود كل جملة بصوت عالي، النطق كيولي ساهل وطبيعي شوية بشوية.",
    },
    {
      num: "02",
      title: "02 - السوق القديم في المدينة",
      level: "Beginner 2",
      shortLevel: "Beg 2",
      likes: 514,
      content:
        "نهار السبت مشيت للسوق القديم باش نشري الخضرة والنعناع الطري. الناس هنايا ضريفين بزاف وكيهضرو بابتسامة، وهكا كنتعلم كلمات جديدة كل نهار.",
    },
    {
      num: "03",
      title: "03 - رحلة للبحر في العشية",
      level: "Intermediate 1",
      shortLevel: "Int 1",
      likes: 438,
      content:
        "في العشية مشينا للكورنيش حدا البحر باش نرتاحو شوية ونشوفو الغروب. الهوا كان بارد وزوين، وبقينا كنهضرو على الخطط ديالنا للسيمانة الجاية.",
    },
  ],
  ar: [
    {
      num: "01",
      title: "01 - قراءة صباحية هادئة",
      level: "Beginner 1",
      shortLevel: "Beg 1",
      likes: 710,
      content:
        "أقرأ كل صباح نصاً قصيراً وأستمع إلى النطق السليم جملةً بعد جملة، ثم أكرر بصوت واضح حتى يصبح النطق طبيعياً وسلساً.",
    },
    {
      num: "02",
      title: "02 - في المكتبة العامة",
      level: "Beginner 2",
      shortLevel: "Beg 2",
      likes: 589,
      content:
        "ذهبتُ اليوم إلى المكتبة العامة للبحث عن قصص قصيرة مناسبة للمبتدئين. الجو هناك هادئ جداً ويساعد على التركيز وتعلم مفردات جديدة في سياقها الحقيقي.",
    },
    {
      num: "03",
      title: "03 - رحلة بالقطار نحو الساحل",
      level: "Intermediate 1",
      shortLevel: "Int 1",
      likes: 492,
      content:
        "انطلق القطار في السابعة صباحاً، ومن النافذة كانت الحقول الخضراء تمتد حتى الأفق. استغليت وقت الرحلة في الاستماع إلى بودكاست ممتع وتدوين التعبيرات الجديدة.",
    },
  ],
};

export function getStarterStoriesForLang(langCode: string): StarterStory[] {
  if (STORIES_BY_LANG[langCode]) {
    return STORIES_BY_LANG[langCode];
  }
  const cfg = getLanguageConfig(langCode);
  return [
    {
      num: "01",
      title: `01 - ${cfg.sampleTitle}`,
      level: "Beginner 1",
      shortLevel: "Beg 1",
      likes: 520,
      content: cfg.sampleContent,
    },
    {
      num: "02",
      title: `02 - Daily Practice (${cfg.nativeName})`,
      level: "Beginner 2",
      shortLevel: "Beg 2",
      likes: 412,
      content: cfg.sampleContent,
    },
    {
      num: "03",
      title: `03 - Short Dialogue (${cfg.nativeName})`,
      level: "Intermediate 1",
      shortLevel: "Int 1",
      likes: 348,
      content: cfg.sampleContent,
    },
  ];
}
