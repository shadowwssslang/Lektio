import { Suspense } from "react";
import { cookies } from "next/headers";
import { notFound } from "next/navigation";
import { createServerClient } from "@supabase/ssr";
import { createClient } from "@supabase/supabase-js";
import AdminInvitesClient, { type AccessRequestItem } from "@/components/AdminInvitesClient";
import { isSupabaseConfigured } from "@/lib/supabase/client";

async function AdminInvitesGate() {
  const adminEmail = (process.env.ADMIN_EMAIL || "").trim().toLowerCase();
  const serviceKey = process.env.SUPABASE_SERVICE_ROLE_KEY;
  const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const anonKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;

  if (!isSupabaseConfigured() || !supabaseUrl || !anonKey) {
    notFound();
  }

  const cookieStore = await cookies();
  const authClient = createServerClient(supabaseUrl, anonKey, {
    cookies: {
      getAll: () => cookieStore.getAll().map((c) => ({ name: c.name, value: c.value })),
      setAll: () => {
        /* read-only in Server Component */
      },
    },
  });

  const { data: userRes, error: authErr } = await authClient.auth.getUser();
  const user = userRes?.user;
  const userEmail = user?.email?.trim().toLowerCase() || "";

  if (authErr || !user) {
    notFound();
  }

  const db = serviceKey
    ? createClient(supabaseUrl, serviceKey, {
        auth: { autoRefreshToken: false, persistSession: false },
      })
    : null;

  let isAdmin = Boolean(adminEmail && userEmail === adminEmail);
  if (!isAdmin) {
    const profileClient = db || authClient;
    const { data: profile } = await profileClient
      .from("user_profiles")
      .select("role")
      .eq("id", user.id)
      .maybeSingle();
    isAdmin = profile?.role === "admin";
  }

  if (!isAdmin) {
    notFound();
  }

  if (!db) {
    return (
      <div className="min-h-screen bg-[#FAFAF9] text-[#0C0A09] flex items-center justify-center p-6">
        <div className="max-w-md border border-stone-300 bg-white rounded-[3px] p-6 text-sm leading-relaxed">
          服务端尚未配置 <code>SUPABASE_SERVICE_ROLE_KEY</code>，请补全环境变量后刷新页面。
        </div>
      </div>
    );
  }

  const [listRes, pendingCount, approvedCount, archivedCount] = await Promise.all([
    db
      .from("access_requests")
      .select("id, email, target_languages, reason, status, admin_note, reviewed_at, created_at, updated_at")
      .eq("status", "pending")
      .order("created_at", { ascending: false }),
    db.from("access_requests").select("id", { count: "exact", head: true }).eq("status", "pending"),
    db.from("access_requests").select("id", { count: "exact", head: true }).eq("status", "approved"),
    db.from("access_requests").select("id", { count: "exact", head: true }).eq("status", "archived"),
  ]);

  return (
    <AdminInvitesClient
      initialItems={(listRes.data || []) as AccessRequestItem[]}
      initialCounts={{
        pending: pendingCount.count ?? 0,
        approved: approvedCount.count ?? 0,
        archived: archivedCount.count ?? 0,
      }}
    />
  );
}

export default function AdminInvitesPage() {
  return (
    <Suspense
      fallback={
        <div className="min-h-screen bg-[#FAFAF9] text-stone-500 flex items-center justify-center text-sm">
          Loading...
        </div>
      }
    >
      <AdminInvitesGate />
    </Suspense>
  );
}
