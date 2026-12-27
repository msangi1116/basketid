"use client";

import { useEffect, useRef, useState } from "react";

// A number that counts up the first time it scrolls into view. The real number is always the text in the
// page: with "reduce motion" on, or before the script runs, the final number is simply shown.
export default function CountUp({ value }: { value: number | undefined }) {
  const ref = useRef<HTMLSpanElement>(null);
  // While counting, the number being shown for this value; otherwise the real value itself
  const [anim, setAnim] = useState<{ value: number; n: number } | null>(null);
  const shown = anim && anim.value === value ? anim.n : value;

  useEffect(() => {
    if (value === undefined || value === 0) return;
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    const el = ref.current;
    if (!el || typeof IntersectionObserver === "undefined") return;

    let frame = 0;
    const observer = new IntersectionObserver(
      ([entry]) => {
        if (!entry.isIntersecting) return;
        observer.disconnect();
        const start = performance.now();
        const run = (now: number) => {
          const p = Math.min((now - start) / 900, 1);
          setAnim({ value, n: Math.round(value * (1 - Math.pow(1 - p, 3))) });
          if (p < 1) frame = requestAnimationFrame(run);
        };
        frame = requestAnimationFrame(run);
      },
      { threshold: 0.4 },
    );
    observer.observe(el);
    return () => {
      observer.disconnect();
      cancelAnimationFrame(frame);
    };
  }, [value]);

  return <span ref={ref}>{shown ?? "–"}</span>;
}
