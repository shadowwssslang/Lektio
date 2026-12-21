"use client";

import { useEffect, useRef, useState } from "react";
import { Check, Palette } from "lucide-react";
import { useUiTheme } from "@/lib/uiTheme";

export function ThemeSwitcherPill({ isZh = true }: { isZh?: boolean }) {
  const { themeId, theme, setThemeId, themes } = useUiTheme();
  const [open, setOpen] = useState(false);
  const wrapRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    function handleOutside(e: MouseEvent) {
      if (wrapRef.current && !wrapRef.current.contains(e.target as Node)) {
        setOpen(false);
      }
    }
    document.addEventListener("mousedown", handleOutside);
    return () => document.removeEventListener("mousedown", handleOutside);
  }, []);

  return (
    <div className="relative" ref={wrapRef}>
      <button
        type="button"
        onClick={() => setOpen((v) => !v)}
        className={`h-9 px-2.5 sm:px-3 rounded-full flex items-center gap-1.5 text-xs font-semibold transition cursor-pointer shrink-0 ${theme.secondaryBtn}`}
        title={isZh ? "切换界面风格主题" : "Switch interface theme"}
        aria-label={isZh ? "切换界面风格主题" : "Switch interface theme"}
      >
        <span
          className="w-3.5 h-3.5 rounded-full shrink-0 border"
          style={{
            backgroundColor: theme.swatch,
            borderColor: theme.swatchRing,
          }}
        />
        <Palette className="w-3.5 h-3.5 opacity-70 hidden sm:inline" />
        <span className="hidden lg:inline">
          {isZh ? theme.labelZh : theme.labelEn}
        </span>
      </button>

      {open && (
        <div
          className={`absolute start-0 sm:start-auto sm:end-0 mt-2 w-48 rounded-2xl p-1.5 z-50 ${theme.popover}`}
        >
          <div
            className={`px-2.5 py-1.5 text-[10px] font-bold uppercase tracking-wider ${theme.mutedText}`}
          >
            {isZh ? "选择主题风格" : "Choose Style"}
          </div>
          <div className="space-y-0.5">
            {themes.map((item) => {
              const active = item.id === themeId;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => {
                    setThemeId(item.id);
                    setOpen(false);
                  }}
                  className={`w-full flex items-center justify-between px-2.5 py-2 rounded-xl text-xs font-semibold transition cursor-pointer ${
                    active ? theme.navActive : theme.navInactive
                  }`}
                >
                  <span className="flex items-center gap-2.5">
                    <span
                      className="w-4 h-4 rounded-full shrink-0 border-[1.5px]"
                      style={{
                        backgroundColor: item.swatch,
                        borderColor: item.swatchRing,
                      }}
                    />
                    <span>{isZh ? item.labelZh : item.labelEn}</span>
                  </span>
                  {active && <Check className="w-3.5 h-3.5 shrink-0" />}
                </button>
              );
            })}
          </div>
        </div>
      )}
    </div>
  );
}
