"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  ArrowDown,
  ArrowUp,
  AudioLines,
  Bookmark,
  BookOpen,
  CheckCircle2,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  Languages,
  Loader2,
  MoreVertical,
  RefreshCw,
  Sparkles,
  Target,
  Volume2,
  X,
} from "lucide-react";
import { CountryFlag } from "@/components/CountryFlag";
import { applySoftAudioGain } from "@/lib/audioGain";
import { GlobalLanguageSwitcher } from "@/components/GlobalLanguageSwitcher";
import { ImmersiveTour, ImmersiveTourStep } from "@/components/ImmersiveTour";
import { ZhTwAutoConvert } from "@/components/ZhTwAutoConvert";
import {
  ALLOWED_PLAYBACK_RATES,
  BottomAudioBar,
  ReaderMode,
} from "@/components/reader/BottomAudioBar";
import { ChapterCapsule } from "@/components/reader/ChapterCapsule";
import { InlineWordPopup } from "@/components/reader/InlineWordPopup";
import { ProgressStatsPopover } from "@/components/reader/ProgressStatsPopover";
import {
  YouTubePlayerDock,
  type YouTubePlayerHandle,
} from "@/components/reader/YouTubePlayerDock";
import {
  buildSentenceTimestampsFromYouTubeCues,
  extractYouTubeVideoId,
  loadYouTubeRawCues,
  loadYouTubeViewMode,
  saveYouTubeViewMode,
  type YouTubeViewMode,
} from "@/lib/youtubeTimestamps";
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
import { detectSmartChunk } from "@/lib/lookup/chunkSnap";
import { buildAutoIgnoredProperNames } from "@/lib/properNameDetector";
import { isQuoteSaved, toggleSaveQuote } from "@/lib/quoteStore";
import {
  AudioSyncCalibration,
  buildSpeechWeightedMap,
  EMPTY_AUDIO_SYNC_CALIBRATION,
  loadAudioSyncCalibration,
  resolveSentenceAtTime,
  resolveTimeForSentence,
  saveAudioSyncCalibration,
  SentenceTimestamp,
  setSyncHeadAnchor,
  setSyncTailAnchor,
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
import { SettingsView } from "@/components/settings/SettingsView";
import {
  BlueWordFinishAction,
  LessonCompleteSummary,
  LessonCompleteView,
} from "@/components/reader/LessonCompleteView";
import {
  isCustomAiReady,
  loadCustomAiConfig,
  loadV2UpgradedSet,
  markV2UpgradedTerms,
  resolveActivePromptTemplate,
  saveCustomAiConfig,
} from "@/lib/aiLookupConfig";
import { getCachedLookup, setCachedLookup } from "@/lib/lookupCache";
import { isDefinitionStyleEnGloss, V34_GRAMMAR_JARGON } from "@/lib/lookup/v34Spec";
import { isEffectivePaidPlan } from "@/lib/plan";
import {
  awardCoins,
  getActivityStats,
  getWordFrequencyMultiplier,
  hasClaimedLessonReading,
  isCountedKnownWord,
  LINGQ_COIN_RULES,
  markLessonReadingClaimed,
  setDailyGoal,
  UserActivityStats,
} from "@/lib/gamification";
import { getTodayDailyStat, recordDailyStat } from "@/lib/dailyStats";
import {
  cefrToDefaultRating,
  loadZipfTableBrowser,
  ratingToScaleTier,
  type ZipfTable,
} from "@/lib/proficiencyShared";
import {
  commitChunkSettlement,
  hydrateProficiencyFromSupabase,
  loadProficiencyRecord,
  subscribeProficiencyChanges,
  bufferOrCommitShortChunk,
  recordLookupBlindspotSignal,
  updateProficiencyPreferences,
  type StoredProficiencyRecord,
} from "@/lib/proficiencyStore";
import {
  applyManualStatusTransition,
  recordNaturalReadingExposure,
  shouldShowMicroHint,
  upsertVocabSense,
} from "@/lib/reverseVocab";
import { listFsrsCards, putFsrsCard } from "@/lib/localDb";
import {
  applyPassiveLookupFamiliarityNudge,
  calibrateCardForManualStatus,
  creditNaturalReadingEncounter,
  getCardFamiliarity,
  type FsrsCard,
  type PassiveLookupIntensity,
} from "@/lib/srs/fsrs6";
import { getCircleCourseBySlug } from "@/lib/circles";
import { getBuiltInCourseBySlug } from "@/lib/gradedCourses";
import { ensurePreloadedCatalog } from "@/lib/preloadedCatalog";
import { getUIStrings } from "@/lib/i18n";
import { getReaderStrings } from "@/lib/i18n-reader";
import { getLanguageConfig } from "@/lib/languages";
import { getEffectiveTranslationLocale, recommendTranslationLocale } from "@/lib/preferences";
import {
  bulkMarkWordsKnown,
  createLesson,
  deleteVocabItem,
  getSavedCourse,
  getVocabMap,
  openOrCreateCourseChapter,
  parseCourseSourceUrl,
  promoteLessonInLibrarySnapshot,
  readLibrarySnapshot,
  bulkSetWordsStatus,
  recordLessonOpened,
  updateUserPreferences,
  upsertVocabItem,
} from "@/lib/storage";
import { normalizeTerm, tokenizeText, WordToken } from "@/lib/tokenizer";
import {
  collectUnseenWordsOnPage,
  computeRluWindowStats,
  getChineseSegmentationF1,
  loadScriptAidState,
  markImplicitKnownLocal,
  saveScriptAidState,
  sendReadingEvent,
  syncImplicitKnownStatesToSupabase,
  syncScriptAidToSupabase,
} from "@/lib/readingLogic";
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

const EMPTY_PROPER_NOUN_SET = new Set<string>();

export default function ReaderView({ profile: initialProfile, lesson }: ReaderViewProps) {
  const router = useRouter();
  const [profile, setProfile] = useState<UserProfile>(initialProfile);
  useEffect(() => {
    const id = window.requestAnimationFrame(() => setProfile(initialProfile));
    return () => window.cancelAnimationFrame(id);
  }, [initialProfile]);
  const t = getUIStrings(profile.ui_locale);
  const r = getReaderStrings(profile.ui_locale);
  const langConfig = getLanguageConfig(lesson.language_code);

  // Course & Chapter navigation context (for Graded Series & Auto-Chaptered Gutenberg Books)
  const courseRef = useMemo(() => parseCourseSourceUrl(lesson.source_url), [lesson.source_url]);
  const [courseContext, setCourseContext] = useState<CourseRecord | null>(null);
  const [switchingChapter, setSwitchingChapter] = useState(false);

  useEffect(() => {
    let cancelled = false;
    if (!courseRef) {
      const id = window.requestAnimationFrame(() => {
        if (!cancelled) setCourseContext(null);
      });
      return () => {
        cancelled = true;
        window.cancelAnimationFrame(id);
      };
    }

    const slug = courseRef.courseSlug;
    const langCode = lesson.language_code;

    const resolveCourse = async () => {
      // (a) Server-side curated club packs (`pack-*`)
      if (slug.startsWith("pack-")) {
        try {
          const res = await fetch(
            `/api/catalog/curated-packs?slug=${encodeURIComponent(slug)}&lang=${encodeURIComponent(langCode)}`
          );
          if (res.ok) {
            const data = await res.json().catch(() => null);
            if (!cancelled && data?.course) {
              setCourseContext(data.course as CourseRecord);
              return;
            }
          }
        } catch {
          // fall through
        }
      }

      // (b) Private Circle shared cloud courses (`circle-*`)
      if (slug.startsWith("circle-")) {
        try {
          const circleCourse = await getCircleCourseBySlug(slug);
          if (!cancelled && circleCourse) {
            setCourseContext(circleCourse);
            return;
          }
        } catch {
          // fall through
        }
      }

      // (c) Local saved course + silent curated-pack chapter-list upgrade
      const saved = getSavedCourse(profile.id, langCode, slug);
      if (saved) {
        if (!cancelled) setCourseContext(saved);
        try {
          const packRes = await fetch(
            `/api/catalog/curated-packs?slug=${encodeURIComponent(slug)}&lang=${encodeURIComponent(langCode)}&title=${encodeURIComponent(saved.title)}`
          );
          if (packRes.ok) {
            const packJson = await packRes.json().catch(() => null);
            const fullPack = packJson?.course as CourseRecord | undefined;
            if (
              !cancelled &&
              fullPack &&
              Array.isArray(fullPack.chapters) &&
              fullPack.chapters.length > saved.chapters.length
            ) {
              setCourseContext({
                ...saved,
                chapters: fullPack.chapters,
                coverImageUrl: saved.coverImageUrl || fullPack.coverImageUrl || undefined,
                description: saved.description || fullPack.description,
              });
            }
          }
        } catch {
          // non-fatal: keep local saved course
        }
        return;
      }

      // (d) Fallback to built-in graded series / preloaded catalog
      await ensurePreloadedCatalog(langCode);
      if (cancelled) return;
      setCourseContext(getBuiltInCourseBySlug(langCode, slug));
    };

    void resolveCourse();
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
            const id = window.requestAnimationFrame(() => {
              if (active) {
                setJaFurigana({
                  readings: parsed.readings || {},
                  sentenceReadings: parsed.sentenceReadings || {},
                });
              }
            });
            return () => {
              active = false;
              window.cancelAnimationFrame(id);
            };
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

  const readingSessionIdRef = useRef<string>("");
  if (!readingSessionIdRef.current) {
    readingSessionIdRef.current =
      typeof crypto !== "undefined" && typeof crypto.randomUUID === "function"
        ? crypto.randomUUID()
        : `sess_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;
  }
  const sessionStartedAtRef = useRef<number>(Date.now());
  const pageEnteredAtRef = useRef<number>(Date.now());
  const usedScriptAidRef = useRef<boolean>(false);
  const zhSegmentationF1 = useMemo(
    () => (rubyLang === "zh" ? getChineseSegmentationF1() : 1),
    [rubyLang]
  );

  // Non-Latin script aid: auto-fade after 3 consecutive sessions without triggering aid
  useEffect(() => {
    if (!rubyLang) return;
    sessionStartedAtRef.current = Date.now();
    usedScriptAidRef.current = false;
    const aidState = loadScriptAidState(profile.id, lesson.language_code);
    const aidRaf = aidState.suppressed
      ? window.requestAnimationFrame(() => {
          setAppearance((prev) =>
            prev.showRubyAnnotation ? { ...prev, showRubyAnnotation: false } : prev
          );
        })
      : 0;
    return () => {
      if (aidRaf) window.cancelAnimationFrame(aidRaf);
      const stayedMs = Date.now() - sessionStartedAtRef.current;
      sendReadingEvent({
        event_type: "session_end",
        lesson_id: lesson.id,
        lang: lesson.language_code,
        session_id: readingSessionIdRef.current,
        duration_ms: stayedMs,
      });
      if (stayedMs < 4000) return;
      const cur = loadScriptAidState(profile.id, lesson.language_code);
      if (usedScriptAidRef.current) {
        if (cur.consecutiveNoAidSessions !== 0 || cur.suppressed) {
          const reset = {
            consecutiveNoAidSessions: 0,
            suppressed: false,
            updatedAt: new Date().toISOString(),
          };
          saveScriptAidState(profile.id, lesson.language_code, reset);
          void syncScriptAidToSupabase({
            userId: profile.id,
            lang: lesson.language_code,
            ...reset,
          });
        }
        return;
      }
      const nextCount = cur.consecutiveNoAidSessions + 1;
      const nextSuppressed = nextCount >= 3;
      const nextState = {
        consecutiveNoAidSessions: nextCount,
        suppressed: nextSuppressed,
        updatedAt: new Date().toISOString(),
      };
      saveScriptAidState(profile.id, lesson.language_code, nextState);
      void syncScriptAidToSupabase({
        userId: profile.id,
        lang: lesson.language_code,
        consecutiveNoAidSessions: nextCount,
        suppressed: nextSuppressed,
      });
    };
  }, [rubyLang, profile.id, lesson.language_code, lesson.id]);

  function toggleRubyAnnotation() {
    const turningOn = !appearance.showRubyAnnotation;
    const next = { ...appearance, showRubyAnnotation: turningOn };
    saveReaderAppearance(next);
    setAppearance(next);
    if (turningOn && rubyLang) {
      usedScriptAidRef.current = true;
      const reset = {
        consecutiveNoAidSessions: 0,
        suppressed: false,
        updatedAt: new Date().toISOString(),
      };
      saveScriptAidState(profile.id, lesson.language_code, reset);
      void syncScriptAidToSupabase({
        userId: profile.id,
        lang: lesson.language_code,
        consecutiveNoAidSessions: 0,
        suppressed: false,
      });
    }
    sendReadingEvent({
      event_type: "ruby_toggle",
      lesson_id: lesson.id,
      lang: lesson.language_code,
      session_id: readingSessionIdRef.current,
      payload: { enabled: turningOn },
    });
  }

  function renderTokenText(tok: WordToken, sentenceIdx: number) {
    const applyZhSpacing =
      rubyLang === "zh" &&
      appearance.chineseWordSpacing &&
      zhSegmentationF1 >= 0.96 &&
      tok.isWordLike;
    const zhSpacingEm = applyZhSpacing
      ? Math.min(0.25, Math.max(0.15, appearance.chineseWordSpacingEm || 0.2))
      : 0;

    let inner: React.ReactNode = tok.text;
    if (rubyEnabled && containsHanzi(tok.text)) {
      if (rubyLang === "zh") {
        const py = zhPinyinMap[tok.text];
        if (py) {
          inner = (
            <ruby className="ling-ruby">
              {tok.text}
              <rt>{py}</rt>
            </ruby>
          );
        }
      } else if (rubyLang === "ja") {
        const reading =
          jaFurigana.sentenceReadings[sentenceIdx]?.[tok.text] ||
          jaFurigana.readings[tok.text];
        if (reading) {
          const segments = splitJapaneseRuby(tok.text, reading);
          inner = (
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
      }
    }

    if (applyZhSpacing) {
      return <span style={{ marginInlineEnd: `${zhSpacingEm}em` }}>{inner}</span>;
    }
    return inner;
  }

  function renderSentenceTokens(s: { index: number; text: string; tokens: WordToken[] }) {
    const phraseMap = sentencePhrasesByIdx.get(s.index);
    const nodes: React.ReactNode[] = [];
    let firstWordTagged = false;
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
            className="ling-selected !ring-2 !ring-emerald-600/80 rounded-[4px] px-1 -mx-0.5"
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
        const isUnsavedPhrase = phrase.status === 0;
        const statusClass =
          phrase.status >= 1 && phrase.status <= 4
            ? `ling-status-${phrase.status}`
            : "";
        const phraseGrayClass = isUnsavedPhrase
          ? "bg-stone-200/70 text-stone-700 hover:bg-stone-300/75 rounded-[5px] border-b border-dashed border-stone-400/70 px-0.5"
          : "";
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
            className={`ling-word ${statusClass} ${phraseGrayClass} ${isPhraseSelected ? "ling-selected !ring-2 !ring-emerald-600/80 !rounded-[4px]" : ""}`}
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
                    isInnerSelected ? "ling-selected !ring-2 !ring-emerald-600/80 !rounded-[4px] px-0.5" : ""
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
        if (/\d/.test(tok.text)) {
          nodes.push(
            <span key={idx} data-token-idx={idx}>
              {tok.text}
            </span>
          );
        } else {
          nodes.push(<span key={idx}>{tok.text}</span>);
        }
      } else {
        const st = vocabMap[tok.normalized]?.status ?? 0;
        const isGreyPhrase =
          st === 0 && tok.text.includes("-") && tok.text.length >= 4;
        const showMicroHint = shouldShowMicroHint({
          microHintLevel: profRecord.microHintLevel,
          vocabStatus: st,
          wordZipf: zipfTableState?.map.get(tok.normalized) ?? null,
          userReadingRating: profRecord.state.readingRating,
          textDText: lessonDTextRef.current,
          zA1: zipfTableState?.zA1,
          zC2: zipfTableState?.zC2,
        });
        const isAutoIgnored =
          st === 0 &&
          (autoIgnoredNames.has(tok.normalized) ||
            lessonProperNounTerms.has(tok.normalized));
        const visualStatus = isAutoIgnored
          ? 5
          : showMicroHint
            ? isGreyPhrase
              ? 0
              : st
            : st === -1
              ? -1
              : 5;
        const isSelected =
          (!selectedToken?.isPhrase || isGreyPhrase) &&
          selectedToken?.token.sentenceIndex === tok.sentenceIndex &&
          (selectedToken.tokenIdx === undefined
            ? selectedToken.token.normalized === tok.normalized
            : selectedToken.tokenIdx === idx);
        const isFirstWordAnchor = !firstWordTagged;
        if (isFirstWordAnchor) firstWordTagged = true;
        nodes.push(
          <span
            key={idx}
            data-token-idx={idx}
            data-tour={isFirstWordAnchor ? "reader-first-word" : undefined}
            onMouseEnter={() => prefetchWordTTS(tok.text)}
            onClick={(e) => {
              e.stopPropagation();
              // Never hijack native text selection copy
              const sel = typeof window !== "undefined" ? window.getSelection()?.toString().trim() : "";
              if (sel && sel.length >= 2) return;
              const rect = e.currentTarget.getBoundingClientRect();
              const anchorPos = {
                x: rect.left + rect.width / 2,
                y: rect.top,
                bottom: rect.bottom,
              };
              // Shift+Click MWE merge with currently selected word in the same sentence
              if (
                e.shiftKey &&
                selectedToken &&
                selectedToken.token.sentenceIndex === s.index &&
                selectedToken.tokenIdx !== undefined &&
                selectedToken.tokenIdx !== idx
              ) {
                const startI = Math.min(selectedToken.tokenIdx, idx);
                const endI = Math.max(selectedToken.tokenIdx, idx);
                const wordTokensInSpan = s.tokens.slice(startI, endI + 1).filter((tk) => tk.isWordLike);
                if (wordTokensInSpan.length >= 2 && wordTokensInSpan.length <= 6) {
                  const phraseText = s.tokens
                    .slice(startI, endI + 1)
                    .map((tk) => tk.text)
                    .join("")
                    .replace(/\s+/g, " ")
                    .trim();
                  if (phraseText) {
                    setActivePhraseSpan({
                      sentenceIndex: s.index,
                      startTokenIdx: startI,
                      endTokenIdx: endI,
                    });
                    const phraseToken: WordToken = {
                      text: phraseText,
                      normalized: normalizeTerm(phraseText),
                      isWordLike: true,
                      sentenceIndex: s.index,
                    };
                    void handleSelectWord(phraseToken, s.text, true, anchorPos, startI, endI);
                    return;
                  }
                }
              }
              void handleSelectWord(tok, s.text, isGreyPhrase, anchorPos, idx, idx);
            }}
            className={`ling-word ling-status-${visualStatus} ${
              isSelected ? "ling-selected !ring-2 !ring-emerald-600/80 !rounded-[4px]" : ""
            }`}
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
  const [goalMenuOpen, setGoalMenuOpen] = useState(false);
  const [readerTourOpen, setReaderTourOpen] = useState(false);

  useEffect(() => {
    if (typeof window === "undefined") return;
    if (window.localStorage.getItem("lektio_immersive_tour_reader_v2") === "1") return;
    const timer = setTimeout(() => setReaderTourOpen(true), 900);
    return () => clearTimeout(timer);
  }, []);

  const readerTourSteps = useMemo<ImmersiveTourStep[]>(
    () => [
      {
        id: "reader-first-word",
        targetSelector: '[data-tour="reader-first-word"]',
        titleZh: "点一下任意单词秒查语境释义",
        titleEn: "Click Any Word for Instant Context Lookup",
        bodyZh: "试试直接点这个高亮单词！第一层只给 2–8 字精简义，不打断心流；按 1–4 标熟悉度，按 K 标熟。",
        bodyEn: "Click the highlighted word! Layer 1 shows an ultra-short gloss without breaking flow; press 1–4 or K to mark status.",
        advanceOnTargetClick: true,
        placement: "bottom",
      },
      {
        id: "reader-progress-btn",
        targetSelector: '[data-tour="reader-progress-btn"]',
        titleZh: "点这里看能力分 & 切「心流模式」",
        titleEn: "Check Your Rating & Flow Mode",
        bodyZh: "每读 500–800 词都会实时更新你的 1000–2000 能力分；想纯粹沉浸不计分时，点这里开启心流模式。",
        bodyEn: "Your 1000–2000 rating updates live every 500–800 words. Tap here anytime to toggle Flow Mode.",
        advanceOnTargetClick: true,
        placement: "bottom",
      },
      {
        id: "reader-next-page",
        targetSelector: '[data-tour="reader-next-page"]',
        titleZh: "安心往前读，进度自动结算",
        titleEn: "Read Naturally, Auto-Tracked",
        bodyZh: "翻页时自动累计阅读字数并按语境更新能力曲线，遇到生词随手点查即可，不用逐词手动标熟！",
        bodyEn: "Turning pages automatically tracks reading volume and updates your proficiency—just tap unknown words as you read!",
        placement: "left",
      },
    ],
    []
  );
  const [moreMenuOpen, setMoreMenuOpen] = useState(false);
  const [inlineAnchor, setInlineAnchor] = useState<{ x: number; y: number; bottom?: number } | null>(null);
  const [selectionPill, setSelectionPill] = useState<{
    text: string;
    sentenceText: string;
    sentenceIndex: number;
    x: number;
    y: number;
    bottom: number;
  } | null>(null);
  const [activePhraseSpan, setActivePhraseSpan] = useState<{
    sentenceIndex: number;
    startTokenIdx: number;
    endTokenIdx: number;
  } | null>(null);
  const aaRef = useRef<HTMLDivElement | null>(null);
  const moreRef = useRef<HTMLDivElement | null>(null);

  const READER_LAST_MODE_KEY = "lektio_reader_last_mode_v1";
  const [mode, setMode] = useState<ReaderMode>("scroll");
  const modeRef = useRef<ReaderMode>(mode);
  useEffect(() => {
    modeRef.current = mode;
  }, [mode]);
  useEffect(() => {
    if (typeof window === "undefined") return;
    const id = window.requestAnimationFrame(() => {
      try {
        const raw = window.localStorage.getItem(READER_LAST_MODE_KEY);
        if (raw) {
          const parsed = JSON.parse(raw) as { lessonId?: unknown; mode?: unknown };
          const validMode =
            parsed?.mode === "scroll" ||
            parsed?.mode === "page" ||
            parsed?.mode === "sentence";
          if (parsed?.lessonId === lesson.id && validMode) {
            setMode(parsed.mode as ReaderMode);
            return;
          }
        }
        setMode("scroll");
        window.localStorage.removeItem(READER_LAST_MODE_KEY);
      } catch {
        setMode("scroll");
      }
    });
    return () => window.cancelAnimationFrame(id);
  }, [lesson.id]);
  const handleModeChange = useCallback(
    (nextMode: ReaderMode) => {
      setMode(nextMode);
      if (typeof window === "undefined") return;
      try {
        window.localStorage.setItem(
          READER_LAST_MODE_KEY,
          JSON.stringify({ lessonId: lesson.id, mode: nextMode })
        );
      } catch {
        // ignore
      }
    },
    [lesson.id]
  );
  const [textLayout, setTextLayout] = useState<TextLayoutMode>("paragraphs");
  const [pureReadingMode, setPureReadingMode] = useState(false);
  const [listeningLens, setListeningLens] = useState(false);
  const [peekSentenceIdx, setPeekSentenceIdx] = useState<number | null>(null);
  const [readingProgressPct, setReadingProgressPct] = useState(0);
  const [replayingSlowSentence, setReplayingSlowSentence] = useState(false);
  const slowReplayStopAtRef = useRef<number | null>(null);
  const slowReplayPrevRateRef = useRef<number | null>(null);
  const sentenceStopAtRef = useRef<number | null>(null);
  const [showReaderGuide, setShowReaderGuide] = useState(false);
  useEffect(() => {
    if (typeof window === "undefined") return;
    const id = window.requestAnimationFrame(() => {
      try {
        if (!window.localStorage.getItem("lektio_reader_guide_seen_v1")) {
          setShowReaderGuide(true);
        }
      } catch {
        // ignore storage errors
      }
    });
    return () => window.cancelAnimationFrame(id);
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

  // Viewport-aware zero-scroll pagination for Page Mode (adapts to screen height & typography)
  const [viewportH, setViewportH] = useState<number>(820);
  useEffect(() => {
    const update = () => setViewportH(window.innerHeight);
    update();
    window.addEventListener("resize", update);
    return () => window.removeEventListener("resize", update);
  }, []);

  const pages = useMemo(() => {
    // Reserve space for top bar (56px), bottom audio dock (64px if audio), progress strip, and margins
    const likelyHasAudio = Boolean(lesson.audio_url);
    const reservedChrome = likelyHasAudio ? 225 : 155;
    const usableH = Math.max(300, viewportH - reservedChrome);
    const linePx = Math.max(22, appearance.fontSize * appearance.lineHeight);
    const charsPerLine = Math.max(
      40,
      Math.floor((appearance.pageWidth === "wide" ? 860 : 660) / (appearance.fontSize * 0.56))
    );
    const estimatedLines = Math.max(6, Math.floor(usableH / linePx));
    const paraPenaltyLines = Math.max(0.4, appearance.paragraphSpacing / linePx);
    const firstPageTitleLines = 3.6;

    const result: typeof sentences[] = [];
    let current: typeof sentences = [];
    let usedLines = firstPageTitleLines;
    let prevPara = -1;

    for (const s of sentences) {
      const sLines = Math.max(1, Math.ceil((s.text?.length || 1) / charsPerLine));
      const gap = current.length > 0 && s.paragraphIndex !== prevPara ? paraPenaltyLines : 0;
      if (current.length > 0 && usedLines + gap + sLines > estimatedLines) {
        result.push(current);
        current = [s];
        usedLines = sLines;
        prevPara = s.paragraphIndex;
      } else {
        current.push(s);
        usedLines += gap + sLines;
        prevPara = s.paragraphIndex;
      }
    }
    if (current.length > 0) result.push(current);
    return result.length > 0 ? result : [[]];
  }, [
    sentences,
    viewportH,
    lesson.audio_url,
    appearance.fontSize,
    appearance.lineHeight,
    appearance.paragraphSpacing,
    appearance.pageWidth,
  ]);

  const totalPages = pages.length;
  const [pageIdx, setPageIdx] = useState(0);
  const textScrollRef = useRef<HTMLDivElement | null>(null);

  // Lektio 2.0 real-time Elo/FIRe chunk settlement, micro-hint density & active heartbeat state
  const [profRecord, setProfRecord] = useState<StoredProficiencyRecord>(() =>
    loadProficiencyRecord(profile.id, lesson.language_code)
  );
  const [zipfTableState, setZipfTableState] = useState<ZipfTable | null>(null);
  const autoIgnoredNames = useMemo(
    () => buildAutoIgnoredProperNames(sentences, zipfTableState, lesson.language_code),
    [sentences, zipfTableState, lesson.language_code]
  );
  // Lesson-scoped class L (brand / proper noun) terms: suppresses highlight & auto-save
  // within this lesson only without writing `-1` (Ignored) to the global vocab table.
  const [lessonProperNounState, setLessonProperNounState] = useState<{
    lessonId: string;
    terms: Set<string>;
  }>(() => ({ lessonId: lesson.id, terms: new Set() }));
  const lessonProperNounTerms =
    lessonProperNounState.lessonId === lesson.id
      ? lessonProperNounState.terms
      : EMPTY_PROPER_NOUN_SET;
  const lessonProperNounTermsRef = useRef<Set<string>>(lessonProperNounTerms);
  lessonProperNounTermsRef.current = lessonProperNounTerms;
  const markLessonProperNoun = useCallback(
    (norm: string) => {
      if (!norm) return;
      setLessonProperNounState((prev) => {
        const base =
          prev.lessonId === lesson.id ? prev.terms : EMPTY_PROPER_NOUN_SET;
        if (base.has(norm)) {
          return prev.lessonId === lesson.id
            ? prev
            : { lessonId: lesson.id, terms: base };
        }
        const next = new Set(base);
        next.add(norm);
        return { lessonId: lesson.id, terms: next };
      });
    },
    [lesson.id]
  );
  const isClassLLookupResult = useCallback(
    (data?: LookupResult | null) =>
      Boolean(data && (data.entry_class === "L" || data.skip === true)),
    []
  );
  const [lessonDText, setLessonDText] = useState<number | null>(null);
  const resolveLessonDefaultDText = useCallback((l: Lesson): number => {
    const raw = (l as Lesson & { cefr_level?: string | null }).cefr_level;
    const band =
      raw === "A1" ||
      raw === "A2" ||
      raw === "B1" ||
      raw === "B2" ||
      raw === "C1" ||
      raw === "C2"
        ? raw
        : "B1";
    return cefrToDefaultRating(band);
  }, []);
  const lessonDTextRef = useRef<number>(resolveLessonDefaultDText(lesson));
  const chunkWordsRef = useRef<number>(0);
  const lessonSettledWordsRef = useRef<number>(0);
  const chunkLookupsRef = useRef<number>(0);
  const chunkSentenceTranslationsRef = useRef<number>(0);
  const chunkActiveSecondsRef = useRef<number>(0);
  const chunkLookedUpSetRef = useRef<Set<string>>(new Set());
  const lessonLookedUpSetRef = useRef<Set<string>>(new Set());
  const lastActivityAtRef = useRef<number>(Date.now());
  const isWindowVisibleRef = useRef<boolean>(
    typeof document === "undefined" ? true : document.visibilityState === "visible"
  );
  const isWindowFocusedRef = useRef<boolean>(
    typeof document === "undefined" ? true : document.hasFocus()
  );
  const pageDwellAccumMsRef = useRef<number>(0);
  const pageDwellStartAtRef = useRef<number | null>(
    typeof document === "undefined" ||
      (document.visibilityState === "visible" && document.hasFocus())
      ? Date.now()
      : null
  );
  const pausePageDwellSegment = useCallback((now = Date.now()) => {
    if (pageDwellStartAtRef.current !== null) {
      pageDwellAccumMsRef.current += Math.max(0, now - pageDwellStartAtRef.current);
      pageDwellStartAtRef.current = null;
    }
  }, []);
  const resumePageDwellSegment = useCallback((now = Date.now()) => {
    if (pageDwellStartAtRef.current === null) {
      pageDwellStartAtRef.current = now;
    }
  }, []);
  const consumePageDwellMs = useCallback(
    (now = Date.now()) => {
      pausePageDwellSegment(now);
      const total = pageDwellAccumMsRef.current;
      pageDwellAccumMsRef.current = 0;
      if (isWindowVisibleRef.current && isWindowFocusedRef.current) {
        pageDwellStartAtRef.current = now;
      }
      return total;
    },
    [pausePageDwellSegment]
  );
  const pendingLookupTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const vocabWriteSeqRef = useRef<Map<string, number>>(new Map());
  const nextVocabWriteSeq = useCallback((norm: string) => {
    const next = (vocabWriteSeqRef.current.get(norm) ?? 0) + 1;
    vocabWriteSeqRef.current.set(norm, next);
    return next;
  }, []);
  const revertOptimisticClassLVocab = useCallback(
    (norm: string, hadVocabBeforeClick: boolean) => {
      if (!norm || hadVocabBeforeClick) return;
      const current = vocabMapRef.current[norm];
      if (!current || current.status !== 1) return;
      nextVocabWriteSeq(norm);
      setVocabMap((prev) => {
        const cur = prev[norm];
        if (!cur || cur.status !== 1) return prev;
        const copy = { ...prev };
        delete copy[norm];
        return copy;
      });
      void deleteVocabItem(profile.id, lesson.language_code, norm).catch(() => {});
    },
    [lesson.language_code, nextVocabWriteSeq, profile.id]
  );
  const fsrsCardsRef = useRef<Record<string, FsrsCard>>({});
  const [fsrsCardsMap, setFsrsCardsMap] = useState<Record<string, FsrsCard>>({});
  useEffect(() => {
    let cancelled = false;
    void listFsrsCards(profile.id, lesson.language_code)
      .then((cards) => {
        if (cancelled) return;
        fsrsCardsRef.current = cards;
        setFsrsCardsMap(cards);
      })
      .catch(() => undefined);
    return () => {
      cancelled = true;
    };
  }, [profile.id, lesson.language_code]);

  const activeLookupSessionRef = useRef<{
    normalized: string;
    prevItem: VocabItem | undefined;
    prevStatus: VocabStatus;
    recordedFriction: number;
    alreadyInChunkSet: boolean;
    autoRelapsed: boolean;
    appliedNudgeDelta: number;
    pronunciationReplays: number;
    resolvedByButton: boolean;
    openedAt: number;
  } | null>(null);

  const setLookupSessionFriction = useCallback((targetWeight: number) => {
    const session = activeLookupSessionRef.current;
    if (!session) return;
    const clamped = Math.max(0, targetWeight);
    if (clamped > 0) {
      if (session.alreadyInChunkSet && session.recordedFriction === 0) {
        return;
      }
      chunkLookedUpSetRef.current.add(session.normalized);
    } else if (!session.alreadyInChunkSet) {
      chunkLookedUpSetRef.current.delete(session.normalized);
    }
    const delta = clamped - session.recordedFriction;
    chunkLookupsRef.current = Math.max(0, chunkLookupsRef.current + delta);
    session.recordedFriction = clamped;
  }, []);

  const applyGentleAutoRelapseIfNeeded = useCallback(
    (intensity: PassiveLookupIntensity = "dwell") => {
      const session = activeLookupSessionRef.current;
      if (!session || session.resolvedByButton) return;
      const prev = session.prevItem;
      if (!prev || prev.status < 1) return;
      const targetDelta =
        intensity === "deep"
          ? prev.status === 5
            ? -14
            : -10
          : prev.status === 5
            ? -10
            : -6;
      if (session.appliedNudgeDelta <= targetDelta) return;

      const norm = session.normalized;
      const COOLDOWN_MS = 12 * 60 * 60 * 1000;
      const storageKey = `lektio_auto_relapse_ts_v1_${profile.id}_${lesson.language_code}`;
      const nowMs = Date.now();
      // Enforce 12h per-word cooldown across sessions (same-session dwell -> deep upgrade is allowed)
      if (session.appliedNudgeDelta === 0 && typeof window !== "undefined") {
        try {
          const raw = window.localStorage.getItem(storageKey);
          const map = raw ? (JSON.parse(raw) as Record<string, number>) : {};
          const lastTs = Number(map[norm] || 0);
          if (lastTs > 0 && nowMs - lastTs < COOLDOWN_MS) {
            session.appliedNudgeDelta = -100;
            return;
          }
          const nextMap: Record<string, number> = { [norm]: nowMs };
          for (const [k, ts] of Object.entries(map)) {
            if (k !== norm && typeof ts === "number" && nowMs - ts < COOLDOWN_MS) {
              nextMap[k] = ts;
            }
          }
          window.localStorage.setItem(storageKey, JSON.stringify(nextMap));
        } catch {
          // ignore storage errors
        }
      }

      const nowDate = new Date(nowMs);
      const nowIso = nowDate.toISOString();
      const nudge = applyPassiveLookupFamiliarityNudge(
        profile.id,
        prev,
        fsrsCardsRef.current[norm],
        intensity,
        nowDate,
        session.appliedNudgeDelta
      );
      session.appliedNudgeDelta = targetDelta;
      fsrsCardsRef.current = { ...fsrsCardsRef.current, [norm]: nudge.card };
      setFsrsCardsMap((m) => ({ ...m, [norm]: nudge.card }));
      void putFsrsCard(nudge.card).catch(() => undefined);

      // Only change visual highlight status & sync to Supabase when continuous % crosses a tier boundary
      if (!nudge.statusChanged) return;

      session.autoRelapsed = true;
      const writeSeq = nextVocabWriteSeq(norm);
      const updatedItem: VocabItem = {
        ...prev,
        status: nudge.nextStatus,
        graduated_at: nudge.nextStatus === 5 ? prev.graduated_at : null,
        relapse_count: prev.status === 5 ? (prev.relapse_count ?? 0) + 1 : prev.relapse_count,
        next_review_at: nudge.card.due,
        updated_at: nowIso,
      };
      setVocabMap((map) => ({ ...map, [norm]: updatedItem }));
      void upsertVocabItem(profile.id, {
        language_code: updatedItem.language_code,
        term: updatedItem.term,
        normalized_term: updatedItem.normalized_term,
        is_phrase: updatedItem.is_phrase,
        status: updatedItem.status,
        meaning: updatedItem.meaning,
        phonetic: updatedItem.phonetic,
        context_sentence: updatedItem.context_sentence,
        senses: updatedItem.senses,
        natural_exposure_articles: updatedItem.natural_exposure_articles,
        graduated_at: updatedItem.graduated_at,
        relapse_count: updatedItem.relapse_count,
        next_review_at: updatedItem.next_review_at,
      })
        .then((saved) => {
          if (vocabWriteSeqRef.current.get(norm) !== writeSeq) return;
          setVocabMap((map) => ({ ...map, [saved.normalized_term]: saved }));
        })
        .catch(() => undefined);
    },
    [lesson.language_code, nextVocabWriteSeq, profile.id]
  );

  const handleExpandLayer2 = useCallback(() => {
    const session = activeLookupSessionRef.current;
    if (!session || session.resolvedByButton) return;
    if (pendingLookupTimerRef.current) {
      clearTimeout(pendingLookupTimerRef.current);
      pendingLookupTimerRef.current = null;
    }
    lessonLookedUpSetRef.current.add(session.normalized);
    setLookupSessionFriction(1.0);
    applyGentleAutoRelapseIfNeeded("deep");
  }, [applyGentleAutoRelapseIfNeeded, setLookupSessionFriction]);

  const recordPronunciationReplay = useCallback(() => {
    const session = activeLookupSessionRef.current;
    if (!session || session.resolvedByButton) return;
    session.pronunciationReplays += 1;
    // Multiple listens (auto-play + >=1 manual replay after 2s, or >=2 rapid manual replays)
    // indicate genuine recall friction -> full 1.0 lookup friction + deep familiarity nudge
    if (session.recordedFriction > 0 || session.pronunciationReplays >= 2) {
      if (pendingLookupTimerRef.current) {
        clearTimeout(pendingLookupTimerRef.current);
        pendingLookupTimerRef.current = null;
      }
      lessonLookedUpSetRef.current.add(session.normalized);
      setLookupSessionFriction(1.0);
      applyGentleAutoRelapseIfNeeded("deep");
    }
  }, [applyGentleAutoRelapseIfNeeded, setLookupSessionFriction]);

  useEffect(() => {
    const sync = () => setProfRecord(loadProficiencyRecord(profile.id, lesson.language_code));
    sync();
    void hydrateProficiencyFromSupabase(profile.id, lesson.language_code);
    return subscribeProficiencyChanges(sync);
  }, [profile.id, lesson.language_code]);

  useEffect(() => {
    chunkWordsRef.current = 0;
    lessonSettledWordsRef.current = 0;
    chunkLookupsRef.current = 0;
    chunkSentenceTranslationsRef.current = 0;
    chunkActiveSecondsRef.current = 0;
    chunkLookedUpSetRef.current.clear();
    lessonLookedUpSetRef.current.clear();
    const initNow = Date.now();
    lastActivityAtRef.current = initNow;
    pageDwellAccumMsRef.current = 0;
    const initVis =
      typeof document === "undefined" ? true : document.visibilityState === "visible";
    const initFocus = typeof document === "undefined" ? true : document.hasFocus();
    isWindowVisibleRef.current = initVis;
    isWindowFocusedRef.current = initFocus;
    pageDwellStartAtRef.current = initVis && initFocus ? initNow : null;
    lessonDTextRef.current = resolveLessonDefaultDText(lesson);
    let cancelled = false;
    const resetRaf = window.requestAnimationFrame(() => {
      if (!cancelled) setLessonDText(null);
    });
    void loadZipfTableBrowser(lesson.language_code).then((zipfTable) => {
      if (cancelled || !zipfTable) return;
      setZipfTableState(zipfTable);
    });
    if (lesson.content) {
      void fetch("/api/proficiency", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: "analyze",
          lang: lesson.language_code,
          text: lesson.content.slice(0, 20000),
        }),
      })
        .then((res) => (res.ok ? res.json() : null))
        .then((payload: { ok?: boolean; dText?: number } | null) => {
          if (cancelled || !payload?.ok || typeof payload.dText !== "number") return;
          lessonDTextRef.current = payload.dText;
          setLessonDText(payload.dText);
        })
        .catch(() => undefined);
    }
    return () => {
      cancelled = true;
      window.cancelAnimationFrame(resetRaf);
      if (pendingLookupTimerRef.current) {
        clearTimeout(pendingLookupTimerRef.current);
        pendingLookupTimerRef.current = null;
      }
      activeLookupSessionRef.current = null;
      // Preserve unsettled short-lesson words in cross-lesson buffer on switch/unmount
      if (
        chunkWordsRef.current >= 150 &&
        chunkWordsRef.current < 400 &&
        chunkActiveSecondsRef.current >= 10
      ) {
        const audioEl = chapterAudioRef.current;
        const audioPlaying = Boolean(audioEl && !audioEl.paused && !audioEl.ended);
        const cappedLookups = Math.min(
          chunkLookupsRef.current,
          Math.ceil(chunkWordsRef.current * 0.08)
        );
        void bufferOrCommitShortChunk(profile.id, lesson.language_code, {
          mode: audioPlaying ? "both" : "read",
          dText: lessonDTextRef.current,
          chunkWordCount: chunkWordsRef.current,
          wordLookups: cappedLookups,
          sentenceTranslations: chunkSentenceTranslationsRef.current,
          activeSeconds: chunkActiveSecondsRef.current,
          playbackRate: audioEl?.playbackRate || 1.0,
        });
        chunkWordsRef.current = 0;
        chunkLookupsRef.current = 0;
        chunkSentenceTranslationsRef.current = 0;
        chunkActiveSecondsRef.current = 0;
        chunkLookedUpSetRef.current.clear();
      }
    };
  }, [lesson, profile.id, resolveLessonDefaultDText]);

  // Accurate reading/dwell heartbeat:
  // - Counts reading seconds & page dwell ONLY when tab is visible, window is focused,
  //   and (active interaction within 90s OR lesson audio is playing).
  // - Listening time is tracked independently by the chapter <audio> onTimeUpdate handler,
  //   so background/unfocused audio playback continues counting listening time only.
  useEffect(() => {
    if (typeof window === "undefined") return;
    const READING_IDLE_TIMEOUT_MS = 90_000;
    isWindowVisibleRef.current = document.visibilityState === "visible";
    isWindowFocusedRef.current = document.hasFocus();
    if (isWindowVisibleRef.current && isWindowFocusedRef.current) {
      resumePageDwellSegment(Date.now());
    } else {
      pausePageDwellSegment(Date.now());
    }

    const markActive = () => {
      const now = Date.now();
      lastActivityAtRef.current = now;
      if (document.visibilityState === "visible") {
        isWindowVisibleRef.current = true;
        isWindowFocusedRef.current = true;
        resumePageDwellSegment(now);
      }
    };
    const handleVisibilityChange = () => {
      const now = Date.now();
      const visible = document.visibilityState === "visible";
      isWindowVisibleRef.current = visible;
      if (!visible) {
        pausePageDwellSegment(now);
      } else if (isWindowFocusedRef.current) {
        lastActivityAtRef.current = now;
        resumePageDwellSegment(now);
      }
    };
    const handleBlur = () => {
      isWindowFocusedRef.current = false;
      pausePageDwellSegment(Date.now());
    };
    const handleFocus = () => {
      const now = Date.now();
      isWindowFocusedRef.current = true;
      isWindowVisibleRef.current = document.visibilityState === "visible";
      if (isWindowVisibleRef.current) {
        lastActivityAtRef.current = now;
        resumePageDwellSegment(now);
      }
    };

    window.addEventListener("pointerdown", markActive, { passive: true });
    window.addEventListener("keydown", markActive, { passive: true });
    window.addEventListener("wheel", markActive, { passive: true });
    window.addEventListener("scroll", markActive, { passive: true });
    window.addEventListener("touchstart", markActive, { passive: true });
    window.addEventListener("blur", handleBlur);
    window.addEventListener("focus", handleFocus);
    document.addEventListener("visibilitychange", handleVisibilityChange);

    const timer = window.setInterval(() => {
      const now = Date.now();
      const visible = document.visibilityState === "visible";
      isWindowVisibleRef.current = visible;
      const audioPlaying = Boolean(
        (chapterAudioRef.current &&
          !chapterAudioRef.current.paused &&
          !chapterAudioRef.current.ended) ||
          (ytPlayerRef.current && !ytPlayerRef.current.isPaused())
      );
      const withinIdle = now - lastActivityAtRef.current <= READING_IDLE_TIMEOUT_MS;
      const canCountReading =
        visible && isWindowFocusedRef.current && (withinIdle || audioPlaying);
      if (canCountReading) {
        resumePageDwellSegment(now);
        chunkActiveSecondsRef.current += 1;
      } else {
        pausePageDwellSegment(now);
      }
    }, 1000);

    return () => {
      window.removeEventListener("pointerdown", markActive);
      window.removeEventListener("keydown", markActive);
      window.removeEventListener("wheel", markActive);
      window.removeEventListener("scroll", markActive);
      window.removeEventListener("touchstart", markActive);
      window.removeEventListener("blur", handleBlur);
      window.removeEventListener("focus", handleFocus);
      document.removeEventListener("visibilitychange", handleVisibilityChange);
      window.clearInterval(timer);
      pausePageDwellSegment(Date.now());
    };
  }, [pausePageDwellSegment, resumePageDwellSegment]);

  const flushProficiencyChunk = useCallback(
    (minWords = 550) => {
      if (chunkWordsRef.current <= 0) return;
      const audioEl = chapterAudioRef.current;
      const audioPlaying = Boolean(audioEl && !audioEl.paused && !audioEl.ended);
      const chunkMode = audioPlaying ? "both" : "read";

      if (chunkWordsRef.current < minWords) {
        // Cross-lesson short-text buffer (<400w stories accumulate instead of being dropped)
        if (minWords <= 400 && chunkActiveSecondsRef.current >= 10) {
          const bufferedWords = chunkWordsRef.current;
          void bufferOrCommitShortChunk(profile.id, lesson.language_code, {
            mode: chunkMode,
            dText: lessonDTextRef.current,
            chunkWordCount: bufferedWords,
            wordLookups: chunkLookupsRef.current,
            sentenceTranslations: chunkSentenceTranslationsRef.current,
            activeSeconds: chunkActiveSecondsRef.current,
            playbackRate: audioEl?.playbackRate || 1.0,
          });
          lessonSettledWordsRef.current += bufferedWords;
          chunkWordsRef.current = 0;
          chunkLookupsRef.current = 0;
          chunkSentenceTranslationsRef.current = 0;
          chunkActiveSecondsRef.current = 0;
          chunkLookedUpSetRef.current.clear();
        }
        return;
      }
      if (chunkActiveSecondsRef.current < 15) return;

      const settledWords = chunkWordsRef.current;
      void commitChunkSettlement(profile.id, lesson.language_code, {
        mode: chunkMode,
        dText: lessonDTextRef.current,
        chunkWordCount: settledWords,
        wordLookups: chunkLookupsRef.current,
        sentenceTranslations: chunkSentenceTranslationsRef.current,
        activeSeconds: chunkActiveSecondsRef.current,
        playbackRate: audioEl?.playbackRate || 1.0,
      });
      lessonSettledWordsRef.current += settledWords;
      chunkWordsRef.current = 0;
      chunkLookupsRef.current = 0;
      chunkSentenceTranslationsRef.current = 0;
      chunkActiveSecondsRef.current = 0;
      chunkLookedUpSetRef.current.clear();
    },
    [profile.id, lesson.language_code]
  );

  useEffect(() => {
    const id = window.requestAnimationFrame(() => {
      setPageIdx((p) => Math.min(p, Math.max(0, totalPages - 1)));
    });
    return () => window.cancelAnimationFrame(id);
  }, [totalPages]);

  function goToPage(nextIdx: number) {
    const clamped = Math.max(0, Math.min(totalPages - 1, nextIdx));
    if (clamped !== pageIdx) {
      const dwellMs = consumePageDwellMs(Date.now());
      const isForwardSingleStep = clamped === pageIdx + 1;
      const leavingPageSentences = pages[pageIdx] ?? [];

      sendReadingEvent({
        event_type: "page_dwell",
        lesson_id: lesson.id,
        lang: lesson.language_code,
        session_id: readingSessionIdRef.current,
        page_idx: pageIdx,
        duration_ms: dwellMs,
      });

      // Anti-misclick implicit known (dynamic dwell threshold by page word count) & chunk settlement
      if (isForwardSingleStep && leavingPageSentences.length > 0) {
        let leavingWordCount = 0;
        for (const s of leavingPageSentences) {
          for (const tk of s.tokens) {
            if (tk.isWordLike) leavingWordCount += 1;
          }
        }
        const minImplicitDwellMs = Math.max(4500, Math.min(20000, leavingWordCount * 95));
        if (dwellMs >= 4000) {
          chunkWordsRef.current += leavingWordCount;
          flushProficiencyChunk(550);
        }

        const unseen =
          dwellMs >= minImplicitDwellMs
            ? collectUnseenWordsOnPage(leavingPageSentences, vocabMap).filter(
                (w) =>
                  !autoIgnoredNames.has(w.normalized) &&
                  !lessonProperNounTermsRef.current.has(w.normalized)
              )
            : [];
        if (unseen.length > 0) {
          const norms = unseen.map((w) => w.normalized);
          markImplicitKnownLocal(profile.id, lesson.language_code, norms);
          void bulkMarkWordsKnown(profile.id, lesson.language_code, unseen)
            .then((saved) => {
              const nowIso = new Date().toISOString();
              setVocabMap((prev) => {
                const next = { ...prev };
                for (const item of saved) {
                  next[item.normalized_term] = {
                    ...item,
                    is_implicit_known: true,
                    implicit_known_at: nowIso,
                  };
                }
                return next;
              });
            })
            .catch(() => {
              // silent fallback
            });
          void syncImplicitKnownStatesToSupabase({
            userId: profile.id,
            lang: lesson.language_code,
            sessionId: readingSessionIdRef.current,
            words: unseen,
          });
          sendReadingEvent({
            event_type: "implicit_known",
            lesson_id: lesson.id,
            lang: lesson.language_code,
            session_id: readingSessionIdRef.current,
            page_idx: pageIdx,
            duration_ms: dwellMs,
            payload: { count: unseen.length },
          });
        }
      }

      pageEnteredAtRef.current = Date.now();
      sendReadingEvent({
        event_type: "page_view",
        lesson_id: lesson.id,
        lang: lesson.language_code,
        session_id: readingSessionIdRef.current,
        page_idx: clamped,
      });
    }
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
  const [warmupExpanded, setWarmupExpanded] = useState(false);
  const [warmupDismissed, setWarmupDismissed] = useState(false);
  const [quoteVersion, setQuoteVersion] = useState(0);
  const [sentenceTransOpen, setSentenceTransOpen] = useState(false);
  const [sentenceTransText, setSentenceTransText] = useState("");
  const [sentenceTransLoading, setSentenceTransLoading] = useState(false);
  const sentenceTransCacheRef = useRef<Map<string, string>>(new Map());

  useEffect(() => {
    const id = window.requestAnimationFrame(() => {
      setAudioSyncCal(loadAudioSyncCalibration(lesson.id));
      setSentenceTimestamps(null);
    });
    recordLessonOpened(profile.id, lesson.id);
    promoteLessonInLibrarySnapshot(profile.id, lesson);
    return () => window.cancelAnimationFrame(id);
  }, [profile.id, lesson]);
  const [voiceId, setVoiceId] = useState(
    lesson.voice_id || langConfig.voices[0]?.id || "en-US-AndrewMultilingualNeural"
  );
  const [enAccent, setEnAccent] = useState<"US" | "UK">(() =>
    (lesson.voice_id || langConfig.voices[0]?.id || "").startsWith("en-GB") ? "UK" : "US"
  );
  const [wordVolume, setWordVolume] = useState(1.0);
  const [chapterVolume, setChapterVolume] = useState(1.25);
  const voiceStorageKey = `lektio_voice_v1_${lesson.language_code}`;
  const enAccentStorageKey = "lektio_en_dict_accent_v1";
  const wordVolumeStorageKey = "lektio_word_volume_v2";
  const chapterVolumeStorageKey = "lektio_chapter_volume_v1";

  useEffect(() => {
    if (typeof window === "undefined") return;
    const id = window.requestAnimationFrame(() => {
      try {
        const savedVoice = window.localStorage.getItem(voiceStorageKey);
        const resolvedVoice =
          savedVoice && langConfig.voices.some((v) => v.id === savedVoice)
            ? savedVoice
            : lesson.voice_id || langConfig.voices[0]?.id || "en-US-AndrewMultilingualNeural";
        setVoiceId(resolvedVoice);
        const savedAccent = window.localStorage.getItem(enAccentStorageKey);
        if (savedAccent === "US" || savedAccent === "UK") {
          setEnAccent(savedAccent);
        } else {
          setEnAccent(resolvedVoice.startsWith("en-GB") ? "UK" : "US");
        }
        const savedVol = Number(window.localStorage.getItem(wordVolumeStorageKey));
        if (Number.isFinite(savedVol) && savedVol >= 0.2 && savedVol <= 1.5) {
          setWordVolume(savedVol);
        }
        const savedChapterVol = Number(window.localStorage.getItem(chapterVolumeStorageKey));
        if (Number.isFinite(savedChapterVol) && savedChapterVol >= 0.5 && savedChapterVol <= 1.8) {
          setChapterVolume(savedChapterVol);
        }
      } catch {
        // ignore storage errors
      }
    });
    return () => window.cancelAnimationFrame(id);
  }, [voiceStorageKey, lesson.voice_id, langConfig.voices]);

  const handleChangeEnAccent = useCallback((nextAccent: "US" | "UK") => {
    setEnAccent(nextAccent);
    if (typeof window !== "undefined") {
      try {
        window.localStorage.setItem(enAccentStorageKey, nextAccent);
      } catch {
        // ignore storage errors
      }
    }
  }, []);

  const handleChangeVoice = useCallback(
    (nextVoiceId: string) => {
      setVoiceId(nextVoiceId);
      if (nextVoiceId.startsWith("en-GB")) {
        handleChangeEnAccent("UK");
      } else if (nextVoiceId.startsWith("en-US")) {
        handleChangeEnAccent("US");
      }
      if (typeof window !== "undefined") {
        try {
          window.localStorage.setItem(voiceStorageKey, nextVoiceId);
        } catch {
          // ignore storage errors
        }
      }
    },
    [voiceStorageKey, handleChangeEnAccent]
  );

  const handleChangeWordVolume = useCallback((nextVol: number) => {
    const clamped = Math.min(1.5, Math.max(0.2, Number(nextVol)));
    setWordVolume(clamped);
    if (typeof window !== "undefined") {
      try {
        window.localStorage.setItem(wordVolumeStorageKey, String(clamped));
      } catch {
        // ignore storage errors
      }
    }
  }, []);

  const handleChangeChapterVolume = useCallback((nextVol: number) => {
    const clamped = Math.min(1.8, Math.max(0.5, Number(nextVol)));
    setChapterVolume(clamped);
    if (chapterAudioRef.current) {
      applySoftAudioGain(chapterAudioRef.current, clamped);
    }
    if (typeof window !== "undefined") {
      try {
        window.localStorage.setItem(chapterVolumeStorageKey, String(clamped));
      } catch {
        // ignore storage errors
      }
    }
  }, []);

  const [playbackRate, setPlaybackRate] = useState(1.0);
  const [loopSentence, setLoopSentence] = useState(false);
  const [autoAdvance, setAutoAdvance] = useState(true);

  // Persist & restore reading position (pageIdx + activeSentenceIdx + audioTime) per user + lesson
  const readerPosKey = `lektio_reader_pos_v1_${profile.id}_${lesson.id}`;
  const vocabNotesKey = `lektio_vocab_notes_v1_${profile.id}_${lesson.language_code}`;
  const posRestoredRef = useRef(false);
  const pendingAudioRestoreRef = useRef<number | null>(null);
  const lastSavedPosRef = useRef<{ pageIdx: number; activeSentenceIdx: number; audioTime: number }>({
    pageIdx: 0,
    activeSentenceIdx: 0,
    audioTime: 0,
  });

  useEffect(() => {
    if (typeof window === "undefined") return;
    posRestoredRef.current = false;
    pendingAudioRestoreRef.current = null;
    const id = window.requestAnimationFrame(() => {
      try {
        const raw = window.localStorage.getItem(readerPosKey);
        if (raw) {
          const parsed = JSON.parse(raw) as {
            pageIdx?: number;
            activeSentenceIdx?: number;
            audioTime?: number;
          };
          if (typeof parsed.pageIdx === "number" && parsed.pageIdx >= 0) {
            setPageIdx(Math.min(parsed.pageIdx, Math.max(0, totalPages - 1)));
          }
          if (typeof parsed.activeSentenceIdx === "number" && parsed.activeSentenceIdx >= 0) {
            setActiveSentenceIdx(Math.min(parsed.activeSentenceIdx, Math.max(0, sentences.length - 1)));
          }
          if (typeof parsed.audioTime === "number" && Number.isFinite(parsed.audioTime) && parsed.audioTime > 0) {
            const el = chapterAudioRef.current;
            if (el && el.readyState >= 1 && Number.isFinite(el.duration) && el.duration > 0) {
              const clamped = Math.min(parsed.audioTime, Math.max(0, el.duration - 0.5));
              el.currentTime = clamped;
              setChapterCurrentTime(clamped);
            } else {
              pendingAudioRestoreRef.current = parsed.audioTime;
              setChapterCurrentTime(parsed.audioTime);
            }
            lastSavedPosRef.current.audioTime = parsed.audioTime;
          }
        }
      } catch {
        // ignore
      } finally {
        posRestoredRef.current = true;
      }
    });
    return () => window.cancelAnimationFrame(id);
  }, [readerPosKey, totalPages, sentences.length]);

  const readSavedVocabNote = useCallback(
    (normalizedTerm: string, locale?: string): string => {
      if (typeof window === "undefined") return "";
      try {
        const raw = window.localStorage.getItem(vocabNotesKey);
        if (!raw) return "";
        const map = JSON.parse(raw) as Record<string, string>;
        const loc = (
          locale || getEffectiveTranslationLocale(profile, lesson.language_code)
        ).toLowerCase();
        const scopedKey = `${loc}::${normalizedTerm}`;
        if (scopedKey in map) return map[scopedKey] || "";
        // Backward compatibility: only fall back to legacy unprefixed key for Chinese locales
        if (loc.startsWith("zh")) return map[normalizedTerm] || "";
        return "";
      } catch {
        return "";
      }
    },
    [lesson.language_code, profile, vocabNotesKey]
  );

  const writeSavedVocabNote = useCallback(
    (normalizedTerm: string, note: string, locale?: string) => {
      if (typeof window === "undefined") return;
      try {
        const raw = window.localStorage.getItem(vocabNotesKey);
        const map: Record<string, string> = raw ? JSON.parse(raw) : {};
        const loc = (
          locale || getEffectiveTranslationLocale(profile, lesson.language_code)
        ).toLowerCase();
        const scopedKey = `${loc}::${normalizedTerm}`;
        if (note.trim()) map[scopedKey] = note.trim();
        else delete map[scopedKey];
        window.localStorage.setItem(vocabNotesKey, JSON.stringify(map));
      } catch {
        // ignore
      }
    },
    [lesson.language_code, profile, vocabNotesKey]
  );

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
  const warmupTopWords = useMemo(() => {
    const freq = new Map<string, { text: string; norm: string; count: number; sentence: string; sentenceIndex: number; status: number }>();
    for (const s of sentences) {
      for (const tok of s.tokens) {
        if (!tok.isWordLike) continue;
        const norm = tok.normalized;
        if (!norm || norm.length < 4 || /^\d+$/.test(norm)) continue;
        if (autoIgnoredNames.has(norm) || lessonProperNounTerms.has(norm)) continue;
        const st = vocabMap[norm]?.status ?? 0;
        if (st === 5 || st === -1) continue;
        const prev = freq.get(norm);
        if (prev) {
          prev.count += 1;
        } else {
          freq.set(norm, { text: tok.text, norm, count: 1, sentence: s.text, sentenceIndex: s.index, status: st });
        }
      }
    }
    return Array.from(freq.values())
      .sort((a, b) => (b.count !== a.count ? b.count - a.count : b.norm.length - a.norm.length))
      .slice(0, 5);
  }, [sentences, vocabMap, autoIgnoredNames, lessonProperNounTerms]);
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
  const listenLastTimeRef = useRef<number | null>(null);
  const listenAccumSecRef = useRef<number>(0);
  const [selectedToken, setSelectedToken] = useState<{
    token: WordToken;
    sentenceText: string;
    isPhrase?: boolean;
    tokenIdx?: number;
    endTokenIdx?: number;
  } | null>(null);

  // Keep floating word popup anchored to the active .ling-selected word on scroll / auto-scroll / resize
  const hasInlineAnchor = inlineAnchor !== null;
  useEffect(() => {
    if (typeof window === "undefined" || !hasInlineAnchor || !selectedToken) return;
    let rafId = 0;
    const syncAnchor = () => {
      rafId = 0;
      const el = document.querySelector(".ling-selected") as HTMLElement | null;
      if (!el) return;
      const r = el.getBoundingClientRect();
      if (r.width === 0 && r.height === 0) return;
      // Auto-dismiss popup if the selected word scrolls completely out of the reading viewport
      if (r.bottom < 56 || r.top > window.innerHeight - 72) {
        setInlineAnchor(null);
        return;
      }
      setInlineAnchor((prev) => {
        if (!prev) return prev;
        const nextX = r.left + r.width / 2;
        const nextY = r.top;
        const nextBottom = r.bottom;
        if (
          Math.abs(prev.x - nextX) < 1 &&
          Math.abs(prev.y - nextY) < 1 &&
          Math.abs((prev.bottom ?? 0) - nextBottom) < 1
        ) {
          return prev;
        }
        return { x: nextX, y: nextY, bottom: nextBottom };
      });
    };
    const scheduleSync = () => {
      if (!rafId) rafId = window.requestAnimationFrame(syncAnchor);
    };
    scheduleSync();
    window.addEventListener("scroll", scheduleSync, { passive: true, capture: true });
    window.addEventListener("resize", scheduleSync, { passive: true });
    return () => {
      if (rafId) window.cancelAnimationFrame(rafId);
      window.removeEventListener("scroll", scheduleSync, true);
      window.removeEventListener("resize", scheduleSync);
    };
  }, [hasInlineAnchor, selectedToken]);

  const [meaningInput, setMeaningInput] = useState("");
  const [phoneticInput, setPhoneticInput] = useState("");
  const [grammarNote, setGrammarNote] = useState("");
  const [lookupMeta, setLookupMeta] = useState<LookupResult | null>(null);
  const [lookupDictionaries, setLookupDictionaries] = useState<DictionaryCandidate[]>([]);
  const [lookupLoading, setLookupLoading] = useState(false);
  // "fast" (default) = free dictionary / cache, "ai" = on-demand V3.5 contextual AI
  const [lookupPhase, setLookupPhase] = useState<"idle" | "fast" | "ai">("idle");
  const [lookupSource, setLookupSource] = useState<LookupResult["source"] | null>(null);
  const [lookupLocaleOverride, setLookupLocaleOverride] = useState<UILocale | null>(null);
  const [batchRelookupProgress, setBatchRelookupProgress] = useState<{
    done: number;
    total: number;
  } | null>(null);
  const batchRelookupAbortRef = useRef<AbortController | null>(null);
  const selectedTokenNormRef = useRef<string | null>(null);
  useEffect(() => {
    selectedTokenNormRef.current = selectedToken?.token.normalized ?? null;
  }, [selectedToken]);

  useEffect(() => {
    return () => {
      if (batchRelookupAbortRef.current) {
        batchRelookupAbortRef.current.abort();
        batchRelookupAbortRef.current = null;
      }
      setBatchRelookupProgress(null);
    };
  }, [lesson.id]);

  const handleCancelBatchRelookup = useCallback(() => {
    if (batchRelookupAbortRef.current) {
      batchRelookupAbortRef.current.abort();
      batchRelookupAbortRef.current = null;
    }
    setBatchRelookupProgress(null);
    showToast(profile.ui_locale.startsWith("zh") ? "已取消本课重查" : "Batch re-lookup cancelled");
  }, [profile.ui_locale]);

  const handlePatchProfile = useCallback(
    async (
      patch: Partial<
        Pick<
          UserProfile,
          | "display_name"
          | "avatar_url"
          | "ui_locale"
          | "active_target_lang"
          | "target_languages"
          | "translation_locales"
          | "auto_immerse_ui"
          | "auto_immerse_threshold"
          | "immerse_opted_out_langs"
          | "preferred_topics"
        >
      >
    ) => {
      setProfile((prev) => ({ ...prev, ...patch }));
      if (patch.translation_locales !== undefined) {
        setLookupLocaleOverride(null);
      }
      const { display_name: _dn, avatar_url: _av, ...prefPatch } = patch;
      if (Object.keys(prefPatch).length > 0) {
        await updateUserPreferences(profile.id, prefPatch);
      }
    },
    [profile.id]
  );

  async function handleRemoveLanguage(code: string) {
    const remaining = (profile.target_languages || []).filter((c) => c !== code);
    if (remaining.length === 0) {
      showToast(
        profile.ui_locale.startsWith("zh")
          ? "至少需保留 1 门学习语言"
          : "Keep at least 1 learning language"
      );
      return;
    }
    const nextActive =
      profile.active_target_lang === code ? remaining[0] : profile.active_target_lang;
    await handlePatchProfile({
      active_target_lang: nextActive,
      target_languages: remaining,
    });
  }
  const [customAiCfg, setCustomAiCfg] = useState(() => loadCustomAiConfig());
  const handleBatchRelookupLesson = useCallback(async () => {
    const zh = profile.ui_locale.startsWith("zh");
    const seen = new Set<string>();
    const queue: { term: string; norm: string; sentenceText: string }[] = [];
    for (const s of sentences) {
      for (const tok of s.tokens) {
        if (!tok.isWordLike) continue;
        const norm = tok.normalized;
        if (!norm || seen.has(norm)) continue;
        seen.add(norm);
        if (autoIgnoredNames.has(norm)) continue;
        const st = vocabMapRef.current[norm]?.status ?? 0;
        if (st === 5 || st === -1) continue;
        queue.push({ term: tok.text.trim(), norm, sentenceText: s.text });
      }
    }
    if (queue.length === 0) {
      showToast(zh ? "本课暂无需要重查的生词" : "No lesson words to re-lookup");
      return;
    }

    if (batchRelookupAbortRef.current) {
      batchRelookupAbortRef.current.abort();
    }
    const ctrl = new AbortController();
    batchRelookupAbortRef.current = ctrl;

    const lang = lesson.language_code;
    const targetLookupLocale =
      lookupLocaleOverride || getEffectiveTranslationLocale(profile, lang);
    const aiReady = isCustomAiReady(customAiCfg);
    const promptTemplate = resolveActivePromptTemplate(customAiCfg);

    let cursor = 0;
    let done = 0;
    let succeeded = 0;
    let stoppedByLimit = false;
    setBatchRelookupProgress({ done: 0, total: queue.length });

    const runWorker = async () => {
      while (!ctrl.signal.aborted && cursor < queue.length) {
        const item = queue[cursor++];
        if (!item) break;
        try {
          const res = await fetch("/api/lookup", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            signal: ctrl.signal,
            body: JSON.stringify({
              term: item.term,
              sentence: item.sentenceText,
              targetLang: lang,
              uiLocale: targetLookupLocale,
              mode: "ai",
              noCache: true,
              promptTemplate,
              customAi: aiReady
                ? {
                    baseUrl: customAiCfg.baseUrl,
                    apiKey: customAiCfg.apiKey,
                    model: customAiCfg.model,
                    promptTemplate,
                  }
                : undefined,
            }),
          });
          if (res.status === 429) {
            stoppedByLimit = true;
            ctrl.abort();
            break;
          }
          if (res.ok && !ctrl.signal.aborted) {
            const data: LookupResult = await res.json();
            if (data.quotaReached) {
              stoppedByLimit = true;
              ctrl.abort();
              break;
            }
            const cleanMeaning = (data.meaning || "").trim();
            if (cleanMeaning) {
              setCachedLookup(lang, item.norm, item.sentenceText, targetLookupLocale, data);
              const noteText =
                typeof data.grammarNote === "string" ? data.grammarNote.trim() : "";
              if (noteText) {
                writeSavedVocabNote(item.norm, noteText, targetLookupLocale);
              }
              if (isClassLLookupResult(data)) {
                markLessonProperNoun(item.norm);
                if (selectedTokenNormRef.current === item.norm) {
                  setMeaningInput(cleanMeaning);
                  if (data.phonetic) setPhoneticInput(data.phonetic.trim());
                  setGrammarNote(noteText);
                  setLookupMeta(data);
                }
                succeeded += 1;
                continue;
              }
              const existingItem = vocabMapRef.current[item.norm];
              if (existingItem && existingItem.status >= 1 && existingItem.status <= 4) {
                const updated: VocabItem = {
                  ...existingItem,
                  meaning: cleanMeaning,
                  phonetic: (data.phonetic || existingItem.phonetic || "").trim(),
                  context_sentence: item.sentenceText,
                };
                setVocabMap((prev) => {
                  const cur = prev[item.norm];
                  if (!cur || cur.status < 1 || cur.status > 4) return prev;
                  return { ...prev, [item.norm]: { ...cur, ...updated, status: cur.status } };
                });
                void upsertVocabItem(profile.id, updated).catch(() => {});
              }
              if (selectedTokenNormRef.current === item.norm) {
                setMeaningInput(cleanMeaning);
                if (data.phonetic) setPhoneticInput(data.phonetic.trim());
                setGrammarNote(noteText);
                setLookupMeta(data);
              }
              succeeded += 1;
            }
          }
        } catch {
          // Aborted or transient network error
        } finally {
          done += 1;
          if (!ctrl.signal.aborted) {
            setBatchRelookupProgress({ done, total: queue.length });
          }
        }
      }
    };

    await Promise.all([runWorker(), runWorker(), runWorker()]);

    if (batchRelookupAbortRef.current === ctrl) {
      batchRelookupAbortRef.current = null;
      setBatchRelookupProgress(null);
      if (stoppedByLimit) {
        showToast(
          zh
            ? `已达今日额度上限或限流，已重查 ${succeeded}/${queue.length} 个词`
            : `Daily limit or rate limit hit after ${succeeded}/${queue.length} words`
        );
      } else if (!ctrl.signal.aborted) {
        showToast(
          zh
            ? `已完成本课 ${succeeded} 个生词重查，点击任意词即可秒开`
            : `Re-looked up ${succeeded} lesson words — click any word for instant view`
        );
      }
    }
  }, [
    autoIgnoredNames,
    customAiCfg,
    lesson.language_code,
    lookupLocaleOverride,
    profile,
    sentences,
    writeSavedVocabNote,
  ]);
  const [legacyPresetDismissed, setLegacyPresetDismissed] = useState(false);
  const [todayStats, setTodayStats] = useState(() =>
    getTodayDailyStat(profile.id, lesson.language_code)
  );
  const [sessionLingqsCreated, setSessionLingqsCreated] = useState(0);
  const [settingsInitialTab, setSettingsInitialTab] = useState<"general" | "ai" | "account">("general");
  const preprocessAbortRef = useRef<AbortController | null>(null);
  const autoPreprocessTriggeredRef = useRef(false);
  const [preprocessUi, setPreprocessUi] = useState<{
    running: boolean;
    done: number;
    total: number;
  }>({ running: false, done: 0, total: 0 });
  const [vocabLoaded, setVocabLoaded] = useState(false);
  const [toast, setToast] = useState("");

  // Audio playback & live timer
  const [playingKey, setPlayingKey] = useState<string | null>(null);
  const [audioLoadingKey, setAudioLoadingKey] = useState<string | null>(null);
  const [audioCurrentTime, setAudioCurrentTime] = useState(0);
  const [audioDuration, setAudioDuration] = useState(0);
  const [generatedAudioUrl, setGeneratedAudioUrl] = useState<string | null>(null);
  const [generatingAudio, setGeneratingAudio] = useState(false);
  const [audioGenProgress, setAudioGenProgress] = useState<{ done: number; total: number } | null>(null);
  const [chapterPlaying, setChapterPlaying] = useState(false);
  const [chapterCurrentTime, setChapterCurrentTime] = useState(0);
  const [chapterDuration, setChapterDuration] = useState(0);
  const [shortcutsOpen, setShortcutsOpen] = useState(false);
  const [audioProxyFallback, setAudioProxyFallback] = useState(false);
  const pendingAutoPlayAfterProxyRef = useRef(false);
  const effectiveAudioUrl = lesson.audio_url || generatedAudioUrl;
  const youtubeVideoId = useMemo(
    () => (!effectiveAudioUrl ? extractYouTubeVideoId(lesson.source_url) : null),
    [effectiveAudioUrl, lesson.source_url]
  );
  const ytPlayerRef = useRef<YouTubePlayerHandle | null>(null);
  const ytPausedByPopupRef = useRef(false);

  useEffect(() => {
    if (!selectedToken && ytPausedByPopupRef.current) {
      ytPausedByPopupRef.current = false;
      if (ytPlayerRef.current && ytPlayerRef.current.isPaused()) {
        ytPlayerRef.current.play();
      }
    }
  }, [selectedToken]);
  const [ytViewMode, setYtViewMode] = useState<YouTubeViewMode>(() =>
    loadYouTubeViewMode()
  );
  const handleYouTubeViewModeChange = useCallback((next: YouTubeViewMode) => {
    setYtViewMode(next);
    saveYouTubeViewMode(next);
  }, []);

  // Load native YouTube sentence timestamps saved by /import-bridge (0ms exact sync, no align API)
  useEffect(() => {
    if (!youtubeVideoId || sentences.length === 0) return;
    const raw = loadYouTubeRawCues(lesson.id, youtubeVideoId);
    if (!raw || raw.length === 0) return;
    const aligned = buildSentenceTimestampsFromYouTubeCues(raw, sentences);
    if (!aligned || aligned.length !== sentences.length) return;
    const id = window.requestAnimationFrame(() => {
      setSentenceTimestamps(aligned);
    });
    return () => window.cancelAnimationFrame(id);
  }, [lesson.id, sentences, youtubeVideoId]);
  const { baseAudioUrl, audioClipStart, audioClipEnd, hasAudioClip } = useMemo(() => {
    if (!effectiveAudioUrl) {
      return {
        baseAudioUrl: null as string | null,
        audioClipStart: 0,
        audioClipEnd: null as number | null,
        hasAudioClip: false,
      };
    }
    const match = effectiveAudioUrl.match(/#t=(\d+(?:\.\d+)?)(?:,(\d+(?:\.\d+)?))?$/i);
    if (!match) {
      return {
        baseAudioUrl: effectiveAudioUrl,
        audioClipStart: 0,
        audioClipEnd: null as number | null,
        hasAudioClip: false,
      };
    }
    const startSec = Math.max(0, Number(match[1]) || 0);
    const parsedEnd = match[2] !== undefined ? Number(match[2]) : NaN;
    const endSec = Number.isFinite(parsedEnd) && parsedEnd > startSec + 1 ? parsedEnd : null;
    const stripped = effectiveAudioUrl.slice(0, match.index);
    return {
      baseAudioUrl: stripped || effectiveAudioUrl,
      audioClipStart: startSec,
      audioClipEnd: endSec,
      hasAudioClip: startSec > 0 || endSec !== null,
    };
  }, [effectiveAudioUrl]);
  const effectiveAudioSyncCal = useMemo<AudioSyncCalibration>(() => {
    if (!hasAudioClip) return audioSyncCal;
    return {
      ...audioSyncCal,
      headSec: typeof audioSyncCal.headSec === "number" ? audioSyncCal.headSec : audioClipStart,
      tailSec:
        typeof audioSyncCal.tailSec === "number"
          ? audioSyncCal.tailSec
          : audioClipEnd !== null
            ? audioClipEnd
            : undefined,
    };
  }, [audioClipEnd, audioClipStart, audioSyncCal, hasAudioClip]);
  const clipWindowEnd =
    audioClipEnd !== null
      ? chapterDuration > 0
        ? Math.min(audioClipEnd, chapterDuration)
        : audioClipEnd
      : chapterDuration;
  const displayAudioDuration = hasAudioClip
    ? Math.max(0, clipWindowEnd - audioClipStart)
    : chapterDuration;
  const displayAudioCurrentTime = hasAudioClip
    ? Math.max(0, Math.min(displayAudioDuration || Infinity, chapterCurrentTime - audioClipStart))
    : chapterCurrentTime;
  const canProxyAudio = Boolean(baseAudioUrl && /^https?:\/\//i.test(baseAudioUrl));
  const resolvedAudioSrc =
    audioProxyFallback && canProxyAudio && baseAudioUrl
      ? `/api/audio/proxy?url=${encodeURIComponent(baseAudioUrl)}`
      : baseAudioUrl;

  useEffect(() => {
    pendingAutoPlayAfterProxyRef.current = false;
    const id = window.requestAnimationFrame(() => setAudioProxyFallback(false));
    return () => window.cancelAnimationFrame(id);
  }, [baseAudioUrl]);

  const audioTimeBucket = Math.floor(chapterCurrentTime / 2);

  useEffect(() => {
    if (!posRestoredRef.current || typeof window === "undefined") return;
    // Never overwrite a saved playback position with 0 while <audio> is still loading metadata
    const nextAudioTime =
      pendingAudioRestoreRef.current !== null
        ? pendingAudioRestoreRef.current
        : chapterAudioRef.current && Number.isFinite(chapterAudioRef.current.currentTime)
          ? chapterAudioRef.current.currentTime
          : lastSavedPosRef.current.audioTime;
    lastSavedPosRef.current = {
      pageIdx,
      activeSentenceIdx,
      audioTime: Math.max(0, nextAudioTime),
    };
    try {
      window.localStorage.setItem(
        readerPosKey,
        JSON.stringify({
          pageIdx,
          activeSentenceIdx,
          audioTime: Math.round(Math.max(0, nextAudioTime) * 10) / 10,
          updatedAt: Date.now(),
        })
      );
    } catch {
      // ignore
    }
  }, [readerPosKey, pageIdx, activeSentenceIdx, audioTimeBucket]);

  useEffect(() => {
    if (typeof window === "undefined") return;
    const flushPos = () => {
      if (!posRestoredRef.current) return;
      const curTime =
        pendingAudioRestoreRef.current !== null
          ? pendingAudioRestoreRef.current
          : chapterAudioRef.current && Number.isFinite(chapterAudioRef.current.currentTime)
            ? chapterAudioRef.current.currentTime
            : lastSavedPosRef.current.audioTime;
      try {
        window.localStorage.setItem(
          readerPosKey,
          JSON.stringify({
            pageIdx: lastSavedPosRef.current.pageIdx,
            activeSentenceIdx: lastSavedPosRef.current.activeSentenceIdx,
            audioTime: Math.round(Math.max(0, curTime) * 10) / 10,
            updatedAt: Date.now(),
          })
        );
      } catch {
        // ignore
      }
    };
    window.addEventListener("beforeunload", flushPos);
    return () => {
      flushPos();
      window.removeEventListener("beforeunload", flushPos);
    };
  }, [readerPosKey]);

  // Manual-only audio sync: never force-scroll the viewport while audio plays;
  // users jump to the active sentence on demand via the floating Sync pill.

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

  const handleGenerateLessonAudio = useCallback(async () => {
    if (generatingAudio) {
      audioGenCtrlRef.current?.abort();
      audioGenCtrlRef.current = null;
      setGeneratingAudio(false);
      setAudioGenProgress(null);
      return;
    }
    if (!lesson.content?.trim()) return;
    const ctrl = new AbortController();
    audioGenCtrlRef.current = ctrl;
    setGeneratingAudio(true);
    setAudioGenProgress({ done: 0, total: 1 });
    try {
      const blob = await generateFullLessonAudio({
        lessonId: lesson.id,
        text: lesson.content,
        langCode: lesson.language_code,
        voiceId,
        signal: ctrl.signal,
        onProgress: (done, total) => setAudioGenProgress({ done, total }),
      });
      if (ctrl.signal.aborted) return;
      const objUrl = URL.createObjectURL(blob);
      setGeneratedAudioUrl((prev) => {
        if (prev) URL.revokeObjectURL(prev);
        return objUrl;
      });
      showToast(
        profile.ui_locale.startsWith("zh")
          ? "整章音频已生成并缓存，底部可直接播放"
          : "Full audio generated and cached"
      );
    } catch (err) {
      if (err instanceof DOMException && err.name === "AbortError") {
        showToast(profile.ui_locale.startsWith("zh") ? "已取消生成音频" : "Audio generation cancelled");
      } else {
        showToast(
          profile.ui_locale.startsWith("zh")
            ? "音频生成失败，请稍后重试"
            : "Audio generation failed, please retry"
        );
      }
    } finally {
      if (audioGenCtrlRef.current === ctrl) {
        audioGenCtrlRef.current = null;
      }
      setGeneratingAudio(false);
      setAudioGenProgress(null);
    }
  }, [generatingAudio, lesson.content, lesson.id, lesson.language_code, profile.ui_locale, showToast, voiceId]);

  const chapterAudioRef = useRef<HTMLAudioElement | null>(null);
  const audioRef = useRef<HTMLAudioElement | null>(null);
  const audioCacheRef = useRef<Map<string, string>>(new Map());
  const audioReqIdRef = useRef(0);
  const lookupReqIdRef = useRef(0);
  const loopRef = useRef(loopSentence);
  loopRef.current = loopSentence;
  const autoAdvanceRef = useRef(autoAdvance);
  autoAdvanceRef.current = autoAdvance;
  const sentenceRefs = useRef<Record<number, HTMLParagraphElement | null>>({});

  // Floating "Sync" pill direction when the active audio sentence is out of view (manual jump only)
  const [syncPillDir, setSyncPillDir] = useState<"up" | "down" | null>(null);
  const hasActiveAudioPosition =
    chapterPlaying ||
    Boolean(playingKey?.startsWith("sent-")) ||
    (Boolean(effectiveAudioUrl) && chapterCurrentTime > 0);

  const computeSyncPillDir = useCallback(() => {
    if (mode === "sentence" || !hasActiveAudioPosition) {
      setSyncPillDir(null);
      return;
    }
    if (mode === "page") {
      const targetPage = pages.findIndex((pg) =>
        pg.some((s) => s.index === activeSentenceIdx)
      );
      if (targetPage >= 0 && targetPage !== pageIdx) {
        setSyncPillDir(targetPage < pageIdx ? "up" : "down");
        return;
      }
    }
    const container = textScrollRef.current;
    const el = sentenceRefs.current[activeSentenceIdx];
    if (!container || !el) {
      setSyncPillDir(null);
      return;
    }
    const cRect = container.getBoundingClientRect();
    const eRect = el.getBoundingClientRect();
    if (eRect.bottom < cRect.top + 16) {
      setSyncPillDir("up");
    } else if (eRect.top > cRect.bottom - 16) {
      setSyncPillDir("down");
    } else {
      setSyncPillDir(null);
    }
  }, [mode, hasActiveAudioPosition, pages, activeSentenceIdx, pageIdx]);

  useEffect(() => {
    const initRaf = window.requestAnimationFrame(() => computeSyncPillDir());
    const container = textScrollRef.current;
    if (!container) return () => window.cancelAnimationFrame(initRaf);
    let rafId: number | null = null;
    const onScrollOrResize = () => {
      if (rafId !== null) return;
      rafId = window.requestAnimationFrame(() => {
        rafId = null;
        computeSyncPillDir();
      });
    };
    container.addEventListener("scroll", onScrollOrResize, { passive: true });
    window.addEventListener("resize", onScrollOrResize, { passive: true });
    return () => {
      window.cancelAnimationFrame(initRaf);
      container.removeEventListener("scroll", onScrollOrResize);
      window.removeEventListener("resize", onScrollOrResize);
      if (rafId !== null) window.cancelAnimationFrame(rafId);
    };
  }, [computeSyncPillDir]);

  const handleJumpToActiveSentence = useCallback(() => {
    if (mode === "page") {
      const targetPage = pages.findIndex((pg) =>
        pg.some((s) => s.index === activeSentenceIdx)
      );
      if (targetPage >= 0 && targetPage !== pageIdx) {
        setPageIdx(targetPage);
        window.requestAnimationFrame(() => {
          window.requestAnimationFrame(() => {
            sentenceRefs.current[activeSentenceIdx]?.scrollIntoView({
              behavior: "smooth",
              block: "center",
            });
          });
        });
        setSyncPillDir(null);
        return;
      }
    }
    sentenceRefs.current[activeSentenceIdx]?.scrollIntoView({
      behavior: "smooth",
      block: "center",
    });
    setSyncPillDir(null);
  }, [mode, pages, activeSentenceIdx, pageIdx]);

  // Sync playbackRate + pitch-preservation live to any currently playing audio element
  useEffect(() => {
    const safeRate = Math.max(0.75, playbackRate);
    for (const el of [audioRef.current, chapterAudioRef.current]) {
      if (!el) continue;
      el.playbackRate = safeRate;
      const pitchEl = el as HTMLAudioElement & {
        preservesPitch?: boolean;
        mozPreservesPitch?: boolean;
        webkitPreservesPitch?: boolean;
      };
      pitchEl.preservesPitch = true;
      pitchEl.mozPreservesPitch = true;
      pitchEl.webkitPreservesPitch = true;
    }
    ytPlayerRef.current?.setPlaybackRate(safeRate);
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
    const loaded = loadReaderAppearance();
    document.documentElement.setAttribute("data-paper", loaded.paperTheme);
    const id = window.requestAnimationFrame(() => setAppearance(loaded));
    return () => window.cancelAnimationFrame(id);
  }, []);

  useEffect(() => {
    if (typeof document !== "undefined") {
      document.documentElement.setAttribute("data-paper", appearance.paperTheme);
    }
  }, [appearance.paperTheme]);

  useEffect(() => {
    function handleOutside(e: MouseEvent) {
      if (aaRef.current && !aaRef.current.contains(e.target as Node)) {
        setAaOpen(false);
      }
      if (moreRef.current && !moreRef.current.contains(e.target as Node)) {
        setMoreMenuOpen(false);
      }
    }
    document.addEventListener("mousedown", handleOutside);
    return () => document.removeEventListener("mousedown", handleOutside);
  }, []);

  useEffect(() => {
    let mounted = true;
    autoPreprocessTriggeredRef.current = false;
    const resetRaf = window.requestAnimationFrame(() => {
      if (mounted) setVocabLoaded(false);
    });
    getVocabMap(profile.id, lesson.language_code).then((map) => {
      if (!mounted) return;
      // [#5] Merge cloud map without clobbering optimistic writes performed during initial fetch.
      setVocabMap((prev) => {
        const merged: Record<string, VocabItem> = { ...map };
        for (const [norm, localItem] of Object.entries(prev)) {
          const remoteItem = merged[norm];
          const hasLocalWrite = (vocabWriteSeqRef.current.get(norm) ?? 0) > 0;
          const localTs = localItem?.updated_at ? Date.parse(localItem.updated_at) : 0;
          const remoteTs = remoteItem?.updated_at ? Date.parse(remoteItem.updated_at) : 0;
          if (hasLocalWrite || (localTs > 0 && localTs > remoteTs)) {
            merged[norm] = localItem;
          }
        }
        return merged;
      });
      setVocabLoaded(true);
    });
    return () => {
      mounted = false;
      window.cancelAnimationFrame(resetRaf);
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
            /核心义|[|｜]\s*█/.test(existing.meaning || "") ||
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
    setPreprocessUi((prev) => ({ ...prev, running: false }));
  }, []);

  const startLessonV2Preprocess = useCallback(async (forceAll = false) => {
    const cfg = loadCustomAiConfig();
    setCustomAiCfg(cfg);
    if (preprocessAbortRef.current) return;

    let snapshot = forceAll ? [] : [...pendingPreprocessQueue];
    // Tiered priority rebuild: (1) blue new + yellow learning > (2) hard (>=8 chars) or recently-Known (<=14d) > skip easy/old-K
    if (forceAll || snapshot.length === 0) {
      const READER_STOPWORDS = new Set([
        "a", "an", "the", "is", "are", "was", "were", "be", "been", "being", "am",
        "to", "of", "in", "on", "at", "for", "with", "by", "from", "as", "into", "up",
        "out", "it", "he", "she", "we", "they", "you", "me", "him", "her", "us", "them",
        "my", "your", "our", "his", "its", "their", "do", "did", "does", "have", "has",
        "had", "and", "or", "but", "so", "if", "no", "not", "yes", "ok", "oh", "go",
        "get", "got", "make", "made", "see", "saw", "say", "said", "know", "knew",
        "can", "will", "would", "could", "should", "this", "that", "these", "those",
      ]);
      const RECENT_KNOWN_CUTOFF_MS = Date.now() - 14 * 24 * 60 * 60 * 1000;
      const seen = new Set<string>();
      const tier1: typeof snapshot = [];
      const tier2: typeof snapshot = [];
      for (const s of sentences) {
        for (const tok of s.tokens) {
          if (!tok.isWordLike || seen.has(tok.normalized)) continue;
          if (
            /^\d+$/.test(tok.normalized) ||
            (tok.normalized.length <= 1 && /^[a-z]$/i.test(tok.normalized)) ||
            READER_STOPWORDS.has(tok.normalized)
          ) {
            continue;
          }
          seen.add(tok.normalized);
          const existing = vocabMap[tok.normalized];
          if (!existing || existing.status === 0) {
            tier1.push({
              term: tok.text,
              normalized: tok.normalized,
              sentenceText: s.text,
              isBlue: true,
              existingStatus: 0,
            });
          } else if (existing.status >= 1 && existing.status <= 4) {
            tier1.push({
              term: existing.term || tok.text,
              normalized: tok.normalized,
              sentenceText: forceAll ? s.text : (existing.context_sentence || s.text),
              isBlue: false,
              existingStatus: existing.status,
            });
          } else if (existing.status === 5 && (!existing.meaning || forceAll)) {
            const updatedMs = existing.updated_at ? Date.parse(existing.updated_at) : 0;
            const isRecentKnown = Number.isFinite(updatedMs) && updatedMs >= RECENT_KNOWN_CUTOFF_MS;
            const isHardWord = tok.normalized.length >= 8;
            if ((isRecentKnown || isHardWord) && tier2.length < 40) {
              tier2.push({
                term: existing.term || tok.text,
                normalized: tok.normalized,
                sentenceText: existing.context_sentence || s.text,
                isBlue: false,
                existingStatus: 5,
              });
            }
          }
        }
      }
      snapshot = [...tier1, ...tier2];
    }
    if (snapshot.length === 0) {
      showToast(r.readerPreprocessEmpty);
      return;
    }

    const ctrl = new AbortController();
    preprocessAbortRef.current = ctrl;
    setPreprocessUi({ running: true, done: 0, total: snapshot.length });

    const targetLookupLocale =
      lookupLocaleOverride || getEffectiveTranslationLocale(profile, lesson.language_code);
    const promptTemplate = resolveActivePromptTemplate(cfg);
    const aiReady = isCustomAiReady(cfg);
    let done = 0;
    let skipped = 0;

    try {
      const CONCURRENCY = 10;
      let cursor = 0;
      const pendingDbWrites: Promise<unknown>[] = [];

      const worker = async () => {
        while (cursor < snapshot.length && !ctrl.signal.aborted) {
          const item = snapshot[cursor++];
          if (!item) break;

          try {
            let res = await fetch("/api/lookup", {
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

            // Single gentle backoff retry if the provider rate-limits bursts
            if (res.status === 429 && !ctrl.signal.aborted) {
              await new Promise((resolve) => setTimeout(resolve, 650));
              res = await fetch("/api/lookup", {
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
            }

            if (ctrl.signal.aborted) break;
            const seqBeforeLookup = vocabWriteSeqRef.current.get(item.normalized) ?? 0;
            if (res.ok) {
              const data: LookupResult = await res.json();
              if (isClassLLookupResult(data)) {
                skipped++;
                markLessonProperNoun(item.normalized);
                markV2UpgradedTerms(profile.id, lesson.language_code, [item.normalized]);
              } else if (data.meaning) {
                // [#4] Skip stale batch overwrite if user manually edited or marked Ignore (-1) / Known (5).
                const latestItem = vocabMapRef.current[item.normalized];
                const seqNow = vocabWriteSeqRef.current.get(item.normalized) ?? 0;
                const userLocked =
                  latestItem && (latestItem.status === -1 || latestItem.status === 5);
                if (seqNow !== seqBeforeLookup || userLocked) {
                  markV2UpgradedTerms(profile.id, lesson.language_code, [item.normalized]);
                  done++;
                  setPreprocessUi({ running: true, done, total: snapshot.length });
                  continue;
                }
                const targetStatus: VocabStatus =
                  latestItem && latestItem.status >= 1 && latestItem.status <= 4
                    ? latestItem.status
                    : item.isBlue
                    ? 1
                    : item.existingStatus;
                const writeSeq = nextVocabWriteSeq(item.normalized);
                const cleanMeaning = data.meaning.trim();
                const cleanPhonetic = (data.phonetic || "").trim();
                const optimisticItem: VocabItem = {
                  user_id: profile.id,
                  language_code: lesson.language_code,
                  term: item.term,
                  normalized_term: item.normalized,
                  is_phrase: false,
                  status: targetStatus,
                  meaning: cleanMeaning,
                  phonetic: cleanPhonetic,
                  context_sentence: item.sentenceText,
                  updated_at: new Date().toISOString(),
                };
                if (data.grammarNote) {
                  writeSavedVocabNote(item.normalized, data.grammarNote, targetLookupLocale);
                }
                markV2UpgradedTerms(profile.id, lesson.language_code, [item.normalized]);
                setVocabMap((prev) => {
                  const cur = prev[item.normalized];
                  if (cur && (cur.status === -1 || cur.status === 5)) return prev;
                  return { ...prev, [item.normalized]: { ...(cur ?? {}), ...optimisticItem } };
                });
                if (selectedToken?.token.normalized === item.normalized) {
                  setMeaningInput(cleanMeaning);
                  if (cleanPhonetic) setPhoneticInput(cleanPhonetic);
                  if (data.grammarNote) setGrammarNote(data.grammarNote);
                  setLookupSource("ai");
                }
                // Non-blocking DB write so the worker immediately picks up the next word
                const writePromise = upsertVocabItem(profile.id, {
                  language_code: lesson.language_code,
                  term: item.term,
                  normalized_term: item.normalized,
                  is_phrase: false,
                  status: targetStatus,
                  meaning: cleanMeaning,
                  phonetic: cleanPhonetic,
                  context_sentence: item.sentenceText,
                })
                  .then((saved) => {
                    if (vocabWriteSeqRef.current.get(item.normalized) !== writeSeq) return;
                    setVocabMap((prev) => ({ ...prev, [saved.normalized_term]: saved }));
                  })
                  .catch(() => {});
                pendingDbWrites.push(writePromise);
              }
            }
          } catch (err) {
            if (err instanceof DOMException && err.name === "AbortError") break;
          }

          done++;
          setPreprocessUi({ running: true, done, total: snapshot.length });
        }
      };

      const workerCount = Math.min(CONCURRENCY, snapshot.length);
      await Promise.all(Array.from({ length: workerCount }, () => worker()));
      if (pendingDbWrites.length > 0) {
        await Promise.allSettled(pendingDbWrites);
      }

      if (!ctrl.signal.aborted) {
        showToast(r.readerPreprocessDone(done - skipped, skipped));
      }
    } finally {
      if (preprocessAbortRef.current === ctrl) {
        preprocessAbortRef.current = null;
      }
      setPreprocessUi((prev) => ({ ...prev, running: false }));
    }
  }, [
    pendingPreprocessQueue,
    sentences,
    vocabMap,
    lookupLocaleOverride,
    profile,
    lesson.language_code,
    writeSavedVocabNote,
  ]);

  // Auto-run V2.0 preprocessing on lesson open when configured & within safe auto-run limit
  useEffect(() => {
    if (!vocabLoaded || autoPreprocessTriggeredRef.current) return;
    const id = window.requestAnimationFrame(() => {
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
    });
    return () => window.cancelAnimationFrame(id);
  }, [vocabLoaded, pendingPreprocessQueue.length, startLessonV2Preprocess]);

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
    slowReplayStopAtRef.current = null;
    sentenceStopAtRef.current = null;
    if (slowReplayPrevRateRef.current !== null && chapterAudioRef.current) {
      chapterAudioRef.current.playbackRate = slowReplayPrevRateRef.current;
      slowReplayPrevRateRef.current = null;
    }
    setReplayingSlowSentence(false);
    if (audioRef.current) {
      const prevAudio = audioRef.current;
      prevAudio.onended = null;
      prevAudio.onerror = null;
      prevAudio.onloadedmetadata = null;
      prevAudio.ontimeupdate = null;
      prevAudio.pause();
      prevAudio.currentTime = 0;
      audioRef.current = null;
    }
    if (chapterAudioRef.current && !chapterAudioRef.current.paused) {
      chapterAudioRef.current.pause();
    }
    if (ytPlayerRef.current && !ytPlayerRef.current.isPaused()) {
      ytPlayerRef.current.pause();
    }
    if (typeof window !== "undefined" && "speechSynthesis" in window) {
      window.speechSynthesis.cancel();
    }
    setPlayingKey(null);
    setAudioLoadingKey(null);
    setAudioCurrentTime(0);
    setAudioDuration(0);
  }, []);

  // Persistent disk + memory TTS cache (survives refresh & cross-lesson encounters)
  // + client-side in-flight Promise dedup (hover/pre-warm + click share one HTTP request).
  const ttsPrefetchingRef = useRef<Set<string>>(new Set());
  const ttsInFlightRef = useRef<Map<string, Promise<string>>>(new Map());
  const ttsCacheHandleRef = useRef<Promise<Cache | null> | null>(null);
  const getTtsDiskCache = useCallback((): Promise<Cache | null> => {
    if (typeof window === "undefined" || !("caches" in window)) return Promise.resolve(null);
    if (!ttsCacheHandleRef.current) {
      void window.caches.delete("lektio-tts-v1").catch(() => {});
      ttsCacheHandleRef.current = window.caches.open("lektio-tts-v2").catch(() => null);
    }
    return ttsCacheHandleRef.current;
  }, []);

  // Map Multilingual voices to classic monolingual neural voices for single words
  // to avoid short-word truncation while keeping consistent timbre and loudness.
  const resolveTtsVoice = useCallback(
    (isWord: boolean): string => {
      if (!isWord || !voiceId.includes("Multilingual")) return voiceId;
      if (voiceId === "en-US-AndrewMultilingualNeural") return "en-US-GuyNeural";
      if (voiceId === "en-US-AvaMultilingualNeural") return "en-US-AriaNeural";
      if (lesson.language_code.toLowerCase().startsWith("en")) {
        return enAccent === "UK" ? "en-GB-SoniaNeural" : "en-US-AriaNeural";
      }
      return voiceId;
    },
    [enAccent, lesson.language_code, voiceId]
  );

  const normalizeWordForTts = useCallback(
    (rawText: string, isWord: boolean): string => {
      if (!isWord) return rawText;
      const cleanWord = rawText.trim();
      if (!cleanWord) return rawText;
      const lowerClean = cleanWord.toLowerCase();
      const langLower = (lesson.language_code || "").toLowerCase();
      if (langLower.startsWith("es") && lowerClean === "y") {
        // Prevent Spanish Neural TTS from reading standalone "y" as letter name "i griega" / "ye"
        return "í";
      }
      if (langLower.startsWith("fr") && lowerClean === "y") {
        // Prevent French Neural TTS from reading standalone "y" as letter name "i grec"
        return "i";
      }
      const isEnglish = langLower.startsWith("en");
      if (isEnglish) {
        // Prevent Microsoft Neural TTS from spelling out normal English words as acronyms (e.g. "ups" -> "U-P-S")
        const SPOKEN_OVERRIDE_MAP: Record<string, string> = {
          ups: "upps",
          lol: "loll",
          lolz: "lolls",
          lols: "lolls",
          rofl: "roffle",
          asap: "a-sap",
        };
        if (SPOKEN_OVERRIDE_MAP[lowerClean]) {
          return SPOKEN_OVERRIDE_MAP[lowerClean];
        }
        if (
          /^[A-Z]{3,}$/.test(cleanWord) &&
          !["USA", "FBI", "CIA", "CEO", "BBC", "NYC", "DIY", "FAQ", "GDP", "DNA", "RNA", "CPU", "GPU", "API", "URL", "PDF", "VIP", "UFO", "ATM", "GPS"].includes(cleanWord)
        ) {
          return lowerClean;
        }
      }
      return rawText;
    },
    [lesson.language_code]
  );

  const fetchAndCacheTtsUrl = useCallback(
    async (
      text: string,
      rateParam: string,
      ttsText: string,
      options?: { timeoutMs?: number; voiceOverride?: string }
    ): Promise<string> => {
      const effectiveVoice = options?.voiceOverride || voiceId;
      const normKeyText = (ttsText || text).trim().toLowerCase();
      const cacheKey = `${effectiveVoice}::${rateParam}::${normKeyText}`;
      const mem = audioCacheRef.current.get(cacheKey);
      if (mem) return mem;

      const existingInFlight = ttsInFlightRef.current.get(cacheKey);
      if (existingInFlight) return existingInFlight;

      const work = (async (): Promise<string> => {
        const diskKey = `https://lektio-tts-cache.local/${encodeURIComponent(effectiveVoice)}/${encodeURIComponent(rateParam)}/${encodeURIComponent(normKeyText)}`;
        const cache = await getTtsDiskCache();
        if (cache) {
          try {
            const hit = await cache.match(diskKey);
            if (hit) {
              const blob = await hit.blob();
              const objUrl = URL.createObjectURL(blob);
              audioCacheRef.current.set(cacheKey, objUrl);
              return objUrl;
            }
          } catch {
            // ignore cache read errors
          }
        }

        const ctrl = options?.timeoutMs ? new AbortController() : null;
        const timer =
          ctrl && options?.timeoutMs
            ? setTimeout(() => ctrl.abort(), options.timeoutMs)
            : null;
        try {
          const res = await fetch("/api/tts", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            signal: ctrl?.signal,
            body: JSON.stringify({
              text: ttsText,
              lang: lesson.language_code,
              voice: effectiveVoice,
              rate: rateParam,
            }),
          });
          if (!res.ok) throw new Error("TTS failed");
          const blob = await res.blob();
          const objUrl = URL.createObjectURL(blob);
          audioCacheRef.current.set(cacheKey, objUrl);

          if (cache) {
            void cache
              .put(diskKey, new Response(blob, { headers: { "Content-Type": "audio/mpeg" } }))
              .catch(() => {});
          }
          return objUrl;
        } finally {
          if (timer) clearTimeout(timer);
        }
      })().finally(() => {
        ttsInFlightRef.current.delete(cacheKey);
      });

      ttsInFlightRef.current.set(cacheKey, work);
      return work;
    },
    [getTtsDiskCache, lesson.language_code, voiceId]
  );

  // Silent hover-prefetch (also reused by visible-page background pre-warmer)
  const prefetchWordTTS = useCallback(
    (rawText: string) => {
      const text = rawText.trim();
      if (!text || text.length > 48) return;
      const wordVoice = resolveTtsVoice(true);
      const ttsText = normalizeWordForTts(text, true);
      const cacheKey = `${wordVoice}::+0%::${ttsText.trim().toLowerCase()}`;
      if (
        audioCacheRef.current.has(cacheKey) ||
        ttsInFlightRef.current.has(cacheKey) ||
        ttsPrefetchingRef.current.has(cacheKey)
      ) {
        return;
      }
      if (ttsPrefetchingRef.current.size >= 8) return;
      ttsPrefetchingRef.current.add(cacheKey);
      void fetchAndCacheTtsUrl(text, "+0%", ttsText, {
        timeoutMs: 2500,
        voiceOverride: wordVoice,
      })
        .catch(() => {
          // silent background prefetch
        })
        .finally(() => {
          ttsPrefetchingRef.current.delete(cacheKey);
        });
    },
    [fetchAndCacheTtsUrl, normalizeWordForTts, resolveTtsVoice]
  );

  // Background pre-warmer: silently cache unknown & learning words in the current sentence first
  // (3-way low-priority audio-only concurrency; NEVER calls AI lookup or deducts quota).
  useEffect(() => {
    const pageSents = pages[pageIdx] ?? [];
    if (pageSents.length === 0) return;
    let cancelled = false;
    const wordVoice = resolveTtsVoice(true);
    const timer = setTimeout(() => {
      if (cancelled) return;
      const seen = new Set<string>();
      const queue: string[] = [];
      const activeSent = pageSents.find((s) => s.index === activeSentenceIdx);
      const orderedSents = activeSent
        ? [activeSent, ...pageSents.filter((s) => s.index !== activeSentenceIdx)]
        : pageSents;
      for (const s of orderedSents) {
        for (const tok of s.tokens) {
          if (!tok.isWordLike || tok.text.length > 48) continue;
          const lower = tok.text.trim().toLowerCase();
          if (!lower || seen.has(lower)) continue;
          const st = vocabMapRef.current[tok.normalized]?.status;
          // Prioritize blue (new) and learning (1-3) words the user is most likely to click
          if (st === 4 || st === 5 || st === -1) continue;
          const cacheKey = `${wordVoice}::+0%::${lower}`;
          if (
            audioCacheRef.current.has(cacheKey) ||
            ttsInFlightRef.current.has(cacheKey)
          ) {
            continue;
          }
          seen.add(lower);
          queue.push(tok.text.trim());
          if (queue.length >= 18) break;
        }
        if (queue.length >= 18) break;
      }
      if (queue.length === 0) return;

      let cursor = 0;
      const runWorker = async () => {
        while (!cancelled && cursor < queue.length) {
          const word = queue[cursor++];
          if (!word) break;
          try {
            const ttsWord = normalizeWordForTts(word, true);
            await fetchAndCacheTtsUrl(word, "+0%", ttsWord, {
              timeoutMs: 2500,
              voiceOverride: wordVoice,
            });
          } catch {
            // silent pre-warm miss
          }
        }
      };
      void Promise.all([runWorker(), runWorker(), runWorker()]);
    }, 300);

    return () => {
      cancelled = true;
      clearTimeout(timer);
    };
  }, [activeSentenceIdx, fetchAndCacheTtsUrl, lesson.id, normalizeWordForTts, pageIdx, pages, resolveTtsVoice]);

  // Track tab visibility & top-visible sentence index in scroll mode for rolling-window prewarm.
  const [isTabVisible, setIsTabVisible] = useState(true);
  const [scrollAnchorIdx, setScrollAnchorIdx] = useState(0);

  useEffect(() => {
    if (typeof document === "undefined") return;
    const onVis = () => setIsTabVisible(document.visibilityState === "visible");
    onVis();
    document.addEventListener("visibilitychange", onVis);
    return () => document.removeEventListener("visibilitychange", onVis);
  }, []);

  useEffect(() => {
    if (mode === "page" || typeof window === "undefined") return;
    let rafId: number | null = null;
    const measureAnchor = () => {
      rafId = null;
      const nodes = document.querySelectorAll<HTMLElement>("[data-sentence-idx]");
      let bestIdx: number | null = null;
      for (const el of nodes) {
        const rect = el.getBoundingClientRect();
        if (rect.bottom > 80 && rect.top < window.innerHeight * 0.85) {
          const parsed = Number(el.dataset.sentenceIdx);
          if (Number.isFinite(parsed) && parsed >= 0) {
            bestIdx = parsed;
            break;
          }
        }
      }
      if (bestIdx !== null) {
        setScrollAnchorIdx((prev) => (prev === bestIdx ? prev : bestIdx));
      }
    };
    const onScroll = () => {
      if (rafId !== null) return;
      rafId = window.requestAnimationFrame(measureAnchor);
    };
    window.addEventListener("scroll", onScroll, { passive: true });
    onScroll();
    return () => {
      window.removeEventListener("scroll", onScroll);
      if (rafId !== null) window.cancelAnimationFrame(rafId);
    };
  }, [mode, lesson.id, sentences.length]);

  // Background AI lookup pre-warmer (rolling window): STRICTLY gated to paid (Pro/Lifetime/Admin)
  // or BYOK users so free users' daily lookup quota is NEVER burned silently.
  // - Page mode: current page (up to 14 words).
  // - Scroll mode: anchor sentence + next 10 sentences (up to 14 words).
  // Targets uncached blue words (0) + yellow learning words missing meaning (1-4), skipping autoIgnoredNames.
  useEffect(() => {
    const canSilentPrewarm =
      customAiCfg.lookupMode !== "dictionary" &&
      (isEffectivePaidPlan(profile.plan_tier, profile.plan_expires_at, profile.role) ||
        isCustomAiReady(customAiCfg));
    if (!canSilentPrewarm || !isTabVisible) return;

    let windowSents = [] as typeof sentences;
    if (mode === "page") {
      const pageSents = pages[pageIdx] ?? [];
      if (pageSents.length === 0) return;
      const startPos = pageSents.findIndex((s) => s.index === activeSentenceIdx);
      windowSents =
        startPos > 0
          ? [...pageSents.slice(startPos), ...pageSents.slice(0, startPos)]
          : pageSents;
    } else {
      if (sentences.length === 0) return;
      const anchor =
        Boolean(playingKey) && activeSentenceIdx >= 0
          ? activeSentenceIdx
          : Math.max(0, scrollAnchorIdx);
      const startPos = sentences.findIndex((s) => s.index >= anchor);
      const resolvedStart = startPos >= 0 ? startPos : 0;
      windowSents = sentences.slice(resolvedStart, resolvedStart + 11);
    }
    if (windowSents.length === 0) return;

    let cancelled = false;
    let rateLimited = false;
    const ctrl = new AbortController();
    const timer = setTimeout(() => {
      if (cancelled) return;
      const targetLookupLocale =
        lookupLocaleOverride || getEffectiveTranslationLocale(profile, lesson.language_code);
      const lang = lesson.language_code;
      const seen = new Set<string>();
      const cachedClassL: string[] = [];
      const queue: { term: string; norm: string; sentenceText: string }[] = [];

      for (const sent of windowSents) {
        for (const tok of sent.tokens) {
          if (!tok.isWordLike || tok.text.length > 40) continue;
          const norm = tok.normalized;
          if (
            !norm ||
            seen.has(norm) ||
            autoIgnoredNames.has(norm) ||
            lessonProperNounTermsRef.current.has(norm)
          ) {
            continue;
          }
          const existing = vocabMapRef.current[norm];
          const isBlue = !existing || existing.status === 0;
          const isYellowMissingMeaning =
            Boolean(existing) &&
            existing.status >= 1 &&
            existing.status <= 4 &&
            !String(existing.meaning || "").trim();
          if (!isBlue && !isYellowMissingMeaning) continue;
          const cached = getCachedLookup(lang, norm, sent.text, targetLookupLocale);
          if (cached && cached.source === "ai") {
            if (isClassLLookupResult(cached)) cachedClassL.push(norm);
            continue;
          }
          seen.add(norm);
          queue.push({ term: tok.text.trim(), norm, sentenceText: sent.text });
          if (queue.length >= 14) break;
        }
        if (queue.length >= 14) break;
      }
      if (cachedClassL.length > 0) {
        setLessonProperNounState((prev) => {
          const base =
            prev.lessonId === lesson.id ? prev.terms : EMPTY_PROPER_NOUN_SET;
          let changed = false;
          for (const n of cachedClassL) {
            if (!base.has(n)) {
              changed = true;
              break;
            }
          }
          if (!changed) {
            return prev.lessonId === lesson.id
              ? prev
              : { lessonId: lesson.id, terms: base };
          }
          const next = new Set(base);
          for (const n of cachedClassL) next.add(n);
          return { lessonId: lesson.id, terms: next };
        });
      }
      if (queue.length === 0) return;

      const aiReady = isCustomAiReady(customAiCfg);
      const promptTemplate = resolveActivePromptTemplate(customAiCfg);
      let cursor = 0;
      const runWorker = async () => {
        while (!cancelled && !rateLimited && cursor < queue.length) {
          const item = queue[cursor++];
          if (!item) break;
          try {
            const res = await fetch("/api/lookup", {
              method: "POST",
              headers: { "Content-Type": "application/json" },
              signal: ctrl.signal,
              body: JSON.stringify({
                term: item.term,
                sentence: item.sentenceText,
                targetLang: lang,
                uiLocale: targetLookupLocale,
                mode: "ai",
                lookupMode: "ai",
                promptTemplate,
                customAi: aiReady
                  ? {
                      baseUrl: customAiCfg.baseUrl,
                      apiKey: customAiCfg.apiKey,
                      model: customAiCfg.model,
                      promptTemplate,
                    }
                  : undefined,
              }),
            });
            if (res.status === 429) {
              rateLimited = true;
              break;
            }
            if (!res.ok || cancelled) continue;
            const data: LookupResult = await res.json();
            if (isClassLLookupResult(data)) {
              markLessonProperNoun(item.norm);
            }
            if (data.source === "ai" && data.meaning) {
              setCachedLookup(lang, item.norm, item.sentenceText, targetLookupLocale, data);
            }
          } catch {
            // silent background pre-warm miss
          }
          if (!cancelled && !rateLimited && cursor < queue.length) {
            await new Promise<void>((r) => setTimeout(r, 250));
          }
        }
      };
      void Promise.all([runWorker(), runWorker()]);
    }, 450);

    return () => {
      cancelled = true;
      clearTimeout(timer);
      ctrl.abort();
    };
  }, [
    activeSentenceIdx,
    autoIgnoredNames,
    customAiCfg,
    isTabVisible,
    lesson.id,
    lesson.language_code,
    lookupLocaleOverride,
    mode,
    pageIdx,
    pages,
    playingKey,
    profile,
    scrollAnchorIdx,
    sentences,
  ]);

  const playNativeTTS = useCallback(
    async (
      text: string,
      key: string,
      options?: { slow?: boolean; allowLoop?: boolean; sentenceIndex?: number }
    ) => {
      stopAudio();
      const myReqId = ++audioReqIdRef.current;
      const rateParam = options?.slow ? "-15%" : "+0%";
      const isWordAudio = !options?.allowLoop && typeof options?.sentenceIndex !== "number";
      const effectiveVoice = resolveTtsVoice(isWordAudio || key.startsWith("word-"));
      const ttsText = normalizeWordForTts(text, key.startsWith("word-"));
      const cacheKey = `${effectiveVoice}::${rateParam}::${ttsText.trim().toLowerCase()}`;

      try {
        let url = audioCacheRef.current.get(cacheKey);
        if (!url) {
          setAudioLoadingKey(key);
          url = await fetchAndCacheTtsUrl(text, rateParam, ttsText, {
            timeoutMs: isWordAudio ? 1500 : undefined,
            voiceOverride: effectiveVoice,
          });
          if (audioReqIdRef.current !== myReqId) return;
          setAudioLoadingKey(null);
        }

        if (audioReqIdRef.current !== myReqId) return;
        const audio = new Audio(url);
        applySoftAudioGain(audio, isWordAudio ? wordVolume : 1.0);
        audio.playbackRate = options?.slow
          ? 0.8
          : isWordAudio
            ? 1.02
            : Math.max(0.75, playbackRate);
        const pitchEl = audio as HTMLAudioElement & {
          preservesPitch?: boolean;
          mozPreservesPitch?: boolean;
          webkitPreservesPitch?: boolean;
        };
        pitchEl.preservesPitch = true;
        pitchEl.mozPreservesPitch = true;
        pitchEl.webkitPreservesPitch = true;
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
          // Auto-advance continuous sentence playback + smooth scroll tracking (disabled in Sentence Mode)
          if (
            modeRef.current !== "sentence" &&
            options?.allowLoop &&
            autoAdvanceRef.current &&
            typeof options.sentenceIndex === "number" &&
            options.sentenceIndex + 1 < sentences.length
          ) {
            const nextIdx = options.sentenceIndex + 1;
            const nextSentence = sentences[nextIdx];
            setActiveSentenceIdx(nextIdx);
            playNativeTTS(nextSentence.text, `sent-${nextIdx}`, {
              allowLoop: true,
              sentenceIndex: nextIdx,
            });
            return;
          }
          setPlayingKey(null);
          setAudioCurrentTime(0);
        };
        audio.onerror = () => {
          if (audioRef.current === audio) stopAudio();
        };
        await audio.play();
      } catch {
        if (audioReqIdRef.current !== myReqId) return;
        if (audioRef.current) {
          const prevAudio = audioRef.current;
          prevAudio.onended = null;
          prevAudio.onerror = null;
          prevAudio.onloadedmetadata = null;
          prevAudio.ontimeupdate = null;
          prevAudio.pause();
          audioRef.current = null;
        }
        setAudioLoadingKey(null);
        setPlayingKey(null);
        if (typeof window !== "undefined" && "speechSynthesis" in window) {
          const utter = new SpeechSynthesisUtterance(text);
          utter.lang = langConfig.bcp47;
          utter.volume = isWordAudio ? Math.min(1, Math.max(0.2, wordVolume)) : 1.0;
          utter.rate = options?.slow ? 0.8 : isWordAudio ? 1.02 : Math.max(0.75, playbackRate);
          window.speechSynthesis.cancel();
          window.speechSynthesis.speak(utter);
        }
      }
    },
    [fetchAndCacheTtsUrl, langConfig.bcp47, normalizeWordForTts, playbackRate, resolveTtsVoice, sentences, stopAudio, wordVolume]
  );

  type ContextLookupMode = "fast" | "ai";

  function applyLookupResultToUi(data: LookupResult) {
    setLookupMeta(data);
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
    mode: ContextLookupMode = "ai",
    options?: { forceRefresh?: boolean; hadVocabBeforeClick?: boolean }
  ) {
    const targetLookupLocale =
      overrideLocale ||
      lookupLocaleOverride ||
      getEffectiveTranslationLocale(profile, lesson.language_code);
    const norm = normalizeTerm(term);
    const lang = lesson.language_code;
    const forceRefresh = Boolean(options?.forceRefresh);
    const effectiveMode: ContextLookupMode = "ai";

    const isAutoBridge =
      !overrideLocale && !lookupLocaleOverride && !profile.translation_locales?.[lang];
    const bridgeRec = isAutoBridge ? recommendTranslationLocale(profile, lang) : null;
    const bridgeFallbackLocale =
      bridgeRec?.mode === "bridge" && profile.ui_locale && profile.ui_locale !== targetLookupLocale
        ? profile.ui_locale
        : undefined;

    // 0ms path: client memory / sessionStorage AI cache hit → instant paint, zero network.
    if (!forceRefresh && norm) {
      const cached = getCachedLookup(lang, norm, sentenceText, targetLookupLocale);
      const cachedEffectiveLocale = cached?.resolvedLocale || targetLookupLocale;
      const isCachedZh = cachedEffectiveLocale.toLowerCase().startsWith("zh");
      const isValidFallbackHit =
        Boolean(bridgeFallbackLocale) && cachedEffectiveLocale === bridgeFallbackLocale;
      const hasHan = (s?: string | null) => /[\u4e00-\u9fff]/.test(s || "");
      const isCachedDirtyEn =
        !isCachedZh &&
        isDefinitionStyleEnGloss(cached?.meaning || "", term.trim().includes(" "));
      const isCachedLangMismatch =
        Boolean(cached) &&
        ((!isCachedZh &&
          (hasHan(cached?.meaning) || hasHan(cached?.grammarNote))) ||
          (isCachedZh && Boolean(cached?.meaning) && !hasHan(cached?.meaning)) ||
          (cachedEffectiveLocale !== targetLookupLocale && !isValidFallbackHit));
      if (
        cached &&
        cached.source === "ai" &&
        !V34_GRAMMAR_JARGON.test(cached.meaning || "") &&
        !isCachedDirtyEn &&
        !isCachedLangMismatch
      ) {
        lookupReqIdRef.current += 1; // cancel any older in-flight request
        setLookupLoading(false);
        setLookupPhase("idle");
        applyLookupResultToUi(cached);
        if (norm && isClassLLookupResult(cached)) {
          markLessonProperNoun(norm);
          const existedBefore =
            options?.hadVocabBeforeClick ??
            Boolean(vocabMapRef.current[norm] && vocabMapRef.current[norm].status !== 0);
          if (!existedBefore) {
            revertOptimisticClassLVocab(norm, false);
          }
          if (pendingLookupTimerRef.current) {
            clearTimeout(pendingLookupTimerRef.current);
            pendingLookupTimerRef.current = null;
          }
          if (activeLookupSessionRef.current?.normalized === norm) {
            activeLookupSessionRef.current.resolvedByButton = true;
            setLookupSessionFriction(0);
          }
        } else if (norm && !term.trim().includes(" ") && cached.meaning?.trim()) {
          const existingItem = vocabMapRef.current[norm];
          if (!existingItem || existingItem.status === 0) {
            recordLookupBlindspotSignal(profile.id, lang, norm);
            const writeSeq = nextVocabWriteSeq(norm);
            const noteText = typeof cached.grammarNote === "string" ? cached.grammarNote.trim() : "";
            if (noteText) writeSavedVocabNote(norm, noteText, targetLookupLocale);
            upsertVocabItem(profile.id, {
              language_code: lang,
              term,
              normalized_term: norm,
              is_phrase: false,
              status: 1,
              meaning: cached.meaning.trim(),
              phonetic: (cached.phonetic || existingItem?.phonetic || "").trim(),
              context_sentence: sentenceText,
            })
              .then((saved) => {
                if (vocabWriteSeqRef.current.get(norm) !== writeSeq) return;
                setVocabMap((prev) => ({ ...prev, [saved.normalized_term]: saved }));
                markV2UpgradedTerms(profile.id, lang, [norm]);
              })
              .catch(() => {});
          }
        }
        return;
      }
    }

    const reqId = ++lookupReqIdRef.current;
    setLookupPhase(effectiveMode);
    setLookupLoading(true);
    const isZhUi = String(profile.ui_locale || "").toLowerCase().startsWith("zh");
    const useDictOnly = customAiCfg.lookupMode === "dictionary";
    const sendAi = true;
    const isMultiWordPhrase = term.trim().includes(" ");
    void mode;

    const aiReady = sendAi && !useDictOnly && isCustomAiReady(customAiCfg);
    const basePayload = {
      term,
      sentence: sentenceText,
      targetLang: lang,
      uiLocale: targetLookupLocale,
      fallbackLocale: bridgeFallbackLocale,
      bridgeLangCode: bridgeFallbackLocale ? bridgeRec?.bridgeLangCode : undefined,
      bridgeRating: bridgeFallbackLocale ? bridgeRec?.bridgeRating : undefined,
      noCache: forceRefresh || undefined,
      promptTemplate: sendAi && !useDictOnly ? resolveActivePromptTemplate(customAiCfg) : undefined,
      customAi: aiReady
        ? {
            baseUrl: customAiCfg.baseUrl,
            apiKey: customAiCfg.apiKey,
            model: customAiCfg.model,
            promptTemplate: resolveActivePromptTemplate(customAiCfg),
          }
        : undefined,
    };

    const postLookup = async (
      payload: Record<string, unknown>,
      timeoutMs: number
    ): Promise<Response> => {
      const controller = new AbortController();
      const timer = window.setTimeout(() => controller.abort(), timeoutMs);
      try {
        return await fetch("/api/lookup", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(payload),
          signal: controller.signal,
        });
      } finally {
        window.clearTimeout(timer);
      }
    };

    const tryDictFallback = async (): Promise<boolean> => {
      if (useDictOnly || lookupReqIdRef.current !== reqId) return false;
      try {
        const fbRes = await postLookup(
          {
            term,
            sentence: sentenceText,
            targetLang: lang,
            uiLocale: targetLookupLocale,
            mode: "dictionary",
            lookupMode: "dictionary",
          },
          8000
        );
        if (lookupReqIdRef.current !== reqId || !fbRes.ok) return false;
        const fbData: LookupResult = await fbRes.json();
        if (lookupReqIdRef.current !== reqId) return false;
        if (fbData?.meaning && fbData.meaning.trim()) {
          // Display fallback meaning immediately without writing to user_vocab or overwriting AI cache.
          applyLookupResultToUi({
            ...fbData,
            source: "dictionary",
            mode: "fast",
            cached: false,
          });
          return true;
        }
      } catch {
        // Fallback best-effort only.
      }
      return false;
    };

    try {
      const primaryPayload: Record<string, unknown> = {
        ...basePayload,
        mode: useDictOnly ? "dictionary" : effectiveMode,
        lookupMode: useDictOnly ? "dictionary" : "ai",
      };

      let res: Response | null = null;
      let lastNetworkError = false;
      for (let attempt = 0; attempt < 2; attempt++) {
        try {
          res = await postLookup(primaryPayload, 12000);
          lastNetworkError = false;
        } catch {
          res = null;
          lastNetworkError = true;
        }
        if (lookupReqIdRef.current !== reqId) return;
        const shouldRetry =
          attempt === 0 &&
          (lastNetworkError || (res !== null && res.status >= 500));
        if (!shouldRetry) break;
        await new Promise((resolve) => window.setTimeout(resolve, 300));
        if (lookupReqIdRef.current !== reqId) return;
      }

      if (!res) {
        const usedFallback = await tryDictFallback();
        if (!usedFallback && lookupReqIdRef.current === reqId) {
          showToast(
            isZhUi
              ? "查词请求超时或网络抖动，请稍后重试"
              : "Lookup timed out or network failed, please retry"
          );
        }
        return;
      }

      if (!res.ok) {
        let errMessage = "";
        try {
          const errBody = (await res.json()) as {
            error?: string;
            message?: string;
            quotaReached?: boolean;
          };
          errMessage = String(errBody?.error || errBody?.message || "").trim();
        } catch {
          // Non-JSON error response.
        }
        if (res.status === 429) {
          showToast(
            errMessage ||
              (isZhUi
                ? "今日查词额度已达上限或请求过于频繁，请稍后再试"
                : "Lookup rate limit or daily quota reached. Please try again later.")
          );
          return;
        }
        const usedFallback = await tryDictFallback();
        if (lookupReqIdRef.current === reqId) {
          if (res.status === 401 || res.status === 403) {
            showToast(
              errMessage ||
                (isZhUi ? "登录状态已失效，请重新登录后再试" : "Session expired. Please sign in again.")
            );
          } else if (!usedFallback) {
            showToast(
              errMessage ||
                (isZhUi
                  ? `查词服务暂时异常 (${res.status})，请稍后重试`
                  : `Lookup failed (${res.status}), please try again`)
            );
          }
        }
        return;
      }

      const data: LookupResult = await res.json();
      if (lookupReqIdRef.current !== reqId) return;
      const isClassL = isClassLLookupResult(data);
      const hasMeaning = Boolean(data.meaning && data.meaning.trim());
      if (!hasMeaning && !isClassL) {
        const usedFallback = await tryDictFallback();
        if (usedFallback) return;
      }

      applyLookupResultToUi(data);
      // Cache in memory + sessionStorage (AI entries are never downgraded by dict results)
      if (norm && hasMeaning) setCachedLookup(lang, norm, sentenceText, targetLookupLocale, data);

      if (isClassL && norm) {
        markLessonProperNoun(norm);
        const existedBefore =
          options?.hadVocabBeforeClick ??
          Boolean(vocabMapRef.current[norm] && vocabMapRef.current[norm].status !== 0);
        if (!existedBefore) {
          revertOptimisticClassLVocab(norm, false);
        }
        if (pendingLookupTimerRef.current) {
          clearTimeout(pendingLookupTimerRef.current);
          pendingLookupTimerRef.current = null;
        }
        if (activeLookupSessionRef.current?.normalized === norm) {
          activeLookupSessionRef.current.resolvedByButton = true;
          setLookupSessionFriction(0);
        }
      }

      // Auto-save AI-backed explanations (fresh AI success, or an AI result served from
      // lookup_cache / client cache) to user_vocab + notes, upgrading blue → yellow Status 1.
      // Plain fast dictionary lookups stay lightweight and never touch user_vocab.
      const aiBacked = data.source === "ai" && (sendAi || data.cached === true);
      if (aiBacked && !isClassL && !isMultiWordPhrase && hasMeaning) {
        // Real-time blindspot signal for normal readers (>=3 distinct hits auto-promotes domain)
        if (norm) recordLookupBlindspotSignal(profile.id, lang, norm);
        // [#9] Never let a late lookup overwrite an Ignored (-1) word or a newer manual write.
        const existingItem = vocabMapRef.current[norm];
        if (existingItem?.status === -1) return;
        const writeSeq = nextVocabWriteSeq(norm);
        const nextStatus: VocabStatus =
          existingItem && existingItem.status >= 1 && existingItem.status <= 5
            ? existingItem.status
            : 1;
        const noteText = typeof data.grammarNote === "string" ? data.grammarNote.trim() : "";
        if (noteText || forceRefresh) writeSavedVocabNote(norm, noteText, targetLookupLocale);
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
            if (vocabWriteSeqRef.current.get(norm) !== writeSeq) return;
            setVocabMap((prev) => ({ ...prev, [saved.normalized_term]: saved }));
            markV2UpgradedTerms(profile.id, lang, [norm]);
          })
          .catch(() => {});
      }
    } catch {
      const usedFallback = await tryDictFallback();
      if (!usedFallback && lookupReqIdRef.current === reqId) {
        showToast(
          isZhUi ? "网络异常，暂未获取到释义" : "Network error, failed to load definition"
        );
      }
    } finally {
      if (lookupReqIdRef.current === reqId) {
        setLookupLoading(false);
        setLookupPhase("idle");
      }
    }
  }

  function handleRunAiLookup() {
    if (!selectedToken) return;
    void runContextualLookup(
      selectedToken.token.text,
      selectedToken.sentenceText,
      undefined,
      "ai",
      { forceRefresh: true }
    );
  }

  function handleRefreshDictionary() {
    if (!selectedToken) return;
    void runContextualLookup(
      selectedToken.token.text,
      selectedToken.sentenceText,
      undefined,
      "ai",
      { forceRefresh: true }
    );
  }

  // Cancel pending < 0.8s tap-debounce lookup if popup closes immediately
  useEffect(() => {
    if (!selectedToken) {
      if (pendingLookupTimerRef.current) {
        clearTimeout(pendingLookupTimerRef.current);
        pendingLookupTimerRef.current = null;
      }
      activeLookupSessionRef.current = null;
    }
  }, [selectedToken]);

  async function handleSelectWord(
    token: WordToken,
    sentenceText: string,
    isPhrase = false,
    anchor?: { x: number; y: number; bottom?: number },
    tokenIdx?: number,
    endTokenIdx?: number
  ) {
    if (!token.isWordLike) return;
    lastActivityAtRef.current = Date.now();
    if (typeof document !== "undefined" && document.visibilityState === "visible") {
      isWindowVisibleRef.current = true;
      isWindowFocusedRef.current = true;
      resumePageDwellSegment(Date.now());
    }
    // Clicking the exact same already-open word keeps the popup anchored & skips re-mount flicker; just replay audio.
    if (
      !isPhrase &&
      inlineAnchor &&
      selectedToken &&
      !selectedToken.isPhrase &&
      selectedToken.token.normalized === token.normalized &&
      selectedToken.token.sentenceIndex === token.sentenceIndex &&
      selectedToken.tokenIdx === tokenIdx &&
      selectedToken.endTokenIdx === (endTokenIdx ?? tokenIdx)
    ) {
      playNativeTTS(token.text, `word-${token.normalized}`);
      return;
    }
    if (ytPlayerRef.current && !ytPlayerRef.current.isPaused()) {
      ytPausedByPopupRef.current = true;
      ytPlayerRef.current.pause();
    }
    lookupReqIdRef.current += 1;
    if (!isPhrase) setActivePhraseSpan(null);
    setSelectedToken({
      token,
      sentenceText,
      isPhrase,
      tokenIdx,
      endTokenIdx: endTokenIdx ?? tokenIdx,
    });
    setActiveSentenceIdx(token.sentenceIndex);

    // Lektio 2.0 atomic lookup session with 2.0s tap debounce (+ 12h per-word auto-relapse cooldown):
    // - Close < 2.0s (e.g. checking pronunciation or a quick glance): 0 friction, no status drop.
    // - Dwell >= 2.0s without clicking a button: gentle 0.5 friction + at most 1-step decay per 12h
    //   for familiar words, or 1.0 friction for unknown/learning-1 words or repeated audio replays.
    if (pendingLookupTimerRef.current) {
      clearTimeout(pendingLookupTimerRef.current);
    }
    const tappedNorm = token.normalized;
    const tappedExisting = vocabMap[tappedNorm];
    activeLookupSessionRef.current = {
      normalized: tappedNorm,
      prevItem: tappedExisting,
      prevStatus: tappedExisting?.status ?? 0,
      recordedFriction: 0,
      alreadyInChunkSet: chunkLookedUpSetRef.current.has(tappedNorm),
      autoRelapsed: false,
      appliedNudgeDelta: 0,
      pronunciationReplays: 0,
      resolvedByButton: false,
      openedAt: Date.now(),
    };
    if (lessonProperNounTermsRef.current.has(tappedNorm)) {
      activeLookupSessionRef.current.resolvedByButton = true;
    } else {
      pendingLookupTimerRef.current = setTimeout(() => {
        pendingLookupTimerRef.current = null;
        const session = activeLookupSessionRef.current;
        if (!session || session.normalized !== tappedNorm || session.resolvedByButton) return;
        if (lessonProperNounTermsRef.current.has(tappedNorm)) return;
        lessonLookedUpSetRef.current.add(tappedNorm);
        const isGentleFamiliarSlip = session.prevStatus >= 2 && session.pronunciationReplays === 0;
        setLookupSessionFriction(isGentleFamiliarSlip ? 0.5 : 1.0);
        applyGentleAutoRelapseIfNeeded("dwell");
      }, 2000);
    }

    sendReadingEvent({
      event_type: "lookup",
      lesson_id: lesson.id,
      lang: lesson.language_code,
      session_id: readingSessionIdRef.current,
      page_idx: pageIdx,
      payload: { is_phrase: Boolean(isPhrase) },
    });

    // Always open V3.5 inline capsule / mobile dvh bottom sheet (never a fixed right sidebar)
    setInlineAnchor(
      anchor ?? {
        x: typeof window !== "undefined" ? window.innerWidth / 2 : 360,
        y: typeof window !== "undefined" ? window.innerHeight * 0.35 : 220,
        bottom: typeof window !== "undefined" ? window.innerHeight * 0.35 + 28 : 248,
      }
    );

    const existing = vocabMap[token.normalized];
    const hadVocabBeforeClick = Boolean(existing && existing.status !== 0);
    const targetLocale =
      lookupLocaleOverride || getEffectiveTranslationLocale(profile, lesson.language_code);
    const isTargetZh = targetLocale.toLowerCase().startsWith("zh");
    const hasChineseChars = (s?: string | null) => /[\u4e00-\u9fff]/.test(s || "");
    const isMeaningLangMismatch =
      Boolean(existing?.meaning) &&
      ((isTargetZh && !hasChineseChars(existing!.meaning)) ||
        (!isTargetZh && hasChineseChars(existing!.meaning)));
    const hasLegacyEnglishDict =
      Boolean(existing?.meaning) &&
      (/^(?:proper noun|noun|verb|adj|adv|pron|prep)\s*:/i.test(existing!.meaning.trim()) ||
        /核心义|[|｜]\s*█/.test(existing!.meaning) ||
        V34_GRAMMAR_JARGON.test(existing!.meaning) ||
        isMeaningLangMismatch);

    const savedMeaning = existing?.meaning && !hasLegacyEnglishDict ? existing.meaning : "";
    const rawCached = getCachedLookup(
      lesson.language_code,
      token.normalized,
      sentenceText,
      targetLocale
    );
    const rawCachedLocale = rawCached?.resolvedLocale || targetLocale;
    const isRawCachedZh = rawCachedLocale.toLowerCase().startsWith("zh");
    const allowBridgeFallback =
      !lookupLocaleOverride &&
      !profile.translation_locales?.[lesson.language_code] &&
      rawCachedLocale === profile.ui_locale;
    const isCachedLangMismatch =
      Boolean(rawCached) &&
      ((!isRawCachedZh &&
        (hasChineseChars(rawCached?.meaning) || hasChineseChars(rawCached?.grammarNote))) ||
        (isRawCachedZh && Boolean(rawCached?.meaning) && !hasChineseChars(rawCached?.meaning)) ||
        (rawCachedLocale !== targetLocale && !allowBridgeFallback));
    const cachedResult =
      rawCached?.source === "ai" &&
      !V34_GRAMMAR_JARGON.test(rawCached.meaning || "") &&
      !(!isRawCachedZh && isDefinitionStyleEnGloss(rawCached.meaning || "", token.text.trim().includes(" "))) &&
      !isCachedLangMismatch
        ? rawCached
        : null;

    const rawSavedNote = isMeaningLangMismatch
      ? ""
      : readSavedVocabNote(token.normalized, targetLocale);
    const savedNote =
      !isTargetZh && hasChineseChars(rawSavedNote) ? "" : rawSavedNote;
    setLookupMeta(cachedResult ?? null);
    setMeaningInput(savedMeaning || cachedResult?.meaning || "");
    setPhoneticInput(existing?.phonetic || cachedResult?.phonetic || "");
    setGrammarNote(cachedResult?.grammarNote || savedNote || "");
    setLookupDictionaries([]);
    setLookupSource(cachedResult?.source ?? null);
    setLookupPhase("idle");
    setLookupLoading(false);

    playNativeTTS(token.text, `word-${token.normalized}`);
    if (isClassLLookupResult(cachedResult)) {
      markLessonProperNoun(token.normalized);
      if (!hadVocabBeforeClick) {
        revertOptimisticClassLVocab(token.normalized, false);
      }
      if (pendingLookupTimerRef.current) {
        clearTimeout(pendingLookupTimerRef.current);
        pendingLookupTimerRef.current = null;
      }
      if (activeLookupSessionRef.current?.normalized === token.normalized) {
        activeLookupSessionRef.current.resolvedByButton = true;
        setLookupSessionFriction(0);
      }
    } else if (
      !isPhrase &&
      !hadVocabBeforeClick &&
      cachedResult &&
      cachedResult.meaning?.trim() &&
      vocabMapRef.current[token.normalized]?.status !== -1
    ) {
      // Cached/pre-warmed blue word: still auto-upgrade to Level 1 just like fresh AI lookups
      recordLookupBlindspotSignal(profile.id, lesson.language_code, token.normalized);
      const writeSeq = nextVocabWriteSeq(token.normalized);
      const noteText = typeof cachedResult.grammarNote === "string" ? cachedResult.grammarNote.trim() : "";
      if (noteText) writeSavedVocabNote(token.normalized, noteText, targetLocale);
      upsertVocabItem(profile.id, {
        language_code: lesson.language_code,
        term: token.text,
        normalized_term: token.normalized,
        is_phrase: false,
        status: 1,
        meaning: cachedResult.meaning.trim(),
        phonetic: (cachedResult.phonetic || existing?.phonetic || "").trim(),
        context_sentence: sentenceText,
      })
        .then((saved) => {
          if (vocabWriteSeqRef.current.get(token.normalized) !== writeSeq) return;
          setVocabMap((prev) => ({ ...prev, [saved.normalized_term]: saved }));
          markV2UpgradedTerms(profile.id, lesson.language_code, [token.normalized]);
        })
        .catch(() => {});
    }
    // If we already have both meaning and V3.5 note/cache, stop at 0ms.
    // Otherwise (e.g. legacy LingQ-imported word with only a 2-char meaning), silently enrich V3.5 details in background just like the YouTube extension.
    if (cachedResult || (savedMeaning && savedNote)) {
      return;
    }
    await runContextualLookup(token.text, sentenceText, undefined, "ai", {
      hadVocabBeforeClick,
    });
  }

  // Compute next word / smart chunk candidate for MWE "+ 合并" button (never hijacks native selection)
  const nextWordCandidate = useMemo(() => {
    if (!selectedToken || selectedToken.tokenIdx === undefined) return null;
    const sent = sentences.find((s) => s.index === selectedToken.token.sentenceIndex);
    if (!sent) return null;
    const startIdx = selectedToken.tokenIdx;
    const currentEnd = selectedToken.endTokenIdx ?? startIdx;

    // Lektio 2.0 Smart Chunk Snap: when a single word sits inside a known fixed expression, offer 1-tap full chunk
    if (!selectedToken.isPhrase && currentEnd === startIdx) {
      const chunkMatch = detectSmartChunk(sent.text, selectedToken.token.text, lesson.language_code);
      if (chunkMatch) {
        const chunkWords = chunkMatch.canonical.split(/\s+/).filter(Boolean);
        const wordIdxs: number[] = [];
        for (let i = 0; i < sent.tokens.length; i++) {
          if (sent.tokens[i].isWordLike) wordIdxs.push(i);
        }
        const clickedPos = wordIdxs.indexOf(startIdx);
        if (clickedPos >= 0 && chunkWords.length >= 2) {
          for (let offset = 0; offset < chunkWords.length; offset++) {
            const seqStart = clickedPos - offset;
            const seqEnd = seqStart + chunkWords.length - 1;
            if (seqStart < 0 || seqEnd >= wordIdxs.length) continue;
            let allMatch = true;
            for (let k = 0; k < chunkWords.length; k++) {
              if (sent.tokens[wordIdxs[seqStart + k]].text.toLowerCase() !== chunkWords[k]) {
                allMatch = false;
                break;
              }
            }
            if (allMatch) {
              return {
                sentence: sent,
                startIdx: wordIdxs[seqStart],
                nextEndIdx: wordIdxs[seqEnd],
                nextWordText: chunkMatch.surface,
              };
            }
          }
        }
      }
    }

    const currentWordCount = sent.tokens
      .slice(startIdx, currentEnd + 1)
      .filter((tk) => tk.isWordLike).length;
    if (currentWordCount >= 5) return null;

    for (let j = currentEnd + 1; j < sent.tokens.length; j++) {
      const tk = sent.tokens[j];
      if (!tk.isWordLike) {
        // Stop across sentence-ending punctuation
        if (/[.!?。！？;；]/.test(tk.text)) return null;
        continue;
      }
      return {
        sentence: sent,
        startIdx,
        nextEndIdx: j,
        nextWordText: tk.text,
      };
    }
    return null;
  }, [selectedToken, sentences, lesson.language_code]);

  function handleMergeNextWord() {
    if (!nextWordCandidate || !inlineAnchor) return;
    const { sentence, startIdx, nextEndIdx } = nextWordCandidate;
    const mergedText = sentence.tokens
      .slice(startIdx, nextEndIdx + 1)
      .map((tk) => tk.text)
      .join("")
      .replace(/\s+/g, " ")
      .trim();
    if (!mergedText) return;
    setActivePhraseSpan({
      sentenceIndex: sentence.index,
      startTokenIdx: startIdx,
      endTokenIdx: nextEndIdx,
    });
    const phraseToken: WordToken = {
      text: mergedText,
      normalized: normalizeTerm(mergedText),
      isWordLike: true,
      sentenceIndex: sentence.index,
    };
    void handleSelectWord(phraseToken, sentence.text, true, inlineAnchor, startIdx, nextEndIdx);
  }

  const handleSaveStatus = useCallback(
    async (status: VocabStatus) => {
      if (!selectedToken) return;
      if (pendingLookupTimerRef.current) {
        clearTimeout(pendingLookupTimerRef.current);
        pendingLookupTimerRef.current = null;
      }
      // [#9] Cancel any in-flight contextual lookup so its late response cannot clobber this manual save.
      lookupReqIdRef.current += 1;
      setLookupLoading(false);
      setLookupPhase("idle");
      const { token, sentenceText, isPhrase } = selectedToken;
      const session = activeLookupSessionRef.current;
      const isSameSession = Boolean(session && session.normalized === token.normalized);
      if (isSameSession && session) {
        session.resolvedByButton = true;
      }
      // Always evaluate transition from the pre-lookup status if auto-relapse already fired in this popup
      const prevItem = isSameSession && session?.autoRelapsed ? session.prevItem : vocabMap[token.normalized];
      const nowIso = new Date().toISOString();
      const nextMeaning = status === -1 ? "" : meaningInput.trim();
      const nextPhonetic = status === -1 ? "" : phoneticInput.trim();

      // Lektio 2.0 atomic final-intent friction settlement (replaces timer friction; zero double-counting)
      const transition = prevItem
        ? applyManualStatusTransition(prevItem, status, nowIso)
        : null;
      let finalFriction = 0;
      if (status === -1) {
        finalFriction = 0;
      } else if (status === 5) {
        // Lingering >= 1.5s to read meanings before clicking K counts as light 0.5 confirmation friction
        finalFriction = isSameSession && session && Date.now() - session.openedAt >= 1500 ? 0.5 : 0;
      } else if (!prevItem || prevItem.status === 0) {
        finalFriction = 1.0;
      } else if (transition) {
        finalFriction = transition.eloFrictionWeight;
      }
      if (isSameSession) {
        setLookupSessionFriction(finalFriction);
      } else if (finalFriction > 0 && !chunkLookedUpSetRef.current.has(token.normalized)) {
        chunkLookedUpSetRef.current.add(token.normalized);
        chunkLookupsRef.current += finalFriction;
      }

      const nextSenses =
        status >= 1 && status <= 4 && nextMeaning
          ? upsertVocabSense(prevItem?.senses, {
              meaning: nextMeaning,
              ipa: nextPhonetic || undefined,
              context_sentence: sentenceText,
              seen_at: nowIso,
            })
          : prevItem?.senses;

      const optimistic: VocabItem = {
        ...(transition?.item ?? prevItem ?? {}),
        user_id: profile.id,
        language_code: lesson.language_code,
        term: token.text,
        normalized_term: token.normalized,
        is_phrase: Boolean(isPhrase),
        status,
        meaning: nextMeaning,
        phonetic: nextPhonetic,
        context_sentence: sentenceText,
        senses: nextSenses,
        first_seen_at: prevItem?.first_seen_at ?? nowIso,
        updated_at: nowIso,
      };

      // Instant optimistic UI update (0ms perceived latency; sync to DB in background)
      setVocabMap((prev) => ({ ...prev, [token.normalized]: optimistic }));

      // Calibrate continuous FSRS-6 familiarity to match manual status intent
      if (status >= 1 && status <= 5) {
        const calibrated = calibrateCardForManualStatus(
          profile.id,
          optimistic,
          status,
          fsrsCardsRef.current[token.normalized],
          new Date(nowIso)
        );
        fsrsCardsRef.current = { ...fsrsCardsRef.current, [token.normalized]: calibrated };
        setFsrsCardsMap((m) => ({ ...m, [token.normalized]: calibrated }));
        void putFsrsCard(calibrated).catch(() => undefined);
      }

      // Lektio 2.0 coins: 0 coins for blue-word click-to-known; GRADUATE_WORD for active 1..4 -> 5
      const prevStatus: VocabStatus = prevItem?.status ?? 0;
      const freqMult = getWordFrequencyMultiplier(token.normalized, lesson.language_code);
      let coinDelta = 0;
      if (prevStatus === 0 && status >= 1 && status <= 4) {
        coinDelta = LINGQ_COIN_RULES.CREATE_LINGQ * freqMult;
        setSessionLingqsCreated((c) => c + 1);
        recordDailyStat(profile.id, lesson.language_code, { lingqs_created: 1 });
      } else if (prevStatus >= 1 && prevStatus <= 3 && status > prevStatus && status <= 4) {
        coinDelta = LINGQ_COIN_RULES.LEVEL_UP_LINGQ * (status - prevStatus) * freqMult;
      } else if (prevStatus >= 1 && prevStatus <= 4 && status === 5) {
        coinDelta = LINGQ_COIN_RULES.GRADUATE_WORD * freqMult;
        recordDailyStat(profile.id, lesson.language_code, { lexemes_graduated: 1 });
      } else if (prevStatus !== 5 && status === 5) {
        coinDelta = LINGQ_COIN_RULES.MARK_KNOWN * freqMult;
      }
      if (coinDelta > 0) {
        setActivity(awardCoins(profile.id, lesson.language_code, coinDelta));
        setTodayStats(getTodayDailyStat(profile.id, lesson.language_code));
      }

      if (status === -1) {
        setInlineAnchor(null);
        setSelectedToken(null);
        setActivePhraseSpan(null);
        showToast(r.readerToastIgnored);
      } else {
        const saveLocale =
          lookupLocaleOverride || getEffectiveTranslationLocale(profile, lesson.language_code);
        writeSavedVocabNote(token.normalized, grammarNote, saveLocale);
        if (status === 5) {
          setInlineAnchor(null);
          setActivePhraseSpan(null);
          showToast(r.readerToastKnown);
        } else {
          showToast(`${t.saveWord} · ${status}`);
        }
      }

      const writeSeq = nextVocabWriteSeq(token.normalized);
      upsertVocabItem(profile.id, {
        language_code: lesson.language_code,
        term: token.text,
        normalized_term: token.normalized,
        is_phrase: Boolean(isPhrase),
        status,
        meaning: nextMeaning,
        phonetic: nextPhonetic,
        context_sentence: sentenceText,
        senses: optimistic.senses,
        natural_exposure_articles: optimistic.natural_exposure_articles,
        first_seen_at: optimistic.first_seen_at,
        graduated_at: optimistic.graduated_at,
        relapse_count: optimistic.relapse_count,
        next_review_at: optimistic.next_review_at,
      })
        .then((saved) => {
          if (vocabWriteSeqRef.current.get(token.normalized) !== writeSeq) return;
          setVocabMap((prev) => ({ ...prev, [saved.normalized_term]: saved }));
        })
        .catch(() => {
          if (vocabWriteSeqRef.current.get(token.normalized) !== writeSeq) return;
          setVocabMap((prev) => {
            const copy = { ...prev };
            if (prevItem) copy[token.normalized] = prevItem;
            else delete copy[token.normalized];
            return copy;
          });
          showToast(
            profile.ui_locale.startsWith("zh")
              ? "词义同步失败，已回滚"
              : "Failed to save word status, reverted"
          );
        });
    },
    [
      grammarNote,
      lesson.language_code,
      meaningInput,
      nextVocabWriteSeq,
      phoneticInput,
      profile.id,
      profile.ui_locale,
      r.readerToastIgnored,
      r.readerToastKnown,
      selectedToken,
      setLookupSessionFriction,
      showToast,
      t.saveWord,
      vocabMap,
      writeSavedVocabNote,
    ]
  );

  const resolveSentenceRange = useCallback(
    (idx: number, dur: number): { startSec: number; endSec: number } => {
      const boundEnd = audioClipEnd !== null ? Math.min(dur, audioClipEnd) : dur;
      const startSec = resolveTimeForSentence(
        idx,
        dur,
        sentenceAudioMap,
        effectiveAudioSyncCal,
        sentenceTimestamps
      );
      let endSec =
        idx + 1 < sentences.length
          ? resolveTimeForSentence(
              idx + 1,
              dur,
              sentenceAudioMap,
              effectiveAudioSyncCal,
              sentenceTimestamps
            )
          : boundEnd;
      if (sentenceTimestamps && sentenceTimestamps.length === sentences.length) {
        const ts = sentenceTimestamps[idx];
        const rawEnd =
          typeof ts?.endSec === "number" && Number.isFinite(ts.endSec)
            ? ts.endSec
            : typeof ts?.end === "number" && Number.isFinite(ts.end)
              ? ts.end
              : undefined;
        if (rawEnd !== undefined) {
          const calibratedEnd = Math.min(boundEnd, Math.max(audioClipStart, rawEnd + (effectiveAudioSyncCal.offsetSec || 0)));
          if (calibratedEnd > startSec + 0.15) {
            endSec = calibratedEnd;
          }
        }
      }
      if (endSec <= startSec + 0.15) {
        endSec = boundEnd;
      }
      return { startSec, endSec };
    },
    [audioClipEnd, audioClipStart, effectiveAudioSyncCal, sentenceAudioMap, sentenceTimestamps, sentences.length]
  );

  const playSingleSentence = useCallback(
    (targetIdx: number) => {
      const clamped = Math.max(0, Math.min(sentences.length - 1, targetIdx));
      const target = sentences[clamped];
      if (!target) return;
      setActiveSentenceIdx(clamped);

      slowReplayStopAtRef.current = null;
      if (slowReplayPrevRateRef.current !== null && chapterAudioRef.current) {
        chapterAudioRef.current.playbackRate = slowReplayPrevRateRef.current;
        slowReplayPrevRateRef.current = null;
      }
      setReplayingSlowSentence(false);

      const canSliceChapterAudio = Boolean(
        lesson.audio_url || (sentenceTimestamps && sentenceTimestamps.length === sentences.length)
      );
      if (canSliceChapterAudio && effectiveAudioUrl && chapterAudioRef.current) {
        const el = chapterAudioRef.current;
        const dur = Number.isFinite(el.duration) && el.duration > 0 ? el.duration : chapterDuration;
        if (audioRef.current) {
          audioRef.current.pause();
          setPlayingKey(null);
        }
        if (dur > 0) {
          const { startSec, endSec } = resolveSentenceRange(clamped, dur);
          el.playbackRate = Math.max(0.75, playbackRate);
          el.currentTime = startSec;
          setChapterCurrentTime(startSec);
          sentenceStopAtRef.current = endSec > startSec + 0.15 ? endSec : null;
          el.play().catch(() => {
            sentenceStopAtRef.current = null;
            playNativeTTS(target.text, `sent-${target.index}`, {
              allowLoop: false,
              sentenceIndex: target.index,
            });
          });
          return;
        }
      }

      if (!effectiveAudioUrl && youtubeVideoId && ytPlayerRef.current) {
        const p = ytPlayerRef.current;
        const dur = p.getDuration() || chapterDuration;
        if (audioRef.current) {
          audioRef.current.pause();
          setPlayingKey(null);
        }
        if (dur > 0) {
          const { startSec, endSec } = resolveSentenceRange(clamped, dur);
          p.setPlaybackRate(Math.max(0.75, playbackRate));
          p.seekTo(startSec);
          setChapterCurrentTime(startSec);
          sentenceStopAtRef.current = endSec > startSec + 0.15 ? endSec : null;
          p.play();
          return;
        }
      }

      if (chapterAudioRef.current && !chapterAudioRef.current.paused) {
        chapterAudioRef.current.pause();
      }
      sentenceStopAtRef.current = null;
      playNativeTTS(target.text, `sent-${target.index}`, {
        allowLoop: false,
        sentenceIndex: target.index,
      });
    },
    [chapterDuration, effectiveAudioUrl, lesson.audio_url, playbackRate, playNativeTTS, resolveSentenceRange, sentenceTimestamps, sentences, youtubeVideoId]
  );

  const togglePrimaryAudio = useCallback(() => {
    // YouTube IFrame primary audio control (when lesson has no MP3 audio_url)
    if (!effectiveAudioUrl && youtubeVideoId && ytPlayerRef.current) {
      const p = ytPlayerRef.current;
      if (!p.isPaused()) {
        sentenceStopAtRef.current = null;
        p.pause();
      } else {
        if (audioRef.current) {
          audioRef.current.pause();
          setPlayingKey(null);
        }
        if (mode === "sentence") {
          playSingleSentence(activeSentenceIdx);
        } else {
          sentenceStopAtRef.current = null;
          p.setPlaybackRate(Math.max(0.75, playbackRate));
          p.play();
        }
      }
      return;
    }

    // In Sentence Mode, strictly play/pause ONE sentence at a time and stop at its end
    if (mode === "sentence") {
      const canSliceChapterAudio = Boolean(
        lesson.audio_url || (sentenceTimestamps && sentenceTimestamps.length === sentences.length)
      );
      if (canSliceChapterAudio && effectiveAudioUrl && chapterAudioRef.current) {
        const el = chapterAudioRef.current;
        if (!el.paused) {
          sentenceStopAtRef.current = null;
          el.pause();
        } else {
          playSingleSentence(activeSentenceIdx);
        }
        return;
      }
      const cur = sentences[activeSentenceIdx];
      if (!cur) return;
      const key = `sent-${cur.index}`;
      if (playingKey === key) stopAudio();
      else playNativeTTS(cur.text, key, { allowLoop: false, sentenceIndex: cur.index });
      return;
    }

    // When lesson has full original / generated audio, Space & main Play button control it directly
    if (effectiveAudioUrl && chapterAudioRef.current) {
      const el = chapterAudioRef.current;
      if (!el.paused) {
        el.pause();
      } else {
        sentenceStopAtRef.current = null;
        if (audioRef.current) {
          audioRef.current.pause();
          setPlayingKey(null);
        }
        if (
          hasAudioClip &&
          (el.currentTime < audioClipStart - 0.5 ||
            (audioClipEnd !== null && el.currentTime >= audioClipEnd - 0.25))
        ) {
          el.currentTime = audioClipStart;
          setChapterCurrentTime(audioClipStart);
        }
        el.playbackRate = playbackRate;
        el.play().catch(() => {
          if (!audioProxyFallback && canProxyAudio) {
            pendingAutoPlayAfterProxyRef.current = true;
            setAudioProxyFallback(true);
            showToast(
              profile.ui_locale.startsWith("zh")
                ? "正在切换云端音频通道加载原版音频…"
                : "Retrying original audio via cloud proxy…"
            );
            return;
          }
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
  }, [activeSentenceIdx, audioClipEnd, audioClipStart, audioProxyFallback, canProxyAudio, effectiveAudioUrl, hasAudioClip, lesson.audio_url, mode, playbackRate, playNativeTTS, playSingleSentence, playingKey, profile.ui_locale, sentenceTimestamps, sentences, showToast, stopAudio, youtubeVideoId]);

  const seekPrimaryAudio = useCallback(
    (deltaSec: number) => {
      if (!effectiveAudioUrl && youtubeVideoId && ytPlayerRef.current) {
        const p = ytPlayerRef.current;
        const dur = p.getDuration() || chapterDuration || 99999;
        const next = Math.min(dur, Math.max(0, p.getCurrentTime() + deltaSec));
        p.seekTo(next);
        setChapterCurrentTime(next);
        return;
      }
      if (effectiveAudioUrl && chapterAudioRef.current) {
        const el = chapterAudioRef.current;
        const dur = Number.isFinite(el.duration) && el.duration > 0 ? el.duration : 99999;
        const maxBound = audioClipEnd !== null ? Math.min(dur, audioClipEnd) : dur;
        const next = Math.min(maxBound, Math.max(audioClipStart, el.currentTime + deltaSec));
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
    [audioClipEnd, audioClipStart, chapterDuration, effectiveAudioUrl, sentences.length, stopAudio, youtubeVideoId]
  );

  const jumpToSentence = useCallback(
    (targetIdx: number, autoPlay = false) => {
      if (mode === "sentence" && autoPlay) {
        playSingleSentence(targetIdx);
        return;
      }
      const clamped = Math.max(0, Math.min(sentences.length - 1, targetIdx));
      setActiveSentenceIdx(clamped);
      sentenceStopAtRef.current = null;

      if (!effectiveAudioUrl && youtubeVideoId && ytPlayerRef.current) {
        const p = ytPlayerRef.current;
        const dur = p.getDuration() || chapterDuration;
        if (dur > 0) {
          const targetSec = resolveTimeForSentence(
            clamped,
            dur,
            sentenceAudioMap,
            effectiveAudioSyncCal,
            sentenceTimestamps
          );
          p.seekTo(targetSec);
          setChapterCurrentTime(targetSec);
        }
        if (autoPlay || !p.isPaused()) {
          if (audioRef.current) {
            audioRef.current.pause();
            setPlayingKey(null);
          }
          p.setPlaybackRate(Math.max(0.75, playbackRate));
          p.play();
        }
        return;
      }

      if (effectiveAudioUrl && chapterAudioRef.current) {
        const el = chapterAudioRef.current;
        const dur = Number.isFinite(el.duration) && el.duration > 0 ? el.duration : chapterDuration;
        if (dur > 0) {
          const targetSec = resolveTimeForSentence(
            clamped,
            dur,
            sentenceAudioMap,
            effectiveAudioSyncCal,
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
          slowReplayStopAtRef.current = null;
          slowReplayPrevRateRef.current = null;
          setReplayingSlowSentence(false);
          el.playbackRate = Math.max(0.75, playbackRate);
          el.play().catch(() => {});
        }
        return;
      }

      const target = sentences[clamped];
      if (!target) return;
      if (autoPlay || playingKey) {
        playNativeTTS(target.text, `sent-${target.index}`, {
          allowLoop: mode !== "sentence",
          sentenceIndex: target.index,
        });
      }
    },
    [chapterDuration, effectiveAudioSyncCal, effectiveAudioUrl, mode, playbackRate, playNativeTTS, playSingleSentence, playingKey, sentenceAudioMap, sentenceTimestamps, sentences, youtubeVideoId]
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

  const audioFollowUnit: "paragraph" | "sentence" =
    appearance.audioFollowMode === "paragraph" ? "paragraph" : "sentence";

  const handleShiftSyncSentence = useCallback(
    (deltaUnits: number) => {
      let targetIdx = Math.max(0, Math.min(sentences.length - 1, activeSentenceIdx + deltaUnits));
      if (audioFollowUnit === "paragraph" && sentences.length > 0) {
        const curPara = sentences[activeSentenceIdx]?.paragraphIndex ?? 0;
        const paraStarts: number[] = [];
        for (let i = 0; i < sentences.length; i += 1) {
          if (i === 0 || sentences[i].paragraphIndex !== sentences[i - 1].paragraphIndex) {
            paraStarts.push(i);
          }
        }
        const curPos = paraStarts.findIndex((startIdx) => sentences[startIdx]?.paragraphIndex === curPara);
        if (curPos >= 0) {
          const nextPos = Math.max(0, Math.min(paraStarts.length - 1, curPos + deltaUnits));
          targetIdx = paraStarts[nextPos];
        }
      }
      const curTime = chapterAudioRef.current ? chapterAudioRef.current.currentTime : chapterCurrentTime;
      setActiveSentenceIdx(targetIdx);
      setAudioSyncCal((prev) => {
        const next = upsertSyncAnchor(prev, targetIdx, curTime);
        saveAudioSyncCalibration(lesson.id, next);
        return next;
      });
    },
    [activeSentenceIdx, audioFollowUnit, chapterCurrentTime, lesson.id, sentences]
  );

  const handlePinAudioAnchor = useCallback(() => {
    const curTime = chapterAudioRef.current ? chapterAudioRef.current.currentTime : chapterCurrentTime;
    let targetIdx = activeSentenceIdx;
    if (audioFollowUnit === "paragraph" && sentences.length > 0) {
      const curPara = sentences[activeSentenceIdx]?.paragraphIndex ?? 0;
      const paraFirst = sentences.findIndex((s) => s.paragraphIndex === curPara);
      if (paraFirst >= 0) targetIdx = paraFirst;
    }
    setActiveSentenceIdx(targetIdx);
    setAudioSyncCal((prev) => {
      const next = upsertSyncAnchor(prev, targetIdx, curTime);
      saveAudioSyncCalibration(lesson.id, next);
      return next;
    });
    const isZhLocale = profile.ui_locale === "zh-CN" || profile.ui_locale === "zh-TW";
    showToast(
      isZhLocale
        ? audioFollowUnit === "paragraph"
          ? "已将当前播放点锚定为本段开头"
          : `已将当前播放点锚定到第 ${targetIdx + 1} 句开头`
        : `Pinned audio sync to #${targetIdx + 1}`
    );
  }, [activeSentenceIdx, audioFollowUnit, chapterCurrentTime, lesson.id, profile.ui_locale, sentences, showToast]);

  const handlePinAudioHead = useCallback(() => {
    const el = chapterAudioRef.current;
    const curTime = el ? el.currentTime : chapterCurrentTime;
    setAudioSyncCal((prev) => {
      const next = setSyncHeadAnchor(prev, curTime);
      saveAudioSyncCalibration(lesson.id, next);
      return next;
    });
    setActiveSentenceIdx(0);
    const m = Math.floor(curTime / 60);
    const s = Math.floor(curTime % 60);
    const tsLabel = `${m}:${String(s).padStart(2, "0")}`;
    const isZhLocale = profile.ui_locale === "zh-CN" || profile.ui_locale === "zh-TW";
    showToast(
      isZhLocale
        ? audioFollowUnit === "paragraph"
          ? `段落首对齐已设为 ${tsLabel}（跳过片头介绍）`
          : `句子首对齐已设为 ${tsLabel}（跳过片头介绍）`
        : `Head sync pinned at ${tsLabel}`
    );
  }, [audioFollowUnit, chapterCurrentTime, lesson.id, profile.ui_locale, showToast]);

  const handlePinAudioTail = useCallback(() => {
    const el = chapterAudioRef.current;
    const dur = el && Number.isFinite(el.duration) && el.duration > 0 ? el.duration : chapterDuration;
    const curTime = el ? el.currentTime : chapterCurrentTime;
    const isZhLocale = profile.ui_locale === "zh-CN" || profile.ui_locale === "zh-TW";
    if (typeof audioSyncCal.headSec === "number" && curTime <= audioSyncCal.headSec + 1) {
      showToast(isZhLocale ? "结尾时间必须晚于开头时间" : "End time must be after start time");
      return;
    }
    setAudioSyncCal((prev) => {
      const next = setSyncTailAnchor(prev, curTime);
      saveAudioSyncCalibration(lesson.id, next);
      if (dur > 0 && sentences.length > 0) {
        const idx = resolveSentenceAtTime(curTime, dur, sentenceAudioMap, next, sentenceTimestamps);
        setActiveSentenceIdx(idx);
      }
      return next;
    });
    const m = Math.floor(curTime / 60);
    const s = Math.floor(curTime % 60);
    const tsLabel = `${m}:${String(s).padStart(2, "0")}`;
    showToast(
      isZhLocale
        ? audioFollowUnit === "paragraph"
          ? `段落尾对齐已设为 ${tsLabel}（跳过片尾）`
          : `句子尾对齐已设为 ${tsLabel}（跳过片尾）`
        : `Tail sync pinned at ${tsLabel}`
    );
  }, [
    audioFollowUnit,
    audioSyncCal.headSec,
    chapterCurrentTime,
    chapterDuration,
    lesson.id,
    profile.ui_locale,
    sentenceAudioMap,
    sentenceTimestamps,
    sentences.length,
    showToast,
  ]);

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
    let cancelled = false;
    const alignableUrl = baseAudioUrl && /^https?:\/\//i.test(baseAudioUrl) ? baseAudioUrl : null;
    if (!alignableUrl || sentences.length === 0) {
      const id = window.requestAnimationFrame(() => {
        if (!cancelled) setSentenceTimestamps(null);
      });
      return () => {
        cancelled = true;
        window.cancelAnimationFrame(id);
      };
    }
    fetch("/api/audio/align", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        audioUrl: alignableUrl,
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
  }, [baseAudioUrl, lesson.language_code, sentences]);

  const handleAutoAlignAudio = useCallback(
    async (force = false) => {
      if (!effectiveAudioUrl || sentences.length === 0 || aligningAudio) return;
      const isZhLocale = profile.ui_locale === "zh-CN" || profile.ui_locale === "zh-TW";
      const alignableUrl = baseAudioUrl && /^https?:\/\//i.test(baseAudioUrl) ? baseAudioUrl : null;
      if (!alignableUrl) {
        showToast(
          isZhLocale
            ? "本地生成的整篇 AI 语音不支持云端对齐，单句模式已自动逐句精准朗读"
            : "Local AI audiobook cannot run cloud alignment; Sentence Mode reads each sentence directly"
        );
        return;
      }
      setAligningAudio(true);
      showToast(
        isZhLocale
          ? "正在云端 AI 逐句精准对齐，请稍候几秒..."
          : "Aligning sentences to audio via AI..."
      );
      try {
        const el = chapterAudioRef.current;
        const rawDur =
          el && Number.isFinite(el.duration) && el.duration > 0 ? el.duration : chapterDuration;
        const res = await fetch("/api/audio/align", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            audioUrl: alignableUrl,
            sentences: sentences.map((s) => s.text),
            language: lesson.language_code,
            force,
            ...(hasAudioClip
              ? {
                  clipStartSec: audioClipStart,
                  clipEndSec: audioClipEnd ?? undefined,
                }
              : {}),
            ...(rawDur > 0 ? { totalDurationSec: rawDur } : {}),
          }),
        });
        const data = await res.json().catch(() => ({}));
        if (!res.ok || data.status !== "ready" || !Array.isArray(data.timestamps)) {
          if (res.status === 403 || data.status === "pro_required") {
            showToast(
              isZhLocale
                ? data.error || "个人导入音频的 AI 精准对齐为会员专属功能"
                : "AI exact audio sync for personal imports is a Pro member feature."
            );
            return;
          }
          showToast(
            isZhLocale
              ? `对齐失败：${data.error || "云端对齐服务暂不可用"}`
              : `Align failed: ${data.error || "Cloud audio aligner unavailable"}`
          );
          return;
        }
        const ts = data.timestamps as SentenceTimestamp[];
        setSentenceTimestamps(ts);
        saveAudioSyncCalibration(lesson.id, EMPTY_AUDIO_SYNC_CALIBRATION);
        setAudioSyncCal(EMPTY_AUDIO_SYNC_CALIBRATION);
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
      audioClipEnd,
      audioClipStart,
      baseAudioUrl,
      chapterCurrentTime,
      chapterDuration,
      effectiveAudioUrl,
      hasAudioClip,
      lesson.id,
      lesson.language_code,
      profile.ui_locale,
      sentenceAudioMap,
      sentences,
      showToast,
    ]
  );

  // Independent high-frequency "0.85x Replay Current Sentence" (pitch-preserved)
  const handleReplaySentenceSlow = useCallback(() => {
    const cur = sentences[activeSentenceIdx];
    if (!cur) return;

    const canSliceChapterAudio = Boolean(
      lesson.audio_url || (sentenceTimestamps && sentenceTimestamps.length === sentences.length)
    );
    if (canSliceChapterAudio && effectiveAudioUrl && chapterAudioRef.current) {
      const el = chapterAudioRef.current;
      const dur = Number.isFinite(el.duration) && el.duration > 0 ? el.duration : chapterDuration;
      if (dur > 0) {
        const boundEnd = audioClipEnd !== null ? Math.min(dur, audioClipEnd) : dur;
        const startSec = resolveTimeForSentence(
          activeSentenceIdx,
          dur,
          sentenceAudioMap,
          effectiveAudioSyncCal,
          sentenceTimestamps
        );
        const endSec =
          activeSentenceIdx + 1 < sentences.length
            ? resolveTimeForSentence(
                activeSentenceIdx + 1,
                dur,
                sentenceAudioMap,
                effectiveAudioSyncCal,
                sentenceTimestamps
              )
            : boundEnd;
        if (audioRef.current) {
          audioRef.current.pause();
          setPlayingKey(null);
        }
        if (slowReplayPrevRateRef.current === null) {
          slowReplayPrevRateRef.current = Math.max(0.75, playbackRate);
        }
        const pitchEl = el as HTMLAudioElement & {
          preservesPitch?: boolean;
          mozPreservesPitch?: boolean;
          webkitPreservesPitch?: boolean;
        };
        pitchEl.preservesPitch = true;
        pitchEl.mozPreservesPitch = true;
        pitchEl.webkitPreservesPitch = true;
        el.playbackRate = 0.85;
        el.currentTime = startSec;
        setChapterCurrentTime(startSec);
        slowReplayStopAtRef.current = endSec > startSec + 0.15 ? endSec : null;
        setReplayingSlowSentence(true);
        el.play().catch(() => {
          setReplayingSlowSentence(false);
          slowReplayStopAtRef.current = null;
        });
        return;
      }
    }

    // Fallback: play current sentence via TTS at 0.85x
    playNativeTTS(cur.text, `sent-${cur.index}`, {
      slow: true,
      allowLoop: false,
      sentenceIndex: cur.index,
    });
  }, [
    activeSentenceIdx,
    audioClipEnd,
    chapterDuration,
    effectiveAudioSyncCal,
    effectiveAudioUrl,
    lesson.audio_url,
    playbackRate,
    playNativeTTS,
    sentenceAudioMap,
    sentenceTimestamps,
    sentences,
  ]);

  // Keyboard Shortcuts:
  // - Pure-text mode: Space scrolls naturally (never intercepted!)
  // - Audio mode: Space/P play-pause, J/L/Arrows seek 5s, [/] speed (0.75x floor), Shift+R 0.85x replay, B listening lens
  // - Word grading: 1-4 familiarity, K/Enter known, X ignore, H pure reading, ? help
  useEffect(() => {
    const RATES = ALLOWED_PLAYBACK_RATES;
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

      if (
        e.key === "Escape" ||
        (!e.shiftKey && lower === "q" && (selectedToken || inlineAnchor || activePhraseSpan || shortcutsOpen))
      ) {
        e.preventDefault();
        setInlineAnchor(null);
        setSelectedToken(null);
        setActivePhraseSpan(null);
        setShortcutsOpen(false);
        return;
      }

      // Space: control audio when lesson has audio/YouTube OR in sentence mode
      if (e.code === "Space") {
        if (!effectiveAudioUrl && !youtubeVideoId && mode !== "sentence") return;
        e.preventDefault();
        togglePrimaryAudio();
        return;
      }

      if (lower === "p" && (effectiveAudioUrl || youtubeVideoId)) {
        e.preventDefault();
        togglePrimaryAudio();
        return;
      }

      if ((lower === "r" || lower === "s") && e.shiftKey && (effectiveAudioUrl || youtubeVideoId)) {
        e.preventDefault();
        handleReplaySentenceSlow();
        return;
      }

      // Unified blind listening shortcut: C / H
      if (!e.shiftKey && (lower === "c" || lower === "h") && (effectiveAudioUrl || youtubeVideoId)) {
        e.preventDefault();
        setListeningLens((v) => !v);
        return;
      }

      // Toggle sentence translation in sentence mode: T
      if (!e.shiftKey && lower === "t" && mode === "sentence") {
        e.preventDefault();
        setSentenceTransOpen((v) => !v);
        return;
      }

      // Pure reading mode (hide highlights): V
      if (lower === "v") {
        e.preventDefault();
        setPureReadingMode((prev) => !prev);
        return;
      }

      // Shift + Left/Right: previous / next page in page mode
      if (e.shiftKey && (e.key === "ArrowLeft" || e.key === "ArrowRight")) {
        if (mode === "page") {
          e.preventDefault();
          goToPage(e.key === "ArrowLeft" ? pageIdx - 1 : pageIdx + 1);
          return;
        }
      }

      // Left / Right arrows: jump to prev / next highlighted (blue/yellow) word; B: jump to next blue word
      if (!e.shiftKey && (e.key === "ArrowLeft" || e.key === "ArrowRight" || lower === "b")) {
        const container = textScrollRef.current;
        if (container) {
          const selector =
            lower === "b"
              ? ".ling-word.ling-status-0"
              : ".ling-word.ling-status-0, .ling-word.ling-status-1, .ling-word.ling-status-2, .ling-word.ling-status-3, .ling-word.ling-status-4";
          const candidates = Array.from(container.querySelectorAll<HTMLElement>(selector));
          if (candidates.length > 0) {
            e.preventDefault();
            const curIdx = candidates.findIndex((el) => el.classList.contains("ling-selected"));
            let nextIdx = 0;
            if (e.key === "ArrowLeft") {
              nextIdx = curIdx > 0 ? curIdx - 1 : candidates.length - 1;
            } else {
              nextIdx = curIdx >= 0 ? (curIdx + 1) % candidates.length : 0;
            }
            const targetEl = candidates[nextIdx];
            targetEl.scrollIntoView({ block: "nearest", behavior: "smooth" });
            targetEl.click();
            return;
          }
        }
        if (mode === "page" && (e.key === "ArrowLeft" || e.key === "ArrowRight")) {
          e.preventDefault();
          goToPage(e.key === "ArrowLeft" ? pageIdx - 1 : pageIdx + 1);
          return;
        }
      }

      // J / L: seek audio -5s / +5s
      if (lower === "j" && (effectiveAudioUrl || youtubeVideoId || mode === "sentence")) {
        e.preventDefault();
        seekPrimaryAudio(-5);
        return;
      }
      if (lower === "l" && (effectiveAudioUrl || youtubeVideoId || mode === "sentence")) {
        e.preventDefault();
        seekPrimaryAudio(5);
        return;
      }

      if (e.key === "[" && (effectiveAudioUrl || youtubeVideoId)) {
        e.preventDefault();
        setPlaybackRate((cur) => {
          const idx = RATES.findIndex((rate) => rate >= cur - 0.01);
          const next = RATES[Math.max(0, (idx < 0 ? 2 : idx) - 1)];
          showToast(`${next}x`);
          return next;
        });
        return;
      }
      if (e.key === "]" && (effectiveAudioUrl || youtubeVideoId)) {
        e.preventDefault();
        setPlaybackRate((cur) => {
          const idx = RATES.findIndex((rate) => rate >= cur - 0.01);
          const next = RATES[Math.min(RATES.length - 1, (idx < 0 ? 2 : idx) + 1)];
          showToast(`${next}x`);
          return next;
        });
        return;
      }

      // W: pronounce currently selected word
      if (!e.shiftKey && lower === "w") {
        if (!selectedToken) return;
        e.preventDefault();
        recordPronunciationReplay();
        playNativeTTS(
          selectedToken.token.text,
          `word-${selectedToken.token.normalized}`
        );
        return;
      }

      // Left-hand home row sentence navigation: A (prev) / S (replay) / D (next)
      if (!e.shiftKey && lower === "a") {
        e.preventDefault();
        jumpToSentence(activeSentenceIdx - 1, true);
        return;
      }
      if (!e.shiftKey && lower === "s") {
        e.preventDefault();
        jumpToSentence(activeSentenceIdx, true);
        return;
      }
      if (!e.shiftKey && lower === "d") {
        e.preventDefault();
        jumpToSentence(activeSentenceIdx + 1, true);
        return;
      }

      if (!e.shiftKey && lower === "r" && effectiveAudioUrl) {
        e.preventDefault();
        setLoopSentence((v) => !v);
        return;
      }

      if (!selectedToken) return;
      if (["1", "2", "3", "4"].includes(e.key)) {
        e.preventDefault();
        handleSaveStatus(Number(e.key) as VocabStatus);
      } else if ((!e.shiftKey && lower === "f") || lower === "k" || e.key === "Enter") {
        e.preventDefault();
        handleSaveStatus(5);
      } else if (lower === "x" || e.key === "Delete" || e.key === "Backspace") {
        e.preventDefault();
        handleSaveStatus(-1);
      }
    }

    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [
    activePhraseSpan,
    activeSentenceIdx,
    effectiveAudioUrl,
    handleReplaySentenceSlow,
    handleSaveStatus,
    inlineAnchor,
    jumpToSentence,
    mode,
    pageIdx,
    playNativeTTS,
    recordPronunciationReplay,
    seekPrimaryAudio,
    selectedToken,
    sentences,
    shortcutsOpen,
    togglePrimaryAudio,
  ]);

  // Track text reading progress for the hairline bottom bar in pure-text mode
  useEffect(() => {
    if (mode === "page") {
      const nextPct = totalPages <= 1 ? 100 : Math.round(((pageIdx + 1) / totalPages) * 100);
      const id = window.requestAnimationFrame(() => setReadingProgressPct(nextPct));
      return () => window.cancelAnimationFrame(id);
    }
    if (mode === "sentence") {
      const nextPct = Math.round(((activeSentenceIdx + 1) / Math.max(1, sentences.length)) * 100);
      const id = window.requestAnimationFrame(() => setReadingProgressPct(nextPct));
      return () => window.cancelAnimationFrame(id);
    }
    const el = textScrollRef.current;
    if (!el) return;
    const updateScroll = () => {
      const maxScroll = Math.max(1, el.scrollHeight - el.clientHeight);
      const pct = Math.min(100, Math.max(0, Math.round((el.scrollTop / maxScroll) * 100)));
      setReadingProgressPct(el.scrollHeight <= el.clientHeight + 20 ? 100 : pct);
    };
    updateScroll();
    el.addEventListener("scroll", updateScroll, { passive: true });
    return () => el.removeEventListener("scroll", updateScroll);
  }, [mode, pageIdx, totalPages, activeSentenceIdx, sentences.length]);

  const lessonStartedAtRef = useRef<number>(Date.now());
  const [blueWordFinishAction, setBlueWordFinishAction] = useState<BlueWordFinishAction>(() => {
    if (typeof window === "undefined") return "known";
    const saved = window.localStorage.getItem("lektio_finish_blue_action_v1");
    return saved === "lingq1" || saved === "ignore" || saved === "known" ? saved : "known";
  });
  const [finishingLesson, setFinishingLesson] = useState(false);
  const [lessonCompleteSummary, setLessonCompleteSummary] = useState<LessonCompleteSummary | null>(null);

  useEffect(() => {
    lessonStartedAtRef.current = Date.now();
    const id = window.requestAnimationFrame(() => setLessonCompleteSummary(null));
    return () => window.cancelAnimationFrame(id);
  }, [lesson.id]);

  function handleChangeBlueWordFinishAction(nextAction: BlueWordFinishAction) {
    setBlueWordFinishAction(nextAction);
    if (typeof window !== "undefined") {
      try {
        window.localStorage.setItem("lektio_finish_blue_action_v1", nextAction);
      } catch {
        // ignore storage quota errors
      }
    }
  }

  async function handleFinishLesson(action: BlueWordFinishAction) {
    if (finishingLesson) return;
    setFinishingLesson(true);
    try {
      const scopeSentences =
        mode === "page" ? (pages[pageIdx] ?? pages[0] ?? []) : sentences;

      const unknownWords: { term: string; normalized: string; contextSentence: string }[] = [];
      let totalScopeWords = 0;
      for (const s of scopeSentences) {
        for (const tok of s.tokens) {
          if (!tok.isWordLike) continue;
          totalScopeWords += 1;
          if (
            !vocabMap[tok.normalized] &&
            !autoIgnoredNames.has(tok.normalized) &&
            !lessonProperNounTerms.has(tok.normalized)
          ) {
            unknownWords.push({
              term: tok.text,
              normalized: tok.normalized,
              contextSentence: s.text,
            });
          }
        }
      }

      let totalCoinsEarned = 0;
      const lessonTotalWords = sentences.reduce(
        (sum, s) => sum + s.tokens.filter((tk) => tk.isWordLike).length,
        0
      );
      const wordsToCredit = mode === "page" ? totalScopeWords : lessonTotalWords;
      if (wordsToCredit > 0 && !hasClaimedLessonReading(profile.id, lesson.id)) {
        markLessonReadingClaimed(profile.id, lesson.id);
        const readCoins = Math.floor(wordsToCredit / LINGQ_COIN_RULES.WORDS_PER_COIN);
        recordDailyStat(profile.id, lesson.language_code, { words_read: wordsToCredit });
        totalCoinsEarned += readCoins;
      }

      let saved: VocabItem[] = [];
      let knownAdded = 0;
      let lingqsCreated = 0;

      if (unknownWords.length > 0) {
        const targetStatus: VocabStatus =
          action === "known" ? 5 : action === "lingq1" ? 1 : -1;
        saved = await bulkSetWordsStatus(
          profile.id,
          lesson.language_code,
          unknownWords,
          targetStatus
        );
        setVocabMap((prev) => {
          const next = { ...prev };
          for (const item of saved) next[item.normalized_term] = item;
          return next;
        });

        if (saved.length > 0 && action === "known") {
          knownAdded = saved.length;
          let knownCoins = 0;
          for (const item of saved) {
            knownCoins +=
              LINGQ_COIN_RULES.MARK_KNOWN *
              getWordFrequencyMultiplier(item.normalized_term, lesson.language_code);
          }
          totalCoinsEarned += knownCoins;
        } else if (saved.length > 0 && action === "lingq1") {
          lingqsCreated = saved.length;
          let lingqCoins = 0;
          for (const item of saved) {
            lingqCoins +=
              LINGQ_COIN_RULES.CREATE_LINGQ *
              getWordFrequencyMultiplier(item.normalized_term, lesson.language_code);
          }
          totalCoinsEarned += lingqCoins;
          recordDailyStat(profile.id, lesson.language_code, { lingqs_created: saved.length });
        }
      }

      // Lektio 2.0 Natural Reading Graduation (Path 1 of 3) + In-the-Wild FSRS Credit
      const nowDate = new Date();
      const nowIso = nowDate.toISOString();
      const seenNormsInScope = new Set<string>();
      for (const s of scopeSentences) {
        for (const tok of s.tokens) {
          if (tok.isWordLike) seenNormsInScope.add(tok.normalized);
        }
      }
      const fsrsCards = await listFsrsCards(profile.id, lesson.language_code).catch(
        () => ({} as Record<string, import("@/lib/srs/fsrs6").FsrsCard>)
      );
      const naturalUpdates: VocabItem[] = [];
      const naturallyGraduated: VocabItem[] = [];
      const exposureOnlyItems: VocabItem[] = [];
      const fsrsCreditedItems: Array<{ item: VocabItem; card: import("@/lib/srs/fsrs6").FsrsCard }> = [];
      for (const norm of seenNormsInScope) {
        if (lessonLookedUpSetRef.current.has(norm)) continue;
        const existing = vocabMap[norm];
        if (!existing || existing.status < 1 || existing.status > 4) continue;
        const prevExposureCount = existing.natural_exposure_articles?.length ?? 0;
        const exp = recordNaturalReadingExposure(existing, lesson.id, nowIso);
        let updatedItem = exp.item;
        if (exp.graduated) {
          naturallyGraduated.push(updatedItem);
        } else {
          const credit = creditNaturalReadingEncounter(
            profile.id,
            existing,
            fsrsCards[norm],
            nowDate
          );
          if (credit.credited) {
            const fadedStatus = Math.max(updatedItem.status, credit.result.suggestedStatus) as VocabStatus;
            const graduatedByFading = fadedStatus === 5 && updatedItem.status < 5;
            updatedItem = {
              ...updatedItem,
              status: fadedStatus,
              graduated_at: graduatedByFading ? nowIso : updatedItem.graduated_at,
              next_review_at: credit.result.nextReviewAt,
              updated_at: nowIso,
            };
            fsrsCardsRef.current = { ...fsrsCardsRef.current, [norm]: credit.result.card };
            fsrsCreditedItems.push({ item: updatedItem, card: credit.result.card });
            if (graduatedByFading) {
              naturallyGraduated.push(updatedItem);
            }
          } else if ((updatedItem.natural_exposure_articles?.length ?? 0) > prevExposureCount) {
            exposureOnlyItems.push(updatedItem);
          }
        }
        naturalUpdates.push(updatedItem);
      }
      if (fsrsCreditedItems.length > 0) {
        setFsrsCardsMap((prev) => {
          const next = { ...prev };
          for (const { item, card } of fsrsCreditedItems) next[item.normalized_term] = card;
          return next;
        });
      }
      if (naturalUpdates.length > 0) {
        setVocabMap((prev) => {
          const next = { ...prev };
          for (const item of naturalUpdates) next[item.normalized_term] = item;
          return next;
        });
      }
      if (exposureOnlyItems.length > 0) {
        void Promise.allSettled(
          exposureOnlyItems.map((item) =>
            upsertVocabItem(profile.id, {
              language_code: item.language_code,
              term: item.term,
              normalized_term: item.normalized_term,
              is_phrase: item.is_phrase,
              status: item.status,
              meaning: item.meaning,
              phonetic: item.phonetic,
              context_sentence: item.context_sentence,
              first_seen_at: item.first_seen_at,
              natural_exposure_articles: item.natural_exposure_articles,
            })
          )
        );
      }
      if (fsrsCreditedItems.length > 0) {
        void Promise.allSettled(
          fsrsCreditedItems.flatMap(({ item, card }) =>
            item.status === 5
              ? [putFsrsCard(card)]
              : [
                  putFsrsCard(card),
                  upsertVocabItem(profile.id, {
                    language_code: item.language_code,
                    term: item.term,
                    normalized_term: item.normalized_term,
                    is_phrase: item.is_phrase,
                    status: item.status,
                    meaning: item.meaning,
                    phonetic: item.phonetic,
                    context_sentence: item.context_sentence,
                    next_review_at: item.next_review_at,
                    natural_exposure_articles: item.natural_exposure_articles,
                  }),
                ]
          )
        );
      }
      if (naturallyGraduated.length > 0) {
        knownAdded += naturallyGraduated.length;
        let gradCoins = 0;
        for (const item of naturallyGraduated) {
          gradCoins +=
            LINGQ_COIN_RULES.GRADUATE_WORD *
            getWordFrequencyMultiplier(item.normalized_term, lesson.language_code);
        }
        totalCoinsEarned += gradCoins;
        recordDailyStat(profile.id, lesson.language_code, {
          lexemes_graduated: naturallyGraduated.length,
        });
        void Promise.allSettled(
          naturallyGraduated.map((item) =>
            upsertVocabItem(profile.id, {
              language_code: item.language_code,
              term: item.term,
              normalized_term: item.normalized_term,
              is_phrase: item.is_phrase,
              status: 5,
              meaning: item.meaning,
              phonetic: item.phonetic,
              context_sentence: item.context_sentence,
              graduated_at: item.graduated_at,
              natural_exposure_articles: item.natural_exposure_articles,
            })
          )
        );
      }

      // Flush remaining unsettled reading chunk (never double-count words already settled on earlier pages)
      const remainingLessonWords = Math.max(0, totalScopeWords - lessonSettledWordsRef.current);
      if (chunkWordsRef.current < remainingLessonWords) {
        chunkWordsRef.current = remainingLessonWords;
      }
      flushProficiencyChunk(400);

      if (totalCoinsEarned > 0) {
        setActivity(awardCoins(profile.id, lesson.language_code, totalCoinsEarned));
      }
      setTodayStats(getTodayDailyStat(profile.id, lesson.language_code));

      const studySeconds = Math.max(
        1,
        Math.round((Date.now() - lessonStartedAtRef.current) / 1000)
      );
      const listenSeconds = Math.round(
        chapterAudioRef.current?.currentTime || chapterCurrentTime || 0
      );

      setLessonCompleteSummary({
        action,
        settledCount: saved.length,
        knownAdded,
        lingqsCreated,
        wordsRead: wordsToCredit,
        listenSeconds,
        studySeconds,
        coinsEarned: totalCoinsEarned,
        inTheWildCredited: fsrsCreditedItems.length,
      });
    } catch (err) {
      const msg = err instanceof Error ? err.message : "结课结算失败，请重试";
      showToast(msg);
    } finally {
      setFinishingLesson(false);
    }
  }

  async function handleMarkRemainingKnown() {
    await handleFinishLesson(blueWordFinishAction);
  }

  const totalKnownAll = useMemo(
    () => Object.values(vocabMap).filter(isCountedKnownWord).length,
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
          if (
            autoIgnoredNames.has(tok.normalized) ||
            lessonProperNounTerms.has(tok.normalized)
          ) {
            continue;
          }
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
  }, [
    sentences,
    vocabMap,
    autoIgnoredNames,
    lessonProperNounTerms,
    lesson.content,
    lesson.language_code,
  ]);

  const newWordsCount = useMemo(() => {
    const seen = new Set<string>();
    for (const s of sentences) {
      for (const tok of s.tokens) {
        if (
          tok.isWordLike &&
          !vocabMap[tok.normalized] &&
          !autoIgnoredNames.has(tok.normalized) &&
          !lessonProperNounTerms.has(tok.normalized)
        ) {
          seen.add(tok.normalized);
        }
      }
    }
    return seen.size;
  }, [sentences, vocabMap, autoIgnoredNames, lessonProperNounTerms]);

  const isZhUI = profile.ui_locale.startsWith("zh");
  const effectiveTranslationLocale =
    lookupLocaleOverride || getEffectiveTranslationLocale(profile, lesson.language_code);

  const visibleSentences =
    mode === "page" ? (pages[pageIdx] ?? pages[0] ?? []) : sentences;

  // Quietly pre-warm Neural TTS for visible unseen/learning words (status 0–4) into memory + disk Cache Storage
  // so clicking any highlighted word plays in ~0ms.
  useEffect(() => {
    const scope =
      mode === "sentence"
        ? sentences.slice(activeSentenceIdx, activeSentenceIdx + 2)
        : mode === "page"
          ? visibleSentences
          : sentences.slice(0, 12);
    const queue: string[] = [];
    const seen = new Set<string>();
    for (const s of scope) {
      for (const tk of s.tokens) {
        if (!tk.isWordLike) continue;
        const st = vocabMap[tk.normalized]?.status ?? 0;
        if (st < 0 || st === 5) continue;
        const word = tk.text.trim();
        if (!word || word.length > 36 || seen.has(word)) continue;
        const cacheKey = `${voiceId}::+0%::${word}`;
        if (audioCacheRef.current.has(cacheKey)) continue;
        seen.add(word);
        queue.push(word);
        if (queue.length >= 24) break;
      }
      if (queue.length >= 24) break;
    }
    if (queue.length === 0) return;

    let cancelled = false;
    let idx = 0;
    const worker = async () => {
      while (!cancelled && idx < queue.length) {
        const w = queue[idx++];
        try {
          await fetchAndCacheTtsUrl(w, "+0%", w, {
            voiceOverride: resolveTtsVoice(true),
          });
        } catch {
          // silent background pre-warm
        }
      }
    };
    const timer = window.setTimeout(() => {
      void worker();
      void worker();
    }, 220);

    return () => {
      cancelled = true;
      window.clearTimeout(timer);
    };
  }, [mode, pageIdx, activeSentenceIdx, visibleSentences, sentences, vocabMap, resolveTtsVoice, fetchAndCacheTtsUrl]);

  const currentSentence = sentences[activeSentenceIdx] ?? sentences[0];

  // Sentence Mode: auto-translate current sentence + silently prefetch next sentence.
  useEffect(() => {
    if (mode !== "sentence" || !sentenceTransOpen || !currentSentence) {
      return;
    }
    const targetLoc =
      lookupLocaleOverride || getEffectiveTranslationLocale(profile, lesson.language_code);
    const curKey = `${lesson.id}:${currentSentence.index}:${targetLoc}`;
    const cache = sentenceTransCacheRef.current;
    const ctrl = new AbortController();
    let active = true;

    const prefetchNext = () => {
      if (!active) return;
      const nextSent = sentences[activeSentenceIdx + 1];
      if (!nextSent?.text) return;
      const nextKey = `${lesson.id}:${nextSent.index}:${targetLoc}`;
      if (cache.has(nextKey)) return;
      void fetch("/api/translate", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        signal: ctrl.signal,
        body: JSON.stringify({
          sentence: nextSent.text,
          targetLang: lesson.language_code,
          uiLocale: targetLoc,
        }),
      })
        .then((r) => (r.ok ? r.json() : null))
        .then((d: { translation?: string } | null) => {
          const tr = String(d?.translation || "").trim();
          if (active && tr) cache.set(nextKey, tr);
        })
        .catch(() => {});
    };

    const cached = cache.get(curKey);
    if (cached) {
      const id = window.requestAnimationFrame(() => {
        if (!active) return;
        setSentenceTransText(cached);
        setSentenceTransLoading(false);
      });
      prefetchNext();
      return () => {
        active = false;
        window.cancelAnimationFrame(id);
        ctrl.abort();
      };
    }

    const startId = window.requestAnimationFrame(() => {
      if (!active) return;
      setSentenceTransText("");
      setSentenceTransLoading(true);
    });

    fetch("/api/translate", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      signal: ctrl.signal,
      body: JSON.stringify({
        sentence: currentSentence.text,
        targetLang: lesson.language_code,
        uiLocale: targetLoc,
      }),
    })
      .then((r) => (r.ok ? r.json() : null))
      .then((d: { translation?: string } | null) => {
        if (!active) return;
        const tr = String(d?.translation || "").trim();
        if (tr) {
          cache.set(curKey, tr);
          setSentenceTransText(tr);
        } else {
          setSentenceTransText(isZhUI ? "暂无译文" : "Translation unavailable");
        }
        setSentenceTransLoading(false);
        prefetchNext();
      })
      .catch(() => {
        if (!active) return;
        setSentenceTransLoading(false);
      });

    return () => {
      active = false;
      window.cancelAnimationFrame(startId);
      ctrl.abort();
    };
  }, [
    activeSentenceIdx,
    currentSentence,
    isZhUI,
    lesson.id,
    lesson.language_code,
    lookupLocaleOverride,
    mode,
    profile,
    sentenceTransOpen,
    sentences,
  ]);
  const selectedStatus: VocabStatus = selectedToken
    ? (vocabMap[selectedToken.token.normalized]?.status ?? 0)
    : 0;

  const activeSentenceKey = `sent-${activeSentenceIdx}`;
  const theme = PAPER_THEME_META[appearance.paperTheme];
  const fontOpt = getFontOption(appearance.fontId);
  const hasFullAudio = Boolean(effectiveAudioUrl || youtubeVideoId);
  const learningWordsCount = useMemo(
    () => lessonVocabList.filter((v) => v.status >= 1 && v.status <= 4).length,
    [lessonVocabList]
  );

  // Full-lesson unknown-word rate (unseen + learning; stable when looking up words)
  const rluStats = useMemo(() => {
    return computeRluWindowStats(
      sentences,
      0,
      vocabMap,
      Boolean(lesson.audio_url)
    );
  }, [sentences, vocabMap, lesson.audio_url]);

  const pageWidthClass =
    appearance.pageWidth === "standard"
      ? "max-w-[740px]"
      : appearance.pageWidth === "two-columns"
      ? "max-w-[1220px] md:columns-2 md:gap-14"
      : "max-w-[960px]";

  const typographyStyle: React.CSSProperties = {
    fontSize: appearance.fontSize,
    lineHeight: rubyEnabled ? Math.max(appearance.lineHeight, 2.35) : appearance.lineHeight,
    wordSpacing: `${appearance.wordSpacing}px`,
    letterSpacing: `${appearance.letterSpacing}px`,
    fontFamily: fontOpt.fontFamily,
    fontWeight: fontOpt.fontWeight ?? 400,
  };

  if (lessonCompleteSummary) {
    return (
      <LessonCompleteView
        userId={profile.id}
        langCode={lesson.language_code}
        uiLocale={profile.ui_locale}
        lessonTitle={lesson.title}
        courseTitle={courseContext?.title}
        courseSlug={courseContext?.slug}
        coverImageUrl={courseContext?.coverImageUrl ?? null}
        summary={lessonCompleteSummary}
        knownCount={totalKnownAll}
        activity={activity}
        nextChapter={nextChapter}
        switchingChapter={switchingChapter}
        onBackToLesson={() => setLessonCompleteSummary(null)}
        onOpenNextChapter={async () => {
          if (!nextChapter) return;
          setLessonCompleteSummary(null);
          await handleGoToChapter(nextChapter.num);
        }}
        onBackToLibrary={() => router.push("/")}
      />
    );
  }

  return (
    <div
      data-paper={appearance.paperTheme}
      data-highlight={appearance.highlightColor}
      data-dark-paper={theme.isDark ? "true" : "false"}
      data-pure-reading={pureReadingMode ? "true" : "false"}
      data-show-blue={profRecord.microHintLevel > 0 ? "true" : "false"}
      data-show-lingq={appearance.showLingqHighlight ? "true" : "false"}
      style={{
        backgroundColor: "var(--reader-bg)",
        color: "var(--reader-ink)",
      }}
      onClick={() => {
        if (typeof window !== "undefined" && window.getSelection()?.toString().trim()) return;
        setInlineAnchor(null);
        setSelectedToken(null);
        setActivePhraseSpan(null);
      }}
      className="h-[100dvh] overflow-hidden flex flex-col transition-colors duration-200"
    >
      <ZhTwAutoConvert active={profile.ui_locale === "zh-TW"} />

      {/* Quiet Single-Row Header: Top-Left Chapter Capsule | Right Ruby, Aa, More */}
      <header className="shrink-0 z-40 relative px-3 sm:px-6 h-14 flex items-center justify-between gap-3">
        <ChapterCapsule
          lesson={lesson}
          langNativeName={langConfig.nativeName}
          courseContext={courseContext}
          currentChapterIdx={currentChapterIdx}
          switchingChapter={switchingChapter}
          newWordsCount={newWordsCount}
          learningWordsCount={learningWordsCount}
          isZh={isZhUI}
          backTitle={t.backToLibrary}
          onGoToChapter={handleGoToChapter}
        />

        <div className="flex items-center gap-1 shrink-0 relative" ref={aaRef}>
          {rluStats && (() => {
            const diffTier = lessonDText !== null ? ratingToScaleTier(lessonDText) : null;
            return (
              <span
                title={
                  isZhUI
                    ? `${diffTier ? `本篇难度 ${diffTier.cefr} · ${lessonDText}（1000–2000 标尺）｜` : ""}本课生词率 ${rluStats.per100.toFixed(1)}%（共 ${rluStats.unknownTokens}/${rluStats.windowSize} 词）`
                    : `${diffTier ? `Text difficulty ${diffTier.cefr} · ${lessonDText} | ` : ""}Unknown rate ${rluStats.per100.toFixed(1)}% (${rluStats.unknownTokens}/${rluStats.windowSize})`
                }
                className={`hidden sm:inline-flex items-center gap-1.5 h-7 px-2.5 rounded-full text-[11px] font-semibold tabular-nums border transition ${
                  rluStats.zone === "fluent"
                    ? "border-emerald-500/25 bg-emerald-500/10 text-[var(--reader-ink)]"
                    : rluStats.zone === "sweet"
                      ? "border-[var(--reader-accent)]/25 bg-[var(--reader-accent-soft)] text-[var(--reader-accent)]"
                      : "border-amber-500/30 bg-amber-500/10 text-[var(--reader-ink)]"
                }`}
              >
                <span
                  className={`w-1.5 h-1.5 rounded-full ${
                    rluStats.zone === "fluent"
                      ? "bg-emerald-500"
                      : rluStats.zone === "sweet"
                        ? "bg-[var(--reader-accent)]"
                        : "bg-amber-500"
                  }`}
                />
                {diffTier && lessonDText !== null && (
                  <>
                    <span>{diffTier.cefr} · {lessonDText}</span>
                    <span className="opacity-40">·</span>
                  </>
                )}
                <span>
                  {isZhUI ? `生词 ${rluStats.per100.toFixed(1)}%` : `${rluStats.per100.toFixed(1)}%`} · {isZhUI ? rluStats.labelZh : rluStats.labelEn}
                </span>
              </span>
            );
          })()}
          {rubyLang && (
            <button
              type="button"
              onClick={toggleRubyAnnotation}
              className={`h-8 px-2.5 rounded-full text-xs font-semibold inline-flex items-center gap-1 transition cursor-pointer ${
                appearance.showRubyAnnotation
                  ? "bg-[var(--reader-accent-soft)] text-[var(--reader-accent)]"
                  : "text-[var(--reader-muted)] hover:text-[var(--reader-ink)] hover:bg-[var(--reader-surface-2)]"
              }`}
              title={rubyLang === "zh" ? r.readerTogglePinyin : r.readerToggleFurigana}
            >
              {rubyLang === "ja" && jaFuriganaLoading ? (
                <Loader2 className="w-3.5 h-3.5 animate-spin" />
              ) : null}
              <span>{rubyLang === "zh" ? "拼" : "仮名"}</span>
            </button>
          )}

          {!effectiveAudioUrl && youtubeVideoId ? (
            <button
              type="button"
              onClick={() =>
                handleYouTubeViewModeChange(
                  ytViewMode === "hidden"
                    ? "mini"
                    : ytViewMode === "mini"
                      ? "expanded"
                      : "hidden"
                )
              }
              className="h-8 px-2.5 rounded-full text-xs font-semibold inline-flex items-center gap-1.5 transition cursor-pointer shrink-0 text-[var(--reader-muted)] hover:text-[var(--reader-ink)] hover:bg-[var(--reader-surface-2)]"
              title={
                isZhUI
                  ? "切换 YouTube 画面：隐藏 / 小窗 / 展开"
                  : "Cycle YouTube view: hidden / mini / expanded"
              }
            >
              <Volume2 className="w-3.5 h-3.5" />
              <span className="hidden sm:inline">
                {ytViewMode === "hidden"
                  ? isZhUI
                    ? "显示视频"
                    : "Show Video"
                  : ytViewMode === "mini"
                    ? isZhUI
                      ? "展开视频"
                      : "Expand Video"
                    : isZhUI
                      ? "隐藏视频"
                      : "Hide Video"}
              </span>
            </button>
          ) : !effectiveAudioUrl && (
            <button
              type="button"
              onClick={() => void handleGenerateLessonAudio()}
              className={`h-8 px-2.5 rounded-full text-xs font-semibold inline-flex items-center gap-1.5 transition cursor-pointer shrink-0 ${
                generatingAudio
                  ? "bg-[var(--reader-accent-soft)] text-[var(--reader-accent)]"
                  : "text-[var(--reader-muted)] hover:text-[var(--reader-ink)] hover:bg-[var(--reader-surface-2)]"
              }`}
              title={
                generatingAudio
                  ? isZhUI
                    ? "点击取消生成音频"
                    : "Click to cancel audio generation"
                  : isZhUI
                  ? "为当前无音频课文生成整章 AI 语音并缓存"
                  : "Generate & cache full AI audio for this lesson"
              }
            >
              {generatingAudio ? (
                <>
                  <Loader2 className="w-3.5 h-3.5 animate-spin" />
                  <span className="tabular-nums">
                    {isZhUI ? "生成中" : "Audio"}{" "}
                    {audioGenProgress ? `${audioGenProgress.done}/${audioGenProgress.total}` : ""}
                  </span>
                </>
              ) : (
                <>
                  <Volume2 className="w-3.5 h-3.5" />
                  <span className="hidden sm:inline">{isZhUI ? "生成音频" : "Generate Audio"}</span>
                </>
              )}
            </button>
          )}

          {preprocessUi.running && (
            <button
              type="button"
              onClick={() => stopLessonV2Preprocess()}
              className="h-8 px-2.5 rounded-full text-xs font-semibold inline-flex items-center gap-1.5 transition cursor-pointer shrink-0 bg-[var(--reader-accent-soft)] text-[var(--reader-accent)]"
              title={`${r.panelStop} (${preprocessUi.done}/${preprocessUi.total})`}
            >
              <Loader2 className="w-3.5 h-3.5 animate-spin" />
              <span className="tabular-nums">
                {preprocessUi.done}/{preprocessUi.total}
              </span>
            </button>
          )}

          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              setAaOpen((v) => !v);
              setMoreMenuOpen(false);
            }}
            className={`h-8 px-2.5 rounded-full text-[14px] font-serif font-bold transition cursor-pointer ${
              aaOpen
                ? "bg-[var(--reader-surface-2)] text-[var(--reader-ink)]"
                : "text-[var(--reader-muted)] hover:text-[var(--reader-ink)] hover:bg-[var(--reader-surface-2)]"
            }`}
            title={r.readerAppearanceTitle}
          >
            Aa
          </button>

          <ReaderSettingsPopover
            open={aaOpen}
            value={appearance}
            rubyLang={rubyLang}
            zhSegmentationF1={zhSegmentationF1}
            isZh={isZhUI}
            voices={langConfig.voices}
            voiceId={voiceId}
            onChangeVoice={handleChangeVoice}
            enAccent={lesson.language_code.toLowerCase().startsWith("en") ? enAccent : undefined}
            onChangeEnAccent={lesson.language_code.toLowerCase().startsWith("en") ? handleChangeEnAccent : undefined}
            wordVolume={wordVolume}
            onChangeWordVolume={handleChangeWordVolume}
            chapterVolume={chapterVolume}
            onChangeChapterVolume={handleChangeChapterVolume}
            microHintLevel={profRecord.microHintLevel}
            onChangeMicroHintLevel={(level) => {
              const next = updateProficiencyPreferences(profile.id, lesson.language_code, {
                microHintLevel: level,
              });
              setProfRecord(next);
            }}
            onChange={setAppearance}
          />

          <div className="relative" ref={moreRef}>
            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                setMoreMenuOpen((v) => !v);
                setAaOpen(false);
              }}
              title={r.readerOptionsTitle}
              className={`h-8 w-8 rounded-full flex items-center justify-center transition cursor-pointer ${
                moreMenuOpen
                  ? "bg-[var(--reader-surface-2)] text-[var(--reader-ink)]"
                  : "text-[var(--reader-muted)] hover:text-[var(--reader-ink)] hover:bg-[var(--reader-surface-2)]"
              }`}
            >
              <MoreVertical className="w-4 h-4" />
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
              showTranslation={false}
              onToggleTextLayout={() =>
                setTextLayout((m) => (m === "paragraphs" ? "sentences" : "paragraphs"))
              }
              onToggleTranslation={() => {}}
              onSimplifyAI={() => handleAiLessonTransform("simplify")}
              onRegenerateAI={() => handleAiLessonTransform("regenerate")}
              onBatchRelookupLesson={() => void handleBatchRelookupLesson()}
              batchRelookupProgress={batchRelookupProgress}
              onCancelBatchRelookup={handleCancelBatchRelookup}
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

          <div className="flex items-center gap-1.5 pl-1.5 ml-1 border-l border-[var(--reader-border)] shrink-0">
            <div className="relative hidden sm:block">
              <button
                type="button"
                data-tour="reader-progress-btn"
                onClick={(e) => {
                  e.stopPropagation();
                  setGoalMenuOpen((v) => !v);
                  setAaOpen(false);
                  setMoreMenuOpen(false);
                }}
                className="h-8 px-2.5 rounded-full bg-[var(--reader-surface-2)]/80 hover:bg-[var(--reader-surface-2)] text-[var(--reader-ink)] text-xs font-bold tabular-nums inline-flex items-center gap-1 transition cursor-pointer"
                title={isZhUI ? "今日目标与阅读统计" : "Daily goal & reading statistics"}
              >
                <Target className="w-3.5 h-3.5 text-rose-500 shrink-0" />
                <span>
                  {activity.todayCoins}/{activity.dailyGoal}
                </span>
                <ChevronDown className="w-3 h-3 opacity-60" />
              </button>

              <ProgressStatsPopover
                open={goalMenuOpen}
                userId={profile.id}
                langCode={lesson.language_code}
                uiLocale={profile.ui_locale}
                knownCount={totalKnownAll}
                lingqsCreated={Math.max(todayStats.lingqs_created, sessionLingqsCreated)}
                wordsRead={todayStats.words_read}
                newWordsPassed={todayStats.lexemes_graduated}
                currentLessonDifficulty={lessonDText}
                activity={activity}
                onChangeDailyGoal={(coins) => {
                  setActivity(setDailyGoal(profile.id, lesson.language_code, coins));
                }}
                onActivityUpdated={(next) => setActivity(next)}
                onViewAllStats={() => {
                  setGoalMenuOpen(false);
                  setOverlayModal("stats");
                }}
                onClose={() => setGoalMenuOpen(false)}
              />
            </div>

            <GlobalLanguageSwitcher
              profile={profile}
              activeLangCode={lesson.language_code}
              badgeLabel={`${profRecord.state.readingRating} · ${ratingToScaleTier(profRecord.state.readingRating).cefr}`}
              variant="reader"
              onOpenStats={() => {
                setGoalMenuOpen(false);
                setAaOpen(false);
                setMoreMenuOpen(false);
                setOverlayModal("stats");
              }}
            />
          </div>
        </div>

        {/* Hairline Sentence Mode Progress Bar */}
        {mode === "sentence" && (
          <div
            dir="ltr"
            className="absolute bottom-0 inset-x-0 h-[2px] bg-[var(--reader-border)]"
          >
            <div
              className="h-full bg-[var(--reader-accent)] transition-all duration-300"
              style={{
                width: `${Math.round(((activeSentenceIdx + 1) / Math.max(1, sentences.length)) * 100)}%`,
              }}
            />
          </div>
        )}
      </header>

      {customAiCfg.enabled &&
        customAiCfg.presetId !== "core_framework" &&
        !legacyPresetDismissed && (
          <div className="shrink-0 w-full bg-[var(--reader-surface-2)]/90 border-b border-[var(--reader-border)] px-4 py-1.5 flex items-center justify-center gap-3 text-xs text-[var(--reader-ink)]">
            <span className="truncate">
              {isZhUI
                ? "当前 AI 查词预设仍为旧版（可能导致旧格式或长释义），建议切换至最新 V3.4 两层语境精读规范。"
                : "Your AI lookup preset is using a legacy template. Switch to the latest V3.4 two-tier spec."}
            </span>
            <button
              type="button"
              onClick={() => {
                const updated = {
                  ...customAiCfg,
                  presetId: "core_framework" as const,
                  customPrompt: "",
                };
                saveCustomAiConfig(updated);
                setCustomAiCfg(updated);
                setLegacyPresetDismissed(true);
                showToast(
                  isZhUI
                    ? "已切换至最新 V3.4 两层语境精读规范"
                    : "Switched to V3.4 two-tier spec"
                );
              }}
              className="shrink-0 h-6 px-2.5 rounded-full bg-[var(--reader-accent)] text-white font-semibold hover:opacity-90 transition cursor-pointer"
            >
              {isZhUI ? "一键切换 V3.4" : "Switch to V3.4"}
            </button>
            <button
              type="button"
              onClick={() => setLegacyPresetDismissed(true)}
              className="shrink-0 p-1 rounded-full text-[var(--reader-muted)] hover:text-[var(--reader-ink)] transition cursor-pointer"
              aria-label={isZhUI ? "关闭提示" : "Dismiss"}
            >
              <X className="w-3.5 h-3.5" />
            </button>
          </div>
        )}

      {/* Main Reading Canvas (zero fixed right sidebar; bottom padding only when audio dock exists) */}
      <div
        className={`flex-1 min-h-0 w-full ${
          hasFullAudio ? "pb-[62px]" : "pb-2"
        } flex flex-col relative`}
      >
        {toast && (
          <div
            style={{
              backgroundColor: "var(--reader-ink)",
              color: "var(--reader-surface)",
            }}
            className="ling-popup-enter fixed top-16 left-1/2 -translate-x-1/2 z-50 text-xs font-medium px-3.5 py-1.5 rounded-full shadow-lg"
          >
            {toast}
          </div>
        )}

        {resolvedAudioSrc && (
          <audio
            ref={chapterAudioRef}
            src={resolvedAudioSrc}
            preload="metadata"
            loop={loopSentence}
            onError={() => {
              if (!audioProxyFallback && canProxyAudio) {
                // Preserve current/saved playback position across proxy src switch
                const cur = chapterAudioRef.current?.currentTime || lastSavedPosRef.current.audioTime;
                if (pendingAudioRestoreRef.current === null && cur > 0) {
                  pendingAudioRestoreRef.current = cur;
                }
                setAudioProxyFallback(true);
              }
            }}
            onCanPlay={(e) => {
              const dur = e.currentTarget.duration;
              const maxBound = audioClipEnd !== null ? Math.min(dur, audioClipEnd) : dur;
              if (pendingAudioRestoreRef.current !== null && Number.isFinite(dur) && dur > 0) {
                const target = Math.max(
                  audioClipStart,
                  Math.min(pendingAudioRestoreRef.current, Math.max(audioClipStart, maxBound - 0.5))
                );
                if (Math.abs(e.currentTarget.currentTime - target) > 1.2) {
                  e.currentTarget.currentTime = target;
                }
                setChapterCurrentTime(target);
                pendingAudioRestoreRef.current = null;
              } else if (
                audioClipStart > 0 &&
                Number.isFinite(dur) &&
                dur > audioClipStart &&
                e.currentTarget.currentTime < audioClipStart - 0.5
              ) {
                e.currentTarget.currentTime = audioClipStart;
                setChapterCurrentTime(audioClipStart);
              }
              if (pendingAutoPlayAfterProxyRef.current) {
                pendingAutoPlayAfterProxyRef.current = false;
                e.currentTarget.playbackRate = Math.max(0.75, playbackRate);
                e.currentTarget.play().catch(() => {
                  showToast(
                    profile.ui_locale.startsWith("zh")
                      ? "原版音频加载受限，可按 A 键使用 AI 语音朗读当前句"
                      : "Original audio unavailable; press A to read sentence with AI TTS"
                  );
                });
              }
            }}
            onLoadedMetadata={(e) => {
              applySoftAudioGain(e.currentTarget, chapterVolume);
              const dur = e.currentTarget.duration;
              if (Number.isFinite(dur) && dur > 0) {
                setChapterDuration(dur);
                const maxBound = audioClipEnd !== null ? Math.min(dur, audioClipEnd) : dur;
                if (pendingAudioRestoreRef.current !== null) {
                  const target = Math.max(
                    audioClipStart,
                    Math.min(pendingAudioRestoreRef.current, Math.max(audioClipStart, maxBound - 0.5))
                  );
                  try {
                    e.currentTarget.currentTime = target;
                  } catch {
                    // Retry in onCanPlay
                  }
                  setChapterCurrentTime(target);
                  if (e.currentTarget.readyState >= 2 && Math.abs(e.currentTarget.currentTime - target) < 2) {
                    pendingAudioRestoreRef.current = null;
                  }
                } else if (audioClipStart > 0 && dur > audioClipStart && e.currentTarget.currentTime < audioClipStart - 0.5) {
                  try {
                    e.currentTarget.currentTime = audioClipStart;
                  } catch {
                    // Retry in onCanPlay
                  }
                  setChapterCurrentTime(audioClipStart);
                }
              }
            }}
            onTimeUpdate={(e) => {
              const el = e.currentTarget;
              const curTime = el.currentTime;
              // Auto-stop at virtual clip end (#t=start,end)
              if (audioClipEnd !== null && curTime >= audioClipEnd) {
                slowReplayStopAtRef.current = null;
                sentenceStopAtRef.current = null;
                el.pause();
                el.currentTime = audioClipEnd;
                setChapterCurrentTime(audioClipEnd);
                return;
              }
              // Auto-stop independent 0.85x sentence replay at sentence end
              if (slowReplayStopAtRef.current !== null && curTime >= slowReplayStopAtRef.current) {
                slowReplayStopAtRef.current = null;
                el.pause();
                if (slowReplayPrevRateRef.current !== null) {
                  el.playbackRate = slowReplayPrevRateRef.current;
                  slowReplayPrevRateRef.current = null;
                }
                setReplayingSlowSentence(false);
                return;
              }
              // Auto-stop single-sentence playback in Sentence Mode at sentence end
              if (sentenceStopAtRef.current !== null && curTime >= sentenceStopAtRef.current) {
                sentenceStopAtRef.current = null;
                el.pause();
                return;
              }
              const sec = Math.floor(curTime);
              setChapterCurrentTime((prev) => (Math.floor(prev) === sec ? prev : curTime));
              // Real listening time tracking (LingQ formula: 1 coin per 12s = 300 coins/hour)
              if (listenLastTimeRef.current !== null) {
                const dt = curTime - listenLastTimeRef.current;
                if (dt > 0 && dt < 3.0) {
                  listenAccumSecRef.current += dt;
                  if (listenAccumSecRef.current >= LINGQ_COIN_RULES.LISTEN_SECONDS_PER_COIN) {
                    const earnedCoins = Math.floor(
                      listenAccumSecRef.current / LINGQ_COIN_RULES.LISTEN_SECONDS_PER_COIN
                    );
                    listenAccumSecRef.current -= earnedCoins * LINGQ_COIN_RULES.LISTEN_SECONDS_PER_COIN;
                    setActivity(awardCoins(profile.id, lesson.language_code, earnedCoins));
                    recordDailyStat(profile.id, lesson.language_code, {
                      listen_minutes: Math.round(((earnedCoins * LINGQ_COIN_RULES.LISTEN_SECONDS_PER_COIN) / 60) * 100) / 100,
                    });
                  }
                }
              }
              listenLastTimeRef.current = curTime;
              const dur = el.duration;
              if (mode !== "sentence" && Number.isFinite(dur) && dur > 0 && sentences.length > 0) {
                const lo = resolveSentenceAtTime(
                  curTime,
                  dur,
                  sentenceAudioMap,
                  effectiveAudioSyncCal,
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
                const pitchEl = chapterAudioRef.current as HTMLAudioElement & {
                  preservesPitch?: boolean;
                  mozPreservesPitch?: boolean;
                  webkitPreservesPitch?: boolean;
                };
                pitchEl.preservesPitch = true;
                pitchEl.mozPreservesPitch = true;
                pitchEl.webkitPreservesPitch = true;
                if (!replayingSlowSentence) {
                  chapterAudioRef.current.playbackRate = Math.max(0.75, playbackRate);
                }
              }
              setChapterPlaying(true);
              sendReadingEvent({
                event_type: "audio_toggle",
                lesson_id: lesson.id,
                lang: lesson.language_code,
                session_id: readingSessionIdRef.current,
                payload: { playing: true },
              });
            }}
            onPause={() => {
              setChapterPlaying(false);
              sendReadingEvent({
                event_type: "audio_toggle",
                lesson_id: lesson.id,
                lang: lesson.language_code,
                session_id: readingSessionIdRef.current,
                payload: { playing: false },
              });
            }}
            onEnded={() => {
              setChapterPlaying(false);
              setReplayingSlowSentence(false);
              slowReplayStopAtRef.current = null;
              sentenceStopAtRef.current = null;
            }}
            className="hidden"
          />
        )}

        <div className="flex-1 min-h-0 relative flex flex-col">
          {showReaderGuide && (
            <div className="px-4 sm:px-10 pt-1.5 pb-1 z-20 flex justify-center">
              <div
                style={{
                  backgroundColor: "var(--reader-surface)",
                  borderColor: "var(--reader-border)",
                }}
                className="w-full max-w-[740px] rounded-xl border px-3.5 py-2 flex flex-wrap items-center justify-between gap-2 text-xs text-[var(--reader-muted)]"
              >
                <div className="flex flex-wrap items-center gap-x-4 gap-y-1">
                  <span>· {r.readerGuideClickWord}</span>
                  <span>
                    ·{" "}
                    {isZhUI
                      ? "直接拖选多个词（含数字）即可自动组短语并查释义"
                      : 'Use "+ Merge" or Shift+Click for phrases (native drag-copy preserved)'}
                  </span>
                </div>
                <button
                  type="button"
                  onClick={dismissReaderGuide}
                  className="shrink-0 rounded-lg px-2.5 py-1 text-[11px] font-semibold bg-[var(--reader-ink)] text-[var(--reader-surface)] hover:opacity-90 transition cursor-pointer"
                >
                  {r.readerGuideGotIt}
                </button>
              </div>
            </div>
          )}

          {/* Top soft paper fade curtain */}
          <div
            className="pointer-events-none absolute top-0 inset-x-0 h-5 z-10"
            style={{
              background: `linear-gradient(to bottom, ${theme.hex}, transparent)`,
            }}
          />

          {/* Page Mode Side Turn-Page Controls (balanced 64–76px margin zones) */}
          {mode === "page" && totalPages > 1 && pageIdx > 0 && (
            <button
              type="button"
              onClick={() => goToPage(pageIdx - 1)}
              title={r.readerPrevPage}
              aria-label={r.readerPrevPage}
              className="hidden sm:flex items-center justify-center absolute left-2 top-2 bottom-2 w-16 lg:w-[76px] z-10 rounded-xl hover:bg-[var(--reader-surface-2)]/30 text-[var(--reader-muted)]/70 hover:text-[var(--reader-ink)] transition cursor-pointer"
            >
              <ChevronLeft className="w-5 h-5 stroke-[1.75]" />
            </button>
          )}
          {mode === "page" && totalPages > 1 && pageIdx < totalPages - 1 && (
            <button
              type="button"
              data-tour="reader-next-page"
              onClick={() => goToPage(pageIdx + 1)}
              title={r.readerNextPage}
              aria-label={r.readerNextPage}
              className="hidden sm:flex items-center justify-center absolute right-2 top-2 bottom-2 w-16 lg:w-[76px] z-10 rounded-xl hover:bg-[var(--reader-surface-2)]/30 text-[var(--reader-muted)]/70 hover:text-[var(--reader-ink)] transition cursor-pointer"
            >
              <ChevronRight className="w-5 h-5 stroke-[1.75]" />
            </button>
          )}

          {youtubeVideoId && !effectiveAudioUrl && (
            <div className={ytViewMode === "expanded" ? "px-5 sm:px-12 pt-4 shrink-0" : ""}>
              <YouTubePlayerDock
                ref={ytPlayerRef}
                videoId={youtubeVideoId}
                viewMode={ytViewMode}
                isZh={isZhUI}
                onViewModeChange={handleYouTubeViewModeChange}
                onReady={(dur) => {
                  if (dur > 0) setChapterDuration(dur);
                }}
                onPlayStateChange={(isPlaying) => {
                  if (isPlaying && audioRef.current) {
                    audioRef.current.pause();
                    setPlayingKey(null);
                  }
                  setChapterPlaying(isPlaying);
                }}
                onTimeUpdate={(curTime, dur) => {
                  if (dur > 0) setChapterDuration(dur);
                  if (
                    sentenceStopAtRef.current !== null &&
                    curTime >= sentenceStopAtRef.current
                  ) {
                    sentenceStopAtRef.current = null;
                    ytPlayerRef.current?.pause();
                    return;
                  }
                  const sec = Math.floor(curTime);
                  setChapterCurrentTime((prev) =>
                    Math.floor(prev) === sec ? prev : curTime
                  );
                  if (listenLastTimeRef.current !== null) {
                    const dt = curTime - listenLastTimeRef.current;
                    if (dt > 0 && dt < 3.0) {
                      listenAccumSecRef.current += dt;
                      if (
                        listenAccumSecRef.current >=
                        LINGQ_COIN_RULES.LISTEN_SECONDS_PER_COIN
                      ) {
                        const earnedCoins = Math.floor(
                          listenAccumSecRef.current /
                            LINGQ_COIN_RULES.LISTEN_SECONDS_PER_COIN
                        );
                        listenAccumSecRef.current -=
                          earnedCoins * LINGQ_COIN_RULES.LISTEN_SECONDS_PER_COIN;
                        setActivity(
                          awardCoins(profile.id, lesson.language_code, earnedCoins)
                        );
                        recordDailyStat(profile.id, lesson.language_code, {
                          listen_minutes:
                            Math.round(
                              ((earnedCoins *
                                LINGQ_COIN_RULES.LISTEN_SECONDS_PER_COIN) /
                                60) *
                                100
                            ) / 100,
                        });
                      }
                    }
                  }
                  listenLastTimeRef.current = curTime;
                  if (mode !== "sentence" && dur > 0 && sentences.length > 0) {
                    const lo = resolveSentenceAtTime(
                      curTime,
                      dur,
                      sentenceAudioMap,
                      effectiveAudioSyncCal,
                      sentenceTimestamps
                    );
                    setActiveSentenceIdx((prev) => (prev === lo ? prev : lo));
                  }
                }}
              />
            </div>
          )}

          <div
            ref={textScrollRef}
            onMouseUp={() => {
              if (typeof window === "undefined") return;
              const sel = window.getSelection();
              if (!sel || sel.isCollapsed || sel.rangeCount === 0) return;
              try {
                const range = sel.getRangeAt(0);
                if (!textScrollRef.current?.contains(range.commonAncestorContainer)) return;

                const findSentEl = (node: Node | null): HTMLElement | null => {
                  if (!node) return null;
                  const el = node.nodeType === 1 ? (node as HTMLElement) : node.parentElement;
                  return (el?.closest("[data-sentence-idx]") as HTMLElement | null) ?? null;
                };
                const startSentEl = findSentEl(range.startContainer);
                const endSentEl = findSentEl(range.endContainer);
                const sentEl =
                  findSentEl(range.commonAncestorContainer) ??
                  (startSentEl && endSentEl && startSentEl === endSentEl ? startSentEl : null);
                if (!sentEl) return;
                if (startSentEl && endSentEl && startSentEl !== endSentEl) return;

                const sIdx = Number(sentEl.dataset.sentenceIdx);
                const sentObj = sentences.find((s) => s.index === sIdx);
                if (!sentObj) return;

                // LingQ-style: strictly collect all word tokens overlapped by the drag range
                // (works even when drag starts/ends on spaces, punctuation, or outer sentence container)
                const tokenEls = Array.from(sentEl.querySelectorAll<HTMLElement>("[data-token-idx]"));
                let startIdx = Number.POSITIVE_INFINITY;
                let endIdx = -1;
                let firstHitEl: HTMLElement | null = null;
                let lastHitEl: HTMLElement | null = null;
                const tokenRange = document.createRange();
                for (const tkEl of tokenEls) {
                  const idx = Number(tkEl.dataset.tokenIdx);
                  if (!Number.isFinite(idx)) continue;
                  const tk = sentObj.tokens[idx];
                  if (!tk || !(tk.isWordLike || /\d/.test(tk.text))) continue;
                  tokenRange.selectNodeContents(tkEl);
                  const strictlyOverlaps =
                    range.compareBoundaryPoints(Range.END_TO_START, tokenRange) < 0 &&
                    range.compareBoundaryPoints(Range.START_TO_END, tokenRange) > 0;
                  if (!strictlyOverlaps) continue;
                  if (idx < startIdx) {
                    startIdx = idx;
                    firstHitEl = tkEl;
                  }
                  if (idx > endIdx) {
                    endIdx = idx;
                    lastHitEl = tkEl;
                  }
                }
                if (!Number.isFinite(startIdx) || endIdx < startIdx) return;

                const spannedWords = sentObj.tokens
                  .slice(startIdx, endIdx + 1)
                  .filter((tk) => tk.isWordLike || /\d/.test(tk.text));
                if (spannedWords.length < 2 || spannedWords.length > 8) return;

                const phraseText = sentObj.tokens
                  .slice(startIdx, endIdx + 1)
                  .map((tk) => tk.text)
                  .join("")
                  .replace(/\s+/g, " ")
                  .trim();
                if (!phraseText) return;

                const rawRect = range.getBoundingClientRect();
                const fallbackRect =
                  firstHitEl && lastHitEl
                    ? {
                        left: Math.min(firstHitEl.getBoundingClientRect().left, lastHitEl.getBoundingClientRect().left),
                        right: Math.max(firstHitEl.getBoundingClientRect().right, lastHitEl.getBoundingClientRect().right),
                        top: Math.min(firstHitEl.getBoundingClientRect().top, lastHitEl.getBoundingClientRect().top),
                        bottom: Math.max(firstHitEl.getBoundingClientRect().bottom, lastHitEl.getBoundingClientRect().bottom),
                      }
                    : null;
                const rect =
                  rawRect.width > 0 || !fallbackRect
                    ? rawRect
                    : {
                        left: fallbackRect.left,
                        width: fallbackRect.right - fallbackRect.left,
                        top: fallbackRect.top,
                        bottom: fallbackRect.bottom,
                      };
                const anchorPos = {
                  x: rect.left + rect.width / 2,
                  y: rect.top,
                  bottom: rect.bottom,
                };

                // Immediately replace native browser selection with unified LingQ phrase highlight & open popup
                sel.removeAllRanges();
                setSelectionPill(null);
                setActivePhraseSpan({
                  sentenceIndex: sentObj.index,
                  startTokenIdx: startIdx,
                  endTokenIdx: endIdx,
                });
                const phraseToken: WordToken = {
                  text: phraseText,
                  normalized: normalizeTerm(phraseText),
                  isWordLike: true,
                  sentenceIndex: sentObj.index,
                };
                void handleSelectWord(phraseToken, sentObj.text, true, anchorPos, startIdx, endIdx);
              } catch {
                // ignore selection errors
              }
            }}
            className={`flex-1 min-h-0 ling-scroll ${
              mode === "page"
                ? "overflow-y-auto sm:overflow-y-hidden px-6 sm:px-16 pt-3 pb-4"
                : mode === "sentence"
                  ? "overflow-y-auto px-5 sm:px-14 pt-6 pb-8"
                  : "overflow-y-auto px-5 sm:px-12 pt-5 pb-12"
            } flex justify-center`}
          >
            {mode === "sentence" ? (
              /* Studio Focus Sentence Mode: subtle prev/next context + counter + replay pill */
              <div className="w-full max-w-[1120px] min-h-[62dvh] flex items-center justify-between gap-6 sm:gap-10 py-6">
                <button
                  type="button"
                  disabled={activeSentenceIdx <= 0}
                  onClick={() => {
                    stopAudio();
                    setActiveSentenceIdx((i) => Math.max(0, i - 1));
                  }}
                  title={t.previousSentence}
                  aria-label={t.previousSentence}
                  className="w-11 h-11 rounded-full flex items-center justify-center border border-transparent hover:border-[var(--reader-border-strong)] hover:bg-[var(--reader-surface-2)]/60 text-[var(--reader-muted)] hover:text-[var(--reader-ink)] disabled:opacity-15 transition cursor-pointer shrink-0"
                >
                  <ChevronLeft className="w-5 h-5" />
                </button>

                <div className="flex-1 min-w-0 max-w-[860px] mx-auto flex flex-col justify-center gap-6">
                  {/* Sentence Counter & Quick Replay Strip */}
                  <div className="flex items-center justify-center gap-3 text-[12px] text-[var(--reader-muted)]">
                    <span className="font-mono tabular-nums tracking-wide">
                      {sentences.length > 0 ? activeSentenceIdx + 1 : 0} / {sentences.length}
                    </span>
                    {currentSentence && (
                      <>
                        <button
                          type="button"
                          onClick={() => playSingleSentence(currentSentence.index)}
                          className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full border border-[var(--reader-border)] bg-[var(--reader-surface)] hover:bg-[var(--reader-surface-2)] text-[var(--reader-ink)] transition cursor-pointer"
                        >
                          <Volume2 className="w-3.5 h-3.5" />
                          <span>{t.playSentence}</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            toggleSaveQuote({
                              languageCode: lesson.language_code,
                              text: currentSentence.text,
                              lessonId: lesson.id,
                              lessonTitle: lesson.title,
                            });
                            setQuoteVersion((v) => v + 1);
                          }}
                          className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full border transition cursor-pointer ${
                            quoteVersion >= 0 && isQuoteSaved(lesson.language_code, currentSentence.text)
                              ? "border-emerald-500/60 bg-emerald-500/12 text-emerald-700 font-semibold"
                              : "border-[var(--reader-border)] bg-[var(--reader-surface)] hover:bg-[var(--reader-surface-2)] text-[var(--reader-ink)]"
                          }`}
                        >
                          <Bookmark className="w-3.5 h-3.5" />
                          <span>
                            {quoteVersion >= 0 && isQuoteSaved(lesson.language_code, currentSentence.text)
                              ? isZhUI ? "已收好句" : "Saved"
                              : isZhUI ? "收好句" : "Save"}
                          </span>
                        </button>
                        <button
                          type="button"
                          onClick={() => setSentenceTransOpen((v) => !v)}
                          className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full border transition cursor-pointer ${
                            sentenceTransOpen
                              ? "border-emerald-500/60 bg-emerald-500/12 text-emerald-700 font-semibold"
                              : "border-[var(--reader-border)] bg-[var(--reader-surface)] hover:bg-[var(--reader-surface-2)] text-[var(--reader-ink)]"
                          }`}
                        >
                          <Languages className="w-3.5 h-3.5" />
                          <span>
                            {sentenceTransOpen
                              ? isZhUI ? "隐藏译文" : "Hide"
                              : isZhUI ? "译文" : "Translate"}
                          </span>
                        </button>
                      </>
                    )}
                  </div>

                  {/* Subtle Previous Sentence Context */}
                  {activeSentenceIdx > 0 && sentences[activeSentenceIdx - 1] && (
                    <button
                      type="button"
                      onClick={() => {
                        stopAudio();
                        setActiveSentenceIdx((i) => Math.max(0, i - 1));
                      }}
                      dir={langConfig.rtl ? "rtl" : "ltr"}
                      style={{ fontFamily: fontOpt.fontFamily }}
                      className="text-left text-[15px] sm:text-[16px] leading-relaxed text-[var(--reader-muted)] opacity-45 hover:opacity-75 transition line-clamp-2 cursor-pointer"
                    >
                      {sentences[activeSentenceIdx - 1].text}
                    </button>
                  )}

                  {/* Active Focus Sentence */}
                  {currentSentence && (
                    <div
                      dir={langConfig.rtl ? "rtl" : "ltr"}
                      data-sentence-idx={currentSentence.index}
                      data-peek={peekSentenceIdx === currentSentence.index ? "true" : "false"}
                      onClick={() => {
                        if (listeningLens && hasFullAudio) {
                          setPeekSentenceIdx((prev) =>
                            prev === currentSentence.index ? null : currentSentence.index
                          );
                        }
                      }}
                      style={{
                        ...typographyStyle,
                        fontSize: Math.min(30, appearance.fontSize + 5),
                        lineHeight: Math.max(1.7, appearance.lineHeight),
                      }}
                      className={`py-2 text-[var(--reader-ink)] ${
                        listeningLens && hasFullAudio ? "listening-lens-veil cursor-pointer" : ""
                      }`}
                    >
                      {renderSentenceTokens(currentSentence)}
                    </div>
                  )}

                  {/* Optional Sentence Mode Translation */}
                  {sentenceTransOpen && currentSentence && (
                    <div className="rounded-xl border border-[var(--reader-border)] bg-[var(--reader-surface)]/80 px-4 py-3 text-[15px] leading-relaxed text-[var(--reader-muted)]">
                      {sentenceTransLoading ? (
                        <span className="inline-flex items-center gap-1.5 text-xs opacity-80">
                          <Loader2 className="w-3.5 h-3.5 animate-spin" />
                          <span>{isZhUI ? "翻译中..." : "Translating..."}</span>
                        </span>
                      ) : (
                        <span>{sentenceTransText}</span>
                      )}
                    </div>
                  )}

                  {/* Subtle Next Sentence Context or Complete Lesson on Last Sentence */}
                  {activeSentenceIdx < sentences.length - 1 && sentences[activeSentenceIdx + 1] ? (
                    <button
                      type="button"
                      onClick={() => {
                        stopAudio();
                        setActiveSentenceIdx((i) => Math.min(sentences.length - 1, i + 1));
                      }}
                      dir={langConfig.rtl ? "rtl" : "ltr"}
                      style={{ fontFamily: fontOpt.fontFamily }}
                      className="text-left text-[15px] sm:text-[16px] leading-relaxed text-[var(--reader-muted)] opacity-45 hover:opacity-75 transition line-clamp-2 cursor-pointer"
                    >
                      {sentences[activeSentenceIdx + 1].text}
                    </button>
                  ) : (
                    sentences.length > 0 && (
                      <div className="pt-3 space-y-2.5">
                        <button
                          type="button"
                          disabled={finishingLesson}
                          onClick={() => handleFinishLesson("ignore")}
                          className="w-full py-3 rounded-xl bg-[var(--reader-accent)] hover:opacity-92 text-white text-sm font-semibold flex items-center justify-center gap-2 transition cursor-pointer disabled:opacity-60"
                        >
                          {finishingLesson ? (
                            <Loader2 className="w-4 h-4 animate-spin" />
                          ) : (
                            <CheckCircle2 className="w-4 h-4" />
                          )}
                          <span>{isZhUI ? "完成本课" : "Complete Lesson"}</span>
                        </button>
                        {courseContext && nextChapter && (
                          <div className="flex justify-end">
                            <button
                              type="button"
                              disabled={switchingChapter}
                              onClick={() => handleGoToChapter(nextChapter.num)}
                              className="inline-flex items-center gap-1 text-xs font-medium text-[var(--reader-muted)] hover:text-[var(--reader-ink)] cursor-pointer transition"
                            >
                              <span className="max-w-[220px] truncate">
                                {isZhUI ? `下一章：${nextChapter.title}` : `Next: ${nextChapter.title}`}
                              </span>
                              <ChevronRight className="w-4 h-4" />
                            </button>
                          </div>
                        )}
                      </div>
                    )
                  )}
                </div>

                <button
                  type="button"
                  disabled={activeSentenceIdx >= sentences.length - 1}
                  onClick={() => {
                    stopAudio();
                    setActiveSentenceIdx((i) => Math.min(sentences.length - 1, i + 1));
                  }}
                  title={t.nextSentence}
                  aria-label={t.nextSentence}
                  className="w-10 h-10 rounded-full flex items-center justify-center border border-transparent hover:border-[var(--reader-border-strong)] hover:bg-[var(--reader-surface-2)]/60 text-[var(--reader-muted)] hover:text-[var(--reader-ink)] disabled:opacity-15 transition cursor-pointer shrink-0"
                >
                  <ChevronRight className="w-5 h-5" />
                </button>
              </div>
            ) : (
              <article data-no-zhtw="true" className={`w-full py-2 ${pageWidthClass}`}>
                {mode === "page" && (
                  <div
                    dir="ltr"
                    className="w-full h-[2px] rounded-full bg-[var(--reader-border)] overflow-hidden mb-7"
                  >
                    <div
                      className="h-full bg-[var(--reader-accent)] transition-all duration-300"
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
                  <div className="mb-6 space-y-3">
                    <h1
                      dir={langConfig.rtl ? "rtl" : "ltr"}
                      style={{ fontFamily: fontOpt.fontFamily }}
                      className="text-[24px] sm:text-[28px] font-bold tracking-tight leading-snug"
                    >
                      {lesson.title}
                    </h1>
                    {!warmupDismissed && warmupTopWords.length > 0 && (
                      <div className="rounded-2xl border border-[var(--reader-border)] bg-[var(--reader-surface-2)]/55 px-3.5 py-2.5 text-xs">
                        <div className="flex items-center justify-between gap-2">
                          <button
                            type="button"
                            onClick={() => setWarmupExpanded((v) => !v)}
                            className="inline-flex items-center gap-1.5 font-semibold text-[var(--reader-ink)] hover:opacity-80 transition cursor-pointer"
                          >
                            <Sparkles className="w-3.5 h-3.5 text-emerald-600" />
                            <span>
                              {isZhUI
                                ? `读前 ${warmupTopWords.length} 词速览 · 点词预热`
                                : `Pre-read ${warmupTopWords.length}-word warmup`}
                            </span>
                            <ChevronDown
                              className={`w-3.5 h-3.5 text-[var(--reader-muted)] transition-transform ${
                                warmupExpanded ? "rotate-180" : ""
                              }`}
                            />
                          </button>
                          <button
                            type="button"
                            onClick={() => setWarmupDismissed(true)}
                            aria-label="Dismiss warmup"
                            className="p-1 rounded-lg text-[var(--reader-muted)] hover:text-[var(--reader-ink)] transition cursor-pointer"
                          >
                            <X className="w-3.5 h-3.5" />
                          </button>
                        </div>
                        {warmupExpanded && (
                          <div className="flex flex-wrap items-center gap-2 mt-2.5 pt-2 border-t border-[var(--reader-border)]">
                            {warmupTopWords.map((w) => (
                              <button
                                key={w.norm}
                                type="button"
                                onClick={(e) => {
                                  e.stopPropagation();
                                  const rect = e.currentTarget.getBoundingClientRect();
                                  const wordTok: WordToken = {
                                    text: w.text,
                                    normalized: w.norm,
                                    isWordLike: true,
                                    sentenceIndex: w.sentenceIndex,
                                  };
                                  void handleSelectWord(wordTok, w.sentence, false, {
                                    x: rect.left + rect.width / 2,
                                    y: rect.top,
                                    bottom: rect.bottom,
                                  });
                                }}
                                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl border border-[var(--reader-border)] bg-[var(--reader-surface)] hover:border-emerald-500/60 text-[13px] font-semibold text-[var(--reader-ink)] transition cursor-pointer"
                              >
                                <span>{w.text}</span>
                                <span className="text-[10.5px] font-normal text-[var(--reader-muted)] tabular-nums">
                                  ×{w.count}
                                </span>
                              </button>
                            ))}
                          </div>
                        )}
                      </div>
                    )}
                  </div>
                )}

                <div dir={langConfig.rtl ? "rtl" : "ltr"} style={typographyStyle}>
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
                      const followMode = appearance.audioFollowMode ?? "sentence";
                      return paraGroups.map((group) => {
                        const firstSent = group.items[0];
                        const isParaPlaying = group.items.some((s) => playingKey === `sent-${s.index}`);
                        const isParaActive = group.items.some((s) => activeSentenceIdx === s.index);
                        const isParaHighlighted =
                          hasFullAudio &&
                          followMode === "paragraph" &&
                          (isParaPlaying || (isParaActive && chapterPlaying));
                        const showAudioBar =
                          hasFullAudio &&
                          followMode !== "none" &&
                          (isParaPlaying || (isParaActive && chapterPlaying));
                        return (
                          <div
                            key={`para-${group.paraIdx}`}
                            style={{ marginBottom: `${appearance.paragraphSpacing}px` }}
                            onClick={() => {
                              if (
                                typeof window !== "undefined" &&
                                window.getSelection()?.toString().trim()
                              ) {
                                return;
                              }
                              if (inlineAnchor || selectedToken) {
                                setInlineAnchor(null);
                                setSelectedToken(null);
                                setActivePhraseSpan(null);
                                return;
                              }
                              if (listeningLens && hasFullAudio) {
                                setPeekSentenceIdx((prev) =>
                                  prev === firstSent.index ? null : firstSent.index
                                );
                                return;
                              }
                              if (hasFullAudio) {
                                jumpToSentence(firstSent.index, true);
                              }
                            }}
                            className={`group relative break-inside-avoid pl-3 -ml-3 border-l-2 transition-colors duration-200 ${
                              isParaHighlighted
                                ? "border-[var(--reader-accent)] bg-[var(--reader-accent-soft)]/55 rounded-r-lg py-0.5 pr-1"
                                : "border-transparent"
                            }`}
                          >
                            {hasFullAudio && (
                              <button
                                type="button"
                                onClick={(e) => {
                                  e.stopPropagation();
                                  jumpToSentence(firstSent.index, true);
                                }}
                                title={t.playSentence}
                                className={`hidden sm:inline-flex items-center justify-center w-7 h-7 rounded-full absolute -left-9 top-1 transition cursor-pointer ${
                                  showAudioBar
                                    ? "opacity-100 bg-[var(--reader-surface-2)] text-[var(--reader-ink)]"
                                    : "opacity-0 group-hover:opacity-75 hover:opacity-100 hover:bg-[var(--reader-surface-2)] text-[var(--reader-muted)]"
                                }`}
                              >
                                <Volume2 className="w-3.5 h-3.5" />
                              </button>
                            )}
                            <p className="leading-[inherit]">
                              {group.items.map((s, sIdx) => {
                                const isSentHighlighted =
                                  hasFullAudio &&
                                  followMode === "sentence" &&
                                  (playingKey === `sent-${s.index}` ||
                                    (activeSentenceIdx === s.index && chapterPlaying));
                                return (
                                  <span
                                    key={s.index}
                                    data-sentence-idx={s.index}
                                    data-peek={peekSentenceIdx === s.index ? "true" : "false"}
                                    ref={(el) => {
                                      sentenceRefs.current[s.index] = el as HTMLParagraphElement | null;
                                    }}
                                    className={[
                                      listeningLens && hasFullAudio ? "listening-lens-veil" : "",
                                      isSentHighlighted
                                        ? "bg-[var(--reader-accent-soft)]/85 rounded-[6px] px-1 -mx-0.5 box-decoration-clone transition-colors duration-200"
                                        : "",
                                    ]
                                      .filter(Boolean)
                                      .join(" ") || undefined}
                                  >
                                    {renderSentenceTokens(s)}
                                    {sIdx < group.items.length - 1 ? " " : ""}
                                  </span>
                                );
                              })}
                            </p>
                          </div>
                        );
                      });
                    })()
                  ) : (
                    visibleSentences.map((s) => {
                      const followMode = appearance.audioFollowMode ?? "sentence";
                      const sKey = `sent-${s.index}`;
                      const isPlaying = playingKey === sKey;
                      const isFocused = activeSentenceIdx === s.index;
                      const showAudioBar =
                        hasFullAudio &&
                        followMode !== "none" &&
                        (isPlaying || (isFocused && chapterPlaying));
                      return (
                        <div
                          key={s.index}
                          style={{ marginBottom: `${appearance.paragraphSpacing}px` }}
                          className="break-inside-avoid"
                        >
                          <p
                            data-sentence-idx={s.index}
                            data-peek={peekSentenceIdx === s.index ? "true" : "false"}
                            ref={(el) => {
                              sentenceRefs.current[s.index] = el;
                            }}
                            onClick={() => {
                              if (
                                typeof window !== "undefined" &&
                                window.getSelection()?.toString().trim()
                              ) {
                                return;
                              }
                              if (inlineAnchor || selectedToken) {
                                setInlineAnchor(null);
                                setSelectedToken(null);
                                setActivePhraseSpan(null);
                                return;
                              }
                              if (listeningLens && hasFullAudio) {
                                setPeekSentenceIdx((prev) => (prev === s.index ? null : s.index));
                                return;
                              }
                              if (hasFullAudio) {
                                jumpToSentence(s.index, true);
                              }
                            }}
                            className={`group relative pl-3 -ml-3 border-l-2 transition-colors duration-200 ${
                              showAudioBar
                                ? "border-[var(--reader-accent)] bg-[var(--reader-accent-soft)]/70 rounded-r-lg py-0.5 pr-1"
                                : "border-transparent"
                            } ${listeningLens && hasFullAudio ? "listening-lens-veil" : ""}`}
                          >
                            {hasFullAudio && (
                              <button
                                type="button"
                                onClick={(e) => {
                                  e.stopPropagation();
                                  if (isPlaying) stopAudio();
                                  else jumpToSentence(s.index, true);
                                }}
                                title={t.playSentence}
                                className={`hidden sm:inline-flex items-center justify-center w-7 h-7 rounded-full absolute -left-9 top-1 transition cursor-pointer ${
                                  showAudioBar
                                    ? "opacity-100 bg-[var(--reader-surface-2)] text-[var(--reader-ink)]"
                                    : "opacity-0 group-hover:opacity-75 hover:opacity-100 hover:bg-[var(--reader-surface-2)] text-[var(--reader-muted)]"
                                }`}
                              >
                                <Volume2 className="w-3.5 h-3.5" />
                              </button>
                            )}
                            {renderSentenceTokens(s)}
                          </p>
                        </div>
                      );
                    })
                  )}
                </div>

                {/* Mobile Page Mode Prev/Next Controls */}
                {mode === "page" && totalPages > 1 && (
                  <div className="sm:hidden mt-6 mb-4 flex items-center justify-between gap-2 pt-3 border-t border-[var(--reader-border)]">
                    <button
                      type="button"
                      disabled={pageIdx <= 0}
                      onClick={() => goToPage(pageIdx - 1)}
                      className="inline-flex items-center gap-1 min-h-[42px] px-4 rounded-xl border border-[var(--reader-border)] bg-[var(--reader-surface)] text-xs font-semibold disabled:opacity-35 cursor-pointer"
                    >
                      <ChevronLeft className="w-4 h-4" />
                      {r.readerPrevShort}
                    </button>
                    <span className="text-xs font-medium text-[var(--reader-muted)] tabular-nums">
                      {pageIdx + 1} / {totalPages}
                    </span>
                    <button
                      type="button"
                      disabled={pageIdx >= totalPages - 1}
                      onClick={() => goToPage(pageIdx + 1)}
                      className="inline-flex items-center gap-1 px-3.5 py-2 rounded-xl border border-[var(--reader-border)] bg-[var(--reader-surface)] text-xs font-semibold disabled:opacity-35 cursor-pointer"
                    >
                      {r.readerNextShort}
                      <ChevronRight className="w-4 h-4" />
                    </button>
                  </div>
                )}

                {/* Calm Finish Lesson Footer (Lektio 2.0: zero blue-word settlement) */}
                {(mode !== "page" || pageIdx >= totalPages - 1) && (
                  <div className="mt-12 pb-10 space-y-3.5">
                    <div className="rounded-2xl border border-[var(--reader-border)] bg-[var(--reader-surface)] p-4">
                      <button
                        type="button"
                        disabled={finishingLesson}
                        onClick={() => handleFinishLesson("ignore")}
                        className="w-full py-3 rounded-xl bg-[var(--reader-accent)] hover:opacity-92 text-white text-sm font-semibold flex items-center justify-center gap-2 transition cursor-pointer disabled:opacity-60"
                      >
                        {finishingLesson ? (
                          <Loader2 className="w-4 h-4 animate-spin" />
                        ) : (
                          <CheckCircle2 className="w-4 h-4" />
                        )}
                        <span>{isZhUI ? "完成本课" : "Complete Lesson"}</span>
                      </button>
                    </div>

                    {courseContext && (prevChapter || nextChapter) && (
                      <div className="flex flex-wrap items-center justify-between gap-3 text-xs font-medium pt-1 text-[var(--reader-muted)]">
                        {prevChapter ? (
                          <button
                            type="button"
                            disabled={switchingChapter}
                            onClick={() => handleGoToChapter(prevChapter.num)}
                            className="inline-flex items-center gap-1 hover:text-[var(--reader-ink)] cursor-pointer transition"
                          >
                            <ChevronLeft className="w-4 h-4" />
                            <span className="max-w-[200px] truncate">{prevChapter.title}</span>
                          </button>
                        ) : (
                          <span />
                        )}

                        <Link
                          href={`/courses/${courseContext.slug}?lang=${lesson.language_code}`}
                          className="hover:text-[var(--reader-ink)] underline decoration-dotted transition"
                        >
                          {isZhUI
                            ? `全部 ${courseContext.chapters.length} 章`
                            : `All ${courseContext.chapters.length} Chapters`}
                        </Link>

                        {nextChapter ? (
                          <button
                            type="button"
                            disabled={switchingChapter}
                            onClick={() => handleGoToChapter(nextChapter.num)}
                            className="inline-flex items-center gap-1 text-[var(--reader-accent)] font-semibold hover:opacity-80 cursor-pointer transition"
                          >
                            <span className="max-w-[220px] truncate">
                              {switchingChapter
                                ? isZhUI
                                  ? "加载中..."
                                  : "Loading..."
                                : `${isZhUI ? "下一章：" : "Next: "}${nextChapter.title}`}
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

          {/* Floating manual Sync pill: jump to currently playing sentence on demand */}
          {syncPillDir && (
            <button
              type="button"
              onClick={handleJumpToActiveSentence}
              title={isZhUI ? "跳转到正在朗读的句子" : "Jump to currently playing sentence"}
              style={{
                backgroundColor: "var(--reader-surface)",
                borderColor: "var(--reader-border)",
                color: "var(--reader-accent)",
                boxShadow: "var(--reader-shadow)",
              }}
              className="absolute bottom-4 left-1/2 -translate-x-1/2 z-20 h-9 px-3.5 rounded-full border text-xs font-semibold inline-flex items-center gap-1.5 hover:brightness-95 active:scale-95 transition cursor-pointer"
            >
              <AudioLines className="w-3.5 h-3.5 shrink-0" />
              <span>{isZhUI ? "回到朗读" : "Sync"}</span>
              {syncPillDir === "up" ? (
                <ArrowUp className="w-3.5 h-3.5 shrink-0" />
              ) : (
                <ArrowDown className="w-3.5 h-3.5 shrink-0" />
              )}
            </button>
          )}

          {/* Bottom soft paper fade curtain */}
          <div
            className="pointer-events-none absolute bottom-0 inset-x-0 h-8 z-10"
            style={{ background: `linear-gradient(to top, ${theme.hex}, transparent)` }}
          />
        </div>

        {/* Non-hijacking Drag-to-Translate + Save Quote Mini Pill (native Ctrl+C / Cmd+C untouched) */}
        {selectionPill && !inlineAnchor && (
          <div
            onMouseDown={(e) => e.preventDefault()}
            style={{
              left: Math.min(
                Math.max(16, selectionPill.x - 86),
                typeof window !== "undefined" ? window.innerWidth - 190 : selectionPill.x
              ),
              top: Math.max(56, selectionPill.y - 44),
              backgroundColor: "var(--reader-ink)",
              color: "var(--reader-surface)",
              boxShadow: "var(--reader-shadow)",
            }}
            className="fixed z-50 h-9 px-1.5 rounded-full text-[12px] font-medium inline-flex items-center gap-1"
          >
            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                const p = selectionPill;
                setSelectionPill(null);
                const phraseToken: WordToken = {
                  text: p.text,
                  normalized: normalizeTerm(p.text),
                  isWordLike: true,
                  sentenceIndex: p.sentenceIndex,
                };
                void handleSelectWord(
                  phraseToken,
                  p.sentenceText,
                  true,
                  { x: p.x, y: p.y, bottom: p.bottom }
                );
              }}
              className="h-7 px-2.5 rounded-full inline-flex items-center gap-1.5 hover:opacity-85 transition cursor-pointer"
            >
              <BookOpen className="w-3.5 h-3.5" />
              <span>{effectiveTranslationLocale.startsWith("zh") ? "翻译所选" : "Translate"}</span>
            </button>
            <span className="w-px h-3.5 bg-current opacity-20" />
            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                const p = selectionPill;
                toggleSaveQuote({
                  languageCode: lesson.language_code,
                  text: p.sentenceText || p.text,
                  lessonId: lesson.id,
                  lessonTitle: lesson.title,
                });
                setQuoteVersion((v) => v + 1);
                setSelectionPill(null);
              }}
              className="h-7 px-2.5 rounded-full inline-flex items-center gap-1 hover:opacity-85 transition cursor-pointer"
            >
              <Bookmark className="w-3.5 h-3.5" />
              <span>{effectiveTranslationLocale.startsWith("zh") ? "收好句" : "Save"}</span>
            </button>
          </div>
        )}

        {/* V3.5 Two-Tier Floating Word Capsule / Mobile One-Handed dvh Sheet */}
        {inlineAnchor && selectedToken && (
          <InlineWordPopup
            anchor={inlineAnchor}
            term={selectedToken.token.text}
            isPhrase={Boolean(selectedToken.isPhrase)}
            canMergeNext={false}
            nextWordPreview={nextWordCandidate?.nextWordText}
            onMergeNextWord={handleMergeNextWord}
            phonetic={phoneticInput}
            meaning={meaningInput}
            grammarNote={grammarNote}
            lookupMeta={lookupMeta}
            dictionaries={lookupDictionaries}
            status={selectedStatus}
            familiarityPct={
              selectedToken
                ? getCardFamiliarity(fsrsCardsMap[selectedToken.token.normalized], selectedStatus)
                : 0
            }
            onExpandLayer2={handleExpandLayer2}
            uiLocale={effectiveTranslationLocale}
            lookupLoading={lookupLoading}
            lookupPhase={lookupPhase}
            isAiResult={lookupSource === "ai"}
            t={t}
            onMeaningChange={setMeaningInput}
            onNoteChange={setGrammarNote}
            onRunAiLookup={handleRunAiLookup}
            onRefreshDictionary={handleRefreshDictionary}
            onPlayWord={(slow) => {
              recordPronunciationReplay();
              playNativeTTS(
                selectedToken.token.text,
                `${slow ? "word-slow" : "word"}-${selectedToken.token.normalized}`,
                { slow }
              );
            }}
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
              showToast(
                effectiveTranslationLocale.startsWith("zh")
                  ? `已收进输出口袋：${selectedToken.token.text}`
                  : `Saved to Output Pocket: ${selectedToken.token.text}`
              );
            }}
            showCapsuleStatusStrip={appearance.showCapsuleStatusStrip ?? true}
            quotaReached={Boolean(lookupMeta?.quotaReached) && customAiCfg.lookupMode !== "dictionary"}
            onUpgradePro={() => {
              setInlineAnchor(null);
              setSelectedToken(null);
              setActivePhraseSpan(null);
              setSettingsInitialTab("account");
              setOverlayModal("settings");
            }}
            onConfigureApi={() => {
              setInlineAnchor(null);
              setSelectedToken(null);
              setActivePhraseSpan(null);
              setSettingsInitialTab("ai");
              setOverlayModal("settings");
            }}
            onSwitchDictionaryMode={() => {
              const next = { ...customAiCfg, lookupMode: "dictionary" as const };
              setCustomAiCfg(next);
              saveCustomAiConfig(next);
              setLookupMeta((prev) => (prev ? { ...prev, quotaReached: false } : prev));
              showToast(
                effectiveTranslationLocale.startsWith("zh")
                  ? "已切换为纯词典模式，可在设置 → AI 中随时切回"
                  : "Switched to dictionary mode — switch back anytime in Settings → AI"
              );
            }}
            onClose={() => {
              setInlineAnchor(null);
              setSelectedToken(null);
              setActivePhraseSpan(null);
            }}
          />
        )}
      </div>

      {/* In-Reader Settings / Statistics / Help Modals */}
      {overlayModal !== "none" && (
        <div
          onClick={() => setOverlayModal("none")}
          className="fixed inset-0 z-50 bg-black/45 backdrop-blur-xs flex items-center justify-center p-4 overflow-y-auto"
        >
          <div
            onClick={(e) => e.stopPropagation()}
            style={{
              backgroundColor: "var(--reader-surface)",
              color: "var(--reader-ink)",
              borderColor: "var(--reader-border)",
            }}
            className="rounded-3xl border shadow-2xl max-w-4xl w-full max-h-[86dvh] overflow-y-auto p-6"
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
                onPatchProfile={handlePatchProfile}
                onChangeUILocale={async (locale) => {
                  await handlePatchProfile({ ui_locale: locale });
                  if (typeof window !== "undefined") window.location.reload();
                }}
                onChangeDailyGoal={(coins) => {
                  setActivity(setDailyGoal(profile.id, lesson.language_code, coins));
                }}
                onRemoveLanguage={handleRemoveLanguage}
              />
            )}

            {overlayModal === "stats" && (
              <div className="space-y-4">
                <div className="flex items-center justify-between">
                  <h2 className="text-lg font-bold">
                    {isZhUI ? "本课阅读统计" : "Lesson Overview"} · {lesson.title}
                  </h2>
                  <button
                    type="button"
                    onClick={() => setOverlayModal("none")}
                    className="px-3 py-1 rounded-lg bg-[var(--reader-surface-2)] text-xs font-semibold cursor-pointer"
                  >
                    {isZhUI ? "关闭" : "Close"}
                  </button>
                </div>
                <div className="grid grid-cols-2 sm:grid-cols-3 gap-3">
                  <div className="p-4 rounded-xl bg-[var(--reader-surface-2)]/70">
                    <div className="text-xs text-[var(--reader-muted)]">
                      {isZhUI ? "本课总词数" : "Total Words"}
                    </div>
                    <div className="text-2xl font-bold mt-1 tabular-nums">{lesson.word_count.toLocaleString()}</div>
                  </div>
                  <div className="p-4 rounded-xl bg-[var(--reader-surface-2)]/70">
                    <div className="text-xs text-[var(--reader-muted)]">
                      {isZhUI ? "学习中 (1–4)" : "Learning (1–4)"}
                    </div>
                    <div className="text-2xl font-bold mt-1 tabular-nums">{learningWordsCount}</div>
                  </div>
                  <div className="p-4 rounded-xl bg-[var(--reader-surface-2)]/70">
                    <div className="text-xs text-[var(--reader-muted)]">
                      {isZhUI ? "阅读能力分" : "Reading Rating"}
                    </div>
                    <div className="text-2xl font-bold mt-1 tabular-nums">
                      {profRecord.state.readingRating}{" "}
                      <span className="text-xs font-bold opacity-75">
                        {ratingToScaleTier(profRecord.state.readingRating).cefr}
                      </span>
                    </div>
                  </div>
                </div>
              </div>
            )}

            {overlayModal === "help" && (
              <div className="space-y-4">
                <div className="flex items-center justify-between">
                  <h2 className="text-lg font-bold">{r.readerShortcutsTitle}</h2>
                  <button
                    type="button"
                    onClick={() => setOverlayModal("none")}
                    className="px-3 py-1 rounded-lg bg-[var(--reader-surface-2)] text-xs font-semibold cursor-pointer"
                  >
                    {isZhUI ? "关闭" : "Close"}
                  </button>
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 text-xs text-[var(--reader-muted)]">
                  <div className="p-3 rounded-xl bg-[var(--reader-surface-2)]/60">
                    <strong className="text-[var(--reader-ink)]">← / →</strong> —{" "}
                    {isZhUI ? "上一个 / 下一个在学生词" : "Prev / next learning word"}
                  </div>
                  <div className="p-3 rounded-xl bg-[var(--reader-surface-2)]/60">
                    <strong className="text-[var(--reader-ink)]">Shift + ← / →</strong> —{" "}
                    {isZhUI ? "上一页 / 下一页" : "Prev / next page"}
                  </div>
                  <div className="p-3 rounded-xl bg-[var(--reader-surface-2)]/60">
                    <strong className="text-[var(--reader-ink)]">1–4 / K / X</strong> —{" "}
                    {isZhUI ? "熟悉度 1–4 / 标熟 / 忽略" : "Status 1–4 / Known / Ignore"}
                  </div>
                  <div className="p-3 rounded-xl bg-[var(--reader-surface-2)]/60">
                    <strong className="text-[var(--reader-ink)]">E / S</strong> —{" "}
                    {isZhUI ? "展开 V3.5 详解 / 朗读当前词" : "Expand V3.5 detail / Speak word"}
                  </div>
                  <div className="p-3 rounded-xl bg-[var(--reader-surface-2)]/60">
                    <strong className="text-[var(--reader-ink)]">A / Shift + A / R</strong> —{" "}
                    {isZhUI ? "播本句 / 0.85x 慢速 / 单句循环" : "Play / 0.85x slow / Loop sentence"}
                  </div>
                  <div className="p-3 rounded-xl bg-[var(--reader-surface-2)]/60">
                    <strong className="text-[var(--reader-ink)]">H / V</strong> —{" "}
                    {isZhUI ? "盲听模式 / 纯净无标模式" : "Blind Listening / Pure Reading"}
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
          className="fixed inset-0 z-50 bg-black/45 backdrop-blur-xs flex items-center justify-center p-4"
        >
          <div
            onClick={(e) => e.stopPropagation()}
            style={{
              backgroundColor: "var(--reader-surface)",
              color: "var(--reader-ink)",
              borderColor: "var(--reader-border)",
            }}
            className="w-full max-w-md rounded-2xl border shadow-2xl p-5 space-y-4"
          >
            <div className="flex items-center justify-between">
              <h3 className="font-serif text-lg font-bold">{r.readerShortcutsTitle}</h3>
              <button
                type="button"
                onClick={() => setShortcutsOpen(false)}
                className="p-1.5 rounded-lg text-[var(--reader-muted)] hover:text-[var(--reader-ink)] hover:bg-[var(--reader-surface-2)] cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="grid grid-cols-1 gap-2 text-xs">
              {(
                [
                  [
                    "Space",
                    hasFullAudio
                      ? r.readerShortcutPlay
                      : isZhUI
                      ? "自然向下翻屏"
                      : "Natural page scroll",
                  ],
                  ["Q / Esc", isZhUI ? "关闭查词 / 快捷浮窗" : "Close lookup / modal"],
                  ["W", isZhUI ? "朗读当前选中词" : "Pronounce selected word"],
                  ["E", isZhUI ? "展开 / 收起深度解析" : "Expand / collapse detail"],
                  ["R", isZhUI ? "单句循环开关" : "Toggle sentence loop"],
                  ["T", isZhUI ? "单句模式译文开关" : "Toggle sentence translation"],
                  ["A / S / D", isZhUI ? "上一句 / 重听本句 / 下一句" : "Prev / replay / next sentence"],
                  ["Shift + S / R", isZhUI ? "0.85x 慢速重听本句" : "0.85x slow replay"],
                  ["1 – 4", r.readerShortcutStatus],
                  ["F / K / Enter", r.readerShortcutKnown],
                  ["X / Delete", r.readerShortcutIgnore],
                  ["C / H", isZhUI ? "盲听模式开关" : "Toggle blind listening"],
                  ["V", isZhUI ? "纯净无标阅读模式" : "Pure reading mode"],
                  ["B", isZhUI ? "跳到下一个蓝色新词" : "Next blue new word"],
                  ["← / →", isZhUI ? "上一个 / 下一个在学生词" : "Prev / next learning word"],
                  ["Shift + ← / →", isZhUI ? "上一页 / 下一页" : "Prev / next page"],
                  ["J / L", isZhUI ? "音频快退 / 快进 5 秒" : "Seek audio -5s / +5s"],
                  ["[ / ]", isZhUI ? "调速（0.75x – 1.25x）" : "Speed (0.75x – 1.25x)"],
                  ["?", r.readerShortcutHelpClose],
                ] as const
              ).map(([keys, desc]) => (
                <div
                  key={keys}
                  className="flex items-center justify-between py-1.5 border-b border-[var(--reader-border)] last:border-b-0"
                >
                  <span className="text-[var(--reader-muted)]">{desc}</span>
                  <kbd className="px-2 py-0.5 rounded-md bg-[var(--reader-surface-2)] border border-[var(--reader-border)] font-mono text-[11px] font-semibold">
                    {keys}
                  </kbd>
                </div>
              ))}
            </div>
          </div>
        </div>
      )}

      {/* Dual-Mode Audio Dock: Audio mode vs Pure-Text hairline progress bar */}
      <BottomAudioBar
        langConfig={langConfig}
        playbackRate={playbackRate}
        mode={mode}
        loopSentence={loopSentence}
        listeningLens={listeningLens}
        activeSentenceIdx={activeSentenceIdx}
        totalSentences={sentences.length}
        audioCurrentTime={hasFullAudio ? displayAudioCurrentTime : audioCurrentTime}
        audioDuration={hasFullAudio ? displayAudioDuration : audioDuration}
        readingProgressPct={readingProgressPct}
        isPlaying={hasFullAudio ? chapterPlaying : playingKey === activeSentenceKey}
        isLoading={!hasFullAudio && audioLoadingKey === activeSentenceKey}
        hasFullAudio={hasFullAudio}
        replayingSlowSentence={replayingSlowSentence}
        newWordsCount={newWordsCount}
        followMode={audioFollowUnit}
        audioSyncOffsetSec={audioSyncCal.offsetSec}
        audioSyncAnchorCount={audioSyncCal.anchors.length}
        audioSyncHeadSec={audioSyncCal.headSec ?? null}
        audioSyncTailSec={audioSyncCal.tailSec ?? null}
        hasExactTimestamps={Boolean(
          sentenceTimestamps && sentenceTimestamps.length === sentences.length
        )}
        aligningAudio={aligningAudio}
        uiLocale={profile.ui_locale}
        t={t}
        onRateChange={(nextRate) => setPlaybackRate(Math.max(0.75, nextRate))}
        onModeChange={handleModeChange}
        onToggleLoop={() => setLoopSentence((v) => !v)}
        onToggleListeningLens={() => setListeningLens((v) => !v)}
        onReplaySentenceSlow={handleReplaySentenceSlow}
        onPrev={() => seekPrimaryAudio(-5)}
        onNext={() => seekPrimaryAudio(5)}
        onTogglePlay={togglePrimaryAudio}
        onSeek={(sec) => {
          if (!effectiveAudioUrl && youtubeVideoId && ytPlayerRef.current) {
            ytPlayerRef.current.seekTo(sec);
            setChapterCurrentTime(sec);
            return;
          }
          if (chapterAudioRef.current) {
            const targetSec = hasAudioClip
              ? Math.min(clipWindowEnd || Infinity, Math.max(audioClipStart, audioClipStart + sec))
              : sec;
            chapterAudioRef.current.currentTime = targetSec;
            setChapterCurrentTime(targetSec);
          }
        }}
        onNudgeAudioOffset={handleNudgeAudioOffset}
        onShiftSyncSentence={handleShiftSyncSentence}
        onPinAudioAnchor={handlePinAudioAnchor}
        onPinAudioHead={handlePinAudioHead}
        onPinAudioTail={handlePinAudioTail}
        onResetAudioSync={handleResetAudioSync}
        onAutoAlignAudio={handleAutoAlignAudio}
        onMarkAllKnown={handleMarkRemainingKnown}
        onOpenShortcuts={() => setShortcutsOpen((v) => !v)}
      />

      {batchRelookupProgress && (
        <div
          style={{
            backgroundColor: "var(--reader-surface)",
            color: "var(--reader-ink)",
            borderColor: "var(--reader-border-strong)",
            boxShadow: "var(--reader-shadow)",
          }}
          className="fixed bottom-[78px] left-1/2 -translate-x-1/2 z-40 rounded-full border px-3.5 py-1.5 flex items-center gap-2.5 text-xs font-medium whitespace-nowrap"
        >
          <Loader2 className="w-3.5 h-3.5 animate-spin text-[var(--reader-accent)] shrink-0" />
          <span className="tabular-nums">
            {isZhUI
              ? `正在重查本课生词 ${batchRelookupProgress.done} / ${batchRelookupProgress.total}`
              : `Re-looking up words ${batchRelookupProgress.done} / ${batchRelookupProgress.total}`}
          </span>
          <button
            type="button"
            onClick={handleCancelBatchRelookup}
            className="px-2 py-0.5 rounded-full bg-[var(--reader-surface-2)] hover:opacity-80 text-[11px] font-semibold cursor-pointer transition"
          >
            {isZhUI ? "取消" : "Cancel"}
          </button>
        </div>
      )}

      <ImmersiveTour
        open={readerTourOpen}
        steps={readerTourSteps}
        isZh={isZhUI}
        onComplete={() => {
          setReaderTourOpen(false);
          if (typeof window !== "undefined") {
            window.localStorage.setItem("lektio_immersive_tour_reader_v2", "1");
          }
        }}
        onSkip={() => {
          setReaderTourOpen(false);
          if (typeof window !== "undefined") {
            window.localStorage.setItem("lektio_immersive_tour_reader_v2", "1");
          }
        }}
      />
    </div>
  );
}
