import { NextRequest, NextResponse } from "next/server";
import { getRequestAuthContext, rateLimit } from "@/lib/supabase/server";

const ALLOWED_EVENTS = new Set([
  "page_view",
  "page_dwell",
  "implicit_known",
  "lookup",
  "audio_toggle",
  "ruby_toggle",
  "session_end",
]);

interface TelemetryPayload {
  event_type?: unknown;
  lesson_id?: unknown;
  doc_id?: unknown;
  lang?: unknown;
  session_id?: unknown;
  page_idx?: unknown;
  duration_ms?: unknown;
  rlu_density?: unknown;
  payload?: unknown;
  ts?: unknown;
}

export async function POST(req: NextRequest) {
  const auth = await getRequestAuthContext(req);
  if (!auth) {
    return NextResponse.json({ ok: false, error: "unauthorized" }, { status: 401 });
  }

  if (!rateLimit(`telemetry:${auth.userId}`, 120, 60_000)) {
    return NextResponse.json({ ok: false, error: "rate_limited" }, { status: 429 });
  }

  let body: TelemetryPayload;
  try {
    const raw = await req.text();
    if (!raw || raw.length > 8192) {
      return NextResponse.json({ ok: false, error: "invalid_payload" }, { status: 400 });
    }
    body = JSON.parse(raw) as TelemetryPayload;
  } catch {
    return NextResponse.json({ ok: false, error: "invalid_json" }, { status: 400 });
  }

  const eventType = typeof body.event_type === "string" ? body.event_type.trim() : "";
  if (!ALLOWED_EVENTS.has(eventType)) {
    return NextResponse.json({ ok: false, error: "unsupported_event" }, { status: 400 });
  }

  const lang = typeof body.lang === "string" ? body.lang.slice(0, 16) : null;
  const lessonId =
    typeof body.lesson_id === "string"
      ? body.lesson_id.slice(0, 80)
      : typeof body.doc_id === "string"
        ? body.doc_id.slice(0, 80)
        : null;
  const sessionId = typeof body.session_id === "string" ? body.session_id.slice(0, 80) : null;
  const pageIdx =
    typeof body.page_idx === "number" && Number.isFinite(body.page_idx)
      ? Math.max(0, Math.floor(body.page_idx))
      : null;
  const durationMs =
    typeof body.duration_ms === "number" && Number.isFinite(body.duration_ms)
      ? Math.max(0, Math.min(3_600_000, Math.floor(body.duration_ms)))
      : null;
  const rluDensity =
    typeof body.rlu_density === "number" && Number.isFinite(body.rlu_density)
      ? Math.max(0, Math.min(100, Math.round(body.rlu_density * 10) / 10))
      : null;

  const extraPayload =
    body.payload && typeof body.payload === "object" && !Array.isArray(body.payload)
      ? (body.payload as Record<string, unknown>)
      : {};

  const eventMeta = {
    ...extraPayload,
    lesson_id: lessonId,
    lang,
    session_id: sessionId,
    page_idx: pageIdx,
    duration_ms: durationMs,
    rlu_density: rluDensity,
  };

  try {
    // Primary insert using authenticated user's cookie-bound client (no service role key exposed)
    const { error } = await auth.supabase.from("reading_events").insert({
      user_id: auth.userId,
      event_type: eventType,
      lang,
      session_id: sessionId,
      duration_ms: durationMs,
      payload: eventMeta,
    });

    if (error) {
      // Graceful fallback if table has a leaner column layout (e.g. user_id, event_type, meta/payload)
      const fallback = await auth.supabase.from("reading_events").insert({
        user_id: auth.userId,
        event_type: eventType,
        payload: eventMeta,
      });
      if (fallback.error) {
        return NextResponse.json({ ok: false, skipped: true }, { status: 202 });
      }
    }

    return NextResponse.json({ ok: true }, { status: 200 });
  } catch {
    return NextResponse.json({ ok: false, skipped: true }, { status: 202 });
  }
}
