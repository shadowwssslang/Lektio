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
      className="shrink-0 shadow-xs rounded-[25%]"
    >
      <rect width="64" height="64" rx="16" fill="#141311" />
      <path
        d="M21 16C21 14.8954 21.8954 14 23 14H28.5C29.6046 14 30.5 14.8954 30.5 16V41.5H44C45.1046 41.5 46 42.3954 46 43.5V47.5C46 48.6046 45.1046 49.5 44 49.5H23C21.8954 49.5 21 48.6046 21 47.5V16Z"
        fill="#FAF8F0"
      />
      <rect x="37" y="15" width="9" height="15" rx="3" fill="#34D399" />
    </svg>
  );
}
