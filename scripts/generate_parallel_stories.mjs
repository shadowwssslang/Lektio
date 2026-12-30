/**
 * Batch generator for Lektio 0→A2 Parallel Original Stories (60 chapters).
 *
 * Architecture: Single ultra-simple English master (26_en) -> 1-to-1 natural adaptation
 * to any target language (ja, es, and future de/it/fr via --langs).
 *
 * Usage:
 *   node scripts/generate_parallel_stories.mjs --from 1 --to 60 --langs en --force
 *   node scripts/generate_parallel_stories.mjs --from 1 --to 60 --langs ja,es --force
 *   node scripts/generate_parallel_stories.mjs --from 1 --to 60 --langs en,ja,es --concurrency 5
 *
 * Security:
 *   Reads AI_BASE_URL / AI_API_KEY / AI_MODEL from .env.local.
 *   NEVER prints or logs any API key or raw .env.local content.
 */
import fs from "node:fs";
import path from "node:path";

const ROOT = process.cwd();
const OUT_DIR = path.join(ROOT, "data", "curated-courses");

const COURSE_META = {
  en: {
    file: "26_en_zero_to_a2_stories.json",
    slug: "lektio-orig-en-daily-stories-60",
    language_code: "en",
    title: "Lektio Daily Stories 60 (0→A2)",
    author: "Lektio Originals",
    description:
      "60 original everyday stories from zero to A2. Master edition matched 1-to-1 with the Japanese and Spanish editions for parallel reading.",
    level: "A1",
    shortLevel: "A1",
    coverImageUrl: null,
    tags: ["Lektio Originals", "0→A2", "Parallel Stories"],
    displayName: "English",
    namesNote: "Character names: Mia, Ken, Hana, Leo.",
  },
  ja: {
    file: "24_ja_zero_to_a2_stories.json",
    slug: "lektio-orig-ja-daily-stories-60",
    language_code: "ja",
    title: "Lektio 毎日ストーリー 60（0→A2）",
    author: "Lektio Originals",
    description:
      "ゼロからA2へ段階的に読めるオリジナル日常ストーリー60章。英語・スペイン語版と1対1で対応し、いつでも切り替えて対照学習できます。",
    level: "A1",
    shortLevel: "A1",
    coverImageUrl: null,
    tags: ["Lektio Originals", "0→A2", "Parallel Stories"],
    displayName: "Japanese",
    namesNote: "Character names: ミア, ケン, ハナ, レオ.",
  },
  es: {
    file: "25_es_zero_to_a2_stories.json",
    slug: "lektio-orig-es-daily-stories-60",
    language_code: "es",
    title: "Lektio Historias Diarias 60 (0→A2)",
    author: "Lektio Originals",
    description:
      "60 historias cotidianas originales paso a paso de 0 a A2. Emparejadas 1 a 1 con las ediciones en inglés y japonés para comparar y reforzar vocabulario.",
    level: "A1",
    shortLevel: "A1",
    coverImageUrl: null,
    tags: ["Lektio Originals", "0→A2", "Parallel Stories"],
    displayName: "Spanish",
    namesNote: "Character names: Mía, Ken, Hana, Leo.",
  },
  de: {
    file: "27_de_zero_to_a2_stories.json",
    slug: "lektio-orig-de-daily-stories-60",
    language_code: "de",
    title: "Lektio Alltagsgeschichten 60 (0→A2)",
    author: "Lektio Originals",
    description: "60 originale Alltagsgeschichten von 0 bis A2, 1-zu-1 parallel ausgerichtet.",
    level: "A1",
    shortLevel: "A1",
    coverImageUrl: null,
    tags: ["Lektio Originals", "0→A2", "Parallel Stories"],
    displayName: "German",
    namesNote: "Character names: Mia, Ken, Hana, Leo.",
  },
  it: {
    file: "28_it_zero_to_a2_stories.json",
    slug: "lektio-orig-it-daily-stories-60",
    language_code: "it",
    title: "Lektio Storie Quotidiane 60 (0→A2)",
    author: "Lektio Originals",
    description: "60 storie quotidiane originali da 0 a A2, allineate 1 a 1.",
    level: "A1",
    shortLevel: "A1",
    coverImageUrl: null,
    tags: ["Lektio Originals", "0→A2", "Parallel Stories"],
    displayName: "Italian",
    namesNote: "Character names: Mia, Ken, Hana, Leo.",
  },
  fr: {
    file: "29_fr_zero_to_a2_stories.json",
    slug: "lektio-orig-fr-daily-stories-60",
    language_code: "fr",
    title: "Lektio Histoires Quotidiennes 60 (0→A2)",
    author: "Lektio Originals",
    description: "60 histoires du quotidien originales de 0 à A2, alignées 1 à 1.",
    level: "A1",
    shortLevel: "A1",
    coverImageUrl: null,
    tags: ["Lektio Originals", "0→A2", "Parallel Stories"],
    displayName: "French",
    namesNote: "Character names: Mia, Ken, Hana, Leo.",
  },
};

/**
 * 60-chapter strict 1-to-1 parallel outline (01–20 A1 early, 21–40 A1 late, 41–60 A2).
 */
const OUTLINE = [
  // === Phase 1: 01–20 (level: A1, 0→A1 early) ===
  { n: 1, titleEn: "Morning Coffee", titleJa: "朝のコーヒー", titleEs: "El café de la mañana", plot: "Mia wakes up at 7:00, opens the window, feels the cool morning air, makes warm coffee, eats toast with jam, and smiles before starting the day." },
  { n: 2, titleEn: "The New Bag", titleJa: "新しいかばん", titleEs: "El bolso nuevo", plot: "Mia goes to a small shop near the station to buy a bag. She compares a red bag and a blue bag, asks the price, buys the blue one, and puts her notebook inside." },
  { n: 3, titleEn: "The Corner Café", titleJa: "駅前のかどカフェ", titleEs: "El café de la esquina", plot: "Mia meets Ken at a quiet corner café. She orders a hot tea and a small cake; Ken orders a cold coffee. They sit by the window and talk about their morning." },
  { n: 4, titleEn: "Shopping at the Supermarket", titleJa: "スーパーで買いもの", titleEs: "De compras en el súper", plot: "Mia goes to the supermarket with a short list: milk, eggs, apples, and bread. She forgets the tomatoes, goes back to get them, pays at the register, and walks home." },
  { n: 5, titleEn: "The Morning Bus", titleJa: "朝のバス", titleEs: "El autobús de la mañana", plot: "Mia waits at the bus stop at 8:15. She gets on the bus, finds an empty seat, and sits down. Later, the bus gets crowded and an older woman gets on. Mia stands up and gives her seat to the older woman. She gets off at the third stop near her school." },
  { n: 6, titleEn: "My Friend Hana", titleJa: "友だちのハナ", titleEs: "Mi amiga Hana", plot: "Mia introduces her friend Hana to Ken. Hana is from another city, likes music and cats, studies design, and is very friendly. The three agree to drink tea again." },
  { n: 7, titleEn: "Today Is Rainy", titleJa: "きょうは雨です", titleEs: "Hoy llueve", plot: "It rains in the morning, so Mia takes her yellow umbrella and boots. She walks slowly past wet streets and hears the rain on the café roof while drinking soup." },
  { n: 8, titleEn: "Sunday Cleaning", titleJa: "日曜日のおそうじ", titleEs: "Limpieza de domingo", plot: "On Sunday morning Mia opens the windows, plays soft music, cleans her desk, washes the cups in the sink, puts her books on the shelf, and waters the small green plant on the table. Her room looks bright and calm, so she sits down with warm tea and smiles." },
  { n: 9, titleEn: "The Smell of the Bakery", titleJa: "パン屋さんのいいにおい", titleEs: "El olor de la panadería", plot: "On the way home Mia smells fresh bread from the bakery. The baker shows her warm croissants and sweet rolls. She buys two rolls, one for herself and one for Hana." },
  { n: 10, titleEn: "Buying a Train Ticket", titleJa: "駅できっぷを買う", titleEs: "El billete en la estación", plot: "Mia goes to the train station for the first time to visit a park. She looks at the map, asks a kind staff member which platform to use, buys a ticket, and waits." },
  { n: 11, titleEn: "The Cat in the Park", titleJa: "公園のネコ", titleEs: "El gato del parque", plot: "After work Mia sits on a bench in the sunny park. A small orange cat walks over and sits next to her shoes. Mia speaks softly to the cat and feels happy." },
  { n: 12, titleEn: "An Evening Phone Call", titleJa: "夜の電話", titleEs: "La llamada de la noche", plot: "At 8:00 PM Mia calls her mother. Her mother asks about the weather and Mia's meals. Mia says she is well, eats vegetables every day, and misses her family." },
  { n: 13, titleEn: "My First Curry", titleJa: "はじめてのカレー", titleEs: "Mi primer curry", plot: "Ken invites Mia for dinner and cooks simple curry with carrots, potatoes, and rice. It is a little spicy, so they drink cold water and laugh together." },
  { n: 14, titleEn: "A Quiet Afternoon at the Library", titleJa: "図書館のしずかな午後", titleEs: "Una tarde en la biblioteca", plot: "On Saturday afternoon Mia goes to the local library. It is quiet and cool. She chooses a short picture book and reads for an hour at a wooden table." },
  { n: 15, titleEn: "Where Is My Watch?", titleJa: "時計がない！", titleEs: "No encuentro mi reloj", plot: "Mia is getting ready to go out and cannot find her watch. She looks under the chair, on the bed, and in her coat pocket. Finally she finds it next to the bathroom mirror." },
  { n: 16, titleEn: "Apples at the Market", titleJa: "八百屋さんのリンゴ", titleEs: "Las manzanas del mercado", plot: "Mia visits a small vegetable market with Leo. The shopkeeper recommends sweet red apples and fresh oranges. Leo buys a big bag of fruit for the weekend." },
  { n: 17, titleEn: "A Scarf on a Cold Day", titleJa: "寒い日のマフラー", titleEs: "La bufanda en un día frío", plot: "A cold wind blows today. Mia puts on her gray coat and her green scarf. At the bus stop her hands are cold, so she holds a warm bottle of tea." },
  { n: 18, titleEn: "A Weekend Walk", titleJa: "週末のさんぽ", titleEs: "Un paseo de fin de semana", plot: "Every Saturday Mia and Hana walk along the river. They look at the bridges, buy sweet snacks, and take one photo together." },
  { n: 19, titleEn: "A Birthday Card", titleJa: "お誕生日のカード", titleEs: "La tarjeta de cumpleaños", plot: "Tomorrow is Ken's birthday. Mia buys a simple paper card and a blue pen. At home she writes a short warm message and puts the card inside her bag." },
  { n: 20, titleEn: "A Small Party Night", titleJa: "小さいパーティーの夜", titleEs: "Una pequeña fiesta", plot: "Mia, Hana, and Leo surprise Ken with a small cake at home. They sing happy birthday, eat cake, drink juice, and talk about their favorite days of the year." },

  // === Phase 2: 21–40 (level: A1, A1 late — past tense & plans) ===
  { n: 21, titleEn: "Looking for a New Room", titleJa: "あたらしい部屋さがし", titleEs: "Buscando un piso nuevo", plot: "Last weekend Mia looked at two small apartments near the station. The first one was dark and noisy, so she decided to visit a brighter room on the third floor." },
  { n: 22, titleEn: "Moving Day", titleJa: "引っ越しの日", titleEs: "El día de la mudanza", plot: "Yesterday Mia moved into her new apartment with help from Ken and Leo. They carried six heavy boxes up the stairs, ordered pizza at night, and sat on the floor to eat." },
  { n: 23, titleEn: "I Caught a Cold", titleJa: "かぜをひきました", titleEs: "Me he resfriado", plot: "Mia woke up with a sore throat and a slight fever yesterday morning. She stayed in bed, drank warm honey water, and decided to go to the clinic if she did not feel better." },
  { n: 24, titleEn: "At the Small Clinic", titleJa: "小さい病院で", titleEs: "En la clínica del barrio", plot: "Mia went to the neighborhood clinic. The doctor checked her throat, said it was a light cold, and told her to rest for two days and drink plenty of water." },
  { n: 25, titleEn: "The Burned Pan", titleJa: "フライパンのこげ", titleEs: "La sartén quemada", plot: "Last night Mia tried to cook a new omelet recipe. Her phone rang while she was cooking, and she forgot the pan for three minutes. The bottom burned, so she laughed and made toast instead." },
  { n: 26, titleEn: "Salt Instead of Sugar", titleJa: "塩とさとうをまちがえた", titleEs: "Sal en lugar de azúcar", plot: "Hana baked cookies for her friends on Sunday. When Ken took the first bite, his face turned funny—she had used salt instead of sugar. Everyone laughed and went out to buy ice cream." },
  { n: 27, titleEn: "Shoes Bought Online", titleJa: "ネットで買ったくつ", titleEs: "Los zapatos por internet", plot: "Mia ordered a pair of white sneakers online last Tuesday. The box arrived on Friday, but the shoes were one size too small. She checked the website to see how to return them." },
  { n: 28, titleEn: "Returning the Package", titleJa: "荷物の返品", titleEs: "Devolver el paquete", plot: "This morning Mia printed the return label, put the shoes back in the box, and walked to the post office. The clerk helped her send it back, and Mia planned to buy the right size next week." },
  { n: 29, titleEn: "Interview at the Café", titleJa: "カフェのアルバイト面接", titleEs: "Entrevista en la cafetería", plot: "Ken wanted to save money for a summer trip, so he applied for a part-time job at a book café. Yesterday he met the manager, talked about his schedule, and felt nervous but hopeful." },
  { n: 30, titleEn: "First Day at Work", titleJa: "初出勤のメモ", titleEs: "Mi primer día de trabajo", plot: "Ken worked his first four-hour shift at the café today. He dropped one paper cup at first, but a coworker taught him how to make iced coffee. Next week he plans to work on Tuesday and Friday." },
  { n: 31, titleEn: "Greeting the Neighbor", titleJa: "おとなりさんのあいさつ", titleEs: "Saludos al vecino", plot: "After moving in, Mia knocked on her neighbor's door to say hello. Her neighbor was an older man who loves gardening and gave her a small jar of homemade jam." },
  { n: 32, titleEn: "I Forgot My Keys!", titleJa: "かぎをわすれた！", titleEs: "Olvidé las llaves dentro", plot: "Last Thursday Mia hurried out to throw away the trash and closed the door behind her. She realized her keys were on the table inside, so she called the building manager and waited downstairs." },
  { n: 33, titleEn: "Planning a Weekend Picnic", titleJa: "週末のピクニック計画", titleEs: "Planes para el picnic", plot: "Mia and her friends met at a café to plan a Sunday picnic. Hana promised to bring fruit, Leo said he would make sandwiches, and Mia planned to check the weather forecast." },
  { n: 34, titleEn: "A Rainy Day Picnic", titleJa: "雨に変わったピクニック", titleEs: "Un picnic bajo techo", plot: "On Sunday morning it suddenly started to rain heavily. Instead of canceling, they moved the picnic into Mia's living room, put a blanket on the floor, and played card games all afternoon." },
  { n: 35, titleEn: "Grandmother's Photo", titleJa: "おばあちゃんの写真", titleEs: "La foto de la abuela", plot: "While unpacking an old box, Mia found a photo of her grandmother at the seaside. She remembered eating watermelon together there and decided to visit her grandmother next month." },
  { n: 36, titleEn: "Fixing the Bicycle", titleJa: "自転車の修理", titleEs: "Arreglar la bicicleta", plot: "Yesterday Leo's bicycle got a flat tire on the way to class. He pushed it to a small repair shop, watched the mechanic fix it quickly, and rode home before dark." },
  { n: 37, titleEn: "The Wrong Train", titleJa: "まちがえた電車", titleEs: "El tren equivocado", plot: "Mia was tired on Friday evening and got on the express train by mistake. It passed her station, so she got off at the next town, discovered a pretty night bakery, and returned home happy." },
  { n: 38, titleEn: "Payday Treat", titleJa: "お給料日のごほうび", titleEs: "Un capricho del día de pago", plot: "Ken received his first part-time paycheck yesterday. He saved half of it for his trip, bought a warm bowl of noodles for dinner, and treated Mia to a small dessert." },
  { n: 39, titleEn: "Rearranging the Room", titleJa: "部屋の模様替え", titleEs: "Cambiando los muebles", plot: "Mia wanted more sunlight on her desk, so on Saturday she moved the table near the window and placed her books by the wall. She felt proud of how cozy the room looked." },
  { n: 40, titleEn: "Small Goals for Next Month", titleJa: "来月のちいさな目標", titleEs: "Mis metas del próximo mes", plot: "At the end of the month Mia wrote three simple plans in her notebook: cook dinner twice a week, wake up thirty minutes earlier, and take a short train trip with her friends." },

  // === Phase 3: 41–60 (level: A2 — dialogues, reasons & contrasts) ===
  { n: 41, titleEn: "A Short Trip to the Seaside", titleJa: "海辺の町への小旅行", titleEs: "Escapada al pueblo costero", plot: "On Saturday morning Mia and Ken took a two-hour train to a quiet seaside town. Although the wind was stronger than expected, the ocean view was clear and they walked along the harbor talking about their favorite memories." },
  { n: 42, titleEn: "Lost in the Town", titleJa: "道に迷った旅先で", titleEs: "Perdidos en el pueblo", plot: "While looking for an old restaurant in the town, they turned down the wrong narrow street. Because their map app stopped working, they asked a shopkeeper, who gave them clear directions and recommended a local tea." },
  { n: 43, titleEn: "A Surprise at the Guesthouse", titleJa: "旅館でのちょっとした発見", titleEs: "Una sorpresa en el alojamiento", plot: "Their small guesthouse had simple wooden rooms and a warm bath. At first Ken wondered why there was no big television, but soon he realized the quiet evening made it much easier to relax and read." },
  { n: 44, titleEn: "The Early Morning Market", titleJa: "早朝の市場", titleEs: "El mercado de la madrugada", plot: "They woke up at 6:00 AM to visit the morning market before the train back. Even though Mia was sleepy, she enjoyed tasting warm grilled snacks and chatting with a cheerful vendor." },
  { n: 45, titleEn: "A Shift Misunderstanding", titleJa: "シフトの誤解", titleEs: "Un malentendido con el turno", plot: "At the café Ken saw his name written on Thursday instead of Friday. He thought he had missed work, so he nervously talked to the manager. After checking the notebook together, they discovered it was just a date mistake." },
  { n: 46, titleEn: "An Important Email", titleJa: "はじめてのメール連絡", titleEs: "Un correo importante", plot: "Mia had to write a polite email to her teacher to change a meeting time because her train was delayed. She drafted it twice, checked the wording carefully, and was relieved when the teacher replied kindly." },
  { n: 47, titleEn: "Working as a Team", titleJa: "チーム作業の分担", titleEs: "Trabajando en equipo", plot: "In a weekend workshop Mia and Leo worked on a short presentation. Leo wanted to add many slides, whereas Mia preferred keeping it simple. They talked honestly and combined both ideas into a clear plan." },
  { n: 48, titleEn: "Different Ideas About Time", titleJa: "時間感覚のちがい", titleEs: "Distintas ideas sobre el tiempo", plot: "Hana invited friends for dinner at 6:00 PM. Ken arrived ten minutes early, while Leo came twenty minutes late because he thought dinner started casually. They joked about cultural habits and learned to clarify times." },
  { n: 49, titleEn: "The Custom of Gifts", titleJa: "おくりもののマナー", titleEs: "La costumbre de los regalos", plot: "Before visiting a friend's family home, Mia wondered what gift to bring. Hana explained that simple local sweets are always appreciated, because they can be shared easily after dinner." },
  { n: 50, titleEn: "Quiet Voices on the Train", titleJa: "声の大きさと静かな空間", titleEs: "Voces bajas en el tren", plot: "On a long commuter train Mia noticed how quiet everyone was, even when the car was full. When her phone started ringing loudly, she quickly turned it to silent and stepped aside to apologize." },
  { n: 51, titleEn: "Why There Was No Reply", titleJa: "返事が来ない理由", titleEs: "Por qué no contestó", plot: "Mia sent a message to Hana on Wednesday but did not get a reply for two days. She worried she had said something wrong, until Hana explained that her phone broke and she had borrowed a spare one." },
  { n: 52, titleEn: "The Borrowed Book", titleJa: "貸した本のゆくえ", titleEs: "El libro prestado", plot: "Ken asked Leo for the novel he had lent him a month ago, only to realize he had actually lent it to Mia instead. All three laughed at the mix-up and agreed to write a note next time." },
  { n: 53, titleEn: "Changing Plans for the Rain", titleJa: "雨の日の約束変更", titleEs: "Cambiando el plan por la lluvia", plot: "They had planned to cycle around the lake, but heavy rain arrived in the afternoon. Instead of feeling disappointed, they visited a small museum near the station and discovered an exhibition they loved." },
  { n: 54, titleEn: "A Mix-Up With Words", titleJa: "ことばの聞きちがい", titleEs: "Una confusión con las palabras", plot: "At a busy restaurant Mia tried to order a dish without onions, but the waiter heard something different. When the plate arrived, she explained politely and the staff happily brought a fresh bowl." },
  { n: 55, titleEn: "Finding My Own Pace", titleJa: "自分のペースを取りもどす", titleEs: "Recuperando mi ritmo", plot: "After two busy weeks, Mia felt tired and stressed. On Sunday she turned off her notifications for half a day, cooked a simple soup, and wrote down what truly mattered to her." },
  { n: 56, titleEn: "Advice for a Newcomer", titleJa: "後輩へのアドバイス", titleEs: "Un consejo para empezar", plot: "A new student asked Ken how he learned to work calmly at the busy café. Ken admitted he was nervous during his first week too, and advised writing small notes instead of trying to memorize everything." },
  { n: 57, titleEn: "Old Town and New Buildings", titleJa: "古い町並みを残すか新しくするか", titleEs: "Lo antiguo y lo moderno", plot: "At the café Mia and Hana talked about an old bakery closing down to become a modern office. Hana felt sad about losing tradition, while Mia hoped the new place could still welcome the neighborhood." },
  { n: 58, titleEn: "When I Almost Quit Studying", titleJa: "あきらめかけた勉強", titleEs: "Cuando casi dejo de estudiar", plot: "Mia felt her foreign language progress was too slow and almost skipped her evening reading. However, when she reread chapter one in her old notebook, she smiled because she understood every single word easily." },
  { n: 59, titleEn: "A Letter to Next Year", titleJa: "一年後の自分へ", titleEs: "Una carta para dentro de un año", plot: "Sitting by the window in the evening, Mia wrote a short letter to her future self. She described her friends, her small apartment, and the simple courage she wanted to keep over the next year." },
  { n: 60, titleEn: "The Start of a New Morning", titleJa: "あたらしい朝のはじまり", titleEs: "El comienzo de una nueva mañana", plot: "One year later Mia wakes up at 7:00 just like on the first day. She opens the window, makes warm coffee, and checks a message from Ken and Hana about their next trip together. Life feels richer, even though the morning is still simple." },
];

function loadEnvLocal() {
  const envPath = path.join(ROOT, ".env.local");
  if (!fs.existsSync(envPath)) return;
  const raw = fs.readFileSync(envPath, "utf8");
  for (const line of raw.split(/\r?\n/)) {
    const trimmed = line.trim();
    if (!trimmed || trimmed.startsWith("#")) continue;
    const eq = trimmed.indexOf("=");
    if (eq <= 0) continue;
    const key = trimmed.slice(0, eq).trim();
    let val = trimmed.slice(eq + 1).trim();
    if (
      (val.startsWith('"') && val.endsWith('"')) ||
      (val.startsWith("'") && val.endsWith("'"))
    ) {
      val = val.slice(1, -1);
    }
    if (!process.env[key]) {
      process.env[key] = val;
    }
  }
}

function parseArgs(argv) {
  const opts = { from: 1, to: 60, langs: ["en", "ja", "es"], force: false, concurrency: 5 };
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i];
    if (a === "--from" && argv[i + 1]) {
      opts.from = Number(argv[++i]);
    } else if (a === "--to" && argv[i + 1]) {
      opts.to = Number(argv[++i]);
    } else if (a === "--langs" && argv[i + 1]) {
      opts.langs = argv[++i]
        .split(",")
        .map((s) => s.trim().toLowerCase())
        .filter((s) => Boolean(COURSE_META[s]));
    } else if (a === "--concurrency" && argv[i + 1]) {
      opts.concurrency = Math.max(1, Math.min(10, Number(argv[++i]) || 5));
    } else if (a === "--force") {
      opts.force = true;
    }
  }
  if (!Number.isInteger(opts.from) || opts.from < 1 || opts.from > 60) {
    throw new Error("--from must be an integer between 1 and 60");
  }
  if (!Number.isInteger(opts.to) || opts.to < opts.from || opts.to > 60) {
    throw new Error("--to must be an integer between --from and 60");
  }
  if (opts.langs.length === 0) {
    throw new Error("--langs must include at least one supported language (en, ja, es, de, it, fr)");
  }
  return opts;
}

function getBandSpec(n) {
  if (n <= 20) {
    return {
      level: "A1",
      shortLevel: "A1",
      phase: "zero→A1 early",
      bounds: {
        en: [95, 155],
        es: [100, 165],
        ja: [180, 290],
        de: [95, 160],
        it: [95, 160],
        fr: [100, 165],
      },
      grammar: {
        en: "Use simple present tense, very short clear sentences, high-frequency everyday words repeated naturally. Ensure 100% logical consistency.",
        ja: "Strictly use polite です/ます form throughout every sentence (narrative and Q&A). Never mix plain-form endings. Use short natural sentences and common everyday words (e.g. 起きます instead of awkward 目をさまします).",
        es: "Use natural simple present tense, short clear sentences, high-frequency everyday vocabulary.",
      },
    };
  }
  if (n <= 40) {
    return {
      level: "A1",
      shortLevel: "A1",
      phase: "A1 late",
      bounds: {
        en: [145, 225],
        es: [150, 235],
        ja: [275, 435],
        de: [145, 230],
        it: [145, 230],
        fr: [150, 235],
      },
      grammar: {
        en: "Naturally use simple past tense and simple future/plan expressions (want to, plan to, going to). Ensure 100% logical consistency.",
        ja: "Strictly use polite です/ます/ました/でした form throughout every sentence (narrative and Q&A). Naturally use past tense and plan expressions (〜つもりです/〜たいです/〜予定です).",
        es: "Naturally use past tense (pretérito perfecto/indefinido) and simple plan/future expressions (voy a / quiero / planeo).",
      },
    };
  }
  return {
    level: "A2",
    shortLevel: "A2",
    phase: "A2",
    bounds: {
      en: [215, 310],
      es: [215, 320],
      ja: [410, 580],
      de: [210, 315],
      it: [210, 315],
      fr: [215, 320],
    },
    grammar: {
      en: "Include brief natural dialogues and reason/contrast connectors (because, but, although, however, so). Ensure 100% logical consistency.",
      ja: "Strictly use polite です/ます/ました/でした form in narration and Q&A (inside 「…」 quoted dialogue, natural polite tone is also preferred). Include short dialogues and connectors (から, ので, でも, けれど, しかし).",
      es: "Include brief natural dialogues and reason/contrast connectors (porque, pero, aunque, sin embargo, así que).",
    },
  };
}

function getTitleForLang(item, lang) {
  if (lang === "en") return item.titleEn;
  if (lang === "ja") return item.titleJa;
  if (lang === "es") return item.titleEs;
  return item.titleEn;
}

function countMetrics(lang, text) {
  const clean = (text || "").trim();
  if (lang === "ja") {
    const chars = clean.replace(/\s+/g, "").length;
    const termPunct = (clean.match(/[。？！]/g) || []).length;
    return { count: chars, unit: "chars", termPunct };
  }
  const words = clean.split(/\s+/).filter(Boolean).length;
  const termPunct = (clean.match(/[.?!]/g) || []).length;
  return { count: words, unit: "words", termPunct };
}

/**
 * Checks that the Japanese narrative & Q&A stay strictly in polite です/ます register
 * (skipping text inside 「…」 quotation marks).
 */
function checkJapanesePoliteness(text) {
  const blocks = text.split(/\n+/).map((b) => b.trim()).filter(Boolean);
  const bad = [];
  for (const block of blocks) {
    // Remove quoted dialogue segments so casual speech/greetings inside quotes don't false-positive
    const withoutQuotes = block.replace(/「[^」]*」/g, "「」");
    const sentences = withoutQuotes
      .split(/(?<=[。？！])/)
      .map((s) => s.trim())
      .filter(Boolean);
    for (const s of sentences) {
      if (s.includes("「」") && /^「」[。？！]?$/.test(s)) continue;
      // Known typo reported in early pilot
      if (/目をさみます|さみます/.test(s)) {
        bad.push(`wrong conjugation '${s}'`);
        continue;
      }
      // Question lines ending with か？ or のですか？
      if (/[？]$/.test(s)) {
        if (!/(か|ですか|ますか|ましたか|でしたか|ませんか|でしょうか|でしょう|かな)[？]$/.test(s)) {
          bad.push(`non-polite question '${s}'`);
        }
        continue;
      }
      // Statement sentences ending with 。
      if (/。$/.test(s)) {
        const core = s.slice(0, -1).trim();
        const isPolite =
          /(ます|です|ました|でした|ません|ませんでした|ましょう|しょう|ませんよ|ですね|ますね|ますよ|ですよ|ですから|ますから|でしたから|います|あります|ございます|ています|てあります|ていました|ていましたね|ていません|ありません|ではありません|じゃありません)$/.test(
            core
          );
        const isQuoteVerbOrInterjection = /(と言いました|と答えました|と思いました|と聞きました|と話しました|と笑いました|と約束しました|と説明しました|と気づきました|と決めました|と頼みました|「」)$/.test(
          core
        );
        const isShortExclam = /^(さあ|はい|いいえ|ああ|そう|もちろん)/.test(core) && core.length <= 12;
        if (!isPolite && !isQuoteVerbOrInterjection && !isShortExclam) {
          bad.push(`plain ending '${s.slice(-14)}'`);
        }
      }
    }
  }
  return bad;
}

function runQualityCheck(lang, chNum, content) {
  const band = getBandSpec(chNum);
  const issues = [];
  const text = (content || "").trim();
  const unit = lang === "ja" ? "chars" : "words";
  if (!text) return { ok: false, issues: ["empty content"], metrics: { count: 0, unit, termPunct: 0 } };

  const m = countMetrics(lang, text);
  const [min, max] = band.bounds[lang] || [100, 300];
  if (m.count < min || m.count > max) {
    issues.push(`length ${m.count} ${unit} outside [${min}, ${max}]`);
  }

  // Punctuation density (far stricter than curated-packs hasDirtyTranscript 0.005)
  if (m.termPunct < 6) {
    issues.push(`too few terminal punctuation marks (${m.termPunct})`);
  }
  if (lang === "ja") {
    if (!text.includes("。")) issues.push("missing Japanese period 。");
    if (!/[？]/.test(text)) issues.push("missing ？ in Q&A");
  } else {
    if (!text.includes(".")) issues.push("missing period .");
    if (!/\?/.test(text)) issues.push("missing ? in Q&A");
    const ratio = m.count > 0 ? m.termPunct / m.count : 0;
    if (ratio < 0.03) {
      issues.push(`punctuation ratio ${ratio.toFixed(4)} < 0.03`);
    }
  }

  // NEW Check 1: Trailing Q&A block MUST be exactly 3 separate lines (one Q&A per line)
  const paragraphs = text.split(/\n\s*\n/).map((p) => p.trim()).filter(Boolean);
  if (paragraphs.length < 3) {
    issues.push(`too few paragraphs (${paragraphs.length})`);
  }
  const qaBlock = paragraphs[paragraphs.length - 1] || "";
  const qaLines = qaBlock.split(/\n/).map((l) => l.trim()).filter(Boolean);
  if (qaLines.length !== 3) {
    issues.push(`trailing Q&A must be 3 separate lines (got ${qaLines.length})`);
  } else {
    for (let i = 0; i < qaLines.length; i++) {
      const qCount = (qaLines[i].match(/[?？]/g) || []).length;
      if (qCount !== 1) {
        issues.push(`Q&A line ${i + 1} must contain exactly 1 question mark (got ${qCount})`);
      }
    }
  }

  // Forbidden Markdown / template artifacts
  if (/^#{1,6}\s/m.test(text)) issues.push("contains Markdown heading");
  if (/^\s*[-*•・]\s/m.test(text)) issues.push("contains list bullet");
  if (/^\s*\d+[.)、]\s/m.test(text)) issues.push("contains numbered list");
  if (/\*\*/.test(text)) issues.push("contains Markdown bold");
  if (
    /(第一部分|第二部分|Part\s*\d|Q&A|(^|\n)\s*[QA]\s*[:：]|復習|复盘|質問と答え|Preguntas y respuestas|Resumen)/i.test(
      text
    )
  ) {
    issues.push("contains template heading/label");
  }

  // Language purity & JA politeness
  if (lang === "ja") {
    const simplifiedOnly = text.match(
      /[这们说个吗呢吧啦呀啊哦嗯为从没让给把被对还过时车书买卖钱听饭现经总问开电关见动发]/
    );
    if (simplifiedOnly) issues.push(`contains Simplified Chinese char '${simplifiedOnly[0]}'`);
    const latin = text.match(/[A-Za-z]{2,}/);
    if (latin) issues.push(`contains Latin word '${latin[0]}'`);
    if (!/[\u3040-\u30ff]/.test(text)) issues.push("missing Japanese kana");

    // NEW Check 2: Polite です/ます enforcement
    const politeIssues = checkJapanesePoliteness(text);
    if (politeIssues.length > 0) {
      issues.push(`JA register issue: ${politeIssues.slice(0, 2).join(", ")}`);
    }
  } else if (lang === "es") {
    if (/[\u3040-\u30ff\u3400-\u9fff]/.test(text)) issues.push("contains CJK characters");
    const enLeak = text.match(
      /\b(meaning|translation|note|example|answer|question|chapter|summary|english|japanese|vocabulary|review|hello|thanks|morning|today|coffee|friend|weather|weekend)\b/i
    );
    if (enLeak) issues.push(`contains English leak word '${enLeak[0]}'`);
  } else if (lang === "en") {
    if (/[\u3040-\u30ff\u3400-\u9fff]/.test(text)) issues.push("contains CJK characters");
  } else {
    if (/[\u3040-\u30ff\u3400-\u9fff]/.test(text)) issues.push("contains CJK characters");
  }

  return { ok: issues.length === 0, issues, metrics: m };
}

function buildMasterPrompts(item, band, retryFeedback) {
  const [min, max] = band.bounds.en;
  const center = Math.round((min + max) / 2);
  const system = [
    "You are a master graded-reader author writing Lektio Originals (English Master Edition).",
    "This English story is the canonical 1-to-1 source that will later be adapted into Japanese, Spanish, and other languages.",
    "Absolute rules:",
    "- Write ONLY clean, natural, logically consistent English prose.",
    "- Character names: Mia, Ken, Hana, Leo.",
    "- No Markdown symbols (#, *, -, bullets, numbering), no template headings (like Part 1, Q&A, Q:, A:).",
    "- Output ONLY the story body text (do not repeat the title).",
  ].join("\n");

  const lines = [
    `Chapter ${String(item.n).padStart(2, "0")} — Title: ${item.titleEn}`,
    `Level: ${band.level} (${band.phase})`,
    `Plot to tell: ${item.plot}`,
    `Style: ${band.grammar.en}`,
    `Structure:`,
    `- 3 to 4 short narrative paragraphs (2 to 3 sentences per paragraph), separated by one blank line.`,
    `- Followed by one blank line and EXACTLY 3 ultra-short Q&A lines.`,
    `- CRITICAL FORMATTING: Put EACH Q&A pair on its OWN separate line (3 lines total separated by single newlines). Example shape:`,
    `What time does Mia wake up? She wakes up at seven.`,
    `How is the morning air? It is cool.`,
    `What does Mia eat? She eats toast with jam.`,
    `- No labels like Q: or A:, no numbering, no bullets.`,
    `- Length target: STRICTLY between ${min} and ${max} English words (aim for ~${center} words).`,
  ];
  if (retryFeedback) {
    lines.push(``, `PREVIOUS DRAFT FAILED QC: ${retryFeedback}. Fix ALL issues above.`);
  }
  return { system, user: lines.join("\n") };
}

function buildAdaptPrompts(lang, item, band, masterText, retryFeedback) {
  const meta = COURSE_META[lang];
  const [min, max] = band.bounds[lang] || [100, 300];
  const center = Math.round((min + max) / 2);
  const unit = lang === "ja" ? "Japanese characters (excluding whitespace)" : "words";
  const targetTitle = getTitleForLang(item, lang);

  const system = [
    `You are a native-level ${meta.displayName} graded-reader author adapting a Lektio Originals story 1-to-1 from the English master.`,
    `Produce a NATURAL, idiomatic ${meta.displayName} adaptation—NOT a stiff literal word-for-word translation.`,
    "Absolute rules:",
    `- Output ONLY pure ${meta.displayName}. No English, no Chinese, no pinyin/romaji/furigana, no explanations.`,
    `- ${meta.namesNote}`,
    `- Preserve the exact same story events, logical sequence, paragraph count, and final 3 Q&A pairs as the English master.`,
    "- Do NOT use Markdown symbols (#, *, -, bullets, numbering) or template labels (Q:, A:, Q&A, 質問:, 答え:, Part 1).",
    "- Output ONLY the adapted story body text (do not repeat the title).",
  ].join("\n");

  const lines = [
    `Chapter ${String(item.n).padStart(2, "0")} — Title: ${targetTitle}`,
    `Level: ${band.level} (${band.phase})`,
    `Language rules: ${band.grammar[lang] || `Use natural ${meta.displayName} appropriate for ${band.level}.`}`,
    `Length target: STRICTLY between ${min} and ${max} ${unit} (aim for ~${center}).`,
    `CRITICAL Q&A FORMATTING: End with one blank line followed by EXACTLY 3 separate lines (one Q&A pair per line, separated by single newlines, NO labels, NO putting multiple Q&As on one line).`,
    lang === "ja"
      ? `CRITICAL JAPANESE RULE: Every single sentence in the narrative AND in the 3 Q&A lines MUST end in polite です/ます/ました/でした/ません/ましょう/か？ form. NEVER use plain endings like 目をさます or wrong conjugations like 目をさみます.`
      : "",
    ``,
    `ENGLISH MASTER SOURCE (adapt 1-to-1):`,
    masterText,
  ].filter(Boolean);

  if (retryFeedback) {
    lines.push(``, `PREVIOUS DRAFT FAILED QC: ${retryFeedback}. Fix ALL issues above.`);
  }
  return { system, user: lines.join("\n") };
}

async function callLLM({ baseUrl, apiKey, model }, system, user) {
  const endpoint = `${baseUrl.replace(/\/+$/, "")}/chat/completions`;
  let lastErr;
  for (let netAttempt = 1; netAttempt <= 3; netAttempt++) {
    try {
      const res = await fetch(endpoint, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${apiKey}`,
        },
        body: JSON.stringify({
          model,
          temperature: 0.45,
          messages: [
            { role: "system", content: system },
            { role: "user", content: user },
          ],
        }),
      });
      if (!res.ok) {
        const errText = await res.text().catch(() => "");
        throw new Error(`LLM HTTP ${res.status}: ${errText.slice(0, 200)}`);
      }
      const data = await res.json();
      const content = data?.choices?.[0]?.message?.content;
      if (typeof content !== "string" || !content.trim()) {
        throw new Error("LLM returned empty content");
      }
      return content.trim().replace(/\r\n/g, "\n").replace(/\n{3,}/g, "\n\n");
    } catch (err) {
      lastErr = err;
      if (netAttempt < 3) {
        await new Promise((r) => setTimeout(r, 1200 * netAttempt));
      }
    }
  }
  throw lastErr;
}

function loadOrInitCourse(lang) {
  const meta = COURSE_META[lang];
  const filePath = path.join(OUT_DIR, meta.file);
  if (fs.existsSync(filePath)) {
    try {
      const parsed = JSON.parse(fs.readFileSync(filePath, "utf8"));
      const existing = parsed?.courses?.[0];
      if (existing && Array.isArray(existing.chapters)) {
        // Always refresh metadata from COURSE_META so description/tags stay up to date
        existing.slug = meta.slug;
        existing.language_code = meta.language_code;
        existing.title = meta.title;
        existing.author = meta.author;
        existing.description = meta.description;
        existing.level = meta.level;
        existing.shortLevel = meta.shortLevel;
        existing.coverImageUrl = null;
        existing.tags = meta.tags;
        return { filePath, course: existing };
      }
    } catch {
      // fall through
    }
  }
  return {
    filePath,
    course: {
      slug: meta.slug,
      language_code: meta.language_code,
      title: meta.title,
      author: meta.author,
      description: meta.description,
      level: meta.level,
      shortLevel: meta.shortLevel,
      coverImageUrl: meta.coverImageUrl,
      tags: meta.tags,
      chapters: [],
    },
  };
}

function saveCourse(filePath, course) {
  fs.mkdirSync(path.dirname(filePath), { recursive: true });
  course.chapters.sort((a, b) => Number(a.num) - Number(b.num));
  fs.writeFileSync(filePath, JSON.stringify({ courses: [course] }, null, 2) + "\n", "utf8");
}

async function generateChapter(cfg, lang, item, masterText) {
  const band = getBandSpec(item.n);
  const maxAttempts = 4; // 1 initial + up to 3 retries
  let feedback = "";
  let lastText = "";
  let lastQc = null;

  for (let attempt = 1; attempt <= maxAttempts; attempt++) {
    const { system, user } =
      lang === "en"
        ? buildMasterPrompts(item, band, feedback)
        : buildAdaptPrompts(lang, item, band, masterText, feedback);
    const text = await callLLM(cfg, system, user);
    const qc = runQualityCheck(lang, item.n, text);
    lastText = text;
    lastQc = qc;
    if (qc.ok) {
      return { text, qc, attempts: attempt };
    }
    feedback = qc.issues.join("; ");
  }
  return { text: lastText, qc: lastQc, attempts: maxAttempts };
}

async function runPool(items, concurrency, worker) {
  let idx = 0;
  const results = new Array(items.length);
  const runners = Array.from({ length: Math.min(concurrency, items.length) }, async () => {
    while (idx < items.length) {
      const i = idx++;
      results[i] = await worker(items[i], i);
    }
  });
  await Promise.all(runners);
  return results;
}

async function main() {
  loadEnvLocal();
  const opts = parseArgs(process.argv.slice(2));

  const apiKey = String(process.env.AI_API_KEY || "").trim();
  const baseUrl = String(process.env.AI_BASE_URL || "https://api.deepseek.com/v1").trim();
  const model = String(process.env.AI_MODEL || "deepseek-chat").trim();

  if (!apiKey || apiKey.includes("your-ai-api-key")) {
    console.error("ERROR: AI_API_KEY is missing or placeholder in .env.local.");
    process.exit(1);
  }

  const cfg = { baseUrl, apiKey, model };
  console.log(
    `Lektio Parallel Stories (EN-Master) | range=${opts.from}..${opts.to} | langs=${opts.langs.join(",")} | concurrency=${opts.concurrency} | model=${model}`
  );

  // Load master store always if any non-en lang is requested
  const needMaster = opts.langs.some((l) => l !== "en");
  const allLangs = needMaster && !opts.langs.includes("en") ? ["en", ...opts.langs] : opts.langs;
  const stores = {};
  for (const l of allLangs) {
    stores[l] = loadOrInitCourse(l);
  }

  const rangeItems = OUTLINE.slice(opts.from - 1, opts.to);
  const stats = { pass: 0, skip: 0, warn: 0 };

  // Step 1: Ensure EN master chapters exist if en is requested
  if (opts.langs.includes("en")) {
    console.log(`\n--- Step 1: EN Master (${opts.from}..${opts.to}) ---`);
    await runPool(rangeItems, opts.concurrency, async (item) => {
      const numStr = String(item.n).padStart(2, "0");
      const band = getBandSpec(item.n);
      const store = stores.en;
      const existing = store.course.chapters.find((c) => Number(c.num) === item.n);
      if (existing && !opts.force && runQualityCheck("en", item.n, existing.content).ok) {
        stats.skip++;
        return;
      }
      const { text, qc, attempts } = await generateChapter(cfg, "en", item, null);
      const chObj = {
        num: numStr,
        title: item.titleEn,
        content: text,
        level: band.level,
        shortLevel: band.shortLevel,
        audioUrl: null,
        coverImageUrl: null,
      };
      const ix = store.course.chapters.findIndex((c) => Number(c.num) === item.n);
      if (ix >= 0) store.course.chapters[ix] = chObj;
      else store.course.chapters.push(chObj);
      saveCourse(store.filePath, store.course);

      if (qc.ok) {
        stats.pass++;
        console.log(`[EN #${numStr}] PASS | ${qc.metrics.count}w | punct=${qc.metrics.termPunct} | att=${attempts}`);
      } else {
        stats.warn++;
        console.warn(`[EN #${numStr}] WARN | ${qc.metrics.count}w | att=${attempts} | ${qc.issues.join("; ")}`);
      }
    });
  }

  // Step 2: Adapt each requested non-en target language from EN master
  for (const lang of opts.langs.filter((l) => l !== "en")) {
    console.log(`\n--- Step 2: Adapt ${lang.toUpperCase()} from EN Master (${opts.from}..${opts.to}) ---`);
    await runPool(rangeItems, opts.concurrency, async (item) => {
      const numStr = String(item.n).padStart(2, "0");
      const band = getBandSpec(item.n);
      const store = stores[lang];
      const masterCh = stores.en.course.chapters.find((c) => Number(c.num) === item.n);
      if (!masterCh || !masterCh.content) {
        stats.warn++;
        console.error(`[${lang.toUpperCase()} #${numStr}] ERROR: missing EN master chapter #${numStr}`);
        return;
      }
      const existing = store.course.chapters.find((c) => Number(c.num) === item.n);
      if (existing && !opts.force && runQualityCheck(lang, item.n, existing.content).ok) {
        stats.skip++;
        return;
      }
      const { text, qc, attempts } = await generateChapter(cfg, lang, item, masterCh.content);
      const chObj = {
        num: numStr,
        title: getTitleForLang(item, lang),
        content: text,
        level: band.level,
        shortLevel: band.shortLevel,
        audioUrl: null,
        coverImageUrl: null,
      };
      const ix = store.course.chapters.findIndex((c) => Number(c.num) === item.n);
      if (ix >= 0) store.course.chapters[ix] = chObj;
      else store.course.chapters.push(chObj);
      saveCourse(store.filePath, store.course);

      if (qc.ok) {
        stats.pass++;
        console.log(`[${lang.toUpperCase()} #${numStr}] PASS | ${qc.metrics.count}${lang === "ja" ? "c" : "w"} | punct=${qc.metrics.termPunct} | att=${attempts}`);
      } else {
        stats.warn++;
        console.warn(`[${lang.toUpperCase()} #${numStr}] WARN | ${qc.metrics.count}${lang === "ja" ? "c" : "w"} | att=${attempts} | ${qc.issues.join("; ")}`);
      }
    });
  }

  console.log(`\nSummary: PASS=${stats.pass} SKIP=${stats.skip} WARN=${stats.warn}`);
  if (stats.warn > 0) {
    process.exitCode = 1;
  }
}

main().catch((err) => {
  console.error("FATAL:", err.message || err);
  process.exit(1);
});
