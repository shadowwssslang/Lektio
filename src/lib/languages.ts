import { UILocale } from "./types";

export interface VoiceOption {
  id: string;
  label: string;
  accent: string;
  gender: "Female" | "Male";
}

export interface LanguageConfig {
  code: string;
  name: string;
  nativeName: string;
  flag: string;
  bcp47: string;
  rtl?: boolean;
  voices: VoiceOption[];
  sampleTitle: string;
  sampleContent: string;
}

export const UI_LOCALES: { code: UILocale; label: string; nativeLabel: string; rtl?: boolean }[] = [
  { code: "zh-CN", label: "Chinese (Simplified)", nativeLabel: "简体中文" },
  { code: "zh-TW", label: "Chinese (Traditional)", nativeLabel: "繁體中文" },
  { code: "en", label: "English", nativeLabel: "English" },
  { code: "ar", label: "Arabic", nativeLabel: "العربية", rtl: true },
  { code: "ja", label: "Japanese", nativeLabel: "日本語" },
  { code: "ko", label: "Korean", nativeLabel: "한국어" },
  { code: "fr", label: "French", nativeLabel: "Français" },
  { code: "es", label: "Spanish", nativeLabel: "Español" },
  { code: "de", label: "German", nativeLabel: "Deutsch" },
  { code: "pt", label: "Portuguese", nativeLabel: "Português" },
  { code: "ru", label: "Russian", nativeLabel: "Русский" },
  { code: "it", label: "Italian", nativeLabel: "Italiano" },
  { code: "tr", label: "Turkish", nativeLabel: "Türkçe" },
  { code: "vi", label: "Vietnamese", nativeLabel: "Tiếng Việt" },
  { code: "th", label: "Thai", nativeLabel: "ไทย" },
  { code: "id", label: "Indonesian", nativeLabel: "Bahasa Indonesia" },
];

export const TARGET_LANGUAGES: LanguageConfig[] = [
  {
    code: "en",
    name: "English",
    nativeName: "English",
    flag: "🇬🇧",
    bcp47: "en-US",
    voices: [
      { id: "en-US-AndrewMultilingualNeural", label: "Andrew (US)", accent: "US", gender: "Male" },
      { id: "en-US-AvaMultilingualNeural", label: "Ava (US)", accent: "US", gender: "Female" },
      { id: "en-GB-SoniaNeural", label: "Sonia (UK)", accent: "UK", gender: "Female" },
      { id: "en-GB-RyanNeural", label: "Ryan (UK)", accent: "UK", gender: "Male" },
      { id: "en-AU-NatashaNeural", label: "Natasha (AU)", accent: "AU", gender: "Female" },
    ],
    sampleTitle: "Morning Coffee & Shadowing",
    sampleContent:
      "Every morning, I brew a fresh cup of coffee and listen to a short story in a new language. At first, the sentences sound fast and unfamiliar. However, when I read along sentence by sentence and repeat out loud, the rhythm begins to feel natural. Small daily habits quietly build real fluency.",
  },
  {
    code: "ja",
    name: "Japanese",
    nativeName: "日本語",
    flag: "🇯🇵",
    bcp47: "ja-JP",
    voices: [
      { id: "ja-JP-NanamiNeural", label: "Nanami (Tokyo)", accent: "Tokyo", gender: "Female" },
      { id: "ja-JP-KeitaNeural", label: "Keita (Tokyo)", accent: "Tokyo", gender: "Male" },
    ],
    sampleTitle: "静かな朝の散歩",
    sampleContent:
      "毎朝、公園を散歩しながら日本語の音声を聞いています。最初は少し速く感じましたが、一文ずつ声に出して真似をすると、自然な発音とリズムが少しずつ身についてきます。毎日続けることが一番大切です。",
  },
  {
    code: "ar",
    name: "Arabic (Modern Standard)",
    nativeName: "العربية الفصحى",
    flag: "🇸🇦",
    bcp47: "ar-SA",
    rtl: true,
    voices: [
      { id: "ar-SA-ZariyahNeural", label: "Zariyah (Standard/SA)", accent: "SA", gender: "Female" },
      { id: "ar-SA-HamedNeural", label: "Hamed (Standard/SA)", accent: "SA", gender: "Male" },
      { id: "ar-AE-FatimaNeural", label: "Fatima (UAE)", accent: "AE", gender: "Female" },
    ],
    sampleTitle: "قراءة صباحية",
    sampleContent:
      "أقرأ كل صباح نصاً قصيراً وأستمع إلى النطق السليم جملةً بعد جملة، ثم أكرر بصوت واضح حتى يصبح النطق طبيعياً.",
  },
  {
    code: "ar-MA",
    name: "Arabic (Morocco / Darija)",
    nativeName: "العربية المغربية",
    flag: "🇲🇦",
    bcp47: "ar-MA",
    rtl: true,
    voices: [
      { id: "ar-MA-MounaNeural", label: "Mouna (Morocco)", accent: "MA", gender: "Female" },
      { id: "ar-MA-JamalNeural", label: "Jamal (Morocco)", accent: "MA", gender: "Male" },
    ],
    sampleTitle: "قهوة الصباح في المغرب",
    sampleContent:
      "كل صباح كنشرب كاس ديال القهوة وكنسمع لجمل قصيرة بالدارجة المغربية. ملي كنعاود كل جملة بصوت عالي، النطق كيولي ساهل وطبيعي شوية بشوية.",
  },
  {
    code: "ar-EG",
    name: "Arabic (Egypt)",
    nativeName: "العربية المصرية",
    flag: "🇪🇬",
    bcp47: "ar-EG",
    rtl: true,
    voices: [
      { id: "ar-EG-SalmaNeural", label: "Salma (Egypt)", accent: "EG", gender: "Female" },
      { id: "ar-EG-ShakirNeural", label: "Shakir (Egypt)", accent: "EG", gender: "Male" },
    ],
    sampleTitle: "كل يوم شوية عربي",
    sampleContent:
      "كل يوم الصبح بسمع جمل قصيرة وبكررها بصوت عالي، ومع الوقت النطق بيبقى أسهل وأقرب لكلام أهل اللغة.",
  },
  {
    code: "fr",
    name: "French",
    nativeName: "Français",
    flag: "🇫🇷",
    bcp47: "fr-FR",
    voices: [
      { id: "fr-FR-DeniseNeural", label: "Denise (Paris)", accent: "FR", gender: "Female" },
      { id: "fr-FR-HenriNeural", label: "Henri (Paris)", accent: "FR", gender: "Male" },
      { id: "fr-CA-SylvieNeural", label: "Sylvie (Canada)", accent: "CA", gender: "Female" },
    ],
    sampleTitle: "Un café à Paris",
    sampleContent:
      "Le matin, j'aime m'asseoir près de la fenêtre avec un café chaud. J'écoute une phrase en français, puis je la répète lentement à voix haute. Petit à petit, la mélodie de la langue devient plus claire et naturelle.",
  },
  {
    code: "es",
    name: "Spanish",
    nativeName: "Español",
    flag: "🇪🇸",
    bcp47: "es-ES",
    voices: [
      { id: "es-ES-ElviraNeural", label: "Elvira (Spain)", accent: "ES", gender: "Female" },
      { id: "es-ES-AlvaroNeural", label: "Alvaro (Spain)", accent: "ES", gender: "Male" },
      { id: "es-MX-DaliaNeural", label: "Dalia (Mexico)", accent: "MX", gender: "Female" },
      { id: "es-AR-ElenaNeural", label: "Elena (Argentina)", accent: "AR", gender: "Female" },
    ],
    sampleTitle: "Aprender cada día",
    sampleContent:
      "Leer historias cortas y escuchar la pronunciación nativa es una forma muy efectiva de aprender español. Cuando repites cada frase en voz alta, tu oído y tu boca se acostumbran al ritmo natural del idioma.",
  },
  {
    code: "de",
    name: "German",
    nativeName: "Deutsch",
    flag: "🇩🇪",
    bcp47: "de-DE",
    voices: [
      { id: "de-DE-KatjaNeural", label: "Katja (DE)", accent: "DE", gender: "Female" },
      { id: "de-DE-ConradNeural", label: "Conrad (DE)", accent: "DE", gender: "Male" },
    ],
    sampleTitle: "Ein ruhiger Morgen",
    sampleContent:
      "Jeden Morgen lese ich einen kurzen Text auf Deutsch und höre genau auf die Aussprache. Wenn ich jeden Satz laut wiederhole, merke ich mir neue Wörter viel schneller und spreche sicherer.",
  },
  {
    code: "ko",
    name: "Korean",
    nativeName: "한국어",
    flag: "🇰🇷",
    bcp47: "ko-KR",
    voices: [
      { id: "ko-KR-SunHiNeural", label: "SunHi (Seoul)", accent: "KR", gender: "Female" },
      { id: "ko-KR-InJoonNeural", label: "InJoon (Seoul)", accent: "KR", gender: "Male" },
    ],
    sampleTitle: "매일 조금씩 한국어",
    sampleContent:
      "매일 아침 짧은 한국어 이야기를 들으며 한 문장씩 따라 읽습니다. 처음에는 낯선 단어가 많지만, 문맥 속에서 뜻을 확인하고 소리 내어 연습하면 점점 자연스러워집니다.",
  },
  {
    code: "zh",
    name: "Chinese (Simplified)",
    nativeName: "中文（简体）",
    flag: "🇨🇳",
    bcp47: "zh-CN",
    voices: [
      { id: "zh-CN-XiaoxiaoNeural", label: "晓晓 (普通话)", accent: "CN", gender: "Female" },
      { id: "zh-CN-YunxiNeural", label: "云希 (普通话)", accent: "CN", gender: "Male" },
    ],
    sampleTitle: "每天十分钟跟读",
    sampleContent:
      "每天花十分钟精读一篇短文，并跟着标准母语发音一句一句地朗读，是提升语感最直接的方法。遇到生词时结合上下文理解，很快就能真正记住。",
  },
  {
    code: "zh-TW",
    name: "Chinese (Traditional)",
    nativeName: "中文（繁體）",
    flag: "🇹🇼",
    bcp47: "zh-TW",
    voices: [
      { id: "zh-TW-HsiaoChenNeural", label: "曉臻 (台灣)", accent: "TW", gender: "Female" },
      { id: "zh-TW-YunJheNeural", label: "雲哲 (台灣)", accent: "TW", gender: "Male" },
    ],
    sampleTitle: "每天十分鐘跟讀",
    sampleContent:
      "每天花十分鐘精讀一篇短文，並跟著標準母語發音一句一句地朗讀，是提升語感最直接的方法。遇到生詞時結合上下文理解，很快就能真正記住。",
  },
  {
    code: "zh-HK",
    name: "Cantonese",
    nativeName: "粵語（廣東話）",
    flag: "🇭🇰",
    bcp47: "zh-HK",
    voices: [
      { id: "zh-HK-HiuMaanNeural", label: "HiuMaan (HK)", accent: "HK", gender: "Female" },
      { id: "zh-HK-WanLungNeural", label: "WanLung (HK)", accent: "HK", gender: "Male" },
    ],
    sampleTitle: "每日十分鐘聽講粵語",
    sampleContent:
      "每日朝早聽一段廣東話短文，再跟住母語發音逐句讀出嚟，好快就會捉到地道嘅語氣同聲調。",
  },
  {
    code: "it",
    name: "Italian",
    nativeName: "Italiano",
    flag: "🇮🇹",
    bcp47: "it-IT",
    voices: [
      { id: "it-IT-ElsaNeural", label: "Elsa (IT)", accent: "IT", gender: "Female" },
      { id: "it-IT-DiegoNeural", label: "Diego (IT)", accent: "IT", gender: "Male" },
    ],
    sampleTitle: "Una passeggiata in centro",
    sampleContent:
      "Nel pomeriggio cammino lentamente per le strade del centro e ascolto un breve racconto in italiano. Ripetere ogni frase ad alta voce aiuta a sentire il ritmo autentico della lingua.",
  },
  {
    code: "pt",
    name: "Portuguese",
    nativeName: "Português",
    flag: "🇧🇷",
    bcp47: "pt-BR",
    voices: [
      { id: "pt-BR-FranciscaNeural", label: "Francisca (Brazil)", accent: "BR", gender: "Female" },
      { id: "pt-BR-AntonioNeural", label: "Antonio (Brazil)", accent: "BR", gender: "Male" },
      { id: "pt-PT-RaquelNeural", label: "Raquel (Portugal)", accent: "PT", gender: "Female" },
    ],
    sampleTitle: "Prática diária",
    sampleContent:
      "Ouvir e repetir frases curtas todos os dias transforma o aprendizado de idiomas em um hábito leve e prazeroso.",
  },
  {
    code: "ru",
    name: "Russian",
    nativeName: "Русский",
    flag: "🇷🇺",
    bcp47: "ru-RU",
    voices: [
      { id: "ru-RU-SvetlanaNeural", label: "Svetlana (RU)", accent: "RU", gender: "Female" },
      { id: "ru-RU-DmitryNeural", label: "Dmitry (RU)", accent: "RU", gender: "Male" },
    ],
    sampleTitle: "Утреннее чтение",
    sampleContent:
      "Каждое утро я читаю небольшой текст и повторяю каждое предложение вслух за диктором. Так произношение становится точным и естественным.",
  },
  {
    code: "tr",
    name: "Turkish",
    nativeName: "Türkçe",
    flag: "🇹🇷",
    bcp47: "tr-TR",
    voices: [
      { id: "tr-TR-EmelNeural", label: "Emel (TR)", accent: "TR", gender: "Female" },
      { id: "tr-TR-AhmetNeural", label: "Ahmet (TR)", accent: "TR", gender: "Male" },
    ],
    sampleTitle: "Her gün kısa bir okuma",
    sampleContent:
      "Her sabah kısa bir Türkçe metin okuyup cümle cümle sesli tekrar etmek, doğal telaffuzu öğrenmenin en etkili yoludur.",
  },
  {
    code: "nl",
    name: "Dutch",
    nativeName: "Nederlands",
    flag: "🇳🇱",
    bcp47: "nl-NL",
    voices: [
      { id: "nl-NL-ColetteNeural", label: "Colette (NL)", accent: "NL", gender: "Female" },
      { id: "nl-NL-MaartenNeural", label: "Maarten (NL)", accent: "NL", gender: "Male" },
    ],
    sampleTitle: "Elke dag oefenen",
    sampleContent:
      "Elke ochtend lees ik een kort verhaal in het Nederlands en spreek ik elke zin hardop na.",
  },
  {
    code: "pl",
    name: "Polish",
    nativeName: "Polski",
    flag: "🇵🇱",
    bcp47: "pl-PL",
    voices: [
      { id: "pl-PL-ZofiaNeural", label: "Zofia (PL)", accent: "PL", gender: "Female" },
      { id: "pl-PL-MarekNeural", label: "Marek (PL)", accent: "PL", gender: "Male" },
    ],
    sampleTitle: "Codzienne czytanie",
    sampleContent:
      "Każdego ranka czytam krótki tekst po polsku i powtarzam każde zdanie na głos za lektorem.",
  },
  {
    code: "sv",
    name: "Swedish",
    nativeName: "Svenska",
    flag: "🇸🇪",
    bcp47: "sv-SE",
    voices: [
      { id: "sv-SE-SofieNeural", label: "Sofie (SE)", accent: "SE", gender: "Female" },
      { id: "sv-SE-MattiasNeural", label: "Mattias (SE)", accent: "SE", gender: "Male" },
    ],
    sampleTitle: "En lugn morgon",
    sampleContent:
      "Varje morgon lyssnar jag på en kort berättelse på svenska och upprepar varje mening högt.",
  },
  {
    code: "el",
    name: "Greek",
    nativeName: "Ελληνικά",
    flag: "🇬🇷",
    bcp47: "el-GR",
    voices: [
      { id: "el-GR-AthinaNeural", label: "Athina (GR)", accent: "GR", gender: "Female" },
      { id: "el-GR-NestorasNeural", label: "Nestoras (GR)", accent: "GR", gender: "Male" },
    ],
    sampleTitle: "Καθημερινή εξάσκηση",
    sampleContent:
      "Κάθε πρωί διαβάζω ένα σύντομο κείμενο στα ελληνικά και επαναλαμβάνω κάθε πρόταση δυνατά.",
  },
  {
    code: "hi",
    name: "Hindi",
    nativeName: "हिन्दी",
    flag: "🇮🇳",
    bcp47: "hi-IN",
    voices: [
      { id: "hi-IN-SwaraNeural", label: "Swara (IN)", accent: "IN", gender: "Female" },
      { id: "hi-IN-MadhurNeural", label: "Madhur (IN)", accent: "IN", gender: "Male" },
    ],
    sampleTitle: "रोज़ाना अभ्यास",
    sampleContent:
      "हर सुबह एक छोटा पाठ पढ़ना और हर वाक्य को ज़ोर से दोहराना सही उच्चारण सीखने का सबसे अच्छा तरीका है।",
  },
  {
    code: "vi",
    name: "Vietnamese",
    nativeName: "Tiếng Việt",
    flag: "🇻🇳",
    bcp47: "vi-VN",
    voices: [
      { id: "vi-VN-HoaiMyNeural", label: "HoaiMy (VN)", accent: "VN", gender: "Female" },
      { id: "vi-VN-NamMinhNeural", label: "NamMinh (VN)", accent: "VN", gender: "Male" },
    ],
    sampleTitle: "Luyện nghe nói mỗi ngày",
    sampleContent:
      "Mỗi sáng tôi nghe một đoạn văn ngắn và lặp lại từng câu một để luyện phát âm tự nhiên và chuẩn xác.",
  },
  {
    code: "th",
    name: "Thai",
    nativeName: "ไทย",
    flag: "🇹🇭",
    bcp47: "th-TH",
    voices: [
      { id: "th-TH-PremwadeeNeural", label: "Premwadee (TH)", accent: "TH", gender: "Female" },
      { id: "th-TH-NiwatNeural", label: "Niwat (TH)", accent: "TH", gender: "Male" },
    ],
    sampleTitle: "ฝึกฟังและพูดทุกวัน",
    sampleContent:
      "การฟังเสียงเจ้าของภาษาและพูดตามทีละประโยคช่วยให้เราจับจังหวะและออกเสียงได้อย่างถูกต้องเป็นธรรมชาติ",
  },
  {
    code: "id",
    name: "Indonesian",
    nativeName: "Bahasa Indonesia",
    flag: "🇮🇩",
    bcp47: "id-ID",
    voices: [
      { id: "id-ID-GadisNeural", label: "Gadis (ID)", accent: "ID", gender: "Female" },
      { id: "id-ID-ArdiNeural", label: "Ardi (ID)", accent: "ID", gender: "Male" },
    ],
    sampleTitle: "Latihan setiap pagi",
    sampleContent:
      "Setiap pagi saya membaca teks singkat dan mengulang setiap kalimat dengan suara lantang agar pelafalan semakin alami.",
  },
  {
    code: "he",
    name: "Hebrew",
    nativeName: "עברית",
    flag: "🇮🇱",
    bcp47: "he-IL",
    rtl: true,
    voices: [
      { id: "he-IL-HilaNeural", label: "Hila (IL)", accent: "IL", gender: "Female" },
      { id: "he-IL-AvriNeural", label: "Avri (IL)", accent: "IL", gender: "Male" },
    ],
    sampleTitle: "קריאה יומית",
    sampleContent:
      "בכל בוקר אני קורא טקסט קצר וחוזר בקול על כל משפט כדי לשפר את ההגייה הטבעית.",
  },
  {
    code: "fa",
    name: "Persian (Farsi)",
    nativeName: "فارسی",
    flag: "🇮🇷",
    bcp47: "fa-IR",
    rtl: true,
    voices: [
      { id: "fa-IR-DilaraNeural", label: "Dilara (IR)", accent: "IR", gender: "Female" },
      { id: "fa-IR-FaridNeural", label: "Farid (IR)", accent: "IR", gender: "Male" },
    ],
    sampleTitle: "تمرین روزانه",
    sampleContent:
      "هر صبح یک متن کوتاه می‌خوانم و هر جمله را با صدای بلند تکرار می‌کنم تا تلفظ من طبیعی‌تر شود.",
  },
];

export function getLanguageConfig(code: string): LanguageConfig {
  return TARGET_LANGUAGES.find((l) => l.code === code) ?? TARGET_LANGUAGES[0];
}
