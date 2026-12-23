import { NextRequest, NextResponse } from "next/server";
import { createServerClient } from "@supabase/ssr";
import { createClient } from "@supabase/supabase-js";
import { isSupabaseConfigured } from "@/lib/supabase/client";

type RequestStatus = "pending" | "approved" | "archived";

function getServiceClient() {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const serviceKey = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!url || !serviceKey) return null;
  return createClient(url, serviceKey, {
    auth: { autoRefreshToken: false, persistSession: false },
  });
}

async function requireAdminEmail(req: NextRequest): Promise<string | null> {
  if (!isSupabaseConfigured()) return null;
  const adminEmail = (process.env.ADMIN_EMAIL || "").trim().toLowerCase();

  try {
    const supabase = createServerClient(
      process.env.NEXT_PUBLIC_SUPABASE_URL!,
      process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!,
      {
        cookies: {
          getAll: () => req.cookies.getAll().map((c) => ({ name: c.name, value: c.value })),
          setAll: () => {
            /* read-only in route handlers */
          },
        },
      }
    );
    const bearer = req.headers.get("authorization")?.replace(/^Bearer\s+/i, "").trim();
    const { data, error } = await supabase.auth.getUser(bearer || undefined);
    const user = data?.user;
    const userEmail = user?.email?.trim().toLowerCase() || "";
    if (error || !user) {
      return null;
    }
    if (adminEmail && userEmail === adminEmail) {
      return userEmail || user.id;
    }
    const profileDb = getServiceClient() || supabase;
    const { data: profile } = await profileDb
      .from("user_profiles")
      .select("role")
      .eq("id", user.id)
      .maybeSingle();
    if (profile?.role === "admin") {
      return userEmail || user.id;
    }
    return null;
  } catch {
    return null;
  }
}

export async function GET(req: NextRequest) {
  const admin = await requireAdminEmail(req);
  if (!admin) {
    return NextResponse.json({ error: "Not found" }, { status: 404 });
  }

  const db = getServiceClient();
  if (!db) {
    return NextResponse.json({ error: "MISSING_SERVICE_ROLE_KEY" }, { status: 503 });
  }

  const statusParam = req.nextUrl.searchParams.get("status") || "pending";
  const status: RequestStatus =
    statusParam === "approved" || statusParam === "archived" ? statusParam : "pending";

  const { data, error } = await db
    .from("access_requests")
    .select("id, email, target_languages, reason, status, admin_note, reviewed_at, created_at, updated_at")
    .eq("status", status)
    .order("created_at", { ascending: false });

  if (error) {
    return NextResponse.json({ error: "QUERY_FAILED" }, { status: 500 });
  }

  // Also fetch lightweight counts per status for the 3 tabs
  const [pendingCount, approvedCount, archivedCount] = await Promise.all([
    db.from("access_requests").select("id", { count: "exact", head: true }).eq("status", "pending"),
    db.from("access_requests").select("id", { count: "exact", head: true }).eq("status", "approved"),
    db.from("access_requests").select("id", { count: "exact", head: true }).eq("status", "archived"),
  ]);

  return NextResponse.json({
    items: data || [],
    counts: {
      pending: pendingCount.count ?? 0,
      approved: approvedCount.count ?? 0,
      archived: archivedCount.count ?? 0,
    },
  });
}

export async function PATCH(req: NextRequest) {
  const admin = await requireAdminEmail(req);
  if (!admin) {
    return NextResponse.json({ error: "Not found" }, { status: 404 });
  }

  const db = getServiceClient();
  if (!db) {
    return NextResponse.json({ error: "MISSING_SERVICE_ROLE_KEY" }, { status: 503 });
  }

  let body: { id?: unknown; status?: unknown };
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ error: "INVALID_JSON" }, { status: 400 });
  }

  const id = typeof body.id === "string" ? body.id.trim() : "";
  const status =
    body.status === "pending" || body.status === "approved" || body.status === "archived"
      ? (body.status as RequestStatus)
      : null;

  if (!id || !status) {
    return NextResponse.json({ error: "INVALID_PARAMS" }, { status: 400 });
  }

  const now = new Date().toISOString();
  const payload =
    status === "pending"
      ? { status, reviewed_at: null, updated_at: now }
      : { status, reviewed_at: now, updated_at: now };

  const { data, error } = await db
    .from("access_requests")
    .update(payload)
    .eq("id", id)
    .select("id, email, target_languages, reason, status, admin_note, reviewed_at, created_at, updated_at")
    .single();

  if (error || !data) {
    return NextResponse.json({ error: "UPDATE_FAILED" }, { status: 500 });
  }

  return NextResponse.json({ item: data });
}
