"use client";

import { useEffect, useState } from "react";
import AuthView from "@/components/AuthView";
import LibraryView from "@/components/LibraryView";
import { getCurrentProfile } from "@/lib/storage";
import { UserProfile } from "@/lib/types";

export default function HomePage() {
  const [profile, setProfile] = useState<UserProfile | null>(null);
  const [checking, setChecking] = useState(true);

  useEffect(() => {
    getCurrentProfile().then((p) => {
      setProfile(p);
      setChecking(false);
    });
  }, []);

  if (checking) {
    return (
      <div className="min-h-screen flex items-center justify-center text-sm text-slate-400">
        Loading LingFlow...
      </div>
    );
  }

  if (!profile) {
    return <AuthView onAuthenticated={(p) => setProfile(p)} />;
  }

  return (
    <LibraryView
      profile={profile}
      onProfileChange={(next) => setProfile(next)}
      onSignedOut={() => setProfile(null)}
    />
  );
}
