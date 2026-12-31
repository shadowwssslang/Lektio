import { NextRequest, NextResponse } from "next/server";
import { rateLimit } from "@/lib/supabase/server";

export const maxDuration = 60;

function isAllowedProxyCaller(request: NextRequest): boolean {
  const origin = request.headers.get("origin");
  const referer = request.headers.get("referer");
  const source = origin || referer;
  if (!source) return true;
  try {
    const host = new URL(source).hostname.toLowerCase();
    return (
      host === "lektio.top" ||
      host.endsWith(".lektio.top") ||
      host === "localhost" ||
      host === "127.0.0.1" ||
      host.endsWith(".vercel.app")
    );
  } catch {
    return false;
  }
}

function isSafeHttpUrl(raw: string): boolean {
  try {
    const parsed = new URL(raw);
    if (parsed.protocol !== "http:" && parsed.protocol !== "https:") return false;
    const host = parsed.hostname.toLowerCase();
    if (
      host === "localhost" ||
      host === "127.0.0.1" ||
      host === "0.0.0.0" ||
      host === "::1" ||
      host === "[::1]" ||
      host.endsWith(".local") ||
      host.endsWith(".internal") ||
      host.startsWith("10.") ||
      host.startsWith("127.") ||
      host.startsWith("169.254.") ||
      host.startsWith("192.168.") ||
      /^172\.(1[6-9]|2\d|3[01])\./.test(host)
    ) {
      return false;
    }
    return true;
  } catch {
    return false;
  }
}

async function handleProxy(request: NextRequest, method: "GET" | "HEAD") {
  const ip =
    request.headers.get("x-real-ip") ||
    request.headers.get("x-forwarded-for")?.split(",")[0]?.trim() ||
    "anon";
  if (!rateLimit(`audio-proxy-ip:${ip}`, 120, 60_000)) {
    return NextResponse.json({ error: "Too many requests" }, { status: 429 });
  }
  if (!isAllowedProxyCaller(request)) {
    return NextResponse.json({ error: "Forbidden origin" }, { status: 403 });
  }

  const rawUrl = request.nextUrl.searchParams.get("url")?.trim() || "";
  if (!rawUrl || !isSafeHttpUrl(rawUrl)) {
    return NextResponse.json({ error: "Invalid audio URL" }, { status: 400 });
  }

  const upstreamHeaders = new Headers({
    "User-Agent":
      "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126.0.0.0 Safari/537.36",
    Accept: "audio/*, application/octet-stream;q=0.9, */*;q=0.5",
  });

  const range = request.headers.get("range");
  if (range) {
    upstreamHeaders.set("Range", range);
  }

  try {
    const upstream = await fetch(rawUrl, {
      method,
      headers: upstreamHeaders,
      redirect: "follow",
      signal: AbortSignal.timeout(25000),
    });

    if (upstream.url && !isSafeHttpUrl(upstream.url)) {
      return NextResponse.json({ error: "Invalid upstream redirect URL" }, { status: 400 });
    }

    if (!upstream.ok && upstream.status !== 206) {
      return NextResponse.json(
        { error: `Upstream audio returned ${upstream.status}` },
        { status: upstream.status === 404 ? 404 : 502 }
      );
    }

    const contentType = (upstream.headers.get("content-type") || "audio/mpeg").toLowerCase();
    if (contentType.includes("text/html") || contentType.includes("application/json")) {
      return NextResponse.json({ error: "Upstream did not return audio" }, { status: 502 });
    }

    const outHeaders = new Headers();
    outHeaders.set("Content-Type", upstream.headers.get("content-type") || "audio/mpeg");
    outHeaders.set("Accept-Ranges", upstream.headers.get("accept-ranges") || "bytes");
    outHeaders.set("Cache-Control", "public, max-age=3600");

    const contentLength = upstream.headers.get("content-length");
    if (contentLength) outHeaders.set("Content-Length", contentLength);

    const contentRange = upstream.headers.get("content-range");
    if (contentRange) outHeaders.set("Content-Range", contentRange);

    return new NextResponse(method === "HEAD" ? null : upstream.body, {
      status: upstream.status === 206 ? 206 : 200,
      headers: outHeaders,
    });
  } catch {
    return NextResponse.json({ error: "Failed to fetch upstream audio" }, { status: 502 });
  }
}

export async function GET(request: NextRequest) {
  return handleProxy(request, "GET");
}

export async function HEAD(request: NextRequest) {
  return handleProxy(request, "HEAD");
}
