"use client";

import { useEffect, useState } from "react";
import AuthView from "@/components/AuthView";
import LibraryView from "@/components/LibraryView";
import { getCurrentProfile, readCachedProfile, writeCachedProfile } from "@/lib/storage";
import { UserProfile } from "@/lib/types";

export default function HomePage() {
  const [profile, setProfile] = useState<UserProfile | null>(null);
  const [checking, setChecking] = useState(true);

  useEffect(() => {
    // 0ms instant hydration from local profile snapshot so reload never blocks on a blank spinner
    const cached = readCachedProfile();
    if (cached) {
      setProfile(cached);
      setChecking(false);
    }

    getCurrentProfile().then((p) => {
      setProfile(p);
      writeCachedProfile(p);
      setChecking(false);
    });
  }, []);

  if (checking) {
    return (
      <div className="min-h-screen flex items-center justify-center text-sm text-stone-400">
        Loading Lektio...
      </div>
    );
  }

  if (!profile) {
    return (
      <AuthView
        onAuthenticated={(p) => {
          writeCachedProfile(p);
          setProfile(p);
        }}
      />
    );
  }

  return (
    <LibraryView
      profile={profile}
      onProfileChange={(next) => {
        writeCachedProfile(next);
        setProfile(next);
      }}
      onSignedOut={() => {
        writeCachedProfile(null);
        setProfile(null);
      }}
    />
  );
}
