import { after, NextRequest, NextResponse } from "next/server";
import { sendServerAlert } from "@/lib/serverAlert";
import { rateLimit, verifyAllowedOrigin } from "@/lib/supabase/server";

function clientIp(req: NextRequest): string {
  return (
    req.headers.get("x-real-ip") ||
    req.headers.get("x-forwarded-for")?.split(",")[0]?.trim() ||
    "unknown"
  );
}

export async function POST(req: NextRequest) {
  if (!verifyAllowedOrigin(req)) {
    return NextResponse.json({ error: "Forbidden origin" }, { status: 403 });
  }

  const ip = clientIp(req);
  if (!rateLimit(`client-error:${ip}`, 5, 60_000)) {
    return NextResponse.json(
      { error: "Too many requests" },
      { status: 429, headers: { "Retry-After": "60" } }
    );
  }

  let body: { message?: unknown; digest?: unknown; pathname?: unknown };
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ error: "Invalid JSON" }, { status: 400 });
  }

  const message = String(body.message || "Unknown client error").trim().slice(0, 240);
  const digest = String(body.digest || "").trim().slice(0, 64);
  const pathname = String(body.pathname || "/").trim().slice(0, 120);

  after(() =>
    sendServerAlert({
      title: "💥 前端页面崩溃上报",
      body: [
        `path: ${pathname || "/"}`,
        digest ? `digest: ${digest}` : "",
        `error: ${message}`,
      ]
        .filter(Boolean)
        .join("\n"),
      dedupeKey: `client-error:${pathname}:${digest || message.slice(0, 40)}`,
    })
  );

  return NextResponse.json({ ok: true });
}
