import { normalizeTerm } from "@/lib/tokenizer";
import type { HomonymHint, WordType } from "@/lib/types";
import {
  FORBIDDEN_INTERNAL_TERMS,
  LAYER2_FORBIDDEN_JARGON,
  V34_GRAMMAR_JARGON,
  countHanChars,
  dedupeBranches,
  isChineseLocale,
  layer1Issue,
  normalizeAlertMarkers,
  normalizeEntryClass,
  reconcileCurrentContextBranch,
  scrubInternalTerms,
  type EntryClass,
} from "./v34Spec";

/**
 * Deterministic V3.4 validator for batched Layer-1 prewarm output.
 *
 * The model returns an array anchored by `{ id, w }` (id = sentence-local token index key,
 * w = surface word). Every item must pass:
 *  - id + w double anchor,
 *  - Layer 1 strict 2–8 Han chars (hard cap 12), no 、 / | ； ; brackets/POS/IPA/jargon,
 *  - 8-class entry classification (A/B/C/D/E/F/L) constraints,
 *  - no internal discussion terms ("大框架", "CORE CONCEPT").
 * Anything failing is reported in `failed` so the client retries just those words.
 */
export interface PrewarmRequestItem {
  id: string;
  w: string;
  s: string;
  prev?: string;
  next?: string;
}

export interface PrewarmResultItem {
  id: string;
  w: string;
  phonetic: string;
  context_meaning: string;
  word_type: WordType;
  entry_class?: EntryClass;
  core_framework: string;
  branches: string[];
  extra_note: string;
  other_homonyms: HomonymHint[];
  false_friend_alert: string | null;
  skip: boolean;
}

export interface PrewarmFailedItem {
  id: string;
  w: string;
  reason: string;
}

export interface PrewarmValidationOutcome {
  valid: PrewarmResultItem[];
  failed: PrewarmFailedItem[];
}

const WORD_TYPES: WordType[] = ["monosemous", "polysemous", "homonymous"];
const POS_ABBR = /(^|[\s(])(n|v|vt|vi|adj|adv|pron|prep|conj|art|num|aux|interj)\.\s*/i;
const CURRENT_CONTEXT_RE = /当前语境|当前語境|current\s*context|this\s*context|本句/i;

function cleanLine(raw: unknown): string {
  return String(raw ?? "")
    .replace(/[\r\n]+/g, " ")
    .replace(/\s{2,}/g, " ")
    .trim();
}

function sanitizeAlert(raw: unknown): string | null {
  if (raw === null || raw === undefined) return null;
  const normalized = normalizeAlertMarkers(String(raw));
  if (!normalized) return null;
  if (V34_GRAMMAR_JARGON.test(normalized)) return null;
  if (FORBIDDEN_INTERNAL_TERMS.test(normalized)) return null;
  // Must keep one of the two V3.4 markers: ⚠️ for homograph/opposite/heteronym, ≠ for lookalike.
  if (!/^(?:⚠️|≠)\s+/.test(normalized)) return null;
  const body = normalized.replace(/^(?:⚠️|≠)\s*/, "").trim();
  if (!body) return null;
  return `${normalized.startsWith("⚠️") ? "⚠️" : "≠"} ${Array.from(body).slice(0, 8).join("")}`;
}

function parseHomonyms(raw: unknown): HomonymHint[] {
  if (!Array.isArray(raw)) return [];
  const out: HomonymHint[] = [];
  for (const entry of raw) {
    if (!entry || typeof entry !== "object") continue;
    const e = entry as { lemma?: unknown; brief_meaning?: unknown };
    const lemma = scrubInternalTerms(cleanLine(e.lemma)).slice(0, 40);
    const brief = scrubInternalTerms(cleanLine(e.brief_meaning)).slice(0, 60);
    if (lemma && brief) out.push({ lemma, brief_meaning: brief });
    if (out.length >= 4) break;
  }
  return out;
}

function normalizeWordType(raw: unknown): WordType | null {
  const v = String(raw ?? "")
    .trim()
    .toLowerCase();
  return (WORD_TYPES as string[]).includes(v) ? (v as WordType) : null;
}

function bClassLengthOk(text: string, uiLocale: string): boolean {
  if (!text) return false;
  if (isChineseLocale(uiLocale)) {
    const han = countHanChars(text);
    return han >= 20 && han <= 45;
  }
  const chars = Array.from(text).length;
  if (chars < 20 || chars > 240) return false;
  // Space-delimited languages should still be a readable plain-language explanation.
  if (/\s/.test(text)) {
    const words = text.split(/\s+/).filter(Boolean).length;
    return words <= 45;
  }
  return true;
}

function normalizeBranchItem(b: unknown): string {
  if (typeof b === "string") return cleanLine(b);
  if (b && typeof b === "object" && !Array.isArray(b)) {
    const obj = b as Record<string, unknown>;
    const image = cleanLine(
      obj.image ?? obj.logic ?? obj.scene ?? obj.label ?? obj.title ?? obj.metaphor ?? obj.from ?? ""
    );
    const gloss = cleanLine(
      obj.meaning ?? obj.gloss ?? obj.definition ?? obj.translation ?? obj.sense ?? obj.text ?? obj.to ?? ""
    );
    const isCurrent = Boolean(obj.current ?? obj.is_current ?? obj.isCurrent);
    let combined = "";
    if (image && gloss) {
      combined = `${image} → ${gloss}`;
    } else if (gloss || image) {
      combined = gloss || image;
    } else {
      const strVals = Object.values(obj)
        .filter((v): v is string => typeof v === "string" && v.trim().length > 0)
        .map((v) => cleanLine(v))
        .filter(Boolean);
      combined = strVals.slice(0, 2).join(" → ");
    }
    if (combined && isCurrent && !/当前语境|current\s*context/i.test(combined)) {
      combined += "（当前语境）";
    }
    return combined;
  }
  return "";
}

/**
 * Validate one item against the V3.4 deterministic rules.
 * Returns `{ ok: true, item }` or `{ ok: false, reason }`.
 */
export function validatePrewarmItem(
  requested: PrewarmRequestItem,
  raw: unknown,
  uiLocale = "zh-CN"
): { ok: true; item: PrewarmResultItem } | { ok: false; reason: string } {
  if (!raw || typeof raw !== "object") return { ok: false, reason: "not_object" };
  const r = raw as Record<string, unknown>;

  // Rule 1 — id + w double anchor: both must match the requested item exactly.
  if (String(r.id ?? "") !== requested.id) return { ok: false, reason: "rule1_id_mismatch" };
  const gotW = normalizeTerm(String(r.w ?? ""));
  const wantW = normalizeTerm(requested.w);
  if (!gotW || gotW !== wantW) return { ok: false, reason: "rule1_w_mismatch" };

  const skip = Boolean(r.skip);
  const contextMeaning = cleanLine(r.context_meaning ?? r.meaning ?? "");
  const wordType = normalizeWordType(r.word_type);
  if (!wordType) return { ok: false, reason: "rule3_word_type" };

  const rawCore = cleanLine(r.core_framework ?? r.core_image ?? r.coreFramework ?? "");
  let branches = Array.isArray(r.branches)
    ? r.branches
        .map((b) => normalizeBranchItem(b))
        .filter((b) => Boolean(b) && !/\[object\s+Object\]/i.test(b))
        .slice(0, 5)
    : [];
  const extraNote = cleanLine(r.extra_note ?? r.extraNote ?? "");
  const falseFriendAlert = sanitizeAlert(r.false_friend_alert);
  let otherHomonyms = parseHomonyms(r.other_homonyms);

  const fieldsText = [
    contextMeaning,
    rawCore,
    ...branches,
    extraNote,
    otherHomonyms.map((h) => `${h.lemma}${h.brief_meaning}`).join(" "),
    falseFriendAlert || "",
  ].join(" ");
  if (FORBIDDEN_INTERNAL_TERMS.test(fieldsText)) {
    return { ok: false, reason: "v34_internal_term" };
  }
  if (skip) {
    return {
      ok: true,
      item: {
        id: requested.id,
        w: requested.w,
        phonetic: cleanLine(r.phonetic ?? "").slice(0, 60),
        context_meaning: "",
        word_type: wordType,
        entry_class: normalizeEntryClass(r.entry_class ?? r.entryClass) ?? "A",
        core_framework: "",
        branches: [],
        extra_note: "",
        other_homonyms: [],
        false_friend_alert: null,
        skip: true,
      },
    };
  }

  // Rule 2 — Layer 1 cleanliness: strict direct gloss, no definition boilerplate,
  // no 、 / | ； ; brackets, POS abbreviations, IPA marks, grammar jargon, or internal terms.
  const isMultiWord = /\s/.test(requested.w.trim());
  const l1Issue = layer1Issue(contextMeaning, uiLocale, isMultiWord);
  if (l1Issue) return { ok: false, reason: l1Issue };
  if (POS_ABBR.test(contextMeaning)) return { ok: false, reason: "l1_pos_abbr" };
  if (V34_GRAMMAR_JARGON.test(contextMeaning)) return { ok: false, reason: "l1_grammar_jargon" };

  // Rule 3 — V3.4 class + schema invariants.
  let entryClass = normalizeEntryClass(r.entry_class ?? r.entryClass);
  if (entryClass === null && r.entry_class !== undefined && r.entry_class !== null && r.entry_class !== "") {
    return { ok: false, reason: "v34_entry_class_invalid" };
  }
  if (!entryClass) {
    if (falseFriendAlert) entryClass = "D";
    else if (wordType === "homonymous") entryClass = "D";
    else if (wordType === "polysemous") entryClass = "C";
    else entryClass = "A";
  }
  if (falseFriendAlert) entryClass = "D";

  let coreFramework = scrubInternalTerms(rawCore);
  let extraNoteClean = scrubInternalTerms(extraNote);
  branches = branches.map((b) => scrubInternalTerms(b));
  if (branches.length > 0) {
    branches = reconcileCurrentContextBranch(
      dedupeBranches(branches),
      contextMeaning,
      uiLocale.toLowerCase().startsWith("zh")
    );
  }
  let finalWordType = wordType;

  if (entryClass === "A") {
    finalWordType = "monosemous";
    coreFramework = "";
    branches = [];
    extraNoteClean = "";
    otherHomonyms = [];
  } else if (entryClass !== "D") {
    otherHomonyms = [];
  }

  if (coreFramework && LAYER2_FORBIDDEN_JARGON.test(coreFramework)) {
    return { ok: false, reason: "v34_grammar_jargon" };
  }
  if (extraNoteClean && LAYER2_FORBIDDEN_JARGON.test(extraNoteClean)) {
    return { ok: false, reason: "v34_grammar_jargon" };
  }
  if (branches.some((b) => LAYER2_FORBIDDEN_JARGON.test(b))) {
    return { ok: false, reason: "v34_grammar_jargon" };
  }

  if (entryClass === "B") {
    if (!bClassLengthOk(coreFramework, uiLocale)) {
      return { ok: false, reason: "v34_b_core_length" };
    }
    branches = branches.slice(0, 2);
  } else if (entryClass === "C") {
    if (!coreFramework) return { ok: false, reason: "v34_c_core_missing" };
    if (branches.length < 2 || branches.length > 4) {
      return { ok: false, reason: "v34_c_branches_count" };
    }
    if (!branches.some((b) => CURRENT_CONTEXT_RE.test(b))) {
      return { ok: false, reason: "v34_c_current_context_missing" };
    }
  } else if (entryClass === "D") {
    if (!falseFriendAlert) return { ok: false, reason: "v34_d_alert_missing" };
    branches = branches.slice(0, 4);
  } else if (entryClass === "E") {
    if (!coreFramework) return { ok: false, reason: "v34_e_core_missing" };
    branches = branches.slice(0, 3);
  } else if (entryClass === "F") {
    if (!coreFramework && !extraNoteClean) {
      return { ok: false, reason: "v34_f_trigger_rule_missing" };
    }
    branches = branches.slice(0, 3);
  } else if (entryClass === "L") {
    if (!extraNoteClean && branches.length === 0) {
      return { ok: false, reason: "v34_l_collocation_missing" };
    }
    branches = branches.slice(0, 4);
  }

  // Rule 4 — bounded shapes.
  const phonetic = scrubInternalTerms(cleanLine(r.phonetic ?? "")).slice(0, 60);

  return {
    ok: true,
    item: {
      id: requested.id,
      w: requested.w,
      phonetic,
      context_meaning: contextMeaning,
      word_type: finalWordType,
      entry_class: entryClass,
      core_framework: coreFramework,
      branches,
      extra_note: extraNoteClean,
      other_homonyms: otherHomonyms,
      false_friend_alert: falseFriendAlert,
      skip: false,
    },
  };
}

function extractRawArray(payload: unknown): unknown[] {
  if (Array.isArray(payload)) return payload;
  if (payload && typeof payload === "object") {
    const obj = payload as Record<string, unknown>;
    for (const key of ["results", "items", "words", "data"]) {
      if (Array.isArray(obj[key])) return obj[key] as unknown[];
    }
  }
  return [];
}

/** Validate a whole batch. Unknown / duplicate ids and any failed word land in `failed`. */
export function validatePrewarmBatch(
  requested: PrewarmRequestItem[],
  payload: unknown,
  uiLocale = "zh-CN"
): PrewarmValidationOutcome {
  const rawList = extractRawArray(payload);
  const byId = new Map<string, Record<string, unknown>>();
  for (const item of rawList) {
    if (!item || typeof item !== "object") continue;
    const rec = item as Record<string, unknown>;
    const id = String(rec.id ?? "");
    if (!id || byId.has(id)) continue; // duplicate ids: keep first
    byId.set(id, rec);
  }

  const valid: PrewarmResultItem[] = [];
  const failed: PrewarmFailedItem[] = [];
  const seenAnchors = new Set<string>();

  for (const reqItem of requested) {
    const key = `${reqItem.id}::${normalizeTerm(reqItem.w)}`;
    if (seenAnchors.has(key)) {
      failed.push({ id: reqItem.id, w: reqItem.w, reason: "rule4_duplicate_request" });
      continue;
    }
    seenAnchors.add(key);
    const raw = byId.get(reqItem.id);
    if (!raw) {
      failed.push({ id: reqItem.id, w: reqItem.w, reason: "missing_in_response" });
      continue;
    }
    const outcome = validatePrewarmItem(reqItem, raw, uiLocale);
    if (outcome.ok) valid.push(outcome.item);
    else failed.push({ id: reqItem.id, w: reqItem.w, reason: outcome.reason });
  }

  return { valid, failed };
}
