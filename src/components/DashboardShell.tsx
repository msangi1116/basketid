"use client";

import { Suspense, useEffect, useState } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { supabase } from "@/lib/supabase-browser";
import { isActiveLink, roleLabel, ROLE_LABELS_SW, sidebarFor } from "@/lib/roles";
import { useT } from "./T";
import { useAccount } from "./AccountNav";
import SiteNav from "./SiteNav";
import Logo from "./Logo";

type Props = {
  // Width of the content column next to the sidebar: "narrow" (640px) for forms, "wide" for dashboards
  width?: "narrow" | "wide";
  children: React.ReactNode;
};

const widths = { narrow: "max-w-[640px]", wide: "max-w-[880px]" };

function NavPlaceholder() {
  return (
    <header className="sticky top-0 z-30 border-b border-line bg-court/95 print:hidden">
      <div className="mx-auto flex min-h-16 w-full max-w-[1160px] items-center justify-between gap-3 px-4">
        <Logo />
        <span aria-hidden className="block h-12 w-24 animate-pulse rounded-xl bg-raised" />
      </div>
    </header>
  );
}

// The player's profile code and visibility, so "My athlete card" and "Public profile link" can point somewhere real
function usePlayerProfile(role: string | null) {
  const [profile, setProfile] = useState<{ code: string | null; isPublic: boolean } | null>(null);
  useEffect(() => {
    if (role !== "player") return;
    (async () => {
      const {
        data: { user },
      } = await supabase.auth.getUser();
      if (!user) return;
      const { data } = await supabase
        .from("athlete")
        .select("profile_code, public_profile")
        .eq("user_id", user.id)
        .maybeSingle();
      if (data) setProfile({ code: (data.profile_code as string | null) ?? null, isPublic: !!data.public_profile });
    })();
  }, [role]);
  return profile;
}

// Follows the "#section" part of the address, which usePathname leaves out
function useHash() {
  const [hash, setHash] = useState("");
  const pathname = usePathname();
  useEffect(() => {
    const read = () => setHash(window.location.hash);
    read();
    window.addEventListener("hashchange", read);
    return () => window.removeEventListener("hashchange", read);
  }, [pathname]);
  return [hash, setHash] as const;
}

const linkBase =
  "flex min-h-12 items-center justify-between gap-2 rounded-lg px-3 text-sm font-semibold focus:outline-none focus-visible:ring-2 focus-visible:ring-circuit";

function Sidebar({ onNavigate }: { onNavigate?: () => void }) {
  const pathname = usePathname();
  const { role } = useAccount();
  const profile = usePlayerProfile(role);
  const [hash, setHash] = useHash();
  const items = sidebarFor(role, profile);
  const t = useT();

  return (
    <ul className="flex flex-col gap-1">
      {items.map((item) => {
        if (item.soon) {
          return (
            <li key={item.label}>
              <span aria-disabled className={`${linkBase} cursor-not-allowed text-steel`}>
                {t(item.label, item.sw ?? item.label)}
                <span className="rounded-full border border-line px-2 py-0.5 text-xs font-semibold">{t("Soon", "Hivi karibuni")}</span>
              </span>
            </li>
          );
        }
        const active = isActiveLink(item.href, pathname, hash);
        return (
          <li key={item.label}>
            <Link
              href={item.href}
              aria-current={active ? "page" : undefined}
              onClick={() => {
                // Same-page "#section" links don't always fire hashchange with the app router
                setHash(item.href.includes("#") ? `#${item.href.split("#")[1]}` : "");
                onNavigate?.();
              }}
              className={`${linkBase} ${
                active ? "bg-raised text-chalk shadow-[inset_3px_0_0_var(--color-ball)]" : "text-circuit-soft hover:bg-raised hover:text-chalk"
              }`}
            >
              {t(item.label, item.sw ?? item.label)}
            </Link>
          </li>
        );
      })}
    </ul>
  );
}

// Signed-in pages: the usual top bar, plus a menu of the role's own pages.
// On wide screens the menu is a column on the left; on phones it folds into a button above the content.
export default function DashboardShell({ width = "narrow", children }: Props) {
  const { loading, signedIn, role } = useAccount();
  const [open, setOpen] = useState(false);
  const t = useT();
  const roleName = role ? t(roleLabel(role), ROLE_LABELS_SW[role] ?? roleLabel(role)) : "";
  const showSidebar = !loading && signedIn && !!role;

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && setOpen(false);
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [open]);

  return (
    <div className="flex min-h-full flex-1 flex-col">
      <Suspense fallback={<NavPlaceholder />}>
        <SiteNav />
      </Suspense>
      <div className="mx-auto flex w-full max-w-[1160px] flex-1 gap-6 px-4 py-6">
        {showSidebar && (
          <aside className="sticky top-22 hidden w-60 shrink-0 self-start print:hidden lg:block">
            <nav aria-label={`${roleName} ${t("menu", "menyu")}`} className="rounded-2xl border border-line bg-surface p-2">
              <p className="px-3 pb-2 pt-1 font-display text-sm uppercase tracking-wider text-steel">{roleName}</p>
              <Suspense>
                <Sidebar />
              </Suspense>
            </nav>
          </aside>
        )}

        <main className={`flex w-full min-w-0 flex-1 flex-col gap-4 ${widths[width]} ${showSidebar ? "" : "mx-auto"}`}>
          {showSidebar && (
            <div className="lg:hidden print:hidden">
              <button
                type="button"
                aria-expanded={open}
                aria-controls="dashboard-menu"
                onClick={() => setOpen((o) => !o)}
                className="flex min-h-12 w-full items-center justify-between gap-2 rounded-xl border border-line bg-surface px-4 text-sm font-semibold text-chalk focus:outline-none focus-visible:ring-2 focus-visible:ring-circuit"
              >
                <span>
                  {roleName} {t("menu", "menyu")}
                </span>
                <svg width={20} height={20} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round" aria-hidden>
                  {open ? <path d="M6 15l6-6 6 6" /> : <path d="M6 9l6 6 6-6" />}
                </svg>
              </button>
              {open && (
                <nav id="dashboard-menu" aria-label={`${roleName} ${t("menu", "menyu")}`} className="mt-2 rounded-2xl border border-line bg-surface p-2">
                  <Suspense>
                    <Sidebar onNavigate={() => setOpen(false)} />
                  </Suspense>
                </nav>
              )}
            </div>
          )}
          {children}
        </main>
      </div>
    </div>
  );
}
