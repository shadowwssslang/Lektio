import { NextRequest, NextResponse } from "next/server";
import { createClient } from "@supabase/supabase-js";
import { isSupabaseConfigured } from "@/lib/supabase/client";

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

export type AccessStatus = "approved" | "pending" | "archived" | "not_found";

function getPublicClient() {
  if (!isSupabaseConfigured()) return null;
  return createClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!,
    {
      auth: { autoRefreshToken: false, persistSession: false },
    }
  );
}

export async function POST(req: NextRequest) {
  let body: { email?: unknown };
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ error: "INVALID_JSON" }, { status: 400 });
  }

  const email = typeof body.email === "string" ? body.email.trim().toLowerCase() : "";
  if (!email || !EMAIL_RE.test(email)) {
    return NextResponse.json({ error: "INVALID_EMAIL" }, { status: 400 });
  }

  // Admin whitelist bypass stays strictly server-side
  const adminEmail = (process.env.ADMIN_EMAIL || "").trim().toLowerCase();
  if (adminEmail && email === adminEmail) {
    return NextResponse.json({ status: "approved" as AccessStatus });
  }

  const supabase = getPublicClient();
  if (!supabase) {
    return NextResponse.json({ status: "approved" as AccessStatus });
  }

  const { data, error } = await supabase.rpc("check_access_status", {
    p_email: email,
  });

  if (error) {
    return NextResponse.json({ error: "CHECK_FAILED" }, { status: 500 });
  }

  const status: AccessStatus =
    data === "approved" || data === "pending" || data === "archived" ? data : "not_found";

  return NextResponse.json({ status });
}
