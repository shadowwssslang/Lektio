"use client";

import { UI_THEMES, UiThemeId, useUiTheme } from "@/lib/uiTheme";

export function BrandLogo({
  size = 34,
  themeIdOverride,
}: {
  size?: number;
  themeIdOverride?: UiThemeId;
}) {
  const { theme: activeTheme } = useUiTheme();
  const t = themeIdOverride ? UI_THEMES[themeIdOverride] : activeTheme;
  const gradId = `lektio-logo-bg-${t.id}`;

  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 64 64"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      aria-label="Lektio"
      className={`shrink-0 rounded-[26%] transition-all ${
        t.logoBorder ? "shadow-[2px_2px_0_#18181B]" : "shadow-sm"
      }`}
    >
      <defs>
        <linearGradient id={gradId} x1="0" y1="0" x2="64" y2="64" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor={t.logoBg} />
          <stop offset="100%" stopColor={t.logoBg2} />
        </linearGradient>
      </defs>
      <rect
        x={t.logoBorder ? 2 : 0}
        y={t.logoBorder ? 2 : 0}
        width={t.logoBorder ? 60 : 64}
        height={t.logoBorder ? 60 : 64}
        rx="15"
        fill={`url(#${gradId})`}
        stroke={t.logoBorder ?? "none"}
        strokeWidth={t.logoBorder ? 3.5 : 0}
      />
      <path
        d="M21 16.5C21 15.1193 22.1193 14 23.5 14H28.5C29.8807 14 31 15.1193 31 16.5V40.5H44.5C45.8807 40.5 47 41.6193 47 43V47.5C47 48.8807 45.8807 50 44.5 50H23.5C22.1193 50 21 48.8807 21 47.5V16.5Z"
        fill={t.logoFg}
      />
      <rect x="37.5" y="15.5" width="9.5" height="14" rx="4" fill={t.logoAccent} />
    </svg>
  );
}
