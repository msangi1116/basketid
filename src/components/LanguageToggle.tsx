"use client";

import { chooseLang } from "@/lib/lang";
import { useLang } from "./T";

// One button that switches between English and Kiswahili. It shows the language you would switch TO.
export default function LanguageToggle({ phone = false }: { phone?: boolean }) {
  const lang = useLang();
  const next = lang === "sw" ? "en" : "sw";

  return (
    <button
      type="button"
      onClick={() => chooseLang(next)}
      lang={next}
      aria-label={next === "sw" ? "Badilisha lugha kuwa Kiswahili (Switch to Kiswahili)" : "Switch to English (Badilisha kuwa Kiingereza)"}
      title={next === "sw" ? "Kiswahili" : "English"}
      className={`inline-flex min-h-12 items-center justify-center gap-2 rounded-lg border border-line px-3 text-sm font-semibold text-chalk hover:bg-raised focus:outline-none focus-visible:ring-2 focus-visible:ring-circuit ${
        phone ? "w-full px-4 text-base" : ""
      }`}
    >
      <svg width={18} height={18} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round" aria-hidden>
        <circle cx={12} cy={12} r={9} />
        <path d="M3 12h18M12 3c2.5 2.6 3.8 5.6 3.8 9S14.5 18.4 12 21c-2.5-2.6-3.8-5.6-3.8-9S9.5 5.6 12 3z" />
      </svg>
      {next === "sw" ? "Kiswahili" : "English"}
    </button>
  );
}
