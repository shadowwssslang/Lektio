"use client";

import React from "react";

export type SchemaIconId =
  | "to_goal"
  | "from_source"
  | "through_path"
  | "over_arc"
  | "drive_force"
  | "inside_container"
  | "on_surface"
  | "under_below"
  | "between_link"
  | "exchange_swap";

export const SCHEMA_ICON_IDS: readonly SchemaIconId[] = [
  "to_goal",
  "from_source",
  "through_path",
  "over_arc",
  "drive_force",
  "inside_container",
  "on_surface",
  "under_below",
  "between_link",
  "exchange_swap",
] as const;

const DIRECTIONAL_ICONS = new Set<SchemaIconId>([
  "to_goal",
  "from_source",
  "through_path",
  "over_arc",
  "drive_force",
]);

export function isValidSchemaIcon(value: unknown): value is SchemaIconId {
  return typeof value === "string" && (SCHEMA_ICON_IDS as readonly string[]).includes(value);
}

interface SchemaDiagramProps {
  icon: SchemaIconId;
  className?: string;
  label?: string;
}

export function SchemaDiagram({ icon, className = "", label }: SchemaDiagramProps) {
  const isDirectional = DIRECTIONAL_ICONS.has(icon);

  return (
    <div
      className={`inline-flex items-center justify-center ${
        isDirectional ? "rtl:scale-x-[-1]" : ""
      } ${className}`}
      role={label ? "img" : undefined}
      aria-label={label}
      aria-hidden={label ? undefined : true}
    >
      <svg
        viewBox="0 0 120 28"
        width="120"
        height="28"
        fill="none"
        stroke="currentColor"
        strokeWidth={1.6}
        strokeLinecap="round"
        strokeLinejoin="round"
        className="block"
      >
        {icon === "to_goal" && (
          <>
            {/* 起点实心圆 -> 箭头指向同心目标圆 */}
            <circle cx="20" cy="14" r="3.5" fill="currentColor" stroke="none" />
            <line x1="28" y1="14" x2="83" y2="14" />
            <polyline points="77,9.5 83.5,14 77,18.5" />
            <circle cx="98" cy="14" r="8" />
            <circle cx="98" cy="14" r="3.2" fill="currentColor" stroke="none" />
          </>
        )}

        {icon === "from_source" && (
          <>
            {/* 同心起点圆 -> 箭头离开 */}
            <circle cx="22" cy="14" r="8" />
            <circle cx="22" cy="14" r="3.2" fill="currentColor" stroke="none" />
            <line x1="34" y1="14" x2="98" y2="14" />
            <polyline points="91.5,9.5 98.5,14 91.5,18.5" />
          </>
        )}

        {icon === "through_path" && (
          <>
            {/* 上下两条短横通道线 + 中线箭头穿过 */}
            <line x1="40" y1="6.5" x2="80" y2="6.5" />
            <line x1="40" y1="21.5" x2="80" y2="21.5" />
            <line x1="16" y1="14" x2="102" y2="14" />
            <polyline points="95.5,9.5 102.5,14 95.5,18.5" />
          </>
        )}

        {icon === "over_arc" && (
          <>
            {/* 下方小矩形障碍 + 上方弧线箭头跨过 */}
            <rect x="49" y="16" width="22" height="8" rx="2" />
            <path d="M 20 20 Q 60 -2 98 18" />
            <polyline points="92,13 98.5,18.5 90.5,20" />
          </>
        )}

        {icon === "drive_force" && (
          <>
            {/* 左侧圆角方块 + 加粗箭头推动右侧圆 */}
            <rect x="16" y="7" width="18" height="14" rx="3.5" />
            <line x1="40" y1="14" x2="78" y2="14" strokeWidth={2.4} />
            <polyline points="71.5,9 79,14 71.5,19" strokeWidth={2.2} />
            <circle cx="96" cy="14" r="7" />
          </>
        )}

        {icon === "inside_container" && (
          <>
            {/* 左右括号形容器 + 中央实心圆 */}
            <path d="M 44 5 C 36 5, 34 9, 34 14 C 34 19, 36 23, 44 23" />
            <path d="M 76 5 C 84 5, 86 9, 86 14 C 86 19, 84 23, 76 23" />
            <circle cx="60" cy="14" r="4.5" fill="currentColor" stroke="none" />
          </>
        )}

        {icon === "on_surface" && (
          <>
            {/* 底线 + 紧贴线上方的实心圆 */}
            <line x1="22" y1="21" x2="98" y2="21" />
            <circle cx="60" cy="15" r="4.8" fill="currentColor" stroke="none" />
          </>
        )}

        {icon === "under_below" && (
          <>
            {/* 顶线 + 下方实心圆 */}
            <line x1="22" y1="7" x2="98" y2="7" />
            <circle cx="60" cy="17.5" r="4.8" fill="currentColor" stroke="none" />
          </>
        )}

        {icon === "between_link" && (
          <>
            {/* 左右空心圆 + 虚线连着中央实心圆 */}
            <circle cx="24" cy="14" r="5.5" />
            <circle cx="96" cy="14" r="5.5" />
            <line x1="33" y1="14" x2="52" y2="14" strokeDasharray="3 3" />
            <line x1="68" y1="14" x2="87" y2="14" strokeDasharray="3 3" />
            <circle cx="60" cy="14" r="4.2" fill="currentColor" stroke="none" />
          </>
        )}

        {icon === "exchange_swap" && (
          <>
            {/* 左右两圆 + 上下反向双箭头 */}
            <circle cx="24" cy="14" r="5.5" />
            <circle cx="96" cy="14" r="5.5" />
            <line x1="37" y1="10" x2="82" y2="10" />
            <polyline points="77,6.5 82.5,10 77,13.5" />
            <line x1="83" y1="18" x2="38" y2="18" />
            <polyline points="43,14.5 37.5,18 43,21.5" />
          </>
        )}
      </svg>
    </div>
  );
}
