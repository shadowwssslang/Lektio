import { NextRequest, NextResponse } from "next/server";
import { getRequestAuthContext } from "@/lib/supabase/server";

/**
 * Auth-gated Alipay QR endpoint.
 * Never stores payment QR images in /public or Git; reads strictly from server env:
 *   - PRO_ALIPAY_QR_DATA_URL (e.g. data:image/png;base64,...)
 *   - PRO_ALIPAY_QR_URL      (private signed/unlisted https image URL)
 */
export async function GET(req: NextRequest) {
  const auth = await getRequestAuthContext(req);
  if (!auth?.userId) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const dataUrl = (process.env.PRO_ALIPAY_QR_DATA_URL || "").trim();
  const remoteUrl = (process.env.PRO_ALIPAY_QR_URL || "").trim();

  const qrUrl =
    dataUrl.startsWith("data:image/")
      ? dataUrl
      : /^https:\/\//i.test(remoteUrl)
      ? remoteUrl
      : null;

  return NextResponse.json(
    {
      ok: true,
      configured: Boolean(qrUrl),
      qrUrl,
    },
    {
      headers: {
        "Cache-Control": "private, no-store, max-age=0",
      },
    }
  );
}
