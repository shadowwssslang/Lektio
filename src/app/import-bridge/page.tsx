"use client";

import { Suspense, useEffect, useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { Loader2 } from "lucide-react";
import { createLesson, getCurrentProfile, updateUserPreferences } from "@/lib/storage";
import {
  extractYouTubeVideoId,
  saveYouTubeRawCues,
  type RawYouTubeCue,
} from "@/lib/youtubeTimestamps";

function ImportBridgeInner() {
  const searchParams = useSearchParams();
  const router = useRouter();
  const [status, setStatus] = useState("正在从 Lektio 浏览器扩展导入...");
  const [error, setError] = useState("");

  useEffect(() => {
    let active = true;
    async function run() {
      const hash = typeof window !== "undefined" ? window.location.hash : "";
      const hashPayload = hash.startsWith("#payload=") ? hash.slice("#payload=".length) : "";
      const token = searchParams.get("token");

      if (!hashPayload && !token) {
        setError("缺少导入数据，请重新在扩展中点击导入。");
        return;
      }

      const profile = await getCurrentProfile();
      if (!profile) {
        setError("请先在当前浏览器登录你的 Lektio 账号，然后再点击扩展导入。");
        return;
      }

      try {
        let data: {
          title?: string;
          content?: string;
          language?: string;
          sourceUrl?: string;
          ytCues?: RawYouTubeCue[];
          error?: string;
        };

        if (hashPayload) {
          const normB64 = hashPayload.replace(/-/g, "+").replace(/_/g, "/");
          const pad = normB64.length % 4 === 0 ? "" : "=".repeat(4 - (normB64.length % 4));
          const bin = atob(normB64 + pad);
          const bytes = new Uint8Array(bin.length);
          for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
          data = JSON.parse(new TextDecoder().decode(bytes));
        } else {
          const res = await fetch(`/api/import/extension?token=${encodeURIComponent(token!)}`);
          data = await res.json();
          if (!res.ok || !data.content) {
            throw new Error(data.error || "导入链接已过期，请重新点击扩展导入。");
          }
        }

        if (!data.content) {
          throw new Error("未提取到有效正文内容。");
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
          title: data.title || "Imported Lesson",
          content: data.content,
          sourceUrl: data.sourceUrl,
        });

        if (Array.isArray(data.ytCues) && data.ytCues.length > 0) {
          saveYouTubeRawCues(
            lesson.id,
            extractYouTubeVideoId(data.sourceUrl),
            data.ytCues
          );
        }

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
              返回 Lektio 书库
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
