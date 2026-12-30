(() => {
  const EXT_VERSION = "2.7.4";
  try {
    document.documentElement.dataset.lektioExtVersion = EXT_VERSION;
  } catch {
    // ignore
  }
  const VOCAB_CACHE_KEY = "lektio_vocab_cache_v2";
  const PROFICIENCY_SYNC_KEY = "lektio_proficiency_sync_v1";
  const PROFILE_KEY = "lektio_profile_snapshot_v1";
  const DEMO_VOCAB_KEY = "lingflow_demo_vocab_v1";

  let lastNotifiedTotal = -1;

  function safeParse(raw) {
    if (!raw) return null;
    try {
      return JSON.parse(raw);
    } catch {
      return null;
    }
  }

  function showSyncToast(count, lang) {
    if (count <= 0 || count === lastNotifiedTotal) return;
    lastNotifiedTotal = count;
    const old = document.getElementById("lektio-ext-sync-toast");
    if (old) old.remove();
    const toast = document.createElement("div");
    toast.id = "lektio-ext-sync-toast";
    toast.textContent = `✓ Lektio 插件已同步词库：${count.toLocaleString()} 词 (${lang})`;
    toast.style.cssText = [
      "position:fixed",
      "right:18px",
      "bottom:18px",
      "z-index:2147483647",
      "background:#059669",
      "color:#ffffff",
      "padding:8px 14px",
      "border-radius:10px",
      "font-size:12px",
      "font-weight:700",
      "box-shadow:0 8px 24px rgba(5,150,105,0.35)",
      "font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',sans-serif",
      "transition:opacity 0.25s ease",
    ].join(";");
    document.body.appendChild(toast);
    setTimeout(() => {
      toast.style.opacity = "0";
      setTimeout(() => toast.remove(), 300);
    }, 2600);
  }

  function extractVocabFromLocalStorage() {
    const byLang = {};
    const profile = safeParse(window.localStorage.getItem(PROFILE_KEY));
    const activeLang = profile?.active_target_lang || "en";
    const uiLocale = profile?.ui_locale || "zh-CN";
    const userId = profile?.id || "";
    const translationLocales =
      profile?.translation_locales && typeof profile.translation_locales === "object"
        ? profile.translation_locales
        : {};
    const planTier = String(profile?.plan_tier || "free");
    const planExpiresAt = profile?.plan_expires_at || null;
    const role = String(profile?.role || "user");
    const isExpired =
      planTier === "pro" && planExpiresAt && Number.isFinite(Date.parse(planExpiresAt))
        ? Date.parse(planExpiresAt) <= Date.now()
        : false;
    const isPro = role === "admin" || planTier === "lifetime" || (planTier === "pro" && !isExpired);

    // Extract per-language 1000-2000 proficiency ratings (`lektio_proficiency_v2_${userId}_${lang}`)
    const ratings = {};
    const profPrefix = "lektio_proficiency_v2_";
    for (let i = 0; i < window.localStorage.length; i++) {
      const k = window.localStorage.key(i);
      if (!k || !k.startsWith(profPrefix)) continue;
      const suffix = k.slice(profPrefix.length);
      const lastUnderscore = suffix.lastIndexOf("_");
      if (lastUnderscore < 0) continue;
      const recUserId = suffix.slice(0, lastUnderscore);
      const lang = suffix.slice(lastUnderscore + 1).toLowerCase();
      if (userId && recUserId !== userId) continue;
      const rec = safeParse(window.localStorage.getItem(k));
      const readingRating = Number(rec?.state?.readingRating);
      if (Number.isFinite(readingRating) && readingRating >= 1000 && readingRating <= 2000) {
        ratings[lang] = Math.round(readingRating);
      }
    }

    // 1. Primary: Lektio SWR library snapshots (`lektio_lib_snap_v1_${userId}_${lang}`)
    const candidates = [];
    for (let i = 0; i < window.localStorage.length; i++) {
      const k = window.localStorage.key(i);
      if (!k || !k.startsWith("lektio_lib_snap_v1_")) continue;
      const snap = safeParse(window.localStorage.getItem(k));
      if (!snap || !snap.vocabStatusMap || typeof snap.vocabStatusMap !== "object") continue;

      const suffix = k.slice("lektio_lib_snap_v1_".length);
      const lastUnderscore = suffix.lastIndexOf("_");
      if (lastUnderscore < 0) continue;
      const snapUserId = suffix.slice(0, lastUnderscore);
      const lang = suffix.slice(lastUnderscore + 1);
      const count = Object.keys(snap.vocabStatusMap).length;
      if (count === 0) continue;

      candidates.push({
        lang,
        snapUserId,
        matchesUser: Boolean(userId && snapUserId === userId),
        savedAt: Number(snap.savedAt || 0),
        count,
        map: snap.vocabStatusMap,
      });
    }

    // Prefer snapshots matching active profile.id, otherwise newest/largest per language
    candidates.sort((a, b) => {
      if (a.matchesUser !== b.matchesUser) return a.matchesUser ? -1 : 1;
      if (a.count !== b.count) return b.count - a.count;
      return b.savedAt - a.savedAt;
    });

    const snapSavedAtByLang = {};
    for (const c of candidates) {
      if (!byLang[c.lang]) {
        byLang[c.lang] = { ...c.map };
        snapSavedAtByLang[c.lang] = c.savedAt || 0;
      }
    }

    // 2. Fallback: Demo vocab store (`lingflow_demo_vocab_v1`)
    const demoVocab = safeParse(window.localStorage.getItem(DEMO_VOCAB_KEY));
    if (Array.isArray(demoVocab)) {
      for (const item of demoVocab) {
        if (!item || !item.language_code) continue;
        const lang = item.language_code;
        const norm = (item.normalized_term || item.term || "").toLowerCase().trim();
        if (!norm) continue;
        if (!byLang[lang]) byLang[lang] = {};
        if (byLang[lang][norm] === undefined) {
          byLang[lang][norm] = Number(item.status ?? 0);
        }
      }
    }

    return {
      byLang,
      snapSavedAtByLang,
      activeLang,
      uiLocale,
      userId,
      translationLocales,
      ratings,
      planTier,
      planExpiresAt,
      role,
      isPro,
    };
  }

  const PENDING_SYNC_KEY = "lektio_pending_vocab_sync_v1";
  const RECENT_YT_EDITS_KEY = "lektio_recent_yt_edits_v1";

  function hasExtensionContext() {
    try {
      return Boolean(typeof chrome !== "undefined" && chrome?.runtime?.id && chrome?.storage?.local);
    } catch {
      return false;
    }
  }

  async function flushPendingToCloud(pendingQueue) {
    const entries = Object.values(pendingQueue || {}).filter((e) => e && e.language_code && e.normalized_term);
    if (entries.length === 0) return false;
    try {
      const res = await fetch(`${window.location.origin}/api/vocab/sync`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        credentials: "include",
        body: JSON.stringify({ items: entries }),
      });
      if (res.ok) {
        const data = await res.json().catch(() => null);
        if (data?.ok && hasExtensionContext()) {
          try {
            chrome.storage.local.set({ [PENDING_SYNC_KEY]: {} });
          } catch {
            // extension reloaded; ignore
          }
          return true;
        }
      }
    } catch {
      // keep pending queue for next visit
    }
    return false;
  }

  function syncNow(showToastFlag = false) {
    if (!hasExtensionContext()) return;
    const {
      byLang,
      snapSavedAtByLang,
      activeLang,
      uiLocale,
      userId,
      translationLocales,
      ratings,
      planTier,
      planExpiresAt,
      role,
      isPro,
    } = extractVocabFromLocalStorage();
    const langs = Object.keys(byLang);

    // Persist proficiency & translation locale snapshot even if vocab map is empty
    try {
      chrome.storage.local.set({
        [PROFICIENCY_SYNC_KEY]: {
          userId,
          uiLocale,
          translationLocales,
          ratings,
          planTier,
          planExpiresAt,
          role,
          isPro,
          extVersion: EXT_VERSION,
          syncedAt: Date.now(),
        },
      });
    } catch {
      // extension reloaded; ignore
    }

    try {
      chrome.storage.local.get({ [VOCAB_CACHE_KEY]: {}, [PENDING_SYNC_KEY]: {}, [RECENT_YT_EDITS_KEY]: {} }, async (res) => {
        if (!hasExtensionContext() || !res) return;
        const pendingQueue =
          res[PENDING_SYNC_KEY] && typeof res[PENDING_SYNC_KEY] === "object" ? res[PENDING_SYNC_KEY] : {};
        const recentEdits =
          res[RECENT_YT_EDITS_KEY] && typeof res[RECENT_YT_EDITS_KEY] === "object" ? res[RECENT_YT_EDITS_KEY] : {};
        await flushPendingToCloud(pendingQueue);

        if (!hasExtensionContext() || langs.length === 0) return;
        const prev = res[VOCAB_CACHE_KEY] && typeof res[VOCAB_CACHE_KEY] === "object" ? res[VOCAB_CACHE_KEY] : {};
        const next = { ...prev };
        const nowTs = Date.now();

        for (const lang of langs) {
          const incoming = byLang[lang];
          const snapTs = Number(snapSavedAtByLang[lang] || 0);
          const existingWords = prev[lang]?.words || {};
          const merged = { ...existingWords, ...incoming };
          for (const item of Object.values(recentEdits)) {
            if (item && item.language_code === lang && item.normalized_term && Number(item.ts || 0) >= snapTs) {
              merged[item.normalized_term] = Number(item.status);
            }
          }
          for (const item of Object.values(pendingQueue)) {
            if (item && item.language_code === lang && item.normalized_term) {
              merged[item.normalized_term] = Number(item.status);
            }
          }
          next[lang] = {
            words: merged,
            count: Object.keys(merged).length,
            updatedAt: nowTs,
          };
        }

        next._meta = {
          userId,
          activeLang,
          uiLocale,
          syncedAt: Date.now(),
          origin: window.location.origin,
        };

        try {
          chrome.storage.local.set({ [VOCAB_CACHE_KEY]: next }, () => {
            if (showToastFlag) {
              const primaryLang = next[activeLang] ? activeLang : langs[0];
              const cnt = next[primaryLang]?.count || 0;
              showSyncToast(cnt, primaryLang);
            }
          });
        } catch {
          // extension reloaded; ignore
        }
      });

      if (chrome?.storage?.sync && uiLocale) {
        try {
          chrome.storage.sync.set({ uiLocale });
        } catch {
          // extension reloaded; ignore
        }
      }
    } catch {
      // extension reloaded; ignore
    }
  }

  syncNow(true);
  setTimeout(() => syncNow(true), 2500);
  setTimeout(() => syncNow(false), 6500);
  document.addEventListener("visibilitychange", () => {
    if (document.visibilityState === "visible") syncNow(false);
  });
  window.addEventListener("storage", (e) => {
    if (
      e.key &&
      (e.key.startsWith("lektio_lib_snap_v1_") ||
        e.key.startsWith("lektio_proficiency_v2_") ||
        e.key === PROFILE_KEY)
    ) {
      syncNow(true);
    }
  });
})();
