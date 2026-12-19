"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  Check,
  CheckCircle2,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  Download,
  Flame,
  Languages,
  Loader2,
  LogOut,
  MoreVertical,
  PanelRight,
  Plus,
  RotateCw,
  Volume2,
  X,
} from "lucide-react";
import { CountryFlag, getEditorialCover } from "@/components/CountryFlag";
import { BrandLogo } from "@/components/BrandLogo";
import { ZhTwAutoConvert } from "@/components/ZhTwAutoConvert";
import { BottomAudioBar, ReaderMode } from "@/components/reader/BottomAudioBar";
import { InlineWordPopup } from "@/components/reader/InlineWordPopup";
import { ProgressStatsPopover } from "@/components/reader/ProgressStatsPopover";
import { ReaderMoreMenu, TextLayoutMode } from "@/components/reader/ReaderMoreMenu";
import {
  DEFAULT_READER_APPEARANCE,
  getFontOption,
  loadReaderAppearance,
  PAPER_THEME_META,
  ReaderAppearance,
  ReaderSettingsPopover,
  saveReaderAppearance,
} from "@/components/reader/ReaderSettingsPopover";
import {
  generateFullLessonAudio,
  getCachedLessonAudio,
} from "@/lib/audioGenerator";
import {
  AudioSyncCalibration,
  buildSpeechWeightedMap,
  EMPTY_AUDIO_SYNC_CALIBRATION,
  loadAudioSyncCalibration,
  resolveSentenceAtTime,
  resolveTimeForSentence,
  saveAudioSyncCalibration,
  SentenceTimestamp,
  upsertSyncAnchor,
} from "@/lib/audioSync";
import { makePocketItemId, upsertOutputPocketItem } from "@/lib/localDb";
import {
  containsHanzi,
  getChinesePinyin,
  isRubySupportedLang,
  splitJapaneseRuby,
} from "@/lib/rubyAnnotator";
import { buildUserPhraseTrie, detectSentencePhrases } from "@/lib/phraseDetector";
import {
  AutoPreprocessProgress,
  WordInspectorPanel,
} from "@/components/reader/WordInspectorPanel";
import { SettingsView } from "@/components/settings/SettingsView";
import {
  isCustomAiReady,
  loadCustomAiConfig,
  loadV2UpgradedSet,
  markV2UpgradedTerms,
  resolveActivePromptTemplate,
} from "@/lib/aiLookupConfig";
import { getCachedLookup, setCachedLookup } from "@/lib/lookupCache";
import {
  awardCoins,
  computeTransitionCoins,
  getActivityStats,
  LINGQ_COIN_RULES,
  setDailyGoal,
  UserActivityStats,
} from "@/lib/gamification";
import { getBuiltInCourseBySlug } from "@/lib/gradedCourses";
import { ensurePreloadedCatalog } from "@/lib/preloadedCatalog";
import { getUIStrings } from "@/lib/i18n";
import { getReaderStrings } from "@/lib/i18n-reader";
import { getLanguageConfig, TARGET_LANGUAGES } from "@/lib/languages";
import { getEffectiveTranslationLocale } from "@/lib/preferences";
import {
  bulkMarkWordsKnown,
  createLesson,
  getSavedCourse,
  getVocabMap,
  openOrCreateCourseChapter,
  parseCourseSourceUrl,
  readLibrarySnapshot,
  recordLessonOpened,
  updateUserPreferences,
  upsertVocabItem,
} from "@/lib/storage";
import { normalizeTerm, tokenizeText, WordToken } from "@/lib/tokenizer";
import {
  CourseRecord,
  DictionaryCandidate,
  Lesson,
  LookupResult,
  UILocale,
  UserProfile,
  VocabItem,
  VocabStatus,
} from "@/lib/types";

interface ReaderViewProps {
  profile: UserProfile;
  lesson: Lesson;
}

export default function ReaderView({ profile, lesson }: ReaderViewProps) {
  const router = useRouter();
  const t = getUIStrings(profile.ui_locale);
  const r = getReaderStrings(profile.ui_locale);
  const langConfig = getLanguageConfig(lesson.language_code);
  const cover = getEditorialCover(lesson.id + lesson.title);

  // Course & Chapter navigation context (for Graded Series & Auto-Chaptered Gutenberg Books)
  const courseRef = useMemo(() => parseCourseSourceUrl(lesson.source_url), [lesson.source_url]);
  const [courseContext, setCourseContext] = useState<CourseRecord | null>(null);
  const [switchingChapter, setSwitchingChapter] = useState(false);

  useEffect(() => {
    if (!courseRef) {
      setCourseContext(null);
      return;
    }
    let cancelled = false;
    const saved = getSavedCourse(profile.id, lesson.language_code, courseRef.courseSlug);
    if (saved) {
      setCourseContext(saved);
      return;
    }
    void ensurePreloadedCatalog(lesson.language_code).then(() => {
      if (cancelled) return;
      setCourseContext(getBuiltInCourseBySlug(lesson.language_code, courseRef.courseSlug));
    });
    return () => {
      cancelled = true;
    };
  }, [courseRef, profile.id, lesson.language_code]);

  const currentChapterIdx = useMemo(() => {
    if (!courseContext || !courseRef) return -1;
    return courseContext.chapters.findIndex((c) => c.num === courseRef.chapterNum);
  }, [courseContext, courseRef]);

  const prevChapter =
    courseContext && currentChapterIdx > 0 ? courseContext.chapters[currentChapterIdx - 1] : null;
  const nextChapter =
    courseContext &&
    currentChapterIdx >= 0 &&
    currentChapterIdx + 1 < courseContext.chapters.length
      ? courseContext.chapters[currentChapterIdx + 1]
      : null;

  async function handleGoToChapter(chapterNum: string) {
    if (!courseContext || switchingChapter) return;
    setSwitchingChapter(true);
    try {
      stopAudio();
      const target = await openOrCreateCourseChapter({
        userId: profile.id,
        course: courseContext,
        chapterNum,
        voiceId,
      });
      router.push(`/lessons/${target.id}`);
    } finally {
      setSwitchingChapter(false);
    }
  }

  const sentences = useMemo(
    () => tokenizeText(lesson.content, langConfig.bcp47),
    [lesson.content, langConfig.bcp47]
  );

  // Full LingQ Aa Appearance State
  const [appearance, setAppearance] = useState<ReaderAppearance>(DEFAULT_READER_APPEARANCE);
  const rubyLang = isRubySupportedLang(lesson.language_code);
  const rubyEnabled = Boolean(rubyLang && appearance.showRubyAnnotation);
  const [jaFurigana, setJaFurigana] = useState<{
    readings: Record<string, string>;
    sentenceReadings: Record<number, Record<string, string>>;
  }>({ readings: {}, sentenceReadings: {} });
  const [jaFuriganaLoading, setJaFuriganaLoading] = useState(false);

  const zhPinyinMap = useMemo(() => {
    if (rubyLang !== "zh" || !appearance.showRubyAnnotation) return {} as Record<string, string>;
    const map: Record<string, string> = {};
    for (const s of sentences) {
      for (const tok of s.tokens) {
        if (!tok.isWordLike || map[tok.text] || !containsHanzi(tok.text)) continue;
        const py = getChinesePinyin(tok.text);
        if (py) map[tok.text] = py;
      }
    }
    return map;
  }, [rubyLang, appearance.showRubyAnnotation, sentences]);

  useEffect(() => {
    if (rubyLang !== "ja" || !appearance.showRubyAnnotation) return;
    let active = true;
    const cacheKey = `lektio_furigana_v1_${lesson.id}`;
    if (typeof window !== "undefined") {
      try {
        const cached = window.localStorage.getItem(cacheKey);
        if (cached) {
          const parsed = JSON.parse(cached) as {
            readings?: Record<string, string>;
            sentenceReadings?: Record<number, Record<string, string>>;
          };
          if (parsed?.readings && Object.keys(parsed.readings).length > 0) {
            setJaFurigana({
              readings: parsed.readings,
              sentenceReadings: parsed.sentenceReadings || {},
            });
            return;
          }
        }
      } catch {
        // ignore storage errors
      }
    }

    async function loadFurigana() {
      setJaFuriganaLoading(true);
      try {
        const uniqueKanjiTokens = Array.from(
          new Set(
            sentences.flatMap((s) =>
              s.tokens
                .filter((tk) => tk.isWordLike && containsHanzi(tk.text))
                .map((tk) => tk.text)
            )
          )
        );
        const res = await fetch("/api/furigana", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            sentences: sentences.map((s) => s.text),
            tokens: uniqueKanjiTokens,
          }),
        });
        if (!res.ok) return;
        const data = (await res.json()) as {
          readings?: Record<string, string>;
          sentenceReadings?: Record<number, Record<string, string>>;
        };
        if (!active) return;
        const nextVal = {
          readings: data.readings || {},
          sentenceReadings: data.sentenceReadings || {},
        };
        setJaFurigana(nextVal);
        if (typeof window !== "undefined" && Object.keys(nextVal.readings).length > 0) {
          try {
            window.localStorage.setItem(cacheKey, JSON.stringify(nextVal));
          } catch {
            // ignore quota error
          }
        }
      } catch {
        // silent fallback to plain kanji
      } finally {
        if (active) setJaFuriganaLoading(false);
      }
    }

    loadFurigana();
    return () => {
      active = false;
    };
  }, [rubyLang, appearance.showRubyAnnotation, lesson.id, sentences]);

  function toggleRubyAnnotation() {
    const next = { ...appearance, showRubyAnnotation: !appearance.showRubyAnnotation };
    saveReaderAppearance(next);
    setAppearance(next);
  }

  function renderTokenText(tok: WordToken, sentenceIdx: number) {
    if (!rubyEnabled || !containsHanzi(tok.text)) return tok.text;
    if (rubyLang === "zh") {
      const py = zhPinyinMap[tok.text];
      if (!py) return tok.text;
      return (
        <ruby className="ling-ruby">
          {tok.text}
          <rt>{py}</rt>
        </ruby>
      );
    }
    if (rubyLang === "ja") {
      const reading =
        jaFurigana.sentenceReadings[sentenceIdx]?.[tok.text] ||
        jaFurigana.readings[tok.text];
      if (!reading) return tok.text;
      const segments = splitJapaneseRuby(tok.text, reading);
      return (
        <>
          {segments.map((seg, idx) =>
            seg.ruby ? (
              <ruby key={idx} className="ling-ruby">
                {seg.text}
                <rt>{seg.ruby}</rt>
              </ruby>
            ) : (
              <span key={idx}>{seg.text}</span>
            )
          )}
        </>
      );
    }
    return tok.text;
  }

  function renderSentenceTokens(s: { index: number; text: string; tokens: WordToken[] }) {
    const phraseMap = sentencePhrasesByIdx.get(s.index);
    const nodes: React.ReactNode[] = [];
    let i = 0;
    while (i < s.tokens.length) {
      if (
        activePhraseSpan &&
        activePhraseSpan.sentenceIndex === s.index &&
        i === activePhraseSpan.startTokenIdx
      ) {
        const spanEnd = Math.min(s.tokens.length - 1, activePhraseSpan.endTokenIdx);
        const sliceTokens = s.tokens.slice(i, spanEnd + 1);
        nodes.push(
          <span
            key={`drag-ph-${i}-${spanEnd}`}
            onClick={(e) => e.stopPropagation()}
            className="bg-[#dce8ff] text-slate-900 rounded-[5px] px-1 -mx-0.5 ring-[1.5px] ring-[#3b82f6] shadow-[0_1px_3px_rgba(59,130,246,0.18)]"
          >
            {sliceTokens.map((tItem, offset) => (
              <span key={i + offset} data-token-idx={i + offset} className={tItem.isWordLike ? "ling-word" : undefined}>
                {tItem.isWordLike ? renderTokenText(tItem, s.index) : tItem.text}
              </span>
            ))}
          </span>
        );
        i = spanEnd + 1;
        continue;
      }
      const phrase = phraseMap?.get(i);
      if (phrase) {
        const isPhraseSelected =
          Boolean(selectedToken?.isPhrase) &&
          selectedToken?.token.sentenceIndex === s.index &&
          selectedToken?.token.normalized === phrase.normalized &&
          (selectedToken.tokenIdx === undefined || selectedToken.tokenIdx === phrase.startTokenIdx);
        const phraseToken: WordToken = {
          text: phrase.text,
          normalized: phrase.normalized,
          isWordLike: true,
          sentenceIndex: s.index,
        };
        const startIdx = phrase.startTokenIdx;
        const endIdx = phrase.endTokenIdx;
        const statusClass =
          phrase.status >= 1 && phrase.status <= 4
            ? `ling-status-${phrase.status}`
            : "bg-[#eef3ff] hover:bg-[#e1ebff] text-inherit rounded px-1 -mx-0.5 border-b border-blue-200/75";
        const innerTokens = s.tokens.slice(startIdx, endIdx + 1);
        nodes.push(
          <span
            key={`ph-${startIdx}`}
            onClick={(e) => {
              e.stopPropagation();
              const r = e.currentTarget.getBoundingClientRect();
              handleSelectWord(
                phraseToken,
                s.text,
                true,
                {
                  x: r.left + r.width / 2,
                  y: r.top,
                  bottom: r.bottom,
                },
                startIdx
              );
            }}
            className={`ling-word ${statusClass} ${isPhraseSelected ? "ling-selected" : ""}`}
          >
            {innerTokens.map((innerTok, offset) => {
              const absIdx = startIdx + offset;
              if (!innerTok.isWordLike) {
                return <span key={absIdx}>{innerTok.text}</span>;
              }
              const innerSt = vocabMap[innerTok.normalized]?.status ?? 0;
              const isInnerSelected =
                !selectedToken?.isPhrase &&
                selectedToken?.token.sentenceIndex === innerTok.sentenceIndex &&
                (selectedToken.tokenIdx === undefined
                  ? selectedToken.token.normalized === innerTok.normalized
                  : selectedToken.tokenIdx === absIdx);
              const innerStatusClass =
                innerSt >= 1 && innerSt <= 4 ? `ling-status-${innerSt}` : "";
              return (
                <span
                  key={absIdx}
                  onClick={(e) => {
                    e.stopPropagation();
                    // First click selects the phrase (easy 1-4 / Ignore);
                    // clicking any word inside an already-selected phrase selects that individual word!
                    if (isPhraseSelected || e.altKey) {
                      const r = e.currentTarget.getBoundingClientRect();
                      handleSelectWord(
                        innerTok,
                        s.text,
                        false,
                        {
                          x: r.left + r.width / 2,
                          y: r.top,
                          bottom: r.bottom,
                        },
                        absIdx
                      );
                    } else {
                      const wrapperRect =
                        e.currentTarget.parentElement?.getBoundingClientRect() ??
                        e.currentTarget.getBoundingClientRect();
                      handleSelectWord(
                        phraseToken,
                        s.text,
                        true,
                        {
                          x: wrapperRect.left + wrapperRect.width / 2,
                          y: wrapperRect.top,
                          bottom: wrapperRect.bottom,
                        },
                        startIdx
                      );
                    }
                  }}
                  className={`${innerStatusClass ? `rounded px-0.5 ${innerStatusClass}` : ""} ${
                    isInnerSelected ? "ling-selected rounded px-0.5" : ""
                  }`}
                >
                  {renderTokenText(innerTok, s.index)}
                </span>
              );
            })}
          </span>
        );
        i = endIdx + 1;
        continue;
      }

      const tok = s.tokens[i];
      const idx = i;
      if (!tok.isWordLike) {
        nodes.push(<span key={idx}>{tok.text}</span>);
      } else {
        const st = vocabMap[tok.normalized]?.status ?? 0;
        const isSelected =
          !selectedToken?.isPhrase &&
          selectedToken?.token.sentenceIndex === tok.sentenceIndex &&
          (selectedToken.tokenIdx === undefined
            ? selectedToken.token.normalized === tok.normalized
            : selectedToken.tokenIdx === idx);
        const isGreyPhrase =
          st === 0 && tok.text.includes("-") && tok.text.length >= 4;
        nodes.push(
          <span
            key={idx}
            data-token-idx={idx}
            onClick={(e) => {
              e.stopPropagation();
              const r = e.currentTarget.getBoundingClientRect();
              handleSelectWord(
                tok,
                s.text,
                isGreyPhrase,
                {
                  x: r.left + r.width / 2,
                  y: r.top,
                  bottom: r.bottom,
                },
                idx
              );
            }}
            className={`ling-word ${
              isGreyPhrase
                ? "bg-[#eef3ff] hover:bg-[#e1ebff] rounded px-1 border-b border-blue-200/75"
                : `ling-status-${st}`
            } ${isSelected ? "ling-selected" : ""}`}
          >
            {renderTokenText(tok, s.index)}
          </span>
        );
      }
      i += 1;
    }
    return nodes;
  }
  const [aaOpen, setAaOpen] = useState(false);
  const [moreMenuOpen, setMoreMenuOpen] = useState(false);
  const [progressOpen, setProgressOpen] = useState(false);
  const [langMenuOpen, setLangMenuOpen] = useState(false);
  const [addingLang, setAddingLang] = useState(false);
  const [langQuery, setLangQuery] = useState("");
  const [knownByLang, setKnownByLang] = useState<Record<string, number>>({});
  const [inlineAnchor, setInlineAnchor] = useState<{ x: number; y: number; bottom?: number } | null>(null);
  const [activePhraseSpan, setActivePhraseSpan] = useState<{
    sentenceIndex: number;
    startTokenIdx: number;
    endTokenIdx: number;
  } | null>(null);
  const aaRef = useRef<HTMLDivElement | null>(null);
  const moreRef = useRef<HTMLDivElement | null>(null);
  const progressRef = useRef<HTMLDivElement | null>(null);
  const langMenuRef = useRef<HTMLDivElement | null>(null);

  const [mode, setMode] = useState<ReaderMode>("scroll");
  const [textLayout, setTextLayout] = useState<TextLayoutMode>("paragraphs");
  // Default to inline two-tier word popup (zero eye-sweep); user can still toggle right sidebar on demand
  const [panelOpen, setPanelOpen] = useState(false);
  const [pureReadingMode, setPureReadingMode] = useState(false);
  const [panelTab, setPanelTab] = useState<"list" | "detail">("list");

  // Auto-collapse right vocabulary panel on mobile/tablet so article text fills the screen cleanly
  useEffect(() => {
    if (typeof window !== "undefined" && window.innerWidth < 1024) {
      setPanelOpen(false);
    }
  }, []);
  const [showReaderGuide, setShowReaderGuide] = useState(false);
  useEffect(() => {
    if (typeof window === "undefined") return;
    try {
      if (!window.localStorage.getItem("lektio_reader_guide_seen_v1")) {
        setShowReaderGuide(true);
      }
    } catch {
      // ignore storage errors
    }
  }, []);
  const dismissReaderGuide = useCallback(() => {
    setShowReaderGuide(false);
    try {
      window.localStorage.setItem("lektio_reader_guide_seen_v1", "1");
    } catch {
      // ignore
    }
  }, []);
  const [overlayModal, setOverlayModal] = useState<"none" | "settings" | "stats" | "help">("none");

  // Smart word-budget pagination for Page Mode (~220 words per page, never splitting a sentence)
  const pages = useMemo(() => {
    const TARGET_WORDS_PER_PAGE = 220;
    const result: typeof sentences[] = [];
    let current: typeof sentences = [];
    let wordCount = 0;

    for (const s of sentences) {
      const sWords = s.tokens.filter((tk) => tk.isWordLike).length;
      if (current.length > 0 && wordCount + sWords > TARGET_WORDS_PER_PAGE) {
        result.push(current);
        current = [s];
        wordCount = sWords;
      } else {
        current.push(s);
        wordCount += sWords;
      }
    }
    if (current.length > 0) result.push(current);
    return result.length > 0 ? result : [[]];
  }, [sentences]);

  const totalPages = pages.length;
  const [pageIdx, setPageIdx] = useState(0);
  const textScrollRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    setPageIdx((p) => Math.min(p, Math.max(0, totalPages - 1)));
  }, [totalPages]);

  function goToPage(nextIdx: number) {
    const clamped = Math.max(0, Math.min(totalPages - 1, nextIdx));
    setPageIdx(clamped);
    textScrollRef.current?.scrollTo({ top: 0, behavior: "smooth" });
  }

  const [activeSentenceIdx, setActiveSentenceIdx] = useState(0);

  // Speech-weighted sentence timing map (down-weights unspoken metadata headers & models pauses)
  // (automatically superseded once per-sentence WhisperX [start_ms, end_ms] timestamps are present)
  const sentenceAudioMap = useMemo(
    () => buildSpeechWeightedMap(sentences, lesson.title),
    [sentences, lesson.title]
  );
  const [audioSyncCal, setAudioSyncCal] = useState<AudioSyncCalibration>(EMPTY_AUDIO_SYNC_CALIBRATION);
  const [sentenceTimestamps, setSentenceTimestamps] = useState<SentenceTimestamp[] | null>(null);
  const [aligningAudio, setAligningAudio] = useState(false);

  useEffect(() => {
    setAudioSyncCal(loadAudioSyncCalibration(lesson.id));
    setSentenceTimestamps(null);
    recordLessonOpened(profile.id, lesson.id);
  }, [profile.id, lesson.id]);
  const [voiceId, setVoiceId] = useState(
    lesson.voice_id || langConfig.voices[0]?.id || "en-US-AndrewMultilingualNeural"
  );
  const [playbackRate, setPlaybackRate] = useState(1.0);
  const [loopSentence, setLoopSentence] = useState(false);
  const [autoAdvance, setAutoAdvance] = useState(true);

  // Persist & restore reading position (pageIdx + activeSentenceIdx) per user + lesson
  const readerPosKey = `lektio_reader_pos_v1_${profile.id}_${lesson.id}`;
  const vocabNotesKey = `lektio_vocab_notes_v1_${profile.id}_${lesson.language_code}`;
  const posRestoredRef = useRef(false);

  useEffect(() => {
    if (typeof window === "undefined") return;
    posRestoredRef.current = false;
    try {
      const raw = window.localStorage.getItem(readerPosKey);
      if (raw) {
        const parsed = JSON.parse(raw) as { pageIdx?: number; activeSentenceIdx?: number };
        if (typeof parsed.pageIdx === "number" && parsed.pageIdx >= 0) {
          setPageIdx(Math.min(parsed.pageIdx, Math.max(0, totalPages - 1)));
        }
        if (typeof parsed.activeSentenceIdx === "number" && parsed.activeSentenceIdx >= 0) {
          setActiveSentenceIdx(Math.min(parsed.activeSentenceIdx, Math.max(0, sentences.length - 1)));
        }
      }
    } catch {
      // ignore
    } finally {
      posRestoredRef.current = true;
    }
  }, [readerPosKey, totalPages, sentences.length]);

  useEffect(() => {
    if (!posRestoredRef.current || typeof window === "undefined") return;
    try {
      window.localStorage.setItem(
        readerPosKey,
        JSON.stringify({ pageIdx, activeSentenceIdx, updatedAt: Date.now() })
      );
    } catch {
      // ignore
    }
  }, [readerPosKey, pageIdx, activeSentenceIdx]);

  const readSavedVocabNote = useCallback(
    (normalizedTerm: string): string => {
      if (typeof window === "undefined") return "";
      try {
        const raw = window.localStorage.getItem(vocabNotesKey);
        if (!raw) return "";
        const map = JSON.parse(raw) as Record<string, string>;
        return map[normalizedTerm] || "";
      } catch {
        return "";
      }
    },
    [vocabNotesKey]
  );

  const writeSavedVocabNote = useCallback(
    (normalizedTerm: string, note: string) => {
      if (typeof window === "undefined") return;
      try {
        const raw = window.localStorage.getItem(vocabNotesKey);
        const map: Record<string, string> = raw ? JSON.parse(raw) : {};
        if (note.trim()) map[normalizedTerm] = note.trim();
        else delete map[normalizedTerm];
        window.localStorage.setItem(vocabNotesKey, JSON.stringify(map));
      } catch {
        // ignore
      }
    },
    [vocabNotesKey]
  );

  // Sentence translation cache & toggle
  const [showTranslation, setShowTranslation] = useState(false);
  const [translations, setTranslations] = useState<Record<number, string>>({});
  const [translatingIdx, setTranslatingIdx] = useState<number | null>(null);

  // Phrase selection floating pill
  const [phraseDraft, setPhraseDraft] = useState<{
    text: string;
    sentenceText: string;
    sentenceIdx: number;
  } | null>(null);

  const [vocabMap, setVocabMap] = useState<Record<string, VocabItem>>(() => {
    // 0ms instant paint from local SWR snapshot so opening a lesson NEVER flashes all-blue!
    const snap = readLibrarySnapshot(profile.id, lesson.language_code);
    if (!snap) return {};
    const hydrated: Record<string, VocabItem> = {};
    for (const [norm, st] of Object.entries(snap.vocabStatusMap)) {
      hydrated[norm] = {
        language_code: lesson.language_code,
        term: norm,
        normalized_term: norm,
        status: st,
        meaning: "",
        phonetic: "",
        context_sentence: "",
      };
    }
    return hydrated;
  });
  // Always-fresh vocab map for async lookup callbacks (avoids stale closures)
  const vocabMapRef = useRef(vocabMap);
  vocabMapRef.current = vocabMap;
  const userPhraseTrie = useMemo(() => buildUserPhraseTrie(vocabMap), [vocabMap]);
  const sentencePhrasesByIdx = useMemo(() => {
    const byIdx = new Map<number, ReturnType<typeof detectSentencePhrases>>();
    for (const s of sentences) {
      const matched = detectSentencePhrases(
        s.tokens,
        lesson.language_code,
        vocabMap,
        userPhraseTrie
      );
      if (matched.size > 0) byIdx.set(s.index, matched);
    }
    return byIdx;
  }, [sentences, lesson.language_code, vocabMap, userPhraseTrie]);
  const [activity, setActivity] = useState<UserActivityStats>(() =>
    getActivityStats(profile.id, lesson.language_code)
  );
  const [selectedToken, setSelectedToken] = useState<{
    token: WordToken;
    sentenceText: string;
    isPhrase?: boolean;
    tokenIdx?: number;
  } | null>(null);

  const [meaningInput, setMeaningInput] = useState("");
  const [phoneticInput, setPhoneticInput] = useState("");
  const [grammarNote, setGrammarNote] = useState("");
  const [lookupDictionaries, setLookupDictionaries] = useState<DictionaryCandidate[]>([]);
  const [lookupLoading, setLookupLoading] = useState(false);
  // "fast" (default) = free dictionary / cache, "ai" = on-demand V3.0 contextual AI
  const [lookupPhase, setLookupPhase] = useState<"idle" | "fast" | "ai">("idle");
  const [lookupSource, setLookupSource] = useState<LookupResult["source"] | null>(null);
  const [lookupLocaleOverride, setLookupLocaleOverride] = useState<UILocale | null>(null);
  const [customAiCfg, setCustomAiCfg] = useState(() => loadCustomAiConfig());
  const [settingsInitialTab, setSettingsInitialTab] = useState<"general" | "ai">("general");
  const [preprocessRunState, setPreprocessRunState] = useState<{
    running: boolean;
    done: number;
    total: number;
    skipped: number;
    currentTerm?: string;
  }>({ running: false, done: 0, total: 0, skipped: 0 });
  const preprocessAbortRef = useRef<AbortController | null>(null);
  const autoPreprocessTriggeredRef = useRef(false);
  const [vocabLoaded, setVocabLoaded] = useState(false);
  const [toast, setToast] = useState("");

  // Audio playback & live timer
  const [playingKey, setPlayingKey] = useState<string | null>(null);
  const [audioLoadingKey, setAudioLoadingKey] = useState<string | null>(null);
  const [audioCurrentTime, setAudioCurrentTime] = useState(0);
  const [audioDuration, setAudioDuration] = useState(0);
  const [generatedAudioUrl, setGeneratedAudioUrl] = useState<string | null>(null);
  const [generatingAudio, setGeneratingAudio] = useState(false);
  const [generateProgress, setGenerateProgress] = useState("");
  const [chapterPlaying, setChapterPlaying] = useState(false);
  const [chapterCurrentTime, setChapterCurrentTime] = useState(0);
  const [chapterDuration, setChapterDuration] = useState(0);
  const [shortcutsOpen, setShortcutsOpen] = useState(false);
  const effectiveAudioUrl = lesson.audio_url || generatedAudioUrl;

  // Auto-restore cached Neural Audiobook MP3 from IndexedDB (0ms on revisit!)
  useEffect(() => {
    if (lesson.audio_url) return;
    let revoked = false;
    let objUrl: string | null = null;
    getCachedLessonAudio(lesson.id, voiceId).then((blob) => {
      if (revoked || !blob) return;
      objUrl = URL.createObjectURL(blob);
      setGeneratedAudioUrl(objUrl);
    });
    return () => {
      revoked = true;
      if (objUrl) URL.revokeObjectURL(objUrl);
    };
  }, [lesson.id, lesson.audio_url, voiceId]);

  const audioGenCtrlRef = useRef<AbortController | null>(null);

  async function handleGenerateFullAudio() {
    if (generatingAudio) {
      audioGenCtrlRef.current?.abort();
      audioGenCtrlRef.current = null;
      setGeneratingAudio(false);
      setGenerateProgress("");
      return;
    }
    const ctrl = new AbortController();
    audioGenCtrlRef.current = ctrl;
    setGeneratingAudio(true);
    setGenerateProgress(r.readerAudioPreparing);
    try {
      const blob = await generateFullLessonAudio({
        lessonId: lesson.id,
        text: lesson.content,
        langCode: lesson.language_code,
        voiceId,
        signal: ctrl.signal,
        onProgress: (done, total) => {
          if (ctrl.signal.aborted) return;
          setGenerateProgress(r.readerAudioGenerating(done, total));
        },
      });
      if (ctrl.signal.aborted) return;
      const url = URL.createObjectURL(blob);
      setGeneratedAudioUrl((prev) => {
        if (prev) URL.revokeObjectURL(prev);
        return url;
      });
      showToast(r.readerAudioReady);
      setTimeout(() => {
        if (chapterAudioRef.current) {
          chapterAudioRef.current.playbackRate = playbackRate;
          chapterAudioRef.current.play().catch(() => {});
        }
      }, 150);
    } catch (err) {
      if (err instanceof DOMException && err.name === "AbortError") return;
      showToast(r.readerAudioFailed);
    } finally {
      if (audioGenCtrlRef.current === ctrl) {
        audioGenCtrlRef.current = null;
        setGeneratingAudio(false);
        setGenerateProgress("");
      }
    }
  }

  const chapterAudioRef = useRef<HTMLAudioElement | null>(null);
  const audioRef = useRef<HTMLAudioElement | null>(null);
  const audioCacheRef = useRef<Map<string, string>>(new Map());
  const audioReqIdRef = useRef(0);
  const lookupReqIdRef = useRef(0);
  const lastPhraseSelectAtRef = useRef(0);
  const loopRef = useRef(loopSentence);
  loopRef.current = loopSentence;
  const autoAdvanceRef = useRef(autoAdvance);
  autoAdvanceRef.current = autoAdvance;
  const sentenceRefs = useRef<Record<number, HTMLParagraphElement | null>>({});

  // Sync playbackRate live to any currently playing audio element
  useEffect(() => {
    if (audioRef.current) {
      audioRef.current.playbackRate = playbackRate;
    }
    if (chapterAudioRef.current) {
      chapterAudioRef.current.playbackRate = playbackRate;
    }
  }, [playbackRate]);

  // Abort ongoing full-audio synthesis & revoke all cached ObjectURLs on unmount
  useEffect(() => {
    const cache = audioCacheRef.current;
    return () => {
      audioGenCtrlRef.current?.abort();
      for (const u of cache.values()) {
        URL.revokeObjectURL(u);
      }
      cache.clear();
      if (typeof window !== "undefined" && "speechSynthesis" in window) {
        window.speechSynthesis.cancel();
      }
    };
  }, []);

  useEffect(() => {
    setAppearance(loadReaderAppearance());
  }, []);

  useEffect(() => {
    function handleOutside(e: MouseEvent) {
      if (aaRef.current && !aaRef.current.contains(e.target as Node)) {
        setAaOpen(false);
      }
      if (moreRef.current && !moreRef.current.contains(e.target as Node)) {
        setMoreMenuOpen(false);
      }
      if (progressRef.current && !progressRef.current.contains(e.target as Node)) {
        setProgressOpen(false);
      }
      if (langMenuRef.current && !langMenuRef.current.contains(e.target as Node)) {
        setLangMenuOpen(false);
        setAddingLang(false);
        setLangQuery("");
      }
    }
    document.addEventListener("mousedown", handleOutside);
    return () => document.removeEventListener("mousedown", handleOutside);
  }, []);

  useEffect(() => {
    if (!langMenuOpen) return;
    let active = true;
    const codes = Array.from(new Set([...profile.target_languages, lesson.language_code]));
    Promise.all(
      codes.map(async (code) => {
        const vm = await getVocabMap(profile.id, code);
        const cnt = Object.values(vm).filter((v) => v.status === 5).length;
        return [code, cnt] as const;
      })
    ).then((pairs) => {
      if (active) setKnownByLang(Object.fromEntries(pairs));
    });
    return () => {
      active = false;
    };
  }, [langMenuOpen, profile.id, profile.target_languages, lesson.language_code]);

  useEffect(() => {
    let mounted = true;
    autoPreprocessTriggeredRef.current = false;
    setVocabLoaded(false);
    getVocabMap(profile.id, lesson.language_code).then((map) => {
      if (mounted) {
        setVocabMap(map);
        setVocabLoaded(true);
      }
    });
    return () => {
      mounted = false;
      preprocessAbortRef.current?.abort();
      stopAudio();
    };
  }, [profile.id, lesson.language_code]);

  // Compute pending blue + non-V2 yellow words for this lesson
  const pendingPreprocessQueue = useMemo(() => {
    const upgradedSet = loadV2UpgradedSet(profile.id, lesson.language_code);
    const seen = new Set<string>();
    const queue: {
      term: string;
      normalized: string;
      sentenceText: string;
      isBlue: boolean;
      existingStatus: VocabStatus;
    }[] = [];

    for (const s of sentences) {
      for (const tok of s.tokens) {
        if (!tok.isWordLike || seen.has(tok.normalized)) continue;
        // Skip pure digits / single-char ASCII noise
        if (/^\d+$/.test(tok.normalized) || (tok.normalized.length <= 1 && /^[a-z]$/i.test(tok.normalized))) {
          continue;
        }
        seen.add(tok.normalized);
        const existing = vocabMap[tok.normalized];
        if (!existing || existing.status === 0) {
          if (!upgradedSet.has(tok.normalized)) {
            queue.push({
              term: tok.text,
              normalized: tok.normalized,
              sentenceText: s.text,
              isBlue: true,
              existingStatus: 0,
            });
          }
        } else if (existing.status >= 1 && existing.status <= 4) {
          const looksLegacyEnDict =
            /^(?:noun|verb|adj|adv|proper noun|pron|prep)\s*:/i.test((existing.meaning || "").trim()) ||
            (profile.ui_locale.startsWith("zh") &&
              lesson.language_code === "en" &&
              Boolean(existing.meaning) &&
              !/[\u4e00-\u9fff]/.test(existing.meaning));
          if (!upgradedSet.has(tok.normalized) || looksLegacyEnDict) {
            queue.push({
              term: existing.term || tok.text,
              normalized: tok.normalized,
              sentenceText: existing.context_sentence || s.text,
              isBlue: false,
              existingStatus: existing.status,
            });
          }
        }
      }
    }
    return queue;
  }, [sentences, vocabMap, profile.id, lesson.language_code]);

  const stopLessonV2Preprocess = useCallback(() => {
    preprocessAbortRef.current?.abort();
    preprocessAbortRef.current = null;
    setPreprocessRunState((s) => ({ ...s, running: false, currentTerm: undefined }));
  }, []);

  const startLessonV2Preprocess = useCallback(async () => {
    const cfg = loadCustomAiConfig();
    setCustomAiCfg(cfg);
    if (preprocessAbortRef.current) return;

    let snapshot = [...pendingPreprocessQueue];
    // If queue is empty (all previously marked upgraded), allow manual re-fill of all blue + learning words in this lesson
    if (snapshot.length === 0) {
      const seen = new Set<string>();
      for (const s of sentences) {
        for (const tok of s.tokens) {
          if (!tok.isWordLike || seen.has(tok.normalized)) continue;
          seen.add(tok.normalized);
          const existing = vocabMap[tok.normalized];
          if (!existing || existing.status === 0) {
            snapshot.push({
              term: tok.text,
              normalized: tok.normalized,
              sentenceText: s.text,
              isBlue: true,
              existingStatus: 0,
            });
          } else if (existing.status >= 1 && existing.status <= 4) {
            snapshot.push({
              term: existing.term || tok.text,
              normalized: tok.normalized,
              sentenceText: existing.context_sentence || s.text,
              isBlue: false,
              existingStatus: existing.status,
            });
          }
        }
      }
    }
    if (snapshot.length === 0) {
      showToast(r.readerPreprocessEmpty);
      return;
    }

    const ctrl = new AbortController();
    preprocessAbortRef.current = ctrl;
    setPreprocessRunState({
      running: true,
      done: 0,
      total: snapshot.length,
      skipped: 0,
      currentTerm: snapshot[0]?.term,
    });

    const targetLookupLocale =
      lookupLocaleOverride || getEffectiveTranslationLocale(profile, lesson.language_code);
    const promptTemplate = resolveActivePromptTemplate(cfg);
    const aiReady = isCustomAiReady(cfg);
    let done = 0;
    let skipped = 0;

    try {
      for (const item of snapshot) {
        if (ctrl.signal.aborted) break;
        setPreprocessRunState((s) => ({ ...s, currentTerm: item.term }));

        try {
          const res = await fetch("/api/lookup", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            signal: ctrl.signal,
            body: JSON.stringify({
              term: item.term,
              sentence: item.sentenceText,
              targetLang: lesson.language_code,
              uiLocale: targetLookupLocale,
              mode: "ai",
              promptTemplate,
              customAi: aiReady
                ? {
                    baseUrl: cfg.baseUrl,
                    apiKey: cfg.apiKey,
                    model: cfg.model,
                    promptTemplate,
                  }
                : undefined,
            }),
          });

          if (ctrl.signal.aborted) break;
          if (res.ok) {
            const data: LookupResult = await res.json();
            if (data.skip) {
              skipped++;
              markV2UpgradedTerms(profile.id, lesson.language_code, [item.normalized]);
            } else if (data.meaning) {
              const targetStatus: VocabStatus = item.isBlue ? 1 : item.existingStatus;
              const saved = await upsertVocabItem(profile.id, {
                language_code: lesson.language_code,
                term: item.term,
                normalized_term: item.normalized,
                is_phrase: false,
                status: targetStatus,
                meaning: data.meaning.trim(),
                phonetic: (data.phonetic || "").trim(),
                context_sentence: item.sentenceText,
              });
              if (data.grammarNote) {
                writeSavedVocabNote(item.normalized, data.grammarNote);
              }
              markV2UpgradedTerms(profile.id, lesson.language_code, [item.normalized]);
              setVocabMap((prev) => ({ ...prev, [saved.normalized_term]: saved }));
              if (selectedToken?.token.normalized === item.normalized) {
                setMeaningInput(data.meaning.trim());
                if (data.phonetic) setPhoneticInput(data.phonetic.trim());
                if (data.grammarNote) setGrammarNote(data.grammarNote);
                setLookupSource("ai");
              }
            }
          }
        } catch (err) {
          if (err instanceof DOMException && err.name === "AbortError") break;
        }

        done++;
        setPreprocessRunState((s) => ({ ...s, done, skipped }));

        // Gentle throttle (750ms) to avoid upstream 429 rate-limits
        if (done < snapshot.length && !ctrl.signal.aborted) {
          await new Promise((r) => setTimeout(r, 750));
        }
      }

      if (!ctrl.signal.aborted) {
        showToast(r.readerPreprocessDone(done - skipped, skipped));
      }
    } finally {
      if (preprocessAbortRef.current === ctrl) {
        preprocessAbortRef.current = null;
        setPreprocessRunState((s) => ({ ...s, running: false, currentTerm: undefined }));
      }
    }
  }, [
    pendingPreprocessQueue,
    lookupLocaleOverride,
    profile,
    lesson.language_code,
    writeSavedVocabNote,
  ]);

  // Auto-run V2.0 preprocessing on lesson open when configured & within safe auto-run limit
  useEffect(() => {
    if (!vocabLoaded || autoPreprocessTriggeredRef.current) return;
    const cfg = loadCustomAiConfig();
    setCustomAiCfg(cfg);
    if (
      isCustomAiReady(cfg) &&
      cfg.autoPreprocessLesson &&
      pendingPreprocessQueue.length > 0 &&
      pendingPreprocessQueue.length <= (cfg.autoPreprocessLimit || 40)
    ) {
      autoPreprocessTriggeredRef.current = true;
      startLessonV2Preprocess();
    }
  }, [vocabLoaded, pendingPreprocessQueue.length, startLessonV2Preprocess]);

  const preprocessProgress: AutoPreprocessProgress = useMemo(() => {
    const pendingBlue = pendingPreprocessQueue.filter((q) => q.isBlue).length;
    const pendingYellow = pendingPreprocessQueue.length - pendingBlue;
    return {
      ...preprocessRunState,
      pendingBlue,
      pendingYellow,
    };
  }, [pendingPreprocessQueue, preprocessRunState]);

  // Fetch sentence translation automatically when enabled
  useEffect(() => {
    if (!showTranslation) return;
    const s = sentences[activeSentenceIdx];
    if (!s || translations[s.index]) return;
    let active = true;
    setTranslatingIdx(s.index);
    fetch("/api/translate", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        sentence: s.text,
        targetLang: lesson.language_code,
        uiLocale: lookupLocaleOverride || getEffectiveTranslationLocale(profile, lesson.language_code),
      }),
    })
      .then((r) => (r.ok ? r.json() : null))
      .then((data) => {
        if (active && data?.translation) {
          setTranslations((prev) => ({ ...prev, [s.index]: data.translation }));
        }
      })
      .finally(() => {
        if (active) setTranslatingIdx(null);
      });
    return () => {
      active = false;
    };
  }, [showTranslation, activeSentenceIdx, sentences, translations, lesson.language_code, profile, lookupLocaleOverride]);

  async function handleAiLessonTransform(modeType: "simplify" | "regenerate") {
    showToast(modeType === "simplify" ? "AI simplifying lesson..." : "AI generating variation...");
    try {
      const res = await fetch("/api/ai/lesson", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          title: lesson.title,
          content: lesson.content,
          targetLang: lesson.language_code,
          mode: modeType,
        }),
      });
      const data = await res.json();
      if (!res.ok || !data.content) {
        showToast(data.error || "AI transform failed");
        return;
      }
      const created = await createLesson({
        userId: profile.id,
        languageCode: lesson.language_code,
        title: data.title,
        content: data.content,
        voiceId,
      });
      if (data.notice) showToast(data.notice);
      router.push(`/lessons/${created.id}`);
    } catch {
      showToast("AI transform failed");
    }
  }

  function handleAddToPlaylist() {
    if (typeof window === "undefined") return;
    const key = `lingflow_playlist_${profile.id}_${lesson.language_code}`;
    try {
      const raw = window.localStorage.getItem(key);
      const list = raw ? (JSON.parse(raw) as string[]) : [];
      if (!list.includes(lesson.id)) {
        list.unshift(lesson.id);
        window.localStorage.setItem(key, JSON.stringify(list.slice(0, 50)));
      }
      showToast("Added to Playlist ✓");
    } catch {
      showToast("Added to Playlist ✓");
    }
  }

  function showToast(msg: string) {
    setToast(msg);
    setTimeout(() => setToast(""), 2200);
  }

  const stopAudio = useCallback(() => {
    audioReqIdRef.current += 1;
    if (audioRef.current) {
      audioRef.current.pause();
      audioRef.current.currentTime = 0;
      audioRef.current = null;
    }
    if (chapterAudioRef.current && !chapterAudioRef.current.paused) {
      chapterAudioRef.current.pause();
    }
    if (typeof window !== "undefined" && "speechSynthesis" in window) {
      window.speechSynthesis.cancel();
    }
    setPlayingKey(null);
    setAudioLoadingKey(null);
    setAudioCurrentTime(0);
    setAudioDuration(0);
  }, []);

  const playNativeTTS = useCallback(
    async (
      text: string,
      key: string,
      options?: { slow?: boolean; allowLoop?: boolean; sentenceIndex?: number }
    ) => {
      stopAudio();
      const myReqId = ++audioReqIdRef.current;
      const rateParam = options?.slow ? "-30%" : "+0%";
      const cacheKey = `${voiceId}::${rateParam}::${text}`;
      const isShortWordTap =
        key.startsWith("word-") && !options?.slow && text.trim().length <= 36;

      // Fast human dictionary audio for single English words (prevents mechanical TTS spelling out "LOL" as L-O-L)
      if (isShortWordTap && !audioCacheRef.current.has(cacheKey)) {
        const cleanWord = text.trim();
        const isEnWord =
          lesson.language_code.startsWith("en") &&
          /^[A-Za-z][A-Za-z'-]{0,30}$/.test(cleanWord);
        // Spoken slang pronunciation mapping so casual words like LOL/lolz are spoken naturally instead of spelled letter-by-letter
        const SPOKEN_SLANG_MAP: Record<string, string> = {
          lol: "loll",
          lolz: "lolls",
          lols: "lolls",
          rofl: "roffle",
          asap: "a-sap",
        };
        const lowerClean = cleanWord.toLowerCase();
        const spokenWord =
          SPOKEN_SLANG_MAP[lowerClean] ||
          (/^[A-Z]{3,}$/.test(cleanWord) && !["USA", "FBI", "CIA", "CEO", "BBC", "NYC", "DIY", "FAQ"].includes(cleanWord)
            ? lowerClean
            : cleanWord);

        if (isEnWord && typeof window !== "undefined") {
          try {
            const voiceType = voiceId.includes("en-GB") ? 1 : 2;
            const dictAudioUrl = `https://dict.youdao.com/dictvoice?audio=${encodeURIComponent(spokenWord)}&type=${voiceType}`;
            const audio = new Audio(dictAudioUrl);
            audioRef.current = audio;
            setPlayingKey(key);
            audio.onended = () => {
              if (audioRef.current === audio) setPlayingKey(null);
            };
            audio.onerror = () => {
              if (audioRef.current !== audio) return;
              setPlayingKey(null);
              if ("speechSynthesis" in window) {
                window.speechSynthesis.cancel();
                const u = new SpeechSynthesisUtterance(spokenWord);
                u.lang = langConfig.bcp47;
                window.speechSynthesis.speak(u);
              }
            };
            await audio.play();
            return;
          } catch {
            // Fall through to local speechSynthesis
          }
        }

        if (typeof window !== "undefined" && "speechSynthesis" in window) {
          try {
            window.speechSynthesis.cancel();
            const utter = new SpeechSynthesisUtterance(spokenWord);
            utter.lang = langConfig.bcp47;
            const voices = window.speechSynthesis.getVoices();
            const langPrefix = langConfig.bcp47.split("-")[0].toLowerCase();
            const matchedVoice =
              voices.find((v) => v.lang.toLowerCase() === langConfig.bcp47.toLowerCase()) ||
              voices.find((v) => v.lang.toLowerCase().startsWith(langPrefix));
            if (matchedVoice) utter.voice = matchedVoice;
            // Word audio defaults strictly to 1.0x (0.7x only on explicit slow click)
            utter.rate = options?.slow ? 0.7 : 1.0;
            setPlayingKey(key);
            utter.onend = () => {
              if (audioReqIdRef.current === myReqId) setPlayingKey(null);
            };
            utter.onerror = () => {
              if (audioReqIdRef.current === myReqId) setPlayingKey(null);
            };
            window.speechSynthesis.speak(utter);
            return;
          } catch {
            // Fall through to remote Edge Neural TTS
          }
        }
      }

      try {
        let url = audioCacheRef.current.get(cacheKey);
        if (!url) {
          setAudioLoadingKey(key);
          const res = await fetch("/api/tts", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({
              text,
              lang: lesson.language_code,
              voice: voiceId,
              rate: rateParam,
            }),
          });
          if (!res.ok) throw new Error("TTS failed");
          const blob = await res.blob();
          url = URL.createObjectURL(blob);
          audioCacheRef.current.set(cacheKey, url);
          if (audioReqIdRef.current !== myReqId) return;
          setAudioLoadingKey(null);
        }

        if (audioReqIdRef.current !== myReqId) return;
        const audio = new Audio(url);
        const isWordAudio = !options?.allowLoop && typeof options?.sentenceIndex !== "number";
        audio.playbackRate = options?.slow || isWordAudio ? 1.0 : playbackRate;
        audioRef.current = audio;
        setPlayingKey(key);

        audio.onloadedmetadata = () => {
          if (audioRef.current === audio) setAudioDuration(audio.duration || 0);
        };
        audio.ontimeupdate = () => {
          if (audioRef.current === audio) setAudioCurrentTime(audio.currentTime || 0);
        };
        audio.onended = () => {
          if (audioRef.current !== audio) return;
          if (options?.allowLoop && loopRef.current) {
            audio.currentTime = 0;
            audio.play().catch(() => stopAudio());
            return;
          }
          // Auto-advance continuous sentence playback + smooth scroll tracking
          if (
            options?.allowLoop &&
            autoAdvanceRef.current &&
            typeof options.sentenceIndex === "number" &&
            options.sentenceIndex + 1 < sentences.length
          ) {
            const nextIdx = options.sentenceIndex + 1;
            const nextSentence = sentences[nextIdx];
            setActiveSentenceIdx(nextIdx);
            sentenceRefs.current[nextIdx]?.scrollIntoView({
              behavior: "smooth",
              block: "center",
            });
            playNativeTTS(nextSentence.text, `sent-${nextIdx}`, {
              allowLoop: true,
              sentenceIndex: nextIdx,
            });
            return;
          }
          setPlayingKey(null);
          setAudioCurrentTime(0);
        };
        audio.onerror = () => stopAudio();
        await audio.play();
      } catch {
        if (audioReqIdRef.current !== myReqId) return;
        setAudioLoadingKey(null);
        setPlayingKey(null);
        if (typeof window !== "undefined" && "speechSynthesis" in window) {
          const utter = new SpeechSynthesisUtterance(text);
          utter.lang = langConfig.bcp47;
          const isWordAudio = !options?.allowLoop && typeof options?.sentenceIndex !== "number";
          utter.rate = options?.slow ? 0.7 : isWordAudio ? 1.0 : playbackRate;
          window.speechSynthesis.cancel();
          window.speechSynthesis.speak(utter);
        }
      }
    },
    [langConfig.bcp47, lesson.language_code, playbackRate, sentences, stopAudio, voiceId]
  );

  type ContextLookupMode = "fast" | "ai";

  function applyLookupResultToUi(data: LookupResult) {
    setLookupDictionaries(data.dictionaries ?? []);
    if (data.phonetic) setPhoneticInput(data.phonetic);
    if (data.meaning) setMeaningInput(data.meaning);
    if (typeof data.grammarNote === "string") {
      setGrammarNote(data.grammarNote);
    }
    setLookupSource(data.source ?? null);
  }

  async function runContextualLookup(
    term: string,
    sentenceText: string,
    overrideLocale?: UILocale,
    mode: ContextLookupMode = "fast",
    options?: { forceRefresh?: boolean }
  ) {
    const targetLookupLocale =
      overrideLocale ||
      lookupLocaleOverride ||
      getEffectiveTranslationLocale(profile, lesson.language_code);
    const norm = normalizeTerm(term);
    const lang = lesson.language_code;
    const forceRefresh = Boolean(options?.forceRefresh);

    // 0ms path: client memory / sessionStorage cache hit → instant paint, zero network.
    if (!forceRefresh && norm) {
      const cached = getCachedLookup(lang, norm, sentenceText, targetLookupLocale);
      if (cached && (mode === "fast" || cached.source === "ai")) {
        lookupReqIdRef.current += 1; // cancel any older in-flight request
        setLookupLoading(false);
        setLookupPhase("idle");
        applyLookupResultToUi(cached);
        return;
      }
    }

    const reqId = ++lookupReqIdRef.current;
    setLookupPhase(mode);
    setLookupLoading(true);
    try {
      const sendAi = mode === "ai";
      const isMultiWordPhrase = term.trim().includes(" ");

      // Fast path for dragged multi-word phrases: translate immediately via /api/translate (no single-word dict roundtrip)
      if (!sendAi && isMultiWordPhrase) {
        const trRes = await fetch("/api/translate", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            sentence: term.trim(),
            targetLang: lang,
            uiLocale: targetLookupLocale,
          }),
        });
        if (lookupReqIdRef.current !== reqId) return;
        if (trRes.ok) {
          const trData = (await trRes.json()) as { translation?: string };
          const translated = (trData.translation || "").trim();
          if (translated) {
            const phraseResult: LookupResult = {
              term: term.trim(),
              meaning: translated,
              phonetic: "",
              grammarNote: "",
              dictionaries: [],
              source: "dictionary",
            };
            applyLookupResultToUi(phraseResult);
            if (norm) setCachedLookup(lang, norm, sentenceText, targetLookupLocale, phraseResult);
            return;
          }
        }
      }

      const aiReady = sendAi && isCustomAiReady(customAiCfg);
      const res = await fetch("/api/lookup", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          term,
          sentence: sentenceText,
          targetLang: lang,
          uiLocale: targetLookupLocale,
          mode,
          noCache: forceRefresh || undefined,
          promptTemplate: sendAi ? resolveActivePromptTemplate(customAiCfg) : undefined,
          customAi: aiReady
            ? {
                baseUrl: customAiCfg.baseUrl,
                apiKey: customAiCfg.apiKey,
                model: customAiCfg.model,
                promptTemplate: resolveActivePromptTemplate(customAiCfg),
              }
            : undefined,
        }),
      });
      if (lookupReqIdRef.current !== reqId) return;
      if (res.ok) {
        const data: LookupResult = await res.json();
        if (lookupReqIdRef.current !== reqId) return;
        applyLookupResultToUi(data);
        // Cache in memory + sessionStorage (AI entries are never downgraded by dict results)
        if (norm) setCachedLookup(lang, norm, sentenceText, targetLookupLocale, data);

        // Auto-save AI-backed explanations (fresh AI success, or an AI result served from
        // lookup_cache / client cache) to user_vocab + notes, upgrading blue → yellow Status 1.
        // Plain fast dictionary lookups stay lightweight and never touch user_vocab.
        const aiBacked = data.source === "ai" && (sendAi || data.cached === true);
        if (aiBacked && !data.skip && !isMultiWordPhrase && data.meaning && data.meaning.trim()) {
          const existingItem = vocabMapRef.current[norm];
          const nextStatus: VocabStatus =
            existingItem && existingItem.status >= 1 && existingItem.status <= 5
              ? existingItem.status
              : 1;
          const noteText = typeof data.grammarNote === "string" ? data.grammarNote.trim() : "";
          if (noteText) writeSavedVocabNote(norm, noteText);
          upsertVocabItem(profile.id, {
            language_code: lang,
            term,
            normalized_term: norm,
            is_phrase: false,
            status: nextStatus,
            meaning: data.meaning.trim(),
            phonetic: (data.phonetic || existingItem?.phonetic || "").trim(),
            context_sentence: sentenceText,
          })
            .then((saved) => {
              setVocabMap((prev) => ({ ...prev, [saved.normalized_term]: saved }));
              markV2UpgradedTerms(profile.id, lang, [norm]);
            })
            .catch(() => {});
        }
      }
    } catch {
      // Network failure: keep whatever is currently on screen; spinner clears below.
    } finally {
      if (lookupReqIdRef.current === reqId) {
        setLookupLoading(false);
        setLookupPhase("idle");
      }
    }
  }

  function handleRunAiLookup() {
    if (!selectedToken) return;
    void runContextualLookup(selectedToken.token.text, selectedToken.sentenceText, undefined, "ai");
  }

  function handleRefreshDictionary() {
    if (!selectedToken) return;
    void runContextualLookup(
      selectedToken.token.text,
      selectedToken.sentenceText,
      undefined,
      "fast",
      { forceRefresh: true }
    );
  }

  async function handleSelectWord(
    token: WordToken,
    sentenceText: string,
    isPhrase = false,
    anchor?: { x: number; y: number; bottom?: number },
    tokenIdx?: number
  ) {
    if (!token.isWordLike) return;
    // Do not swallow a multi-word drag selection immediately followed by click
    if (
      !isPhrase &&
      Date.now() - lastPhraseSelectAtRef.current < 260 &&
      typeof window !== "undefined" &&
      (window.getSelection()?.toString().trim().length ?? 0) >= 2
    ) {
      return;
    }
    lookupReqIdRef.current += 1;
    setPhraseDraft(null);
    if (!isPhrase) setActivePhraseSpan(null);
    setSelectedToken({ token, sentenceText, isPhrase, tokenIdx });
    setActiveSentenceIdx(token.sentenceIndex);

    // Mobile (<1024px): open bottom-sheet word card cleanly; Desktop: sidebar or inline popup
    const isMobile = typeof window !== "undefined" && window.innerWidth < 1024;
    if (isMobile) {
      setPanelOpen(true);
      setPanelTab("detail");
      setInlineAnchor(null);
    } else if (panelOpen) {
      setPanelTab("detail");
      setInlineAnchor(null);
    } else if (anchor) {
      setInlineAnchor(anchor);
    } else {
      setPanelOpen(true);
      setPanelTab("detail");
    }

    const existing = vocabMap[token.normalized];
    const hasLegacyEnglishDict =
      Boolean(existing?.meaning) &&
      (/^(?:proper noun|noun|verb|adj|adv|pron|prep)\s*:/i.test(existing!.meaning.trim()) ||
        (profile.ui_locale.startsWith("zh") &&
          lesson.language_code === "en" &&
          !/[\u4e00-\u9fff]/.test(existing!.meaning)));

    const targetLocale =
      lookupLocaleOverride || getEffectiveTranslationLocale(profile, lesson.language_code);
    // 0ms priority #1: saved vocab word with a clean meaning (yellow word) → instant, no request.
    const savedMeaning = existing?.meaning && !hasLegacyEnglishDict ? existing.meaning : "";
    // 0ms priority #2: this session's memory / sessionStorage cache (lang + term + sentenceHash).
    const cachedResult = savedMeaning
      ? null
      : getCachedLookup(lesson.language_code, token.normalized, sentenceText, targetLocale);

    setMeaningInput(savedMeaning || cachedResult?.meaning || "");
    setPhoneticInput(existing?.phonetic || cachedResult?.phonetic || "");
    setGrammarNote(readSavedVocabNote(token.normalized) || cachedResult?.grammarNote || "");
    setLookupDictionaries(cachedResult?.dictionaries ?? []);
    setLookupSource(savedMeaning ? null : cachedResult?.source ?? null);
    setLookupPhase("idle");
    setLookupLoading(false);

    playNativeTTS(token.text, `word-${token.normalized}`);
    if (savedMeaning || cachedResult) {
      // Instant paint already applied above — never re-spin or re-fetch this word.
      return;
    }
    // First click on a blue word → fast dictionary mode (ms-level), AI only on demand.
    await runContextualLookup(token.text, sentenceText, undefined, "fast");
  }

  const handleSaveStatus = useCallback(
    async (status: VocabStatus) => {
      if (!selectedToken) return;
      const { token, sentenceText, isPhrase } = selectedToken;
      const prevStatus: VocabStatus = vocabMap[token.normalized]?.status ?? 0;

      if (status === -1) {
        const saved = await upsertVocabItem(profile.id, {
          language_code: lesson.language_code,
          term: token.text,
          normalized_term: token.normalized,
          is_phrase: Boolean(isPhrase),
          status: -1,
          meaning: "",
          phonetic: "",
          context_sentence: sentenceText,
        });
        setVocabMap((prev) => ({ ...prev, [saved.normalized_term]: saved }));
        setInlineAnchor(null);
        setSelectedToken(null);
        showToast(r.readerToastIgnored);
        return;
      }

      writeSavedVocabNote(token.normalized, grammarNote);
      const saved = await upsertVocabItem(profile.id, {
        language_code: lesson.language_code,
        term: token.text,
        normalized_term: token.normalized,
        is_phrase: Boolean(isPhrase),
        status,
        meaning: meaningInput.trim(),
        phonetic: phoneticInput.trim(),
        context_sentence: sentenceText,
      });
      setVocabMap((prev) => ({ ...prev, [saved.normalized_term]: saved }));

      if (status === 5) {
        setInlineAnchor(null);
      }

      const coinsEarned = computeTransitionCoins(prevStatus, status);
      if (coinsEarned > 0) {
        setActivity(awardCoins(profile.id, lesson.language_code, coinsEarned));
        showToast(`+${coinsEarned} 🪙`);
      } else if (status === 5) {
        showToast(r.readerToastKnown);
      } else {
        showToast(`${t.saveWord} ✓`);
      }
    },
    [grammarNote, lesson.language_code, meaningInput, phoneticInput, profile.id, profile.ui_locale, selectedToken, showToast, t.saveWord, vocabMap]
  );

  const togglePrimaryAudio = useCallback(() => {
    // When lesson has full original / generated audio, Space & main Play button control it directly
    if (effectiveAudioUrl && chapterAudioRef.current) {
      const el = chapterAudioRef.current;
      if (!el.paused) {
        el.pause();
      } else {
        if (audioRef.current) {
          audioRef.current.pause();
          setPlayingKey(null);
        }
        el.playbackRate = playbackRate;
        el.play().catch(() => {
          showToast(
            profile.ui_locale.startsWith("zh")
              ? "原版音频加载受限，可按 A 键使用 AI 语音朗读当前句"
              : "Original audio unavailable; press A to read sentence with AI TTS"
          );
        });
      }
      return;
    }

    const cur = sentences[activeSentenceIdx];
    if (!cur) return;
    const key = `sent-${cur.index}`;
    if (playingKey === key) stopAudio();
    else playNativeTTS(cur.text, key, { allowLoop: true, sentenceIndex: cur.index });
  }, [activeSentenceIdx, effectiveAudioUrl, playbackRate, playNativeTTS, playingKey, profile.ui_locale, sentences, showToast, stopAudio]);

  const seekPrimaryAudio = useCallback(
    (deltaSec: number) => {
      if (effectiveAudioUrl && chapterAudioRef.current) {
        const el = chapterAudioRef.current;
        const dur = Number.isFinite(el.duration) && el.duration > 0 ? el.duration : 99999;
        const next = Math.min(dur, Math.max(0, el.currentTime + deltaSec));
        el.currentTime = next;
        setChapterCurrentTime(next);
        return;
      }
      stopAudio();
      if (deltaSec < 0) {
        setActiveSentenceIdx((i) => Math.max(0, i - 1));
      } else {
        setActiveSentenceIdx((i) => Math.min(sentences.length - 1, i + 1));
      }
    },
    [effectiveAudioUrl, sentences.length, stopAudio]
  );

  const jumpToSentence = useCallback(
    (targetIdx: number, autoPlay = false) => {
      const clamped = Math.max(0, Math.min(sentences.length - 1, targetIdx));
      setActiveSentenceIdx(clamped);

      if (effectiveAudioUrl && chapterAudioRef.current) {
        const el = chapterAudioRef.current;
        const dur = Number.isFinite(el.duration) && el.duration > 0 ? el.duration : chapterDuration;
        if (dur > 0) {
          const targetSec = resolveTimeForSentence(
            clamped,
            dur,
            sentenceAudioMap,
            audioSyncCal,
            sentenceTimestamps
          );
          el.currentTime = targetSec;
          setChapterCurrentTime(targetSec);
        }
        if (autoPlay || !el.paused) {
          if (audioRef.current) {
            audioRef.current.pause();
            setPlayingKey(null);
          }
          el.playbackRate = playbackRate;
          el.play().catch(() => {});
        }
        return;
      }

      const target = sentences[clamped];
      if (!target) return;
      if (autoPlay || playingKey) {
        playNativeTTS(target.text, `sent-${target.index}`, {
          allowLoop: true,
          sentenceIndex: target.index,
        });
      }
    },
    [audioSyncCal, chapterDuration, effectiveAudioUrl, playbackRate, playNativeTTS, playingKey, sentenceAudioMap, sentenceTimestamps, sentences]
  );

  const handleNudgeAudioOffset = useCallback(
    (deltaSec: number) => {
      setAudioSyncCal((prev) => {
        const next: AudioSyncCalibration = {
          ...prev,
          offsetSec: Math.round(((prev.offsetSec || 0) + deltaSec) * 10) / 10,
          updatedAt: Date.now(),
        };
        saveAudioSyncCalibration(lesson.id, next);
        const el = chapterAudioRef.current;
        const dur = el && Number.isFinite(el.duration) && el.duration > 0 ? el.duration : chapterDuration;
        const curTime = el ? el.currentTime : chapterCurrentTime;
        if (dur > 0 && sentences.length > 0) {
          const idx = resolveSentenceAtTime(curTime, dur, sentenceAudioMap, next, sentenceTimestamps);
          setActiveSentenceIdx(idx);
        }
        return next;
      });
    },
    [chapterCurrentTime, chapterDuration, lesson.id, sentenceAudioMap, sentenceTimestamps, sentences.length]
  );

  const handleShiftSyncSentence = useCallback(
    (deltaSentences: number) => {
      const targetIdx = Math.max(0, Math.min(sentences.length - 1, activeSentenceIdx + deltaSentences));
      const curTime = chapterAudioRef.current ? chapterAudioRef.current.currentTime : chapterCurrentTime;
      setActiveSentenceIdx(targetIdx);
      setAudioSyncCal((prev) => {
        const next = upsertSyncAnchor(prev, targetIdx, curTime);
        saveAudioSyncCalibration(lesson.id, next);
        return next;
      });
    },
    [activeSentenceIdx, chapterCurrentTime, lesson.id, sentences.length]
  );

  const handlePinAudioAnchor = useCallback(() => {
    const curTime = chapterAudioRef.current ? chapterAudioRef.current.currentTime : chapterCurrentTime;
    setAudioSyncCal((prev) => {
      const next = upsertSyncAnchor(prev, activeSentenceIdx, curTime);
      saveAudioSyncCalibration(lesson.id, next);
      return next;
    });
    showToast(
      profile.ui_locale === "zh-CN" || profile.ui_locale === "zh-TW"
        ? `已将当前播放点锚定到第 ${activeSentenceIdx + 1} 句`
        : `Pinned audio sync to sentence #${activeSentenceIdx + 1}`
    );
  }, [activeSentenceIdx, chapterCurrentTime, lesson.id, profile.ui_locale, showToast]);

  const handleResetAudioSync = useCallback(() => {
    saveAudioSyncCalibration(lesson.id, EMPTY_AUDIO_SYNC_CALIBRATION);
    setAudioSyncCal(EMPTY_AUDIO_SYNC_CALIBRATION);
    const el = chapterAudioRef.current;
    const dur = el && Number.isFinite(el.duration) && el.duration > 0 ? el.duration : chapterDuration;
    const curTime = el ? el.currentTime : chapterCurrentTime;
    if (dur > 0 && sentences.length > 0) {
      const idx = resolveSentenceAtTime(
        curTime,
        dur,
        sentenceAudioMap,
        EMPTY_AUDIO_SYNC_CALIBRATION,
        sentenceTimestamps
      );
      setActiveSentenceIdx(idx);
    }
    showToast(
      profile.ui_locale === "zh-CN" || profile.ui_locale === "zh-TW"
        ? "已重置本课音频对齐"
        : "Audio sync reset"
    );
  }, [chapterCurrentTime, chapterDuration, lesson.id, profile.ui_locale, sentenceAudioMap, sentenceTimestamps, sentences.length, showToast]);

  // Auto-load cached exact sentence timestamps (if pre-aligned via Whisper)
  useEffect(() => {
    if (!effectiveAudioUrl || sentences.length === 0) {
      setSentenceTimestamps(null);
      return;
    }
    let cancelled = false;
    fetch("/api/audio/align", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        audioUrl: effectiveAudioUrl,
        sentences: sentences.map((s) => s.text),
        language: lesson.language_code,
        checkOnly: true,
      }),
    })
      .then((res) => (res.ok ? res.json() : null))
      .then((data) => {
        if (cancelled || !data || data.status !== "ready" || !Array.isArray(data.timestamps)) return;
        if (data.timestamps.length === sentences.length) {
          setSentenceTimestamps(data.timestamps as SentenceTimestamp[]);
        }
      })
      .catch(() => {});
    return () => {
      cancelled = true;
    };
  }, [effectiveAudioUrl, lesson.language_code, sentences]);

  const handleAutoAlignAudio = useCallback(
    async (force = false) => {
      if (!effectiveAudioUrl || sentences.length === 0 || aligningAudio) return;
      setAligningAudio(true);
      const isZhLocale = profile.ui_locale === "zh-CN" || profile.ui_locale === "zh-TW";
      showToast(
        isZhLocale
          ? "正在使用本地 Whisper 逐句精准对齐，请稍候几秒..."
          : "Aligning sentences to audio via Whisper..."
      );
      try {
        const res = await fetch("/api/audio/align", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            audioUrl: effectiveAudioUrl,
            sentences: sentences.map((s) => s.text),
            language: lesson.language_code,
            force,
          }),
        });
        const data = await res.json().catch(() => ({}));
        if (!res.ok || data.status !== "ready" || !Array.isArray(data.timestamps)) {
          showToast(
            isZhLocale
              ? `对齐失败：${data.error || "当前环境未检测到本地 Whisper"}`
              : `Align failed: ${data.error || "Local Whisper aligner unavailable"}`
          );
          return;
        }
        const ts = data.timestamps as SentenceTimestamp[];
        setSentenceTimestamps(ts);
        saveAudioSyncCalibration(lesson.id, EMPTY_AUDIO_SYNC_CALIBRATION);
        setAudioSyncCal(EMPTY_AUDIO_SYNC_CALIBRATION);
        const el = chapterAudioRef.current;
        const dur = el && Number.isFinite(el.duration) && el.duration > 0 ? el.duration : chapterDuration;
        const curTime = el ? el.currentTime : chapterCurrentTime;
        if (dur > 0) {
          const idx = resolveSentenceAtTime(curTime, dur, sentenceAudioMap, EMPTY_AUDIO_SYNC_CALIBRATION, ts);
          setActiveSentenceIdx(idx);
        }
        showToast(
          isZhLocale
            ? `逐句精准对齐完成（已锁定 ${data.matchedSentences ?? ts.length}/${ts.length} 句）`
            : `Exact alignment ready (${data.matchedSentences ?? ts.length}/${ts.length} sentences)`
        );
      } catch {
        showToast(isZhLocale ? "对齐请求出错，请稍后重试" : "Audio alignment request failed");
      } finally {
        setAligningAudio(false);
      }
    },
    [
      aligningAudio,
      chapterCurrentTime,
      chapterDuration,
      effectiveAudioUrl,
      lesson.id,
      lesson.language_code,
      profile.ui_locale,
      sentenceAudioMap,
      sentences,
      showToast,
    ]
  );

  // LingQ Signature Keyboard Shortcuts (Space/P play, J/L/Arrows seek 5s or prev/next, [/] speed, A speak, 1-4/K/X vocab, T trans, R loop, H pure, S panel, ? help)
  useEffect(() => {
    const RATES = [0.7, 0.85, 1.0, 1.15, 1.3];
    function onKeyDown(e: KeyboardEvent) {
      const target = e.target as HTMLElement | null;
      if (
        target &&
        (target.tagName === "INPUT" ||
          target.tagName === "TEXTAREA" ||
          target.tagName === "SELECT" ||
          target.isContentEditable)
      ) {
        return;
      }

      if (e.ctrlKey || e.metaKey || e.altKey) return;

      const lower = e.key.toLowerCase();

      if (e.key === "?" || (e.shiftKey && e.key === "/")) {
        e.preventDefault();
        setShortcutsOpen((v) => !v);
        return;
      }

      if (e.key === "Escape") {
        setInlineAnchor(null);
        setSelectedToken(null);
        setPhraseDraft(null);
        setShortcutsOpen(false);
        return;
      }

      if (e.code === "Space" || lower === "p") {
        e.preventDefault();
        togglePrimaryAudio();
        return;
      }

      if (lower === "j" || e.key === "ArrowLeft") {
        e.preventDefault();
        seekPrimaryAudio(-5);
        return;
      }
      if (lower === "l" || e.key === "ArrowRight") {
        e.preventDefault();
        seekPrimaryAudio(5);
        return;
      }

      if (e.key === "[") {
        e.preventDefault();
        setPlaybackRate((cur) => {
          const idx = RATES.findIndex((r) => r >= cur - 0.01);
          const next = RATES[Math.max(0, (idx < 0 ? 2 : idx) - 1)];
          showToast(`${next}x`);
          return next;
        });
        return;
      }
      if (e.key === "]") {
        e.preventDefault();
        setPlaybackRate((cur) => {
          const idx = RATES.findIndex((r) => r >= cur - 0.01);
          const next = RATES[Math.min(RATES.length - 1, (idx < 0 ? 2 : idx) + 1)];
          showToast(`${next}x`);
          return next;
        });
        return;
      }

      if (lower === "a") {
        e.preventDefault();
        if (selectedToken) {
          playNativeTTS(
            selectedToken.token.text,
            `word-${selectedToken.token.normalized}`
          );
        } else {
          const cur = sentences[activeSentenceIdx];
          if (cur) playNativeTTS(cur.text, `sent-${cur.index}`, { allowLoop: false, sentenceIndex: cur.index });
        }
        return;
      }

      if (lower === "t") {
        e.preventDefault();
        setShowTranslation((v) => !v);
        return;
      }

      if (lower === "r") {
        e.preventDefault();
        setLoopSentence((v) => !v);
        return;
      }

      if (lower === "s") {
        e.preventDefault();
        setInlineAnchor(null);
        setPanelOpen((v) => !v);
        return;
      }

      if (lower === "h") {
        e.preventDefault();
        setPureReadingMode((prev) => !prev);
        return;
      }

      if (!selectedToken) return;
      if (["1", "2", "3", "4"].includes(e.key)) {
        e.preventDefault();
        handleSaveStatus(Number(e.key) as VocabStatus);
      } else if (lower === "k" || e.key === "Enter") {
        e.preventDefault();
        handleSaveStatus(5);
      } else if (lower === "x" || e.key === "Delete" || e.key === "Backspace") {
        e.preventDefault();
        handleSaveStatus(-1);
      }
    }

    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [activeSentenceIdx, handleSaveStatus, playNativeTTS, seekPrimaryAudio, selectedToken, sentences, showToast, togglePrimaryAudio]);

  // Auto-snap partial drag selections (e.g. "here was silenc ") cleanly to full word elements ("there was silence")
  function snapSelectionToWordBoundaries(
    selection: Selection,
    scopeEl?: HTMLElement | null
  ): { text: string; startTokenIdx?: number; endTokenIdx?: number } {
    if (selection.rangeCount === 0) return { text: "" };
    const raw = selection.toString();
    if (!raw.trim()) return { text: "" };
    let startTokenIdx: number | undefined;
    let endTokenIdx: number | undefined;
    try {
      const range = selection.getRangeAt(0).cloneRange();
      const container =
        scopeEl ||
        (range.commonAncestorContainer.nodeType === Node.ELEMENT_NODE
          ? (range.commonAncestorContainer as HTMLElement)
          : range.commonAncestorContainer.parentElement);

      // Preferred LingQ-exact path: snap cleanly to the first & last .ling-word elements touched by the drag
      if (container) {
        const wordEls = Array.from(container.querySelectorAll<HTMLElement>(".ling-word"));
        const touched: HTMLElement[] = [];
        for (const el of wordEls) {
          if (!range.intersectsNode(el)) continue;
          const elRange = document.createRange();
          elRange.selectNodeContents(el);
          if (range.compareBoundaryPoints(Range.START_TO_END, elRange) <= 0) continue;
          if (range.compareBoundaryPoints(Range.END_TO_START, elRange) >= 0) continue;
          touched.push(el);
        }
        if (touched.length > 0) {
          const snapped = document.createRange();
          snapped.setStartBefore(touched[0]);
          snapped.setEndAfter(touched[touched.length - 1]);
          selection.removeAllRanges();
          selection.addRange(snapped);
          const sAttr = touched[0].getAttribute("data-token-idx");
          const eAttr = touched[touched.length - 1].getAttribute("data-token-idx");
          if (sAttr !== null && eAttr !== null) {
            const sNum = Number(sAttr);
            const eNum = Number(eAttr);
            if (Number.isInteger(sNum) && Number.isInteger(eNum) && eNum >= sNum) {
              startTokenIdx = sNum;
              endTokenIdx = eNum;
            }
          }
          return {
            text: selection
              .toString()
              .replace(/\s+/g, " ")
              .replace(/^[\s.,;:!?'"()[\]{}“”‘’«»—–-]+|[\s.,;:!?'"()[\]{}“”‘’«»—–-]+$/g, "")
              .trim(),
            startTokenIdx,
            endTokenIdx,
          };
        }
      }

      // Fallback text-node boundary snap
      const wordCharRe = /[\p{L}\p{N}'’\-]/u;
      if (range.startContainer.nodeType === Node.TEXT_NODE) {
        const txt = range.startContainer.textContent || "";
        let s = range.startOffset;
        while (s > 0 && wordCharRe.test(txt[s - 1])) s -= 1;
        range.setStart(range.startContainer, s);
      }
      if (range.endContainer.nodeType === Node.TEXT_NODE) {
        const txt = range.endContainer.textContent || "";
        let e = range.endOffset;
        while (e < txt.length && wordCharRe.test(txt[e])) e += 1;
        range.setEnd(range.endContainer, e);
      }
      selection.removeAllRanges();
      selection.addRange(range);
    } catch {
      // Keep original selection if DOM range snap fails
    }
    return {
      text: selection
        .toString()
        .replace(/\s+/g, " ")
        .replace(/^[\s.,;:!?'"()[\]{}“”‘’«»—–-]+|[\s.,;:!?'"()[\]{}“”‘’«»—–-]+$/g, "")
        .trim(),
      startTokenIdx,
      endTokenIdx,
    };
  }

  // Detect drag-selection of multi-word phrase: auto-snap partial words & immediately show inline translation popup
  function handleTextMouseUp(sentenceText: string, sentenceIdx: number, scopeEl?: HTMLElement | null) {
    if (Date.now() - lastPhraseSelectAtRef.current < 80) return;
    const selection = window.getSelection();
    if (!selection || selection.isCollapsed) {
      setPhraseDraft(null);
      return;
    }
    const rawSel = selection.toString().trim();
    if (!rawSel || rawSel.length < 2) {
      setPhraseDraft(null);
      return;
    }
    const snapped = snapSelectionToWordBoundaries(selection, scopeEl);
    const sel = snapped.text;
    if (!sel || sel.length < 2 || sel.length > 240) {
      setPhraseDraft(null);
      return;
    }
    const wordParts = sel.split(/\s+/).filter(Boolean);
    const isMultiCharNonSpace =
      wordParts.length === 1 &&
      sel.length >= 2 &&
      /[\u3040-\u9fff\u0600-\u06ff\u0e00-\u0e7f]/.test(sel);
    if (wordParts.length >= 2 || isMultiCharNonSpace) {
      lastPhraseSelectAtRef.current = Date.now();
      let anchor: { x: number; y: number; bottom: number } | undefined;
      try {
        if (selection.rangeCount > 0) {
          const r = selection.getRangeAt(0).getBoundingClientRect();
          if (r.width > 0 || r.height > 0) {
            anchor = { x: r.left + r.width / 2, y: r.top, bottom: r.bottom };
          }
        }
      } catch {
        // ignore
      }
      if (snapped.startTokenIdx !== undefined && snapped.endTokenIdx !== undefined) {
        setActivePhraseSpan({
          sentenceIndex: sentenceIdx,
          startTokenIdx: snapped.startTokenIdx,
          endTokenIdx: snapped.endTokenIdx,
        });
        // Replace raw browser blue selection with crisp LingQ-style continuous blue-bordered pill
        try {
          selection.removeAllRanges();
        } catch {
          // ignore
        }
      } else {
        setActivePhraseSpan(null);
      }
      setPhraseDraft(null);
      const phraseToken: WordToken = {
        text: sel,
        normalized: normalizeTerm(sel),
        isWordLike: true,
        sentenceIndex: sentenceIdx,
      };
      void handleSelectWord(phraseToken, sentenceText, true, anchor);
    } else {
      setPhraseDraft(null);
    }
  }

  const handleTextMouseUpRef = useRef(handleTextMouseUp);
  handleTextMouseUpRef.current = handleTextMouseUp;

  // Global mouseup listener: catches drags even when the mouse is released outside the sentence span or in margins
  useEffect(() => {
    function onDocMouseUp() {
      const selection = window.getSelection();
      if (!selection || selection.isCollapsed || selection.rangeCount === 0) return;
      const range = selection.getRangeAt(0);
      const startEl =
        range.startContainer.nodeType === Node.ELEMENT_NODE
          ? (range.startContainer as HTMLElement)
          : range.startContainer.parentElement;
      const sentEl = startEl?.closest("[data-sentence-idx]") as HTMLElement | null;
      if (!sentEl) return;
      const idxAttr = sentEl.getAttribute("data-sentence-idx");
      const sIdx = idxAttr ? Number(idxAttr) : NaN;
      if (!Number.isInteger(sIdx) || sIdx < 0 || sIdx >= sentences.length) return;
      handleTextMouseUpRef.current(sentences[sIdx].text, sIdx, sentEl.closest("p, [data-sentence-idx]") as HTMLElement | null);
    }
    document.addEventListener("mouseup", onDocMouseUp);
    return () => document.removeEventListener("mouseup", onDocMouseUp);
  }, [sentences]);

  async function handleQuickStatusCycle(item: VocabItem) {
    const nextStatus: VocabStatus = item.status >= 4 ? 5 : ((item.status + 1) as VocabStatus);
    const saved = await upsertVocabItem(profile.id, {
      language_code: lesson.language_code,
      term: item.term,
      normalized_term: item.normalized_term,
      is_phrase: item.is_phrase,
      status: nextStatus,
      meaning: item.meaning,
      phonetic: item.phonetic,
      context_sentence: item.context_sentence,
    });
    setVocabMap((prev) => ({ ...prev, [saved.normalized_term]: saved }));
    const coins = computeTransitionCoins(item.status, nextStatus);
    if (coins > 0) {
      setActivity(awardCoins(profile.id, lesson.language_code, coins));
      showToast(`+${coins} 🪙`);
    }
  }

  async function handleMarkRemainingKnown() {
    const scopeSentences =
      mode === "page" ? (pages[pageIdx] ?? pages[0] ?? []) : sentences;

    const unknownWords: { term: string; normalized: string; contextSentence: string }[] = [];
    for (const s of scopeSentences) {
      for (const tok of s.tokens) {
        if (tok.isWordLike && !vocabMap[tok.normalized]) {
          unknownWords.push({
            term: tok.text,
            normalized: tok.normalized,
            contextSentence: s.text,
          });
        }
      }
    }
    if (unknownWords.length === 0) {
      showToast(t.pageWordsMarked);
      return;
    }
    const saved = await bulkMarkWordsKnown(profile.id, lesson.language_code, unknownWords);
    setVocabMap((prev) => {
      const next = { ...prev };
      for (const item of saved) next[item.normalized_term] = item;
      return next;
    });
    const earned = saved.length * LINGQ_COIN_RULES.MARK_KNOWN;
    setActivity(awardCoins(profile.id, lesson.language_code, earned));
    showToast(`${t.pageWordsMarked} (+${saved.length} · +${earned} 🪙)`);
  }

  const totalKnownAll = useMemo(
    () => Object.values(vocabMap).filter((v) => v.status === 5).length,
    [vocabMap]
  );

  const lessonVocabList = useMemo(() => {
    const seen = new Set<string>();
    const lingqs: VocabItem[] = [];
    const newWords: VocabItem[] = [];
    for (const s of sentences) {
      for (const tok of s.tokens) {
        if (!tok.isWordLike || seen.has(tok.normalized)) continue;
        seen.add(tok.normalized);
        const item = vocabMap[tok.normalized];
        if (item && item.status >= 1 && item.status <= 4) {
          lingqs.push(item);
        } else if (!item || item.status === 0) {
          newWords.push({
            language_code: lesson.language_code,
            term: tok.text,
            normalized_term: tok.normalized,
            status: 0,
            meaning: "",
            phonetic: "",
            context_sentence: s.text,
          });
        }
      }
    }
    // Also include saved phrases from this lesson
    for (const item of Object.values(vocabMap)) {
      if (item.is_phrase && item.status >= 1 && item.status <= 4 && !seen.has(item.normalized_term)) {
        if (lesson.content.toLowerCase().includes(item.term.toLowerCase())) {
          seen.add(item.normalized_term);
          lingqs.push(item);
        }
      }
    }
    return [...lingqs, ...newWords];
  }, [sentences, vocabMap, lesson.content, lesson.language_code]);

  const newWordsCount = useMemo(() => {
    const seen = new Set<string>();
    for (const s of sentences) {
      for (const tok of s.tokens) {
        if (tok.isWordLike && !vocabMap[tok.normalized]) seen.add(tok.normalized);
      }
    }
    return seen.size;
  }, [sentences, vocabMap]);

  const isZhUI = profile.ui_locale.startsWith("zh");
  const effectiveTranslationLocale =
    lookupLocaleOverride || getEffectiveTranslationLocale(profile, lesson.language_code);

  const visibleSentences =
    mode === "page" ? (pages[pageIdx] ?? pages[0] ?? []) : sentences;

  const currentSentence = sentences[activeSentenceIdx] ?? sentences[0];
  const selectedStatus: VocabStatus = selectedToken
    ? (vocabMap[selectedToken.token.normalized]?.status ?? 0)
    : 0;

  const activeSentenceKey = `sent-${activeSentenceIdx}`;
  const theme = PAPER_THEME_META[appearance.paperTheme];
  const fontOpt = getFontOption(appearance.fontId);

  const pageWidthClass =
    appearance.pageWidth === "standard"
      ? "max-w-[980px]"
      : appearance.pageWidth === "two-columns"
      ? "max-w-[1320px] md:columns-2 md:gap-12"
      : "max-w-[1160px]";

  const typographyStyle: React.CSSProperties = {
    fontSize: appearance.fontSize,
    lineHeight: rubyEnabled ? Math.max(appearance.lineHeight, 2.35) : appearance.lineHeight,
    wordSpacing: `${appearance.wordSpacing}px`,
    letterSpacing: `${appearance.letterSpacing}px`,
    fontFamily: fontOpt.fontFamily,
    fontWeight: fontOpt.fontWeight ?? 400,
  };

  return (
    <div
      data-highlight={appearance.highlightColor}
      data-dark-paper={theme.isDark ? "true" : "false"}
      data-pure-reading={pureReadingMode ? "true" : "false"}
      data-show-blue={appearance.showBlueHighlight ? "true" : "false"}
      data-show-lingq={appearance.showLingqHighlight ? "true" : "false"}
      onClick={() => {
        if (Date.now() - lastPhraseSelectAtRef.current < 350) return;
        if (typeof window !== "undefined" && window.getSelection()?.toString().trim()) return;
        setInlineAnchor(null);
        setSelectedToken(null);
        setActivePhraseSpan(null);
        setPhraseDraft(null);
      }}
      className={`h-[100dvh] overflow-hidden flex flex-col ${theme.bg} ${theme.text} transition-colors`}
    >
      <ZhTwAutoConvert active={profile.ui_locale === "zh-TW"} />
      {/* Exact LingQ Top Bar: Logo + Mini Cover + Title/Source + Word Dots | Warm Cream Capsules */}
      <header className="shrink-0 z-40 relative px-4 sm:px-6 h-14 flex items-center justify-between gap-3 bg-inherit">
        <div className="flex items-center gap-3 min-w-0">
          <Link
            href="/"
            title={t.backToLibrary}
            className="shrink-0 hover:opacity-85 transition"
          >
            <BrandLogo size={30} />
          </Link>

          <div
            className={`w-9 h-9 rounded-lg ${cover.bg} ${cover.text} shrink-0 flex items-center justify-center shadow-2xs overflow-hidden`}
          >
            {courseContext?.coverImageUrl ? (
              <img
                src={courseContext.coverImageUrl}
                alt={lesson.title}
                className="w-full h-full object-cover"
              />
            ) : (
              <CountryFlag langCode={lesson.language_code} size={22} />
            )}
          </div>

          <div className="min-w-0">
            <div className="text-[14px] font-bold leading-tight truncate">{lesson.title}</div>
            <div className={`text-[12px] leading-tight flex items-center gap-2.5 ${theme.muted} mt-0.5`}>
              <span className="truncate max-w-[280px]">
                {courseContext ? (
                  <Link
                    href={`/courses/${courseContext.slug}?lang=${lesson.language_code}`}
                    className="hover:underline"
                  >
                    {courseContext.title}
                  </Link>
                ) : (
                  langConfig.nativeName
                )}
              </span>
              <span className="hidden sm:inline-flex items-center gap-2.5 shrink-0 text-[11.5px] font-semibold tabular-nums">
                <span className="inline-flex items-center gap-1">
                  <span className="w-2 h-2 rounded-full bg-sky-500" />
                  {newWordsCount}
                </span>
                <span className="inline-flex items-center gap-1">
                  <span className="w-2 h-2 rounded-full bg-emerald-500" />
                  {lessonVocabList.filter((v) => v.status >= 1 && v.status <= 4).length}
                </span>
              </span>
            </div>
          </div>
        </div>

        <div className="flex items-center gap-2.5 shrink-0">
          <div className="relative" ref={progressRef}>
            <button
              type="button"
              onClick={() => {
                setProgressOpen((v) => !v);
                setAaOpen(false);
                setMoreMenuOpen(false);
                setLangMenuOpen(false);
              }}
              className={`hidden sm:flex h-9 px-3.5 rounded-xl items-center gap-2.5 text-[13px] font-semibold transition cursor-pointer tabular-nums ${
                theme.isDark
                  ? "bg-white/10 hover:bg-white/15"
                  : "bg-[#efede4] hover:bg-[#e6e3d8]"
              }`}
            >
              <span className="inline-flex items-center gap-1">
                <Flame
                  className={`w-3.5 h-3.5 ${
                    activity.streakDays > 0
                      ? "text-orange-500 fill-orange-500"
                      : "text-stone-400 fill-stone-300"
                  }`}
                />
                {activity.streakDays}
              </span>
              <span className="inline-flex items-center gap-1 text-emerald-700 font-semibold">
                +{Math.floor(activity.todayCoins / 5)}
                <span className="text-[10px] opacity-70">{r.readerTodayLabel}</span>
              </span>
              <ChevronDown className="w-3.5 h-3.5 opacity-50" />
            </button>

            <ProgressStatsPopover
              open={progressOpen}
              langCode={lesson.language_code}
              knownCount={totalKnownAll}
              lingqsCreated={lessonVocabList.length}
              wordsRead={lesson.word_count}
              newWordsPassed={newWordsCount}
              activity={activity}
              onChangeDailyGoal={(coins) =>
                setActivity(setDailyGoal(profile.id, lesson.language_code, coins))
              }
              onMarkPassedKnown={handleMarkRemainingKnown}
              onViewAllStats={() => setOverlayModal("stats")}
              onClose={() => setProgressOpen(false)}
            />
          </div>

          <div className="relative" ref={langMenuRef}>
            <button
              type="button"
              onClick={() => {
                setLangMenuOpen((v) => !v);
                setAddingLang(false);
              }}
              className={`h-9 px-3.5 rounded-xl flex items-center gap-2 text-[13px] font-semibold transition cursor-pointer tabular-nums ${
                theme.isDark
                  ? "bg-white/10 hover:bg-white/15"
                  : "bg-[#efede4] hover:bg-[#e6e3d8]"
              }`}
            >
              <CountryFlag langCode={lesson.language_code} size={17} />
              <span>{totalKnownAll.toLocaleString()}</span>
              <ChevronDown className="w-3.5 h-3.5 opacity-50" />
            </button>

            {langMenuOpen && (
              <div className="absolute right-0 mt-2 w-64 bg-white text-stone-900 border border-stone-200 rounded-xl shadow-xl p-2 z-50">
                {!addingLang ? (
                  <>
                    <div className="space-y-0.5 max-h-60 overflow-y-auto">
                      {Array.from(new Set([...profile.target_languages, lesson.language_code])).map(
                        (code) => {
                          const cfg = getLanguageConfig(code);
                          const isCurrent = code === lesson.language_code;
                          const cnt =
                            knownByLang[code] ?? (isCurrent ? totalKnownAll : 0);
                          return (
                            <button
                              key={code}
                              type="button"
                              onClick={async () => {
                                setLangMenuOpen(false);
                                if (isCurrent) return;
                                const nextTargets = profile.target_languages.includes(code)
                                  ? profile.target_languages
                                  : [...profile.target_languages, code];
                                await updateUserPreferences(profile.id, {
                                  active_target_lang: code,
                                  target_languages: nextTargets,
                                });
                                router.push("/");
                              }}
                              className={`w-full flex items-center justify-between px-2.5 py-2 rounded-lg text-xs transition cursor-pointer ${
                                isCurrent
                                  ? "bg-stone-100 text-stone-950 font-semibold"
                                  : "text-stone-700 hover:bg-stone-50 font-medium"
                              }`}
                            >
                              <span className="flex items-center gap-2.5">
                                <CountryFlag langCode={code} size={18} />
                                <span>{cfg.nativeName}</span>
                              </span>
                              <span className="inline-flex items-center gap-1.5 text-stone-500 font-semibold tabular-nums">
                                <span>{cnt.toLocaleString()}</span>
                                {isCurrent && <Check className="w-3.5 h-3.5 text-emerald-700" />}
                              </span>
                            </button>
                          );
                        }
                      )}
                    </div>
                    <div className="mt-1.5 pt-1.5 border-t border-stone-100">
                      <button
                        type="button"
                        onClick={() => setAddingLang(true)}
                        className="w-full py-2 rounded-lg hover:bg-stone-100 text-xs font-semibold text-stone-700 transition cursor-pointer"
                      >
                        + {t.addLanguage}
                      </button>
                    </div>
                  </>
                ) : (
                  <div className="space-y-2">
                    <input
                      type="text"
                      autoFocus
                      value={langQuery}
                      onChange={(e) => setLangQuery(e.target.value)}
                      placeholder={t.searchLanguage}
                      className="w-full h-8 px-2.5 rounded-lg border border-stone-200 text-xs focus:outline-none focus:border-stone-400"
                    />
                    <div className="max-h-56 overflow-y-auto space-y-0.5">
                      {TARGET_LANGUAGES.filter(
                        (l) =>
                          l.name.toLowerCase().includes(langQuery.toLowerCase()) ||
                          l.nativeName.toLowerCase().includes(langQuery.toLowerCase()) ||
                          l.code.toLowerCase().includes(langQuery.toLowerCase())
                      ).map((lang) => (
                        <button
                          key={lang.code}
                          type="button"
                          onClick={async () => {
                            setLangMenuOpen(false);
                            setAddingLang(false);
                            setLangQuery("");
                            const nextTargets = profile.target_languages.includes(lang.code)
                              ? profile.target_languages
                              : [...profile.target_languages, lang.code];
                            await updateUserPreferences(profile.id, {
                              active_target_lang: lang.code,
                              target_languages: nextTargets,
                            });
                            router.push("/");
                          }}
                          className="w-full flex items-center justify-between px-2.5 py-2 rounded-lg text-left text-xs hover:bg-stone-50 cursor-pointer"
                        >
                          <span className="flex items-center gap-2">
                            <CountryFlag langCode={lang.code} size={18} />
                            <span className="font-semibold text-stone-800">{lang.nativeName}</span>
                          </span>
                          <Plus className="w-3.5 h-3.5 text-stone-500" />
                        </button>
                      ))}
                    </div>
                  </div>
                )}
              </div>
            )}
          </div>
        </div>

        {/* Razor-thin Sentence Mode Progress Bar along Header Bottom Edge */}
        {mode === "sentence" && (
          <div className="absolute bottom-0 inset-x-0 h-[2px] bg-black/[0.06]">
            <div
              className="h-full bg-emerald-600 transition-all duration-300"
              style={{
                width: `${Math.round(((activeSentenceIdx + 1) / Math.max(1, sentences.length)) * 100)}%`,
              }}
            />
          </div>
        )}
      </header>

      {/* Full-Width Split Workspace: Clean bottom margin (pb-[70px]) above docked BottomAudioBar */}
      <div className="flex-1 min-h-0 w-full pb-[70px] flex flex-col lg:flex-row relative">
        <div className="flex-1 min-w-0 min-h-0 flex flex-col relative">
          {/* Exact LingQ Canvas Sub-Header: Left Exit Icon | Right Aa, ⋮, Panel Toggle */}
          <div className="shrink-0 z-20 px-4 sm:px-6 pt-2 pb-1 flex items-center justify-between">
            <Link
              href="/"
              title={t.backToLibrary}
              className="w-9 h-9 rounded-lg hover:bg-black/[0.06] flex items-center justify-center transition opacity-75 hover:opacity-100"
            >
              <LogOut className="w-[18px] h-[18px] rotate-180" />
            </Link>

            <div className="flex items-center gap-1 relative" ref={aaRef}>
              {rubyLang && (
                <button
                  type="button"
                  onClick={toggleRubyAnnotation}
                  className={`h-8 px-2.5 rounded-lg text-xs font-semibold inline-flex items-center gap-1 transition cursor-pointer ${
                    appearance.showRubyAnnotation
                      ? "bg-emerald-600/15 text-emerald-800 dark:text-emerald-300 border border-emerald-600/30"
                      : "hover:bg-black/[0.06] opacity-70 hover:opacity-100"
                  }`}
                  title={rubyLang === "zh" ? r.readerTogglePinyin : r.readerToggleFurigana}
                >
                  {rubyLang === "ja" && jaFuriganaLoading ? (
                    <Loader2 className="w-3.5 h-3.5 animate-spin" />
                  ) : null}
                  <span>{rubyLang === "zh" ? "拼" : "仮名"}</span>
                </button>
              )}

              <button
                type="button"
                onClick={() => {
                  setAaOpen((v) => !v);
                  setMoreMenuOpen(false);
                  setProgressOpen(false);
                  setLangMenuOpen(false);
                }}
                className={`h-9 px-3 rounded-lg text-[15px] font-serif font-bold transition cursor-pointer ${
                  aaOpen ? "bg-black/10" : "hover:bg-black/[0.06]"
                }`}
                title={r.readerAppearanceTitle}
              >
                Aa
              </button>
              <ReaderSettingsPopover
                open={aaOpen}
                value={appearance}
                rubyLang={rubyLang}
                onChange={setAppearance}
              />

              <div className="relative" ref={moreRef}>
                <button
                  type="button"
                  onClick={() => {
                    setMoreMenuOpen((v) => !v);
                    setAaOpen(false);
                    setProgressOpen(false);
                    setLangMenuOpen(false);
                  }}
                  title={r.readerOptionsTitle}
                  className={`h-8 w-8 rounded-lg flex items-center justify-center transition cursor-pointer ${
                    moreMenuOpen ? "bg-black/10" : "hover:bg-black/[0.06]"
                  }`}
                >
                  <MoreVertical className="w-4 h-4 opacity-75" />
                </button>

                <ReaderMoreMenu
                  open={moreMenuOpen}
                  lesson={lesson}
                  langConfig={langConfig}
                  uiLocale={profile.ui_locale}
                  courseSlug={courseContext?.slug}
                  hasPrevChapter={Boolean(prevChapter)}
                  hasNextChapter={Boolean(nextChapter)}
                  onPrevChapter={() => prevChapter && handleGoToChapter(prevChapter.num)}
                  onNextChapter={() => nextChapter && handleGoToChapter(nextChapter.num)}
                  textLayout={textLayout}
                  showTranslation={showTranslation}
                  onToggleTextLayout={() =>
                    setTextLayout((m) => (m === "paragraphs" ? "sentences" : "paragraphs"))
                  }
                  onToggleTranslation={() => setShowTranslation((v) => !v)}
                  onSimplifyAI={() => handleAiLessonTransform("simplify")}
                  onRegenerateAI={() => handleAiLessonTransform("regenerate")}
                  onDownloadTxt={() => {
                    const blob = new Blob([`${lesson.title}\n\n${lesson.content}`], {
                      type: "text/plain;charset=utf-8",
                    });
                    const url = URL.createObjectURL(blob);
                    const a = document.createElement("a");
                    a.href = url;
                    a.download = `${lesson.title}.txt`;
                    a.click();
                    URL.revokeObjectURL(url);
                  }}
                  onPrintLesson={() => window.print()}
                  onOpenSettings={() => setOverlayModal("settings")}
                  onOpenStats={() => setOverlayModal("stats")}
                  onOpenHelp={() => setOverlayModal("help")}
                  onAddPlaylistToast={handleAddToPlaylist}
                  onClose={() => setMoreMenuOpen(false)}
                />
              </div>

              <button
                type="button"
                onClick={() => {
                  setInlineAnchor(null);
                  setPanelOpen((v) => !v);
                }}
                title={r.readerToggleVocabPanel}
                className={`h-8 w-8 rounded-full flex items-center justify-center transition cursor-pointer ${
                  panelOpen
                    ? "bg-[#e3eaf5] text-[#2563eb]"
                    : "hover:bg-black/[0.06] opacity-75"
                }`}
              >
                <PanelRight className="w-4 h-4" />
              </button>
            </div>
          </div>

          {phraseDraft && (
            <div className="fixed top-16 left-1/2 -translate-x-1/2 z-50 bg-slate-900 text-white rounded-full shadow-xl px-4 py-2 flex items-center gap-3 text-xs font-bold">
              <span className="max-w-[240px] truncate">“{phraseDraft.text}”</span>
              <button
                type="button"
                onClick={() => {
                  const norm = normalizeTerm(phraseDraft.text);
                  handleSelectWord(
                    {
                      text: phraseDraft.text,
                      normalized: norm,
                      isWordLike: true,
                      sentenceIndex: phraseDraft.sentenceIdx,
                    },
                    phraseDraft.sentenceText,
                    true
                  );
                  window.getSelection()?.removeAllRanges();
                }}
                className="inline-flex items-center gap-1 px-3 py-1 rounded-full bg-emerald-500 hover:bg-emerald-600 text-white cursor-pointer"
              >
                <Plus className="w-3.5 h-3.5" />
                Save Phrase LingQ
              </button>
            </div>
          )}

          {toast && !phraseDraft && (
            <div className="fixed top-16 left-1/2 -translate-x-1/2 z-50 bg-slate-900 text-white text-xs font-bold px-4 py-2 rounded-full shadow-lg">
              {toast}
            </div>
          )}

          {effectiveAudioUrl && (
            <audio
              ref={chapterAudioRef}
              src={effectiveAudioUrl}
              preload="metadata"
              loop={loopSentence}
              onLoadedMetadata={(e) => {
                const dur = e.currentTarget.duration;
                if (Number.isFinite(dur) && dur > 0) setChapterDuration(dur);
              }}
              onTimeUpdate={(e) => {
                const curTime = e.currentTarget.currentTime;
                const sec = Math.floor(curTime);
                setChapterCurrentTime((prev) => (Math.floor(prev) === sec ? prev : curTime));
                const dur = e.currentTarget.duration;
                if (Number.isFinite(dur) && dur > 0 && sentences.length > 0) {
                  const lo = resolveSentenceAtTime(
                    curTime,
                    dur,
                    sentenceAudioMap,
                    audioSyncCal,
                    sentenceTimestamps
                  );
                  setActiveSentenceIdx((prev) => (prev === lo ? prev : lo));
                }
              }}
              onPlay={() => {
                if (audioRef.current) {
                  audioRef.current.pause();
                  setPlayingKey(null);
                }
                if (chapterAudioRef.current) {
                  chapterAudioRef.current.playbackRate = playbackRate;
                }
                setChapterPlaying(true);
              }}
              onPause={() => setChapterPlaying(false)}
              onEnded={() => setChapterPlaying(false)}
              className="hidden"
            />
          )}

          <div className="flex-1 min-h-0 relative flex flex-col">
            {showReaderGuide && (
              <div className="px-4 sm:px-12 pt-2.5 z-20 flex justify-center">
                <div
                  className={`w-full max-w-[780px] rounded-xl border px-3.5 py-2 flex flex-wrap items-center justify-between gap-2 text-xs ${
                    theme.isDark
                      ? "bg-white/[0.04] border-white/10 text-stone-300"
                      : "bg-stone-50/90 border-stone-200/80 text-slate-600"
                  }`}
                >
                  <div className="flex flex-wrap items-center gap-x-4 gap-y-1">
                    <span>• {r.readerGuideClickWord}</span>
                    <span>• {r.readerGuideDragPhrase}</span>
                    <span className="hidden sm:inline">• {r.readerGuideAudioKeys}</span>
                  </div>
                  <button
                    type="button"
                    onClick={dismissReaderGuide}
                    className={`shrink-0 rounded-lg px-2.5 py-1 text-[11px] font-semibold transition cursor-pointer ${
                      theme.isDark
                        ? "bg-white/10 text-stone-100 hover:bg-white/20"
                        : "bg-slate-800 text-white hover:bg-slate-700"
                    }`}
                  >
                    {r.readerGuideGotIt}
                  </button>
                </div>
              </div>
            )}
            <div
              className="pointer-events-none absolute top-0 inset-x-0 h-6 z-10"
              style={{
                background: `linear-gradient(to bottom, ${theme.hex}, transparent)`,
              }}
            />

            {/* Exact LingQ Page Mode: Full-Height Left & Right Edge Turn-Page Strips */}
            {mode === "page" && totalPages > 1 && pageIdx > 0 && (
              <button
                type="button"
                onClick={() => goToPage(pageIdx - 1)}
                title={r.readerPrevPage}
                aria-label={r.readerPrevPage}
                className="hidden sm:flex items-center justify-center absolute left-2.5 top-2 bottom-2 w-10 z-10 rounded-2xl border border-transparent hover:border-black/35 hover:bg-black/[0.02] text-stone-700 transition cursor-pointer"
              >
                <ChevronLeft className="w-5 h-5 stroke-[1.75]" />
              </button>
            )}
            {mode === "page" && totalPages > 1 && pageIdx < totalPages - 1 && (
              <button
                type="button"
                onClick={() => goToPage(pageIdx + 1)}
                title={r.readerNextPage}
                aria-label={r.readerNextPage}
                className="hidden sm:flex items-center justify-center absolute right-2.5 top-2 bottom-2 w-10 z-10 rounded-2xl border border-transparent hover:border-black/35 hover:bg-black/[0.02] text-stone-700 transition cursor-pointer"
              >
                <ChevronRight className="w-5 h-5 stroke-[1.75]" />
              </button>
            )}

            <div
              ref={textScrollRef}
              className={`flex-1 min-h-0 overflow-y-auto ling-scroll ${
                mode === "page" ? "px-6 sm:px-16" : "px-6 sm:px-12"
              } pt-4 pb-10 flex justify-center`}
            >

          {mode === "sentence" ? (
            /* Exact LingQ Sentence Mode: Edge Chevrons + Taupe Highlight + Left-aligned 文A Toggle + Refresh */
            <div className="w-full max-w-[780px] min-h-[62vh] flex items-center justify-between gap-4 py-10">
              <button
                type="button"
                disabled={activeSentenceIdx <= 0}
                onClick={() => {
                  stopAudio();
                  setActiveSentenceIdx((i) => Math.max(0, i - 1));
                }}
                title={t.previousSentence}
                className="p-2.5 rounded-full hover:bg-black/5 disabled:opacity-20 transition cursor-pointer shrink-0"
              >
                <ChevronLeft className="w-6 h-6" />
              </button>

              <div className="flex-1 min-w-0 space-y-5">
                {currentSentence && (
                  <div
                    dir={langConfig.rtl ? "rtl" : "ltr"}
                    data-sentence-idx={currentSentence.index}
                    onMouseUp={(e) => handleTextMouseUp(currentSentence.text, currentSentence.index, e.currentTarget)}
                    style={{
                      ...typographyStyle,
                      fontSize: Math.min(34, appearance.fontSize + 4),
                    }}
                    className={`rounded-2xl px-5 py-4 ${theme.focusParagraphBg}`}
                  >
                    {renderSentenceTokens(currentSentence)}
                  </div>
                )}

                {/* Left-aligned 文A Translation Toggle & Refresh Button (Exact LingQ Sentence Mode) */}
                <div className="space-y-2.5 pl-1">
                  <button
                    type="button"
                    onClick={() => setShowTranslation((v) => !v)}
                    title="Show / Hide Translation"
                    className={`w-9 h-9 rounded-lg border flex items-center justify-center transition cursor-pointer ${
                      showTranslation
                        ? "bg-blue-50 border-blue-300 text-blue-700"
                        : "bg-white/70 border-black/15 text-slate-700 hover:bg-white"
                    }`}
                  >
                    <Languages className="w-4 h-4" />
                  </button>

                  {showTranslation && currentSentence && (
                    <div className="space-y-2">
                      <p className={`text-base italic leading-relaxed ${theme.muted}`}>
                        {translatingIdx === currentSentence.index ? (
                          <span className="inline-flex items-center gap-1.5">
                            <Loader2 className="w-3.5 h-3.5 animate-spin" /> Translating...
                          </span>
                        ) : (
                          translations[currentSentence.index] || ""
                        )}
                      </p>
                      <button
                        type="button"
                        onClick={() => {
                          setTranslations((prev) => {
                            const copy = { ...prev };
                            delete copy[currentSentence.index];
                            return copy;
                          });
                        }}
                        title="Refresh translation"
                        className="w-7 h-7 rounded-md border border-black/10 bg-white/70 hover:bg-white text-slate-600 flex items-center justify-center cursor-pointer"
                      >
                        <RotateCw className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  )}
                </div>
              </div>

              <button
                type="button"
                disabled={activeSentenceIdx >= sentences.length - 1}
                onClick={() => {
                  stopAudio();
                  setActiveSentenceIdx((i) => Math.min(sentences.length - 1, i + 1));
                }}
                title={t.nextSentence}
                className="p-2.5 rounded-full hover:bg-black/5 disabled:opacity-20 transition cursor-pointer shrink-0"
              >
                <ChevronRight className="w-6 h-6" />
              </button>
            </div>
          ) : (
            <article data-no-zhtw="true" className={`w-full py-2 ${pageWidthClass}`}>
              {/* Exact LingQ Page Mode Top Thin Progress Bar */}
              {mode === "page" && (
                <div className="w-full h-[2.5px] rounded-full bg-black/[0.12] overflow-hidden mb-6">
                  <div
                    className="h-full bg-stone-600 transition-all duration-300"
                    style={{
                      width: `${
                        totalPages <= 1
                          ? 100
                          : Math.round((pageIdx / (totalPages - 1)) * 100)
                      }%`,
                    }}
                  />
                </div>
              )}

              {(mode !== "page" || pageIdx === 0) && (
                <h1
                  dir={langConfig.rtl ? "rtl" : "ltr"}
                  style={{ fontFamily: fontOpt.fontFamily }}
                  className="text-[22px] sm:text-[24px] font-bold tracking-tight leading-snug mb-5"
                >
                  {lesson.title}
                </h1>
              )}
              <div
                dir={langConfig.rtl ? "rtl" : "ltr"}
                style={typographyStyle}
              >
                {textLayout === "paragraphs" ? (
                  (() => {
                    const paraGroups: { paraIdx: number; items: typeof visibleSentences }[] = [];
                    for (const s of visibleSentences) {
                      const last = paraGroups[paraGroups.length - 1];
                      if (last && last.paraIdx === s.paragraphIndex) {
                        last.items.push(s);
                      } else {
                        paraGroups.push({ paraIdx: s.paragraphIndex, items: [s] });
                      }
                    }
                    return paraGroups.map((group) => {
                      const firstSent = group.items[0];
                      const isParaPlaying = group.items.some((s) => playingKey === `sent-${s.index}`);
                      const isParaActive = group.items.some((s) => activeSentenceIdx === s.index);
                      return (
                      <div
                        key={`para-${group.paraIdx}`}
                        style={{ marginBottom: `${appearance.paragraphSpacing}px` }}
                        onClick={() => {
                          if (Date.now() - lastPhraseSelectAtRef.current < 350) return;
                          if (typeof window !== "undefined" && window.getSelection()?.toString().trim()) return;
                          if (inlineAnchor || selectedToken) {
                            setInlineAnchor(null);
                            setSelectedToken(null);
                            return;
                          }
                          jumpToSentence(firstSent.index, true);
                        }}
                        className={`group relative break-inside-avoid rounded-xl px-3.5 -mx-3.5 py-2.5 transition-colors duration-200 ease-out cursor-pointer ${
                          isParaPlaying || isParaActive
                            ? theme.focusParagraphBg
                            : "hover:bg-black/[0.025]"
                        }`}
                      >
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            jumpToSentence(firstSent.index, true);
                          }}
                          title={t.playSentence}
                          className={`hidden sm:inline-flex items-center justify-center w-7 h-7 rounded-full absolute -left-9 top-2.5 transition cursor-pointer ${
                            isParaPlaying || (isParaActive && chapterPlaying)
                              ? "opacity-100 bg-slate-200/90 text-slate-900"
                              : "opacity-0 group-hover:opacity-75 hover:opacity-100 hover:bg-black/5"
                          }`}
                        >
                          <Volume2 className="w-3.5 h-3.5" />
                        </button>
                        <p className="leading-[inherit]">
                          {group.items.map((s, sIdx) => {
                            return (
                              <span
                                key={s.index}
                                data-sentence-idx={s.index}
                                ref={(el) => {
                                  sentenceRefs.current[s.index] = el as HTMLParagraphElement | null;
                                }}
                                onMouseUp={(e) => handleTextMouseUp(s.text, s.index, e.currentTarget.parentElement)}
                              >
                                {renderSentenceTokens(s)}
                                {sIdx < group.items.length - 1 ? " " : ""}
                              </span>
                            );
                          })}
                        </p>

                        {showTranslation &&
                          group.items.some((s) => s.index === activeSentenceIdx) && (
                            <p className={`mt-2 text-sm italic font-sans leading-relaxed ${theme.muted}`}>
                              {translatingIdx === activeSentenceIdx
                                ? "Translating..."
                                : translations[activeSentenceIdx] || ""}
                            </p>
                          )}
                      </div>
                      );
                    });
                  })()
                ) : (
                  visibleSentences.map((s) => {
                    const sKey = `sent-${s.index}`;
                    const isPlaying = playingKey === sKey;
                    const isFocused = activeSentenceIdx === s.index;
                    return (
                      <div
                        key={s.index}
                        style={{ marginBottom: `${appearance.paragraphSpacing}px` }}
                        className="break-inside-avoid"
                      >
                        <p
                          data-sentence-idx={s.index}
                          ref={(el) => {
                            sentenceRefs.current[s.index] = el;
                          }}
                          onClick={() => {
                            if (Date.now() - lastPhraseSelectAtRef.current < 350) return;
                            if (typeof window !== "undefined" && window.getSelection()?.toString().trim()) return;
                            if (inlineAnchor || selectedToken) {
                              setInlineAnchor(null);
                              setSelectedToken(null);
                              return;
                            }
                            jumpToSentence(s.index, true);
                          }}
                          onMouseUp={(e) => handleTextMouseUp(s.text, s.index, e.currentTarget)}
                          className={`group relative rounded-xl px-3 -mx-3 py-2 transition-colors duration-200 ease-out cursor-pointer ${
                            isPlaying || isFocused ? theme.focusParagraphBg : "hover:bg-black/[0.025]"
                          }`}
                        >
                          <button
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation();
                              if (isPlaying) stopAudio();
                              else jumpToSentence(s.index, true);
                            }}
                            title={t.playSentence}
                            className={`hidden sm:inline-flex items-center justify-center w-7 h-7 rounded-full absolute -left-9 top-2.5 transition cursor-pointer ${
                              isPlaying || (isFocused && chapterPlaying)
                                ? "opacity-100 bg-slate-200/90 text-slate-900"
                                : "opacity-0 group-hover:opacity-70 hover:opacity-100 hover:bg-black/5"
                            }`}
                          >
                            <Volume2 className="w-3.5 h-3.5" />
                          </button>

                          {renderSentenceTokens(s)}
                        </p>

                        {showTranslation && isFocused && (
                          <p className={`mt-1.5 text-sm italic font-sans leading-relaxed ${theme.muted}`}>
                            {translatingIdx === s.index
                              ? "Translating..."
                              : translations[s.index] || ""}
                          </p>
                        )}
                      </div>
                    );
                  })
                )}
              </div>

              {/* Mobile (<640px) Page Mode Prev/Next Controls */}
              {mode === "page" && totalPages > 1 && (
                <div className="sm:hidden mt-6 flex items-center justify-between gap-2 pt-3 border-t border-black/10">
                  <button
                    type="button"
                    disabled={pageIdx <= 0}
                    onClick={() => goToPage(pageIdx - 1)}
                    className="inline-flex items-center gap-1 px-3.5 py-2 rounded-xl border border-black/15 bg-white/80 text-xs font-semibold text-slate-800 disabled:opacity-35 cursor-pointer"
                  >
                    <ChevronLeft className="w-4 h-4" />
                    {r.readerPrevShort}
                  </button>
                  <span className="text-xs font-semibold text-slate-600 tabular-nums">
                    {pageIdx + 1} / {totalPages}
                  </span>
                  <button
                    type="button"
                    disabled={pageIdx >= totalPages - 1}
                    onClick={() => goToPage(pageIdx + 1)}
                    className="inline-flex items-center gap-1 px-3.5 py-2 rounded-xl border border-black/15 bg-white/80 text-xs font-semibold text-slate-800 disabled:opacity-35 cursor-pointer"
                  >
                    {r.readerNextShort}
                    <ChevronRight className="w-4 h-4" />
                  </button>
                </div>
              )}

              {/* Exact LingQ Full-Width "Finish Lesson" Button (only on last page in Page Mode) */}
              {(mode !== "page" || pageIdx >= totalPages - 1) && (
              <div className="mt-8 pb-8 space-y-4">
                <button
                  type="button"
                  onClick={async () => {
                    await handleMarkRemainingKnown();
                    if (nextChapter) {
                      showToast(r.readerLessonFinishedOpeningNext);
                      await handleGoToChapter(nextChapter.num);
                    }
                  }}
                  className="w-full py-3 rounded-lg border border-emerald-500/45 bg-emerald-50/45 hover:bg-emerald-50 text-slate-800 text-sm font-semibold flex items-center justify-center gap-2 transition cursor-pointer"
                >
                  <CheckCircle2 className="w-4 h-4 text-emerald-700" />
                  <span>{r.readerFinishLessonBtn}</span>
                </button>

                {courseContext && (prevChapter || nextChapter) && (
                  <div className="flex flex-wrap items-center justify-between gap-3 text-xs font-semibold pt-1">
                    {prevChapter ? (
                      <button
                        type="button"
                        disabled={switchingChapter}
                        onClick={() => handleGoToChapter(prevChapter.num)}
                        className="inline-flex items-center gap-1 text-slate-600 hover:text-slate-900 cursor-pointer"
                      >
                        <ChevronLeft className="w-4 h-4" />
                        <span className="max-w-[200px] truncate">{prevChapter.title}</span>
                      </button>
                    ) : (
                      <span />
                    )}

                    <Link
                      href={`/courses/${courseContext.slug}?lang=${lesson.language_code}`}
                      className="text-slate-500 hover:text-slate-900 underline decoration-dotted"
                    >
                      All {courseContext.chapters.length} Chapters
                    </Link>

                    {nextChapter ? (
                      <button
                        type="button"
                        disabled={switchingChapter}
                        onClick={() => handleGoToChapter(nextChapter.num)}
                        className="inline-flex items-center gap-1 text-emerald-700 hover:text-emerald-800 font-bold cursor-pointer"
                      >
                        <span className="max-w-[220px] truncate">
                          {switchingChapter ? "Loading..." : `Next: ${nextChapter.title}`}
                        </span>
                        <ChevronRight className="w-4 h-4" />
                      </button>
                    ) : (
                      <span />
                    )}
                  </div>
                )}
              </div>
              )}
            </article>
          )}
            </div>

            {/* Bottom Soft Paper Fade Curtain inside the text viewport */}
            <div
              className="pointer-events-none absolute bottom-0 inset-x-0 h-8 z-10"
              style={{ background: `linear-gradient(to top, ${theme.hex}, transparent)` }}
            />
          </div>
        </div>

        {/* Inline Two-Stage Floating Word Pop-up when Right Sidebar is Collapsed (Video 00:39-00:43) */}
        {!panelOpen && inlineAnchor && selectedToken && (
          <InlineWordPopup
            anchor={inlineAnchor}
            term={selectedToken.token.text}
            isPhrase={Boolean(selectedToken.isPhrase)}
            sentenceText={selectedToken.sentenceText}
            sentenceTranslation={translations[selectedToken.token.sentenceIndex]}
            phonetic={phoneticInput}
            meaning={meaningInput}
            grammarNote={grammarNote}
            dictionaries={lookupDictionaries}
            status={selectedStatus}
            uiLocale={effectiveTranslationLocale}
            lookupLoading={lookupLoading}
            lookupPhase={lookupPhase}
            isAiResult={lookupSource === "ai"}
            t={t}
            onMeaningChange={setMeaningInput}
            onNoteChange={setGrammarNote}
            onRunAiLookup={handleRunAiLookup}
            onRefreshDictionary={handleRefreshDictionary}
            onPlayWord={(slow) =>
              playNativeTTS(
                selectedToken.token.text,
                `${slow ? "word-slow" : "word"}-${selectedToken.token.normalized}`,
                { slow }
              )
            }
            onPlaySentence={() =>
              playNativeTTS(selectedToken.sentenceText, `inline-sent-${activeSentenceIdx}`)
            }
            onSaveStatus={handleSaveStatus}
            onAddToPocket={() => {
              const norm = selectedToken.token.normalized || selectedToken.token.text.toLowerCase();
              const uid = profile?.id || "local";
              void upsertOutputPocketItem({
                id: makePocketItemId(uid, lesson.language_code, norm),
                userId: uid,
                languageCode: lesson.language_code,
                term: selectedToken.token.text,
                normalizedTerm: norm,
                meaning: meaningInput.trim(),
                contextSentence: selectedToken.sentenceText,
                userSentence: "",
                practicedCount: 0,
                createdAt: new Date().toISOString(),
                lastPracticedAt: null,
              });
              setToast(
                effectiveTranslationLocale.startsWith("zh")
                  ? `已收进输出口袋：${selectedToken.token.text}`
                  : `Saved to Output Pocket: ${selectedToken.token.text}`
              );
            }}
            onClose={() => {
              setInlineAnchor(null);
              setSelectedToken(null);
              setActivePhraseSpan(null);
            }}
          />
        )}

        <WordInspectorPanel
          open={panelOpen}
          activeTab={panelTab}
          targetLang={lesson.language_code}
          uiLocale={effectiveTranslationLocale}
          isZh={isZhUI}
          onTabChange={setPanelTab}
          onClosePanel={() => setPanelOpen(false)}
          onChangeLookupLocale={setLookupLocaleOverride}
          lessonVocabList={lessonVocabList}
          selectedToken={selectedToken}
          selectedSentenceTranslation={
            selectedToken ? translations[selectedToken.token.sentenceIndex] : undefined
          }
          selectedStatus={selectedStatus}
          phoneticInput={phoneticInput}
          meaningInput={meaningInput}
          grammarNote={grammarNote}
          dictionaries={lookupDictionaries}
          lookupLoading={lookupLoading}
          lookupPhase={lookupPhase}
          isAiResult={lookupSource === "ai"}
          hasCustomAi={true}
          preprocessState={preprocessProgress}
          onStartPreprocess={startLessonV2Preprocess}
          onStopPreprocess={stopLessonV2Preprocess}
          onOpenAiSettings={() => {
            setSettingsInitialTab("ai");
            setOverlayModal("settings");
          }}
          t={t}
          onPhoneticChange={setPhoneticInput}
          onMeaningChange={setMeaningInput}
          onNoteChange={setGrammarNote}
          onRunLookup={(overrideLocale, forceAi) => {
            if (selectedToken) {
              runContextualLookup(
                selectedToken.token.text,
                selectedToken.sentenceText,
                overrideLocale,
                forceAi ? "ai" : "fast",
                { forceRefresh: !forceAi }
              );
            }
          }}
          onPlayWord={(text, slow) =>
            playNativeTTS(text, `${slow ? "word-slow" : "word"}-${text}`, { slow })
          }
          onPlaySentence={(text) => playNativeTTS(text, `card-sent-${activeSentenceIdx}`)}
          onSaveStatus={handleSaveStatus}
          onSelectFromList={(item) => {
            setSelectedToken({
              token: {
                text: item.term,
                normalized: item.normalized_term,
                isWordLike: true,
                sentenceIndex: activeSentenceIdx,
              },
              sentenceText: item.context_sentence || currentSentence?.text || "",
              isPhrase: item.is_phrase,
            });
            setMeaningInput(item.meaning);
            setPhoneticInput(item.phonetic);
            setGrammarNote(readSavedVocabNote(item.normalized_term));
            setLookupDictionaries([]);
            setLookupSource(null);
            setPanelTab("detail");
          }}
          onQuickStatusCycle={handleQuickStatusCycle}
        />
      </div>

      {/* In-Reader Settings / Statistics / Help Modals triggered from ⋮ menu */}
      {overlayModal !== "none" && (
        <div
          onClick={() => setOverlayModal("none")}
          className="fixed inset-0 z-50 bg-black/45 backdrop-blur-xs flex items-center justify-center p-4 overflow-y-auto"
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="bg-white text-slate-900 rounded-3xl shadow-2xl max-w-4xl w-full max-h-[86vh] overflow-y-auto p-6"
          >
            {overlayModal === "settings" && (
              <SettingsView
                key={`reader-settings-${settingsInitialTab}`}
                profile={profile}
                activity={activity}
                knownCount={totalKnownAll}
                learningCount={lessonVocabList.length}
                lessonsCount={1}
                initialTab={settingsInitialTab}
                t={t}
                onBack={() => {
                  setAppearance(loadReaderAppearance());
                  setCustomAiCfg(loadCustomAiConfig());
                  setSettingsInitialTab("general");
                  setOverlayModal("none");
                }}
                onChangeUILocale={async (locale) => {
                  await updateUserPreferences(profile.id, { ui_locale: locale });
                  if (typeof window !== "undefined") window.location.reload();
                }}
                onChangeDailyGoal={(coins) => {
                  setActivity(setDailyGoal(profile.id, lesson.language_code, coins));
                }}
                onRemoveLanguage={() => {}}
              />
            )}

            {overlayModal === "stats" && (
              <div className="space-y-4">
                <div className="flex items-center justify-between">
                  <h2 className="text-lg font-extrabold">Lesson Statistics · {lesson.title}</h2>
                  <button
                    type="button"
                    onClick={() => setOverlayModal("none")}
                    className="px-3 py-1 rounded-lg bg-slate-100 text-xs font-bold cursor-pointer"
                  >
                    Close
                  </button>
                </div>
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                  <div className="p-4 rounded-xl bg-blue-50">
                    <div className="text-xs text-blue-700 font-semibold">New Words</div>
                    <div className="text-2xl font-black text-blue-900">{newWordsCount}</div>
                  </div>
                  <div className="p-4 rounded-xl bg-emerald-50">
                    <div className="text-xs text-emerald-700 font-semibold">LingQs in Lesson</div>
                    <div className="text-2xl font-black text-emerald-900">
                      {lessonVocabList.length}
                    </div>
                  </div>
                  <div className="p-4 rounded-xl bg-slate-100">
                    <div className="text-xs text-slate-600 font-semibold">Total Known</div>
                    <div className="text-2xl font-black text-slate-900">{totalKnownAll}</div>
                  </div>
                  <div className="p-4 rounded-xl bg-amber-50">
                    <div className="text-xs text-emerald-700 font-semibold">
                      {r.readerTodayKnown}
                    </div>
                    <div className="text-2xl font-black text-emerald-900">
                      +{Math.floor(activity.todayCoins / 5)}
                    </div>
                  </div>
                </div>
              </div>
            )}

            {overlayModal === "help" && (
              <div className="space-y-4">
                <div className="flex items-center justify-between">
                  <h2 className="text-lg font-extrabold">Reader Keyboard Shortcuts & Help</h2>
                  <button
                    type="button"
                    onClick={() => setOverlayModal("none")}
                    className="px-3 py-1 rounded-lg bg-slate-100 text-xs font-bold cursor-pointer"
                  >
                    Close
                  </button>
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs text-slate-700">
                  <div className="p-3 rounded-xl bg-slate-50">
                    <strong>1 / 2 / 3 / 4</strong> — Set selected word status level
                  </div>
                  <div className="p-3 rounded-xl bg-slate-50">
                    <strong>K</strong> — Mark selected word as Known (+5 Coins)
                  </div>
                  <div className="p-3 rounded-xl bg-slate-50">
                    <strong>X</strong> — Ignore selected word
                  </div>
                  <div className="p-3 rounded-xl bg-slate-50">
                    <strong>Space</strong> — Play / Pause current sentence audio
                  </div>
                  <div className="p-3 rounded-xl bg-slate-50">
                    <strong>← / →</strong> — Previous / Next sentence
                  </div>
                  <div className="p-3 rounded-xl bg-slate-50">
                    <strong>Drag-select 2–5 words</strong> — Save a Phrase LingQ
                  </div>
                </div>
              </div>
            )}
          </div>
        </div>
      )}

      {/* Keyboard Shortcuts Cheat-Sheet Modal (? key) */}
      {shortcutsOpen && (
        <div
          onClick={() => setShortcutsOpen(false)}
          className="fixed inset-0 z-50 bg-stone-950/50 backdrop-blur-xs flex items-center justify-center p-4"
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-md bg-white rounded-2xl border border-stone-200 shadow-2xl p-5 space-y-4 text-stone-900"
          >
            <div className="flex items-center justify-between">
              <h3 className="font-serif text-lg font-bold">
                {r.readerShortcutsTitle}
              </h3>
              <button
                type="button"
                onClick={() => setShortcutsOpen(false)}
                className="p-1.5 rounded-lg text-stone-400 hover:text-stone-900 hover:bg-stone-100 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="grid grid-cols-1 gap-2 text-xs">
              {(
                [
                  ["Space / P", r.readerShortcutPlay],
                  ["J / ←", r.readerShortcutRewind],
                  ["L / →", r.readerShortcutForward],
                  ["[ / ]", r.readerShortcutSpeed],
                  ["A", r.readerShortcutSpeak],
                  ["1 – 4", r.readerShortcutStatus],
                  ["K / Enter", r.readerShortcutKnown],
                  ["X / Delete", r.readerShortcutIgnore],
                  ["T / R", r.readerShortcutTransLoop],
                  ["H / S", r.readerShortcutPurePanel],
                  ["? / Esc", r.readerShortcutHelpClose],
                ] as const
              ).map(([keys, desc]) => (
                <div
                  key={keys}
                  className="flex items-center justify-between py-1.5 border-b border-stone-100 last:border-b-0"
                >
                  <span className="text-stone-600">{desc}</span>
                  <kbd className="px-2 py-0.5 rounded-md bg-stone-100 border border-stone-200 font-mono text-[11px] font-semibold text-stone-800">
                    {keys}
                  </kbd>
                </div>
              ))}
            </div>
          </div>
        </div>
      )}

      <BottomAudioBar
        lessonTitle={lesson.title}
        langConfig={langConfig}
        voiceId={voiceId}
        playbackRate={playbackRate}
        mode={mode}
        loopSentence={loopSentence}
        autoAdvance={autoAdvance}
        showTranslation={showTranslation}
        activeSentenceIdx={activeSentenceIdx}
        totalSentences={sentences.length}
        audioCurrentTime={effectiveAudioUrl ? chapterCurrentTime : audioCurrentTime}
        audioDuration={effectiveAudioUrl ? chapterDuration : audioDuration}
        isPlaying={effectiveAudioUrl ? chapterPlaying : playingKey === activeSentenceKey}
        isLoading={!effectiveAudioUrl && audioLoadingKey === activeSentenceKey}
        hasFullAudio={Boolean(effectiveAudioUrl)}
        generatingAudio={generatingAudio}
        generateProgress={generateProgress}
        newWordsCount={newWordsCount}
        panelOpen={panelOpen}
        paperBgClass={theme.bg}
        isDarkPaper={theme.isDark}
        audioSyncOffsetSec={audioSyncCal.offsetSec}
        audioSyncAnchorCount={audioSyncCal.anchors.length}
        hasExactTimestamps={Boolean(sentenceTimestamps && sentenceTimestamps.length === sentences.length)}
        aligningAudio={aligningAudio}
        uiLocale={profile.ui_locale}
        t={t}
        onVoiceChange={setVoiceId}
        onRateChange={setPlaybackRate}
        onModeChange={setMode}
        onToggleLoop={() => setLoopSentence((v) => !v)}
        onToggleAutoAdvance={() => setAutoAdvance((v) => !v)}
        onToggleTranslation={() => setShowTranslation((v) => !v)}
        onPrev={() => seekPrimaryAudio(-5)}
        onNext={() => seekPrimaryAudio(5)}
        onTogglePlay={togglePrimaryAudio}
        onSeek={(sec) => {
          if (chapterAudioRef.current) {
            chapterAudioRef.current.currentTime = sec;
            setChapterCurrentTime(sec);
          }
        }}
        onNudgeAudioOffset={handleNudgeAudioOffset}
        onShiftSyncSentence={handleShiftSyncSentence}
        onPinAudioAnchor={handlePinAudioAnchor}
        onResetAudioSync={handleResetAudioSync}
        onAutoAlignAudio={handleAutoAlignAudio}
        onGenerateFullAudio={handleGenerateFullAudio}
        onMarkAllKnown={handleMarkRemainingKnown}
        onTogglePanel={() => {
          setInlineAnchor(null);
          setPanelOpen((v) => !v);
        }}
        onOpenSettings={() => setOverlayModal("settings")}
        onOpenShortcuts={() => setShortcutsOpen((v) => !v)}
      />
    </div>
  );
}
