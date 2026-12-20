"use client";

export function BrandLogo({ size = 34 }: { size?: number }) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 64 64"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      aria-label="Lektio"
      className="shrink-0 rounded-[26%] shadow-[0_4px_12px_rgba(16,185,129,0.28)]"
    >
      <defs>
        <linearGradient id="lektio-mint-bg" x1="0" y1="0" x2="64" y2="64" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#10B981" />
          <stop offset="100%" stopColor="#059669" />
        </linearGradient>
      </defs>
      <rect width="64" height="64" rx="16" fill="url(#lektio-mint-bg)" />
      <path
        d="M21 16.5C21 15.1193 22.1193 14 23.5 14H28.5C29.8807 14 31 15.1193 31 16.5V40.5H44.5C45.8807 40.5 47 41.6193 47 43V47.5C47 48.8807 45.8807 50 44.5 50H23.5C22.1193 50 21 48.8807 21 47.5V16.5Z"
        fill="#FFFFFF"
      />
      <rect x="37.5" y="15.5" width="9.5" height="14" rx="4" fill="#A7F3D0" />
    </svg>
  );
}
