import crypto from "crypto";
import zlib from "zlib";

interface R2Config {
  accountId: string;
  accessKeyId: string;
  secretAccessKey: string;
  bucket: string;
}

function getR2Config(): R2Config | null {
  const accountId = (process.env.R2_ACCOUNT_ID || "").trim();
  const accessKeyId = (process.env.R2_ACCESS_KEY_ID || "").trim();
  const secretAccessKey = (process.env.R2_SECRET_ACCESS_KEY || "").trim();
  const bucket = (process.env.R2_BUCKET_NAME || "lektio-private").trim();
  if (!accountId || !accessKeyId || !secretAccessKey || !bucket) {
    return null;
  }
  return { accountId, accessKeyId, secretAccessKey, bucket };
}

export function isR2Configured(): boolean {
  return getR2Config() !== null;
}

function sha256Hex(data: Buffer | string): string {
  return crypto.createHash("sha256").update(data).digest("hex");
}

function hmac(key: Buffer | string, data: string): Buffer {
  return crypto.createHmac("sha256", key).update(data, "utf8").digest();
}

function encodeR2Path(key: string): string {
  return key
    .split("/")
    .map((seg) => encodeURIComponent(seg))
    .join("/");
}

function buildSignedR2Request(params: {
  cfg: R2Config;
  method: "GET" | "PUT" | "DELETE";
  key: string;
  body?: Buffer;
  contentType?: string;
}): { url: string; headers: Record<string, string> } {
  const { cfg, method, key, body = Buffer.alloc(0), contentType } = params;
  const host = `${cfg.accountId}.r2.cloudflarestorage.com`;
  const canonicalUri = `/${encodeURIComponent(cfg.bucket)}/${encodeR2Path(key)}`;
  const url = `https://${host}${canonicalUri}`;

  const now = new Date();
  const amzDate = now.toISOString().replace(/[:-]|\.\d{3}/g, "");
  const dateStamp = amzDate.slice(0, 8);
  const region = "auto";
  const service = "s3";

  const payloadHash = sha256Hex(body);
  const baseHeaders: Record<string, string> = {
    host,
    "x-amz-content-sha256": payloadHash,
    "x-amz-date": amzDate,
  };
  if (contentType) {
    baseHeaders["content-type"] = contentType;
  }

  const sortedHeaderKeys = Object.keys(baseHeaders).sort();
  const canonicalHeaders = sortedHeaderKeys
    .map((k) => `${k}:${baseHeaders[k].trim()}\n`)
    .join("");
  const signedHeaders = sortedHeaderKeys.join(";");

  const canonicalRequest = [
    method,
    canonicalUri,
    "",
    canonicalHeaders,
    signedHeaders,
    payloadHash,
  ].join("\n");

  const credentialScope = `${dateStamp}/${region}/${service}/aws4_request`;
  const stringToSign = [
    "AWS4-HMAC-SHA256",
    amzDate,
    credentialScope,
    sha256Hex(canonicalRequest),
  ].join("\n");

  const kDate = hmac(`AWS4${cfg.secretAccessKey}`, dateStamp);
  const kRegion = hmac(kDate, region);
  const kService = hmac(kRegion, service);
  const kSigning = hmac(kService, "aws4_request");
  const signature = crypto
    .createHmac("sha256", kSigning)
    .update(stringToSign, "utf8")
    .digest("hex");

  const authorization = `AWS4-HMAC-SHA256 Credential=${cfg.accessKeyId}/${credentialScope}, SignedHeaders=${signedHeaders}, Signature=${signature}`;

  const headers: Record<string, string> = {
    "x-amz-content-sha256": payloadHash,
    "x-amz-date": amzDate,
    Authorization: authorization,
  };
  if (contentType) {
    headers["content-type"] = contentType;
  }

  return { url, headers };
}

export async function putR2TextGzip(key: string, text: string): Promise<boolean> {
  const cfg = getR2Config();
  if (!cfg) return false;

  const compressed = zlib.gzipSync(Buffer.from(text, "utf8"), { level: 6 });
  const { url, headers } = buildSignedR2Request({
    cfg,
    method: "PUT",
    key,
    body: compressed,
    contentType: "application/gzip",
  });

  const res = await fetch(url, {
    method: "PUT",
    headers,
    body: new Uint8Array(compressed),
  });
  return res.ok;
}

export async function getR2TextGzip(key: string): Promise<string | null> {
  const cfg = getR2Config();
  if (!cfg) return null;

  const { url, headers } = buildSignedR2Request({
    cfg,
    method: "GET",
    key,
  });

  const res = await fetch(url, { method: "GET", headers });
  if (!res.ok) return null;

  const buf = Buffer.from(await res.arrayBuffer());
  if (buf.length >= 2 && buf[0] === 0x1f && buf[1] === 0x8b) {
    return zlib.gunzipSync(buf).toString("utf8");
  }
  return buf.toString("utf8");
}

export async function deleteR2Object(key: string): Promise<boolean> {
  const cfg = getR2Config();
  if (!cfg) return false;

  const { url, headers } = buildSignedR2Request({
    cfg,
    method: "DELETE",
    key,
  });

  const res = await fetch(url, { method: "DELETE", headers });
  return res.ok || res.status === 404;
}
