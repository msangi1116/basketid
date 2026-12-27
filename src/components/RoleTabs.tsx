"use client";

import { useRef, useState } from "react";
import Link from "next/link";
import { GUIDE_ROLES } from "@/lib/guide-content";
import { pick } from "@/lib/lang";
import { useLang, useT } from "./T";

// "How it works" for a player, a team manager and a scout: pick a role, read the steps.
// `detailed` adds the tips (used on the full guide page).
export default function RoleTabs({ detailed = false, idPrefix = "role" }: { detailed?: boolean; idPrefix?: string }) {
  const lang = useLang();
  const t = useT();
  const [active, setActive] = useState(0);
  const tabs = useRef<(HTMLButtonElement | null)[]>([]);
  const role = GUIDE_ROLES[active];

  // Arrow keys move between the tabs, as people expect from a tab list
  function onKey(e: React.KeyboardEvent, i: number) {
    const last = GUIDE_ROLES.length - 1;
    let next = -1;
    if (e.key === "ArrowRight") next = i === last ? 0 : i + 1;
    if (e.key === "ArrowLeft") next = i === 0 ? last : i - 1;
    if (e.key === "Home") next = 0;
    if (e.key === "End") next = last;
    if (next < 0) return;
    e.preventDefault();
    setActive(next);
    tabs.current[next]?.focus();
  }

  return (
    <div className="flex flex-col gap-6">
      <div role="tablist" aria-label={t("Choose who you are", "Chagua wewe ni nani")} className="grid grid-cols-1 gap-2 sm:grid-cols-3">
        {GUIDE_ROLES.map((r, i) => (
          <button
            key={r.id}
            ref={(el) => {
              tabs.current[i] = el;
            }}
            role="tab"
            type="button"
            id={`${idPrefix}-tab-${r.id}`}
            aria-selected={active === i}
            aria-controls={`${idPrefix}-panel`}
            tabIndex={active === i ? 0 : -1}
            onClick={() => setActive(i)}
            onKeyDown={(e) => onKey(e, i)}
            className={`min-h-12 rounded-xl border-2 px-4 py-2 text-left font-semibold transition-colors focus:outline-none focus-visible:ring-2 focus-visible:ring-circuit ${
              active === i ? "border-ball bg-raised text-chalk" : "border-line bg-surface text-steel hover:border-outline hover:text-chalk"
            }`}
          >
            {pick(lang, r.label)}
          </button>
        ))}
      </div>

      <div id={`${idPrefix}-panel`} role="tabpanel" aria-labelledby={`${idPrefix}-tab-${role.id}`} className="flex flex-col gap-5">
        <p className="text-lg text-steel">{pick(lang, role.intro)}</p>
        <ol className="grid gap-4 md:grid-cols-2">
          {role.steps.map((s, i) => (
            <li key={`${role.id}-${i}`} className="lift flex gap-4 rounded-2xl border border-line bg-surface p-5">
              <span
                aria-hidden
                className="flex size-11 shrink-0 items-center justify-center rounded-full bg-ball font-display text-2xl font-extrabold text-court"
              >
                {i + 1}
              </span>
              <div className="flex flex-col gap-1">
                <h3 className="font-display text-[22px] font-bold uppercase tracking-wider">
                  <span className="sr-only">{t("Step", "Hatua")} {i + 1}: </span>
                  {pick(lang, s.title)}
                </h3>
                <p className="text-steel">{pick(lang, s.text)}</p>
                {detailed && s.tip && (
                  <p className="mt-2 rounded-xl border border-pulse/40 bg-pulse/10 px-3 py-2 text-sm">
                    <span className="font-semibold text-pulse">{t("Tip", "Kidokezo")}: </span>
                    {pick(lang, s.tip)}
                  </p>
                )}
              </div>
            </li>
          ))}
        </ol>
        <Link
          href={role.cta.href}
          className="inline-flex min-h-12 items-center justify-center self-start rounded-xl bg-ball px-5 font-bold text-court transition-colors hover:bg-ball-soft focus:outline-none focus-visible:ring-2 focus-visible:ring-circuit focus-visible:ring-offset-2 focus-visible:ring-offset-court"
        >
          {pick(lang, role.cta.label)}
        </Link>
      </div>
    </div>
  );
}
