"use client";

import { useSyncExternalStore } from "react";
import { useT } from "./T";

type Theme = "dark" | "light";

const KEY = "basketid-theme";
const EVENT = "basketid-theme-change";

// The theme lives on <html data-theme="...">. A small script in layout.tsx sets it from the saved
// choice before the page is drawn, and this switch changes it and saves it.
function subscribe(onChange: () => void) {
  window.addEventListener(EVENT, onChange);
  return () => window.removeEventListener(EVENT, onChange);
}

function current(): Theme {
  return document.documentElement.dataset.theme === "light" ? "light" : "dark";
}

function choose(theme: Theme) {
  document.documentElement.dataset.theme = theme;
  try {
    localStorage.setItem(KEY, theme);
  } catch {
    // Private browsing may refuse storage; the choice then lasts until the page is closed
  }
  window.dispatchEvent(new Event(EVENT));
}

// One button that switches between the dark and the light look. Dark is the default.
export default function ThemeToggle({ phone = false }: { phone?: boolean }) {
  const theme = useSyncExternalStore(subscribe, current, () => "dark" as Theme);
  const next: Theme = theme === "dark" ? "light" : "dark";
  const t = useT();
  const switchText =
    next === "dark"
      ? t("Switch to dark mode", "Badilisha kuwa hali ya giza")
      : t("Switch to light mode", "Badilisha kuwa hali nyepesi");

  return (
    <button
      type="button"
      onClick={() => choose(next)}
      aria-label={switchText}
      title={switchText}
      className={`inline-flex min-h-12 items-center justify-center gap-2 rounded-lg border border-line px-3 text-sm font-semibold text-chalk hover:bg-raised focus:outline-none focus-visible:ring-2 focus-visible:ring-circuit ${
        phone ? "w-full px-4 text-base" : ""
      }`}
    >
      <svg width={18} height={18} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round" aria-hidden>
        {theme === "dark" ? (
          <>
            <circle cx={12} cy={12} r={4} />
            <path d="M12 2v2M12 20v2M4.9 4.9l1.4 1.4M17.7 17.7l1.4 1.4M2 12h2M20 12h2M4.9 19.1l1.4-1.4M17.7 6.3l1.4-1.4" />
          </>
        ) : (
          <path d="M21 12.8A9 9 0 1 1 11.2 3a7 7 0 0 0 9.8 9.8z" />
        )}
      </svg>
      {theme === "dark" ? t("Light", "Nyepesi") : t("Dark", "Giza")}
    </button>
  );
}
