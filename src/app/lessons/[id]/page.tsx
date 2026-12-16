"use client";

import { Suspense, useEffect, useState } from "react";
import { useParams, useRouter } from "next/navigation";
import ReaderView from "@/components/ReaderView";
import { getCurrentProfile, getLessonById } from "@/lib/storage";
import { Lesson, UserProfile } from "@/lib/types";

function LessonReaderContent() {
  const params = useParams<{ id: string }>();
  const router = useRouter();
  const [profile, setProfile] = useState<UserProfile | null>(null);
  const [lesson, setLesson] = useState<Lesson | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let active = true;
    setLoading(true);
    async function load() {
      const p = await getCurrentProfile();
      if (!p) {
        router.replace("/");
        return;
      }
      const l = await getLessonById(params.id);
      if (!active) return;
      setProfile(p);
      setLesson(l);
      setLoading(false);
    }
    load();
    return () => {
      active = false;
    };
  }, [params.id, router]);

  if (loading) {
    return (
      <div className="min-h-screen flex items-center justify-center text-sm text-slate-400">
        Loading lesson...
      </div>
    );
  }

  if (!profile || !lesson) {
    return (
      <div className="min-h-screen flex flex-col items-center justify-center gap-3 text-sm text-slate-500">
        <p>Lesson not found.</p>
        <button
          type="button"
          onClick={() => router.push("/")}
          className="px-4 py-2 rounded-xl bg-indigo-600 text-white text-xs font-semibold cursor-pointer"
        >
          Back to Library
        </button>
      </div>
    );
  }

  return <ReaderView key={lesson.id} profile={profile} lesson={lesson} />;
}

export default function LessonReaderPage() {
  return (
    <Suspense
      fallback={
        <div className="min-h-screen flex items-center justify-center text-sm text-slate-400">
          Loading lesson...
        </div>
      }
    >
      <LessonReaderContent />
    </Suspense>
  );
}
