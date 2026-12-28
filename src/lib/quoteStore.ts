export interface SavedQuote {
  id: string;
  languageCode: string;
  text: string;
  translation?: string;
  lessonId?: string;
  lessonTitle?: string;
  createdAt: number;
}

const STORAGE_KEY = "lektio_saved_quotes_v1";

function safeReadAll(): SavedQuote[] {
  if (typeof window === "undefined") return [];
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

function safeWriteAll(items: SavedQuote[]): void {
  if (typeof window === "undefined") return;
  try {
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(items.slice(0, 500)));
  } catch {
    // ignore quota errors
  }
}

export function listSavedQuotes(languageCode?: string): SavedQuote[] {
  const all = safeReadAll();
  const filtered = languageCode
    ? all.filter((q) => q.languageCode.toLowerCase() === languageCode.toLowerCase())
    : all;
  return filtered.sort((a, b) => b.createdAt - a.createdAt);
}

export function isQuoteSaved(languageCode: string, text: string): boolean {
  const norm = text.trim().toLowerCase();
  if (!norm) return false;
  return safeReadAll().some(
    (q) => q.languageCode.toLowerCase() === languageCode.toLowerCase() && q.text.trim().toLowerCase() === norm
  );
}

export function toggleSaveQuote(input: {
  languageCode: string;
  text: string;
  translation?: string;
  lessonId?: string;
  lessonTitle?: string;
}): { saved: boolean; quotes: SavedQuote[] } {
  const clean = input.text.trim();
  if (!clean) return { saved: false, quotes: listSavedQuotes(input.languageCode) };
  const norm = clean.toLowerCase();
  const all = safeReadAll();
  const existingIdx = all.findIndex(
    (q) =>
      q.languageCode.toLowerCase() === input.languageCode.toLowerCase() &&
      q.text.trim().toLowerCase() === norm
  );
  if (existingIdx >= 0) {
    all.splice(existingIdx, 1);
    safeWriteAll(all);
    return { saved: false, quotes: listSavedQuotes(input.languageCode) };
  }
  const next: SavedQuote = {
    id: `q_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`,
    languageCode: input.languageCode,
    text: clean,
    translation: input.translation?.trim() || undefined,
    lessonId: input.lessonId,
    lessonTitle: input.lessonTitle,
    createdAt: Date.now(),
  };
  all.unshift(next);
  safeWriteAll(all);
  return { saved: true, quotes: listSavedQuotes(input.languageCode) };
}

export function removeSavedQuote(id: string, languageCode?: string): SavedQuote[] {
  const next = safeReadAll().filter((q) => q.id !== id);
  safeWriteAll(next);
  return listSavedQuotes(languageCode);
}

export function exportSavedQuotesJson(): string {
  return JSON.stringify({ version: 1, exportedAt: new Date().toISOString(), quotes: safeReadAll() }, null, 2);
}

export function importSavedQuotesJson(rawJson: string, languageCode?: string): { added: number; quotes: SavedQuote[] } {
  const parsed = JSON.parse(rawJson);
  const incoming: SavedQuote[] = Array.isArray(parsed)
    ? parsed
    : Array.isArray(parsed?.quotes)
    ? parsed.quotes
    : [];
  const existing = safeReadAll();
  const seen = new Set(existing.map((q) => `${q.languageCode.toLowerCase()}::${q.text.trim().toLowerCase()}`));
  let added = 0;
  for (const item of incoming) {
    if (!item || typeof item.text !== "string" || typeof item.languageCode !== "string") continue;
    const cleanText = item.text.trim();
    if (!cleanText) continue;
    const key = `${item.languageCode.toLowerCase()}::${cleanText.toLowerCase()}`;
    if (seen.has(key)) continue;
    seen.add(key);
    existing.unshift({
      id: item.id || `q_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`,
      languageCode: item.languageCode,
      text: cleanText,
      translation: typeof item.translation === "string" ? item.translation.trim() || undefined : undefined,
      lessonId: typeof item.lessonId === "string" ? item.lessonId : undefined,
      lessonTitle: typeof item.lessonTitle === "string" ? item.lessonTitle : undefined,
      createdAt: typeof item.createdAt === "number" ? item.createdAt : Date.now(),
    });
    added += 1;
  }
  if (added > 0) safeWriteAll(existing);
  return { added, quotes: listSavedQuotes(languageCode) };
}
