"use client";

import { useEffect, useRef } from "react";
import { COMMUNITY_QQ_GROUP_ID, COMMUNITY_QQ_GROUP_URL } from "@/lib/plan";

export default function GlobalError({
  error,
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  const reportedRef = useRef(false);

  useEffect(() => {
    if (reportedRef.current) return;
    reportedRef.current = true;
    try {
      const payload = {
        message: (error?.message || "Unhandled React error").slice(0, 240),
        digest: (error?.digest || "").slice(0, 64),
        pathname: typeof window !== "undefined" ? window.location.pathname : "/",
      };
      void fetch("/api/client-error", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
        keepalive: true,
      }).catch(() => {});
    } catch {
      // Never throw inside global error boundary.
    }
  }, [error]);

  return (
    <html lang="zh-CN">
      <body
        style={{
          margin: 0,
          minHeight: "100vh",
          display: "flex",
          alignItems: "center",
          justifyContent: "center",
          padding: "24px",
          backgroundColor: "#f8faf9",
          color: "#1c1917",
          fontFamily:
            "-apple-system, BlinkMacSystemFont, 'Segoe UI', 'PingFang SC', 'Microsoft YaHei', sans-serif",
        }}
      >
        <main
          style={{
            width: "100%",
            maxWidth: "440px",
            backgroundColor: "#ffffff",
            border: "1px solid #e7e5e4",
            borderRadius: "20px",
            padding: "32px 28px",
            boxShadow: "0 12px 32px rgba(0, 0, 0, 0.06)",
            textAlign: "center",
          }}
        >
          <div
            style={{
              display: "inline-flex",
              alignItems: "center",
              justifyContent: "center",
              width: "44px",
              height: "44px",
              borderRadius: "12px",
              backgroundColor: "#ecfdf5",
              color: "#047857",
              fontSize: "20px",
              fontWeight: 700,
              marginBottom: "16px",
            }}
          >
            !
          </div>
          <h1
            style={{
              margin: "0 0 10px",
              fontSize: "20px",
              fontWeight: 700,
              lineHeight: 1.35,
            }}
          >
            页面遇到了一点小问题
          </h1>
          <p
            style={{
              margin: "0 0 24px",
              fontSize: "14px",
              lineHeight: 1.6,
              color: "#57534e",
            }}
          >
            错误已自动上报，请先尝试刷新重试。如果反复出现，欢迎截图进 QQ 种子群反馈。
          </p>
          <div
            style={{
              display: "flex",
              flexDirection: "column",
              gap: "10px",
            }}
          >
            <button
              type="button"
              onClick={() => reset()}
              style={{
                width: "100%",
                padding: "11px 16px",
                borderRadius: "12px",
                border: "none",
                backgroundColor: "#059669",
                color: "#ffffff",
                fontSize: "14px",
                fontWeight: 600,
                cursor: "pointer",
              }}
            >
              刷新重试
            </button>
            <a
              href={COMMUNITY_QQ_GROUP_URL}
              target="_blank"
              rel="noopener noreferrer"
              style={{
                display: "block",
                width: "100%",
                boxSizing: "border-box",
                padding: "10px 16px",
                borderRadius: "12px",
                border: "1px solid #d6d3d1",
                backgroundColor: "#fafaf9",
                color: "#047857",
                fontSize: "13px",
                fontWeight: 600,
                textDecoration: "none",
              }}
            >
              QQ 种子群反馈（{COMMUNITY_QQ_GROUP_ID}）
            </a>
          </div>
          {error?.digest ? (
            <p
              style={{
                margin: "18px 0 0",
                fontSize: "11px",
                color: "#a8a29e",
              }}
            >
              错误编号：{error.digest}
            </p>
          ) : null}
        </main>
      </body>
    </html>
  );
}
