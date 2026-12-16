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
  return <CourseDetailView profile={profile} courseKey={params.slug} langCode={langCode} />;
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
