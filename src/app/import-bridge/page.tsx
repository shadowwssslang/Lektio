"use client";

import { Suspense, useEffect, useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { Loader2 } from "lucide-react";
import { createLesson, getCurrentProfile, updateUserPreferences } from "@/lib/storage";

function ImportBridgeInner() {
  const searchParams = useSearchParams();
  const router = useRouter();
  const [status, setStatus] = useState("Importing from LingFlow Browser Extension...");
  const [error, setError] = useState("");

  useEffect(() => {
    let active = true;
    async function run() {
      const token = searchParams.get("token");
      if (!token) {
        setError("Missing import token.");
        return;
      }

      const profile = await getCurrentProfile();
      if (!profile) {
        setError("Please sign in to LingFlow first, then click Import again.");
        return;
      }

      try {
        const res = await fetch(`/api/import/extension?token=${encodeURIComponent(token)}`);
        const data = await res.json();
        if (!res.ok || !data.content) {
          throw new Error(data.error || "Import payload expired.");
        }

        const targetLang = data.language || profile.active_target_lang || "en";
        if (targetLang !== profile.active_target_lang) {
          const nextTargets = profile.target_languages.includes(targetLang)
            ? profile.target_languages
            : [...profile.target_languages, targetLang];
          await updateUserPreferences(profile.id, {
            active_target_lang: targetLang,
            target_languages: nextTargets,
          });
        }

        if (!active) return;
        setStatus(`Creating lesson “${data.title}”...`);

        const lesson = await createLesson({
          userId: profile.id,
          languageCode: targetLang,
          title: data.title,
          content: data.content,
          sourceUrl: data.sourceUrl,
        });

        router.replace(`/lessons/${lesson.id}`);
      } catch (err) {
        if (active) setError(err instanceof Error ? err.message : "Failed to import lesson.");
      }
    }
    run();
    return () => {
      active = false;
    };
  }, [searchParams, router]);

  return (
    <div className="min-h-screen bg-[#faf8f0] flex items-center justify-center p-6">
      <div className="bg-white rounded-2xl border border-slate-200 shadow-lg max-w-md w-full p-6 text-center space-y-4">
        {error ? (
          <>
            <div className="text-sm font-bold text-red-600">{error}</div>
            <button
              type="button"
              onClick={() => router.push("/")}
              className="px-5 py-2 rounded-xl bg-slate-900 text-white text-xs font-bold cursor-pointer"
            >
              Open LingFlow Library
            </button>
          </>
        ) : (
          <div className="flex flex-col items-center gap-3 py-4">
            <Loader2 className="w-7 h-7 animate-spin text-emerald-600" />
            <div className="text-sm font-bold text-slate-800">{status}</div>
          </div>
        )}
      </div>
    </div>
  );
}

export default function ImportBridgePage() {
  return (
    <Suspense
      fallback={
        <div className="min-h-screen flex items-center justify-center text-sm text-slate-400">
          Importing...
        </div>
      }
    >
      <ImportBridgeInner />
    </Suspense>
  );
}
