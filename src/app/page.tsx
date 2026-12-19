"use client";

import { useEffect, useState } from "react";
import AuthView from "@/components/AuthView";
import LandingView from "@/components/LandingView";
import LibraryView from "@/components/LibraryView";
import { getCurrentProfile, readCachedProfile, writeCachedProfile } from "@/lib/storage";
import { UILocale, UserProfile } from "@/lib/types";

export default function HomePage() {
  const [profile, setProfile] = useState<UserProfile | null>(null);
  const [checking, setChecking] = useState(true);
  const [authViewMode, setAuthViewMode] = useState<"signin" | "signup" | null>(null);
  const [authLocale, setAuthLocale] = useState<UILocale>("zh-CN");

  useEffect(() => {
    if (typeof window !== "undefined") {
      const params = new URLSearchParams(window.location.search);
      const invite = params.get("invite");
      const authParam = params.get("auth");
      if (invite && invite.trim()) {
        setAuthViewMode("signup");
      } else if (authParam === "signin" || authParam === "signup") {
        setAuthViewMode(authParam);
      }
    }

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
      <div className="min-h-screen flex items-center justify-center text-sm text-stone-400 bg-[#FAFAF9]">
        Loading Lektio...
      </div>
    );
  }

  if (!profile) {
    if (authViewMode) {
      return (
        <AuthView
          initialMode={authViewMode}
          initialLocale={authLocale}
          onBackToLanding={() => setAuthViewMode(null)}
          onAuthenticated={(p) => {
            writeCachedProfile(p);
            setProfile(p);
          }}
        />
      );
    }

    return (
      <LandingView
        onOpenAuth={(mode, locale) => {
          setAuthLocale(locale);
          setAuthViewMode(mode);
          if (typeof window !== "undefined") {
            window.scrollTo({ top: 0, behavior: "instant" });
          }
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
        setAuthViewMode(null);
      }}
    />
  );
}
