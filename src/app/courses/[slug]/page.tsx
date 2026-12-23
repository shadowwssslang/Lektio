"use client";

import { Suspense, useEffect, useState } from "react";
import { useParams, useRouter, useSearchParams } from "next/navigation";
import { CourseDetailView } from "@/components/course/CourseDetailView";
import { getCurrentProfile } from "@/lib/storage";
import { UserProfile } from "@/lib/types";

function CoursePageInner() {
  const params = useParams<{ slug: string }>();
  const searchParams = useSearchParams();
  const router = useRouter();
  const [profile, setProfile] = useState<UserProfile | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    getCurrentProfile().then((p) => {
      if (!p) {
        router.replace("/");
        return;
      }
      setProfile(p);
      setLoading(false);
    });
  }, [router]);

  if (loading || !profile) {
    return (
      <div className="min-h-screen flex items-center justify-center text-sm text-slate-400">
        Loading course...
      </div>
    );
  }

  const langCode = searchParams.get("lang") || profile.active_target_lang;
  const from = searchParams.get("from");
  const seriesKey = searchParams.get("seriesKey") || "";
  const seriesTitle = searchParams.get("seriesTitle") || "";
  const isZh = profile.ui_locale.startsWith("zh");

  let backHref: string | undefined;
  let backLabel: string | undefined;
  if (from === "series" && seriesKey) {
    const qs = new URLSearchParams({
      key: seriesKey,
      lang: langCode,
      ...(seriesTitle ? { title: seriesTitle } : {}),
    });
    backHref = `/courses/series?${qs.toString()}`;
    backLabel = isZh
      ? `返回 ${seriesTitle || "系列"}`
      : `Back to ${seriesTitle || "Series"}`;
  }

  return (
    <CourseDetailView
      profile={profile}
      courseKey={params.slug}
      langCode={langCode}
      backHref={backHref}
      backLabel={backLabel}
    />
  );
}

export default function CoursePage() {
  return (
    <Suspense
      fallback={
        <div className="min-h-screen flex items-center justify-center text-sm text-slate-400">
          Loading course...
        </div>
      }
    >
      <CoursePageInner />
    </Suspense>
  );
}
