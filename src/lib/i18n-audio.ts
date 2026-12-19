import type { UILocale } from "./types";

export interface AudioBarUIStrings {
  scrollMode: string;
  rewind5s: string;
  forward5s: string;
  syncTitle: string;
  audioBadge: string;
  exactBadge: string;
  anchorUnit: string;
  syncHeading: string;
  alignRunning: string;
  alignExactRecompute: string;
  alignTriggerBtn: string;
  syncDescExact: string;
  syncDescDrift: string;
  prevSentenceShift: string;
  nextSentenceShift: string;
  timeOffset: string;
  pinCurrent: string;
  reset: string;
  shortcutsTitle: string;
  generateMp3Title: string;
  generatingFallback: string;
  generateMp3Short: string;
  toggleTranslation: string;
  togglePanel: string;
}

const EN_AUDIO: AudioBarUIStrings = {
  scrollMode: "Scroll Mode",
  rewind5s: "Rewind 5s (J / ←)",
  forward5s: "Forward 5s (L / →)",
  syncTitle: "Calibrate audio-to-sentence sync",
  audioBadge: "Audio",
  exactBadge: "Exact",
  anchorUnit: "pt",
  syncHeading: "Audio-Text Sync",
  alignRunning: "Aligning with Whisper...",
  alignExactRecompute: "Exact Sync Active (Re-align)",
  alignTriggerBtn: "AI Exact Sentence Sync",
  syncDescExact: "Exact per-sentence timestamps are active; manual offset below remains available if needed.",
  syncDescDrift: "Long audio lacks native timestamps and can drift. Click AI Exact Sync above to lock every sentence.",
  prevSentenceShift: "Prev Sentence",
  nextSentenceShift: "Next Sentence",
  timeOffset: "Time Offset",
  pinCurrent: "Pin Current",
  reset: "Reset",
  shortcutsTitle: "Keyboard Shortcuts (?)",
  generateMp3Title: "Generate full Neural MP3 audio (supports offline playback & scrubbing)",
  generatingFallback: "Generating...",
  generateMp3Short: "Gen MP3",
  toggleTranslation: "Toggle Sentence Translation",
  togglePanel: "Toggle Vocabulary Panel",
};

const ZH_CN_AUDIO: AudioBarUIStrings = {
  scrollMode: "滚动精读",
  rewind5s: "快退 5 秒 (J / ←)",
  forward5s: "快进 5 秒 (L / →)",
  syncTitle: "音频句对齐校准（AI 精准对齐或手动微调）",
  audioBadge: "原版音频",
  exactBadge: "精准",
  anchorUnit: "锚点",
  syncHeading: "音频与句子对齐",
  alignRunning: "Whisper 正在精准对齐...",
  alignExactRecompute: "已逐句精准对齐（点击重算）",
  alignTriggerBtn: "AI 逐句精准对齐（消除漂移）",
  syncDescExact: "当前已锁定本课 Whisper 逐句真实时间戳，不会再产生连锁漂移；下方仍可微调全局偏移。",
  syncDescDrift: "长音频默认无逐句时间戳，容易产生连锁漂移。点击上方 AI 精准对齐即可一次性永久锁定本课每一句。",
  prevSentenceShift: "高亮退一句",
  nextSentenceShift: "高亮进一句",
  timeOffset: "时间偏移微调",
  pinCurrent: "锚定当前句",
  reset: "重置",
  shortcutsTitle: "键盘快捷键 (?)",
  generateMp3Title: "一键合成全文 Neural MP3 音频（支持离线播放与进度条拖动）",
  generatingFallback: "生成中...",
  generateMp3Short: "合成音频",
  toggleTranslation: "显示/隐藏句意翻译",
  togglePanel: "展开/收起右侧词卡",
};

const ZH_TW_AUDIO: AudioBarUIStrings = {
  scrollMode: "捲動精讀",
  rewind5s: "倒轉 5 秒 (J / ←)",
  forward5s: "快轉 5 秒 (L / →)",
  syncTitle: "音訊逐句對齊校準（AI 精準對齊或手動微調）",
  audioBadge: "原版音訊",
  exactBadge: "精準",
  anchorUnit: "錨點",
  syncHeading: "音訊與句子對齊",
  alignRunning: "Whisper 正在精準對齊...",
  alignExactRecompute: "已逐句精準對齊（點擊重算）",
  alignTriggerBtn: "AI 逐句精準對齊（消除漂移）",
  syncDescExact: "目前已鎖定本課 Whisper 逐句真實時間戳，不會再產生連鎖漂移；下方仍可微調全域偏移。",
  syncDescDrift: "長音訊預設無逐句時間戳，容易產生連鎖漂移。點擊上方 AI 精準對齊即可一次性永久鎖定本課每一句。",
  prevSentenceShift: "高亮退一句",
  nextSentenceShift: "高亮進一句",
  timeOffset: "時間偏移微調",
  pinCurrent: "錨定目前句",
  reset: "重設",
  shortcutsTitle: "鍵盤快捷鍵 (?)",
  generateMp3Title: "一鍵合成全文 Neural MP3 音訊（支援離線播放與進度條拖曳）",
  generatingFallback: "產生中...",
  generateMp3Short: "合成音訊",
  toggleTranslation: "顯示/隱藏句意翻譯",
  togglePanel: "展開/收合右側詞卡",
};

const ES_AUDIO: AudioBarUIStrings = {
  scrollMode: "Modo desplazamiento",
  rewind5s: "Retroceder 5s (J / ←)",
  forward5s: "Avanzar 5s (L / →)",
  syncTitle: "Calibrar sincronización audio-texto",
  audioBadge: "Audio",
  exactBadge: "Exacto",
  anchorUnit: "pt",
  syncHeading: "Sincronización audio-texto",
  alignRunning: "Alineando con Whisper...",
  alignExactRecompute: "Sincronía exacta activa (Recalcular)",
  alignTriggerBtn: "Sincronía exacta con IA",
  syncDescExact: "Marcas de tiempo exactas activas; el ajuste manual sigue disponible abajo si lo necesitas.",
  syncDescDrift: "El audio largo sin marcas puede desfasarse. Pulsa arriba para fijar cada frase con IA.",
  prevSentenceShift: "Frase anterior",
  nextSentenceShift: "Frase siguiente",
  timeOffset: "Desfase de tiempo",
  pinCurrent: "Fijar actual",
  reset: "Restablecer",
  shortcutsTitle: "Atajos de teclado (?)",
  generateMp3Title: "Generar audio MP3 completo (reproducción sin conexión y barra de progreso)",
  generatingFallback: "Generando...",
  generateMp3Short: "Crear MP3",
  toggleTranslation: "Mostrar/ocultar traducción",
  togglePanel: "Mostrar/ocultar panel de vocabulario",
};

const IT_AUDIO: AudioBarUIStrings = {
  scrollMode: "Modalità scorrimento",
  rewind5s: "Indietro 5s (J / ←)",
  forward5s: "Avanti 5s (L / →)",
  syncTitle: "Calibra sincronizzazione audio-testo",
  audioBadge: "Audio",
  exactBadge: "Esatto",
  anchorUnit: "pt",
  syncHeading: "Sincronizzazione audio-testo",
  alignRunning: "Allineamento con Whisper...",
  alignExactRecompute: "Sincronia esatta attiva (Ricalcola)",
  alignTriggerBtn: "Allineamento esatto IA",
  syncDescExact: "Timestamp esatti per frase attivi; sotto puoi comunque regolare l'offset manuale.",
  syncDescDrift: "L'audio lungo senza timestamp può slittare. Clicca sopra per bloccare ogni frase con l'IA.",
  prevSentenceShift: "Frase prec.",
  nextSentenceShift: "Frase succ.",
  timeOffset: "Offset temporale",
  pinCurrent: "Fissa attuale",
  reset: "Ripristina",
  shortcutsTitle: "Scorciatoie da tastiera (?)",
  generateMp3Title: "Genera audio MP3 completo (riproduzione offline e barra di avanzamento)",
  generatingFallback: "Generazione...",
  generateMp3Short: "Crea MP3",
  toggleTranslation: "Mostra/nascondi traduzione",
  togglePanel: "Mostra/nascondi pannello vocaboli",
};

const JA_AUDIO: AudioBarUIStrings = {
  scrollMode: "スクロール精読",
  rewind5s: "5秒戻る (J / ←)",
  forward5s: "5秒進む (L / →)",
  syncTitle: "音声と文の同期を調整",
  audioBadge: "原版音声",
  exactBadge: "精密",
  anchorUnit: "点",
  syncHeading: "音声・文の同期",
  alignRunning: "Whisper で精密同期中...",
  alignExactRecompute: "精密同期済み（再計算）",
  alignTriggerBtn: "AI 精密文同期（ズレ解消）",
  syncDescExact: "Whisper の文単位タイムスタンプが有効です。下のオフセット微調整も併用できます。",
  syncDescDrift: "長尺音声はタイムスタンプがないと徐々にズレます。上の AI 精密同期で全文を固定できます。",
  prevSentenceShift: "1文戻す",
  nextSentenceShift: "1文進める",
  timeOffset: "時間オフセット微調整",
  pinCurrent: "現在位置を固定",
  reset: "リセット",
  shortcutsTitle: "キーボードショートカット (?)",
  generateMp3Title: "全文 Neural MP3 音声を生成（オフライン再生・シーク対応）",
  generatingFallback: "生成中...",
  generateMp3Short: "音声生成",
  toggleTranslation: "文訳を表示/非表示",
  togglePanel: "単語パネルを開閉",
};

const AUDIO_STRINGS_MAP: Partial<Record<UILocale, AudioBarUIStrings>> = {
  en: EN_AUDIO,
  "zh-CN": ZH_CN_AUDIO,
  "zh-TW": ZH_TW_AUDIO,
  es: ES_AUDIO,
  it: IT_AUDIO,
  ja: JA_AUDIO,
};

export function getAudioBarStrings(locale?: UILocale): AudioBarUIStrings {
  if (locale && AUDIO_STRINGS_MAP[locale]) {
    return AUDIO_STRINGS_MAP[locale]!;
  }
  return EN_AUDIO;
}
