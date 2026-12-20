"use client";

import { useRouter } from "next/navigation";
import AuthView from "@/components/AuthView";
import { writeCachedProfile } from "@/lib/storage";

export default function LoginPage() {
  const router = useRouter();

  return (
    <AuthView
      initialMode="signin"
      onBackToLanding={() => router.push("/")}
      onAuthenticated={(profile) => {
        writeCachedProfile(profile);
        router.push("/");
      }}
    />
  );
}
