"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { supabase } from "@/lib/supabase-browser";
import { useAccount } from "./AccountNav";
import Logo from "./Logo";
import ThemeToggle from "./ThemeToggle";
import LanguageToggle from "./LanguageToggle";
import { useT } from "./T";

type Item = { href: string; label: string; sw: string; exact?: boolean };

const PUBLIC_ITEMS: Item[] = [
  { href: "/", label: "Home", sw: "Mwanzo", exact: true },
  { href: "/how-it-works", label: "How it works", sw: "Jinsi inavyofanya kazi" },
  { href: "/leagues", label: "Leagues", sw: "Ligi" },
  { href: "/board", label: "News", sw: "Habari" },
  { href: "/teams", label: "Teams", sw: "Timu" },
  { href: "/players", label: "Players", sw: "Wachezaji" },
];

// Extra links per role. The database rules are the real protection; this only shows the way.
const ROLE_ITEMS: Record<string, Item[]> = {
  player: [
    { href: "/dashboard", label: "Dashboard", sw: "Dashibodi" },
    { href: "/profile", label: "My profile", sw: "Wasifu wangu" },
  ],
  team_manager: [
    { href: "/dashboard", label: "Dashboard", sw: "Dashibodi" },
    { href: "/team", label: "My team", sw: "Timu yangu" },
  ],
  league_admin: [
    { href: "/dashboard", label: "Dashboard", sw: "Dashibodi" },
    { href: "/admin", label: "Admin", sw: "Msimamizi", exact: true },
    { href: "/admin/audit", label: "Audit log", sw: "Kumbukumbu za ukaguzi" },
  ],
};

const itemBase =
  "inline-flex min-h-12 items-center whitespace-nowrap rounded-lg px-3 text-sm font-semibold focus:outline-none focus-visible:ring-2 focus-visible:ring-circuit";

// The one top bar for every page: a row of links on wider screens, a menu button on phones
export default function SiteNav() {
  const pathname = usePathname();
  const router = useRouter();
  const { loading, signedIn, role } = useAccount();
  const [open, setOpen] = useState(false);
  const t = useT();

  // Escape closes the phone menu
  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && setOpen(false);
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [open]);

  const isActive = (item: Item) =>
    item.exact ? pathname === item.href : pathname === item.href || pathname.startsWith(`${item.href}/`);

  const items = [...PUBLIC_ITEMS, ...(signedIn && role ? ROLE_ITEMS[role] ?? [] : [])];
  // Signed-in people have more links, so the row of links needs a wider screen before it fits
  const extras = signedIn && !!role;

  async function signOut() {
    setOpen(false);
    await supabase.auth.signOut();
    router.push("/");
    router.refresh();
  }

  const link = (item: Item, phone: boolean) => {
    const active = isActive(item);
    return (
      <Link
        key={item.href}
        href={item.href}
        aria-current={active ? "page" : undefined}
        onClick={() => setOpen(false)}
        className={`${itemBase} ${phone ? "w-full px-4 text-base" : ""} ${
          active ? "bg-raised text-chalk underline decoration-ball decoration-2 underline-offset-8" : "text-circuit-soft hover:text-chalk"
        }`}
      >
        {t(item.label, item.sw)}
      </Link>
    );
  };

  const account = (phone: boolean) =>
    loading ? (
      // Same size as the real button, so the bar never jumps while the role loads
      <span aria-hidden className={`${phone ? "h-12 w-full" : "h-10 w-24"} block animate-pulse rounded-lg bg-raised`} />
    ) : signedIn ? (
      <button
        type="button"
        onClick={signOut}
        className={`${itemBase} ${phone ? "w-full px-4 text-base" : ""} border border-line text-chalk hover:bg-raised`}
      >
        {t("Sign out", "Toka")}
      </button>
    ) : (
      <Link
        href="/auth"
        onClick={() => setOpen(false)}
        aria-current={pathname === "/auth" ? "page" : undefined}
        className={`${itemBase} ${phone ? "w-full px-4 text-base" : ""} bg-ball font-bold text-court hover:bg-ball-soft`}
      >
        {t("Sign in", "Ingia")}
      </Link>
    );

  return (
    <header className="sticky top-0 z-30 border-b border-line bg-court/95 backdrop-blur print:hidden">
      <div className="relative mx-auto flex min-h-16 w-full max-w-[1160px] items-center justify-between gap-3 px-4">
        <Link
          href="/"
          aria-label={t("BasketID home", "BasketID mwanzo")}
          onClick={() => setOpen(false)}
          className="shrink-0 rounded-lg focus:outline-none focus-visible:ring-2 focus-visible:ring-circuit"
        >
          <Logo />
        </Link>

        {/* Wider screens: one row */}
        <nav aria-label={t("Main", "Kuu")} className={`hidden items-center gap-1 ${extras ? "min-[1400px]:flex" : "xl:flex"}`}>
          {items.map((i) => link(i, false))}
          <span className="ml-2 flex items-center gap-2">
            <LanguageToggle />
            <ThemeToggle />
            {account(false)}
          </span>
        </nav>

        {/* Phones and tablets: menu button and full-width panel */}
        <button
          type="button"
          aria-expanded={open}
          aria-controls="site-menu"
          onClick={() => setOpen((o) => !o)}
          className={`inline-flex min-h-12 min-w-12 items-center justify-center gap-2 rounded-xl border border-line px-3 text-sm font-semibold text-chalk focus:outline-none focus-visible:ring-2 focus-visible:ring-circuit ${extras ? "min-[1400px]:hidden" : "xl:hidden"}`}
        >
          <svg width={20} height={20} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round" aria-hidden>
            {open ? <path d="M6 6l12 12M18 6L6 18" /> : <path d="M4 7h16M4 12h16M4 17h16" />}
          </svg>
          {open ? t("Close", "Funga") : t("Menu", "Menyu")}
        </button>
        {open && (
          <nav
            id="site-menu"
            aria-label={t("Main", "Kuu")}
            className={`absolute inset-x-0 top-full flex flex-col gap-1 border-b border-line bg-court px-4 py-3 shadow-lg ${extras ? "min-[1400px]:hidden" : "xl:hidden"}`}
          >
            {items.map((i) => link(i, true))}
            <div className="mt-2 flex flex-col gap-2 border-t border-line pt-3">
              <LanguageToggle phone />
              <ThemeToggle phone />
              {account(true)}
            </div>
          </nav>
        )}
      </div>
    </header>
  );
}
