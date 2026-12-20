"use client";

import { useEffect, useRef, useState, type ReactNode } from "react";

interface RevealProps {
  children: ReactNode;
  delay?: number;
  distance?: number;
  className?: string;
}

/**
 * Keynote-grade editorial entrance:
 * Smooth deceleration cubic-bezier(0.22, 1, 0.36, 1), zero bounce, triggers once on viewport entry.
 */
export function Reveal({
  children,
  delay = 0,
  distance = 22,
  className = "",
}: RevealProps) {
  const ref = useRef<HTMLDivElement>(null);
  const [visible, setVisible] = useState(false);

  useEffect(() => {
    const el = ref.current;
    if (!el || typeof window === "undefined") {
      setVisible(true);
      return;
    }

    if (window.matchMedia?.("(prefers-reduced-motion: reduce)").matches) {
      setVisible(true);
      return;
    }

    if (!("IntersectionObserver" in window)) {
      setVisible(true);
      return;
    }

    const observer = new IntersectionObserver(
      ([entry]) => {
        if (entry.isIntersecting) {
          setVisible(true);
          observer.disconnect();
        }
      },
      { threshold: 0.14, rootMargin: "0px 0px -6% 0px" }
    );

    observer.observe(el);
    return () => observer.disconnect();
  }, []);

  return (
    <div
      ref={ref}
      className={className}
      style={{
        opacity: visible ? 1 : 0,
        transform: visible ? "translate3d(0, 0, 0)" : `translate3d(0, ${distance}px, 0)`,
        transition: `opacity 760ms cubic-bezier(0.22, 1, 0.36, 1) ${delay}ms, transform 840ms cubic-bezier(0.22, 1, 0.36, 1) ${delay}ms`,
        willChange: visible ? "auto" : "opacity, transform",
      }}
    >
      {children}
    </div>
  );
}

/**
 * Custom silky easeInOutCubic viewport glide for Keynote-like slide stepping.
 */
export function smoothScrollToElement(id: string, duration = 780) {
  if (typeof window === "undefined") return;
  const el = document.getElementById(id);
  if (!el) return;

  if (window.matchMedia?.("(prefers-reduced-motion: reduce)").matches) {
    el.scrollIntoView({ behavior: "auto", block: "start" });
    return;
  }

  const headerOffset = 64; // h-16 sticky header
  const startY = window.scrollY;
  const targetY = Math.max(0, el.getBoundingClientRect().top + startY - headerOffset);
  const diff = targetY - startY;
  if (Math.abs(diff) < 2) return;

  const startTime = performance.now();

  const easeInOutCubic = (t: number) =>
    t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2;

  const step = (now: number) => {
    const elapsed = now - startTime;
    const progress = Math.min(1, elapsed / duration);
    window.scrollTo(0, startY + diff * easeInOutCubic(progress));
    if (progress < 1) {
      requestAnimationFrame(step);
    }
  };

  requestAnimationFrame(step);
}
