import { NextRequest, NextResponse } from "next/server";
import { checkFreeImportLimit } from "@/lib/importQuota";
import { rateLimit, verifyAllowedOrigin } from "@/lib/supabase/server";

function decodeHtmlEntities(str: string): string {
  return str
    .replace(/&nbsp;/gi, " ")
    .replace(/&amp;/gi, "&")
    .replace(/&lt;/gi, "<")
    .replace(/&gt;/gi, ">")
    .replace(/&quot;/gi, '"')
    .replace(/&#39;|&apos;/gi, "'")
    .replace(/&#(\d+);/g, (_, num) => String.fromCharCode(Number(num)))
    .replace(/&#x([0-9a-f]+);/gi, (_, hex) => String.fromCharCode(parseInt(hex, 16)));
}

const NOISE_BLOCK_ATTR_RE =
  /\b(sidebar|side-bar|related|recommend|comment|comments|disqus|newsletter|subscribe|signup|sign-up|share|social|cookie|consent|banner|advert|ad-slot|adsbox|promo|breadcrumb|author-bio|byline-bio|paywall|popup|modal|toc|table-of-contents|footer|masthead|navbar|nav-bar|menu)\b/i;

const BOILERPLATE_LINE_RE =
  /^(cookie|we use cookies|subscribe|sign up|log in|sign in|privacy policy|terms of service|all rights reserved|read more|related articles|share this|follow us|advertisement|sponsored|already a subscriber|create a free account|continue reading)/i;

function cleanSiteSuffix(rawTitle: string): string {
  const t = rawTitle.replace(/\s+/g, " ").trim();
  const stripped = t.replace(/\s+(?:\||—|–|·|::)\s+[^|—–·]{2,36}$/, "").trim();
  return stripped.length >= 4 ? stripped : t;
}

function extractArticleFromHtml(html: string, fallbackUrl: string): { title: string; content: string } {
  const ogTitle =
    html.match(/<meta[^>]+property=["']og:title["'][^>]+content=["']([^"']+)["']/i)?.[1] ||
    html.match(/<meta[^>]+content=["']([^"']+)["'][^>]+property=["']og:title["']/i)?.[1] ||
    html.match(/<meta[^>]+name=["']twitter:title["'][^>]+content=["']([^"']+)["']/i)?.[1];
  const h1Title = html.match(/<h1\b[^>]*>([\s\S]*?)<\/h1>/i)?.[1]?.replace(/<[^>]+>/g, " ");
  const titleTag = html.match(/<title[^>]*>([\s\S]*?)<\/title>/i)?.[1];
  const rawTitle = decodeHtmlEntities((ogTitle || h1Title || titleTag || fallbackUrl).replace(/\s+/g, " ").trim());
  const title = cleanSiteSuffix(rawTitle);

  // Defuddle-inspired semantic article root priority
  const semanticBody =
    html.match(/<[^>]+itemprop=["']articleBody["'][^>]*>([\s\S]*?)<\/(?:div|section|article)>/i)?.[1] ||
    html.match(/<(?:div|section)\b[^>]+(?:class|id)=["'][^"']*\b(?:post-content|entry-content|article-body|article-content|story-body|markdown-body)\b[^"']*["'][^>]*>([\s\S]*?)<\/(?:div|section)>/i)?.[1] ||
    html.match(/<article\b[^>]*>([\s\S]*?)<\/article>/i)?.[1] ||
    html.match(/<main\b[^>]*>([\s\S]*?)<\/main>/i)?.[1] ||
    html.match(/<body\b[^>]*>([\s\S]*?)<\/body>/i)?.[1] ||
    html;

  // Strip noisy non-content tags & common boilerplate containers
  const cleaned = semanticBody
    .replace(/<!--[\s\S]*?-->/g, " ")
    .replace(/<(script|style|noscript|svg|iframe|nav|header|footer|aside|form|button|figcaption|dialog|menu)[^>]*>[\s\S]*?<\/\1>/gi, " ")
    .replace(
      /<(?:div|section|aside|ul)\b[^>]+(?:class|id|role)=["'][^"']*(?:sidebar|related|recommend|comment|newsletter|subscribe|share|social|cookie|banner|advert|promo|breadcrumb|author-bio|paywall|navigation|complementary)[^"']*["'][^>]*>[\s\S]*?<\/(?:div|section|aside|ul)>/gi,
      " "
    );

  // Extract meaningful paragraphs, headings & quotes while filtering boilerplate and link-heavy nav items
  const blocks: string[] = [];
  const seen = new Set<string>();
  const blockRe = /<(p|h1|h2|h3|blockquote|li)\b([^>]*)>([\s\S]*?)<\/\1>/gi;
  let m: RegExpExecArray | null;
  while ((m = blockRe.exec(cleaned)) !== null) {
    const tag = m[1].toLowerCase();
    const attrs = m[2] || "";
    const inner = m[3] || "";
    if (NOISE_BLOCK_ATTR_RE.test(attrs)) continue;

    const text = decodeHtmlEntities(inner.replace(/<[^>]+>/g, " "))
      .replace(/\s+/g, " ")
      .trim();
    if (!text) continue;
    const minLen = tag === "h2" || tag === "h3" ? 8 : 28;
    if (text.length < minLen) continue;
    if (BOILERPLATE_LINE_RE.test(text)) continue;

    // Skip link-dense nav/related lists (>75% of text inside <a>)
    const linkChars = Array.from(inner.matchAll(/<a\b[^>]*>([\s\S]*?)<\/a>/gi)).reduce(
      (sum, lm) => sum + lm[1].replace(/<[^>]+>/g, "").trim().length,
      0
    );
    if (linkChars > 0 && linkChars / text.length > 0.75 && text.length < 180) continue;

    const dedupeKey = text.toLowerCase();
    if (seen.has(dedupeKey)) continue;
    seen.add(dedupeKey);
    blocks.push(text);
  }

  let content = blocks.join("\n\n").trim();
  if (content.length < 120) {
    content = decodeHtmlEntities(cleaned.replace(/<[^>]+>/g, "\n"))
      .split(/\n+/)
      .map((l) => l.trim())
      .filter((l) => l.length >= 30 && !BOILERPLATE_LINE_RE.test(l))
      .join("\n\n");
  }

  // Cap very long pages to ~3500 words so reader stays responsive
  const words = content.split(/\s+/);
  if (words.length > 3500) {
    content = words.slice(0, 3500).join(" ");
  }

  return { title, content };
}

function isBlockedPrivateHost(hostname: string): boolean {
  const h = hostname.toLowerCase().replace(/^\[|\]$/g, "");
  if (
    h === "localhost" ||
    h === "0.0.0.0" ||
    h === "::1" ||
    h.endsWith(".local") ||
    h.endsWith(".internal") ||
    h === "metadata.google.internal"
  ) {
    return true;
  }
  // IPv4 private / link-local / loopback / cloud metadata (169.254.169.254)
  const ipv4 = h.match(/^(\d{1,3})\.(\d{1,3})\.(\d{1,3})\.(\d{1,3})$/);
  if (ipv4) {
    const [a, b] = [Number(ipv4[1]), Number(ipv4[2])];
    if (a === 10 || a === 127 || a === 0) return true;
    if (a === 169 && b === 254) return true;
    if (a === 172 && b >= 16 && b <= 31) return true;
    if (a === 192 && b === 168) return true;
    if (a === 100 && b >= 64 && b <= 127) return true;
  }
  if (/^(fc|fd|fe80):/i.test(h)) return true;
  return false;
}

export async function POST(req: NextRequest) {
  if (!verifyAllowedOrigin(req)) {
    return NextResponse.json({ error: "Forbidden origin" }, { status: 403 });
  }
  const ip =
    req.headers.get("x-real-ip") ||
    req.headers.get("x-forwarded-for")?.split(",")[0]?.trim() ||
    "anon";
  if (!rateLimit(`import-url-ip:${ip}`, 30, 10 * 60_000)) {
    return NextResponse.json({ error: "Too many import requests. Please try again later." }, { status: 429 });
  }
  try {
    const body = await req.json();
    const rawUrl = String(body.url || "").trim();
    if (!rawUrl) {
      return NextResponse.json({ error: "Please enter a valid web article URL." }, { status: 400 });
    }

    let parsed: URL;
    try {
      parsed = new URL(rawUrl.startsWith("http") ? rawUrl : `https://${rawUrl}`);
    } catch {
      return NextResponse.json({ error: "Invalid URL format." }, { status: 400 });
    }

    if (!["http:", "https:"].includes(parsed.protocol)) {
      return NextResponse.json({ error: "Only http/https URLs are supported." }, { status: 400 });
    }
    if (isBlockedPrivateHost(parsed.hostname)) {
      return NextResponse.json({ error: "Private or local network URLs are not allowed." }, { status: 400 });
    }

    const quota = await checkFreeImportLimit(req);
    if (!quota.allowed) {
      return NextResponse.json(
        { error: quota.reason, code: "FREE_IMPORT_LIMIT" },
        { status: 403 }
      );
    }

    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 12000);
    const res = await fetch(parsed.toString(), {
      headers: {
        "User-Agent":
          "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126.0.0.0 Safari/537.36",
        Accept: "text/html,application/xhtml+xml,text/plain;q=0.9,*/*;q=0.8",
      },
      redirect: "follow",
      signal: controller.signal,
    });
    clearTimeout(timer);

    // Also guard redirect destination against SSRF
    if (res.url) {
      try {
        const finalHost = new URL(res.url).hostname;
        if (isBlockedPrivateHost(finalHost)) {
          return NextResponse.json({ error: "Blocked redirect target." }, { status: 400 });
        }
      } catch {
        // ignore
      }
    }

    if (!res.ok) {
      return NextResponse.json(
        { error: `Could not fetch URL (HTTP ${res.status}). Some sites block automated fetching.` },
        { status: 502 }
      );
    }

    const contentLen = Number(res.headers.get("content-length") || "0");
    if (contentLen > 4_000_000) {
      return NextResponse.json({ error: "Web page is too large (>4 MB)." }, { status: 413 });
    }
    const rawHtml = await res.text();
    const html = rawHtml.length > 4_000_000 ? rawHtml.slice(0, 4_000_000) : rawHtml;
    const { title, content } = extractArticleFromHtml(html, parsed.hostname);

    if (!content || content.length < 60) {
      return NextResponse.json(
        { error: "Could not extract readable article text from this page. Try pasting the text directly." },
        { status: 422 }
      );
    }

    return NextResponse.json({
      title,
      content,
      sourceUrl: parsed.toString(),
    });
  } catch (err) {
    console.error("URL import error:", err);
    return NextResponse.json(
      { error: "Failed to fetch URL (timed out or blocked by target site)." },
      { status: 500 }
    );
  }
}
