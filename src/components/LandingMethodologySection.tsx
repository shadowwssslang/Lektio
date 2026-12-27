"use client";

import { useState } from "react";
import { ArrowRight, Check, EyeOff, Gauge, Languages, Sparkles } from "lucide-react";
import { Reveal } from "@/components/EditorialMotion";

interface LandingMethodologySectionProps {
  isZh: boolean;
  isTw?: boolean;
  serifFont: string;
}

const SCALE_TIERS = [
  { cefr: "A1", min: "1000" },
  { cefr: "A2", min: "1150" },
  { cefr: "B1", min: "1300" },
  { cefr: "B2", min: "1500", highlight: true },
  { cefr: "C1", min: "1700" },
  { cefr: "C2", min: "1850+" },
];

export default function LandingMethodologySection({
  isZh,
  isTw = false,
  serifFont,
}: LandingMethodologySectionProps) {
  const [bridgeSimB2, setBridgeSimB2] = useState(true);
  const [showLayer2Preview, setShowLayer2Preview] = useState(false);

  const pick = (zh: string, tw: string, en: string) => (isZh ? (isTw ? tw : zh) : en);

  return (
    <section
      id="methodology"
      className="scroll-mt-16 bg-[linear-gradient(180deg,_#FFFFFF_0%,_#F4FBF7_100%)] text-slate-900 border-t border-slate-200/70 py-20 lg:py-24"
    >
      <div className="max-w-7xl w-full mx-auto px-5 sm:px-8">
        <Reveal delay={0} className="max-w-3xl mb-12 space-y-3.5">
          <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-emerald-50 border border-emerald-200/80 text-emerald-700 text-xs font-semibold">
            <span className="w-1.5 h-1.5 rounded-full bg-emerald-500" />
            <span>{pick("LEKTIO 2.0 · 四大核心方法论", "LEKTIO 2.0 · 四大核心方法論", "LEKTIO 2.0 · CORE METHODOLOGY")}</span>
          </div>
          <h2
            className="text-3xl sm:text-4xl lg:text-[40px] leading-[1.18] font-semibold text-slate-900"
            style={{ fontFamily: serifFont }}
          >
            {pick(
              "把学久了最别扭的 4 个环节，按二语习得规律重做一遍。",
              "把學久了最彆扭的 4 個環節，按二語習得規律重做一遍。",
              "Four everyday reading habits, rebuilt around real language acquisition."
            )}
          </h2>
          <p className="text-[15px] leading-relaxed text-slate-600">
            {pick(
              "不是堆砌更多打卡与词表，而是去掉蓝词噪音、传统词典干扰、虚高词数和死板翻译设置，让每一次阅读和查词都真正顺手。",
              "不是堆砌更多打卡與詞表，而是去掉藍詞噪音、傳統詞典干擾、虛高詞數和死板翻譯設定，讓每一次閱讀和查詞都真正順手。",
              "Instead of streaks and cluttered word lists, Lektio 2.0 removes blue-word noise, dictionary overload, inflated word counts, and rigid translation settings."
            )}
          </p>
        </Reveal>

        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
          {/* Pillar 1: Zero-Blue-Word Reverse Tracking */}
          <Reveal delay={60}>
            <div className="h-full rounded-2xl bg-white border border-slate-200/80 p-6 sm:p-7 shadow-[0_2px_12px_rgba(15,23,42,0.03)] flex flex-col justify-between gap-5">
              <div className="space-y-3">
                <div className="flex items-center justify-between">
                  <span className="inline-flex items-center gap-2 text-xs font-bold text-emerald-700 bg-emerald-50 border border-emerald-100 px-2.5 py-1 rounded-full">
                    <EyeOff className="w-3.5 h-3.5" />
                    <span>{pick("01 · 读得顺", "01 · 讀得順", "01 · EFFORTLESS FLOW")}</span>
                  </span>
                  <span className="text-[11px] font-medium text-slate-400">
                    {pick("零蓝词反向追踪", "零藍詞反向追蹤", "Reverse Tracking")}
                  </span>
                </div>
                <h3 className="text-xl font-bold text-slate-900">
                  {pick("告别满屏蓝词，把页面还给沉浸阅读", "告別滿屏藍詞，把頁面還給沉浸閱讀", "No sea of blue words—just clean reading")}
                </h3>
                <p className="text-[13.5px] leading-relaxed text-slate-600">
                  {pick(
                    "传统阅读器把未点击的词全标成蓝色，逼你像填问卷一样逐个点消。Lektio 2.0 改用反向追踪：顺畅读过的词默认已懂，系统只安静记录真正卡住你的词。",
                    "傳統閱讀器把未點擊的詞全標成藍色，逼你像填問卷一樣逐個點消。Lektio 2.0 改用反向追蹤：順暢讀過的詞預設已懂，系統只安靜記錄真正卡住你的詞。",
                    "Traditional apps highlight every unseen word in blue, turning reading into a clicking chore. Lektio assumes you know what you read smoothly and quietly tracks only what slows you down."
                  )}
                </p>
              </div>

              <div className="rounded-xl bg-slate-50/90 border border-slate-200/70 p-4 space-y-2.5 text-xs">
                <div className="flex items-center gap-2 text-slate-400">
                  <span className="shrink-0 font-semibold w-14">{pick("传统工具", "傳統工具", "Legacy")}</span>
                  <div className="flex flex-wrap gap-1">
                    {["The", "morning", "air", "felt", "brisk", "and", "quiet."].map((w) => (
                      <span
                        key={w}
                        className="px-1.5 py-0.5 rounded bg-sky-100/90 text-sky-700/80 line-through decoration-sky-400/60"
                      >
                        {w}
                      </span>
                    ))}
                  </div>
                </div>
                <div className="flex items-center gap-2 text-slate-800">
                  <span className="shrink-0 font-bold text-emerald-700 w-14">Lektio 2</span>
                  <p className="text-[13px] text-slate-800">
                    The morning air felt{" "}
                    <span className="px-1 py-0.5 rounded bg-amber-100/90 border-b border-amber-400 font-medium text-slate-900">
                      brisk
                    </span>{" "}
                    and quiet.
                  </p>
                </div>
              </div>
            </div>
          </Reveal>

          {/* Pillar 2: Two-Layer Zero-Jargon Contextual Lookup */}
          <Reveal delay={120}>
            <div className="h-full rounded-2xl bg-white border border-slate-200/80 p-6 sm:p-7 shadow-[0_2px_12px_rgba(15,23,42,0.03)] flex flex-col justify-between gap-5">
              <div className="space-y-3">
                <div className="flex items-center justify-between">
                  <span className="inline-flex items-center gap-2 text-xs font-bold text-emerald-700 bg-emerald-50 border border-emerald-100 px-2.5 py-1 rounded-full">
                    <Sparkles className="w-3.5 h-3.5" />
                    <span>{pick("02 · 查得懂", "02 · 查得懂", "02 · TWO-LAYER LOOKUP")}</span>
                  </span>
                  <span className="text-[11px] font-medium text-slate-400">
                    {pick("自研两层语境查词法", "自研兩層語境查詞法", "Zero-Jargon Gloss")}
                  </span>
                </div>
                <h3 className="text-xl font-bold text-slate-900">
                  {pick("第一层 2–8 字秒懂，第二层按需长词感", "第一層 2–8 字秒懂，第二層按需長詞感", "Instant contextual gloss, deeper imagery on demand")}
                </h3>
                <p className="text-[13.5px] leading-relaxed text-slate-600">
                  {pick(
                    "拒绝一弹十几条义项和 n./v. 语法术语。第一层只给当前句最精准的一个意思；遇到高频多义或易混词，再按需展开核心画面、延伸脉络与 ≠ 假朋友避坑。",
                    "拒絕一彈十幾條義項和 n./v. 語法術語。第一層只給當前句最精準的一個意思；遇到高頻多義或易混詞，再按需展開核心畫面、延伸脈絡與 ≠ 假朋友避坑。",
                    "No wall of 12 dictionary definitions or POS jargon. Layer 1 delivers one crisp contextual meaning; Layer 2 expands core imagery, extensions, and ≠ false-friend alerts only when useful."
                  )}
                </p>
              </div>

              <div className="rounded-xl bg-slate-50/90 border border-slate-200/70 p-4 space-y-2.5">
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-baseline gap-2.5">
                    <span className="text-sm font-bold text-slate-900">embarazada</span>
                    <span className="text-xs font-semibold text-emerald-700 bg-emerald-50 border border-emerald-200/70 px-2 py-0.5 rounded-md">
                      {pick("怀孕的 [≠ 尴尬]", "懷孕的 [≠ 尷尬]", "pregnant [≠ embarrassed]")}
                    </span>
                  </div>
                  <button
                    type="button"
                    onClick={() => setShowLayer2Preview((v) => !v)}
                    className="text-[11px] font-semibold text-emerald-700 hover:text-emerald-800 cursor-pointer shrink-0"
                  >
                    {showLayer2Preview
                      ? pick("收起第二层", "收起第二層", "Hide Layer 2")
                      : pick("展开第二层 →", "展開第二層 →", "Peek Layer 2 →")}
                  </button>
                </div>
                {showLayer2Preview ? (
                  <div className="text-xs text-slate-600 bg-white border border-slate-200/70 rounded-lg p-2.5 space-y-1">
                    <div className="font-medium text-slate-800">
                      {pick("≠ 英文 embarrassed（尴尬）—— 经典西英假朋友", "≠ 英文 embarrassed（尷尬）—— 經典西英假朋友", "≠ English 'embarrassed' — classic Spanish false friend")}
                    </div>
                    <div className="text-slate-500">
                      {pick("真正表达“尴尬”在西班牙语里常用 avergonzado / incómodo。", "真正表達「尷尬」在西班牙語裡常用 avergonzado / incómodo。", "Use avergonzado or incómodo for 'embarrassed' in Spanish.")}
                    </div>
                  </div>
                ) : (
                  <p className="text-[11.5px] text-slate-500">
                    {pick("简单词直接留白不打扰；多义/易混词点一下才展开画面与避坑。", "簡單詞直接留白不打擾；多義/易混詞點一下才展開畫面與避坑。", "Simple words stay clean; polysemous or tricky words expand only when tapped.")}
                  </p>
                )}
              </div>
            </div>
          </Reveal>

          {/* Pillar 3: B2 Smart Language Bridging (Laddering) */}
          <Reveal delay={180}>
            <div className="h-full rounded-2xl bg-white border border-slate-200/80 p-6 sm:p-7 shadow-[0_2px_12px_rgba(15,23,42,0.03)] flex flex-col justify-between gap-5">
              <div className="space-y-3">
                <div className="flex items-center justify-between">
                  <span className="inline-flex items-center gap-2 text-xs font-bold text-emerald-700 bg-emerald-50 border border-emerald-100 px-2.5 py-1 rounded-full">
                    <Languages className="w-3.5 h-3.5" />
                    <span>{pick("03 · 跨得稳", "03 · 跨得穩", "03 · SMART LADDERING")}</span>
                  </span>
                  <span className="text-[11px] font-medium text-slate-400">
                    {pick("B2 智能语系桥接", "B2 智能語系橋接", "B2 Auto-Bridge")}
                  </span>
                </div>
                <h3 className="text-xl font-bold text-slate-900">
                  {pick("随进步自动切换翻译语言，绝不用生词解释生词", "隨進步自動切換翻譯語言，絕不用生詞解釋生詞", "Auto-upgrades your bridge language at B2—never obscure words")}
                </h3>
                <p className="text-[13.5px] leading-relaxed text-slate-600">
                  {pick(
                    "亲缘外语未达 1500（B2）前默认母语直译；一旦英语或同语系外语跨过 B2，系统自动切为高频熟词桥接，边学新语种边无痛巩固二外，遇生僻词自动白话化或回退母语。",
                    "親緣外語未達 1500（B2）前預設母語直譯；一旦英語或同語系外語跨過 B2，系統自動切為高頻熟詞橋接，邊學新語種邊無痛鞏固二外，遇生僻詞自動白話化或回退母語。",
                    "Starts in your native language until a related language crosses 1500 (B2), then upgrades to everyday-word bridging—reinforcing your B2 language while guarding against obscure glosses."
                  )}
                </p>
              </div>

              <div className="rounded-xl bg-slate-50/90 border border-slate-200/70 p-4 space-y-2.5">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-[11px] font-semibold text-slate-500">
                    {pick("试着切换英语水平看西语推荐变化：", "試著切換英語水平看西語推薦變化：", "Toggle English level to see Spanish bridge:")}
                  </span>
                  <div className="inline-flex rounded-lg bg-white border border-slate-200 p-0.5 text-[11px] font-semibold">
                    <button
                      type="button"
                      onClick={() => setBridgeSimB2(false)}
                      className={`px-2 py-0.5 rounded-md transition cursor-pointer ${
                        !bridgeSimB2 ? "bg-slate-900 text-white" : "text-slate-500 hover:text-slate-800"
                      }`}
                    >
                      1491 · B1
                    </button>
                    <button
                      type="button"
                      onClick={() => setBridgeSimB2(true)}
                      className={`px-2 py-0.5 rounded-md transition cursor-pointer ${
                        bridgeSimB2 ? "bg-emerald-600 text-white" : "text-slate-500 hover:text-slate-800"
                      }`}
                    >
                      1520 · B2
                    </button>
                  </div>
                </div>
                <div className="flex items-center justify-between gap-2 rounded-lg bg-white border border-slate-200/80 px-3 py-2 text-xs">
                  <div className="flex items-center gap-1.5 font-semibold text-slate-800">
                    <span>Español</span>
                    <ArrowRight className="w-3.5 h-3.5 text-slate-400" />
                    <span className={bridgeSimB2 ? "text-emerald-700" : "text-slate-700"}>
                      {bridgeSimB2
                        ? pick("English（高频熟词桥接）", "English（高頻熟詞橋接）", "English (Everyday Bridge)")
                        : pick("简体中文（母语直译）", "繁體中文（母語直譯）", "Native Language")}
                    </span>
                  </div>
                  <span className="inline-flex items-center gap-1 text-[11px] text-emerald-700 font-medium">
                    <Check className="w-3 h-3" />
                    {bridgeSimB2 ? pick("已自动升级", "已自動升級", "Auto-upgraded") : pick("差 9 分到 B2", "差 9 分到 B2", "9 pts to B2")}
                  </span>
                </div>
              </div>
            </div>
          </Reveal>

          {/* Pillar 4: 1000-2000 Unified Proficiency Scale */}
          <Reveal delay={240}>
            <div className="h-full rounded-2xl bg-white border border-slate-200/80 p-6 sm:p-7 shadow-[0_2px_12px_rgba(15,23,42,0.03)] flex flex-col justify-between gap-5">
              <div className="space-y-3">
                <div className="flex items-center justify-between">
                  <span className="inline-flex items-center gap-2 text-xs font-bold text-emerald-700 bg-emerald-50 border border-emerald-100 px-2.5 py-1 rounded-full">
                    <Gauge className="w-3.5 h-3.5" />
                    <span>{pick("04 · 测得准", "04 · 測得準", "04 · UNIFIED SCALE")}</span>
                  </span>
                  <span className="text-[11px] font-medium text-slate-400">
                    {pick("1000–2000 统一标尺", "1000–2000 統一標尺", "1000–2000 Rating")}
                  </span>
                </div>
                <h3 className="text-xl font-bold text-slate-900">
                  {pick("用真实阅读与听力能力分，取代虚高“已知词数”", "用真實閱讀與聽力能力分，取代虛高「已知詞數」", "Real reading & listening ratings instead of fake word counts")}
                </h3>
                <p className="text-[13.5px] leading-relaxed text-slate-600">
                  {pick(
                    "告别把人名、复数变形全算进去的虚高词数。Lektio 用 1000–2000 跨语种统一标尺对应 A1–C2，按真实材料难度与查词密度动态评估，没开始的语种如实显示「未评估」。",
                    "告別把人名、複數變形全算進去的虛高詞數。Lektio 用 1000–2000 跨語種統一標尺對應 A1–C2，按真實材料難度與查詞密度動態評估，沒開始的語種如實顯示「未評估」。",
                    "Word counts inflate fast with names and plurals. Lektio's cross-language 1000–2000 scale maps cleanly to A1–C2 from real reading difficulty and lookup density—showing Unassessed until you begin."
                  )}
                </p>
              </div>

              <div className="rounded-xl bg-slate-50/90 border border-slate-200/70 p-4 space-y-2.5">
                <div className="grid grid-cols-6 gap-1.5 text-center">
                  {SCALE_TIERS.map((tier) => (
                    <div
                      key={tier.cefr}
                      className={`rounded-lg py-1.5 px-1 border text-[11px] ${
                        tier.highlight
                          ? "bg-emerald-600 text-white border-emerald-600 font-bold shadow-xs"
                          : "bg-white text-slate-700 border-slate-200/80 font-semibold"
                      }`}
                    >
                      <div>{tier.cefr}</div>
                      <div className={`text-[10px] tabular-nums ${tier.highlight ? "text-emerald-100" : "text-slate-400"}`}>
                        {tier.min}
                      </div>
                    </div>
                  ))}
                </div>
                <div className="flex items-center justify-between text-[11px] text-slate-500">
                  <span>{pick("阅读 & 听力双轨独立追踪", "閱讀 & 聽力雙軌獨立追蹤", "Separate Reading & Listening tracks")}</span>
                  <span className="font-semibold text-emerald-700">
                    {pick("B2 (1500) = 桥接解锁线", "B2 (1500) = 橋接解鎖線", "B2 (1500) = Bridge Unlock")}
                  </span>
                </div>
              </div>
            </div>
          </Reveal>
        </div>
      </div>
    </section>
  );
}
