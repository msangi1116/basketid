"use client";

import { useEffect, useState } from "react";
import { useT } from "./T";

// Two small helpers on every page: a thin bar showing how far you have scrolled, and a button that
// appears further down to take you back to the top. Both are hidden when printing.
export default function SiteChrome() {
  const t = useT();
  const [progress, setProgress] = useState(0);
  const [showTop, setShowTop] = useState(false);

  useEffect(() => {
    let frame = 0;
    const update = () => {
      frame = 0;
      const max = document.documentElement.scrollHeight - window.innerHeight;
      const y = window.scrollY;
      setProgress(max > 0 ? Math.min(1, y / max) : 0);
      setShowTop(y > 900);
    };
    const onScroll = () => {
      if (!frame) frame = requestAnimationFrame(update);
    };
    update();
    window.addEventListener("scroll", onScroll, { passive: true });
    window.addEventListener("resize", onScroll);
    return () => {
      window.removeEventListener("scroll", onScroll);
      window.removeEventListener("resize", onScroll);
      cancelAnimationFrame(frame);
    };
  }, []);

  return (
    <div className="print:hidden">
      <div aria-hidden className="pointer-events-none fixed inset-x-0 top-0 z-50 h-1">
        <div
          className="h-full origin-left bg-[linear-gradient(90deg,var(--color-ball),var(--color-circuit),var(--color-pulse))]"
          style={{ transform: `scaleX(${progress})` }}
        />
      </div>
      {showTop && (
        <button
          type="button"
          onClick={() => window.scrollTo({ top: 0 })}
          aria-label={t("Back to top", "Rudi juu")}
          className="fixed bottom-5 right-5 z-40 flex size-12 items-center justify-center rounded-full border border-ball bg-surface text-ball shadow-lg transition-transform hover:-translate-y-1 focus:outline-none focus-visible:ring-2 focus-visible:ring-circuit"
        >
          <svg width={22} height={22} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2.5} strokeLinecap="round" strokeLinejoin="round" aria-hidden>
            <path d="M12 19V5M5 12l7-7 7 7" />
          </svg>
        </button>
      )}
    </div>
  );
}
