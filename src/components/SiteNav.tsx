"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { supabase } from "@/lib/supabase-browser";
import { useAccount } from "./AccountNav";
import Logo from "./Logo";

type Item = { href: string; label: string; exact?: boolean };

const PUBLIC_ITEMS: Item[] = [
  { href: "/", label: "Home", exact: true },
  { href: "/leagues", label: "Leagues" },
  { href: "/teams", label: "Teams" },
  { href: "/players", label: "Players" },
];

// Extra links per role. The database rules are the real protection; this only shows the way.
const ROLE_ITEMS: Record<string, Item[]> = {
  player: [
    { href: "/dashboard", label: "Dashboard" },
    { href: "/profile", label: "My profile" },
  ],
  team_manager: [
    { href: "/dashboard", label: "Dashboard" },
    { href: "/team", label: "My team" },
  ],
  league_admin: [
    { href: "/dashboard", label: "Dashboard" },
    { href: "/admin", label: "Admin", exact: true },
    { href: "/admin/audit", label: "Audit log" },
  ],
};

const itemBase =
  "inline-flex min-h-12 items-center rounded-lg px-3 text-sm font-semibold focus:outline-none focus-visible:ring-2 focus-visible:ring-circuit";

// The one top bar for every page: a row of links on wider screens, a menu button on phones
export default function SiteNav() {
  const pathname = usePathname();
  const router = useRouter();
  const { loading, signedIn, role } = useAccount();
  const [open, setOpen] = useState(false);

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
        {item.label}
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
        Sign out
      </button>
    ) : (
      <Link
        href="/auth"
        onClick={() => setOpen(false)}
        aria-current={pathname === "/auth" ? "page" : undefined}
        className={`${itemBase} ${phone ? "w-full px-4 text-base" : ""} bg-ball font-bold text-court hover:bg-ball-soft`}
      >
        Sign in
      </Link>
    );

  return (
    <header className="sticky top-0 z-30 border-b border-line bg-court/95 backdrop-blur print:hidden">
      <div className="relative mx-auto flex min-h-16 w-full max-w-[1160px] items-center justify-between gap-3 px-4">
        <Link
          href="/"
          aria-label="BasketID home"
          onClick={() => setOpen(false)}
          className="shrink-0 rounded-lg focus:outline-none focus-visible:ring-2 focus-visible:ring-circuit"
        >
          <Logo />
        </Link>

        {/* Wider screens: one row */}
        <nav aria-label="Main" className="hidden items-center gap-1 lg:flex">
          {items.map((i) => link(i, false))}
          <span className="ml-2">{account(false)}</span>
        </nav>

        {/* Phones and tablets: menu button and full-width panel */}
        <button
          type="button"
          aria-expanded={open}
          aria-controls="site-menu"
          onClick={() => setOpen((o) => !o)}
          className="inline-flex min-h-12 min-w-12 items-center justify-center gap-2 rounded-xl border border-line px-3 text-sm font-semibold text-chalk focus:outline-none focus-visible:ring-2 focus-visible:ring-circuit lg:hidden"
        >
          <svg width={20} height={20} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round" aria-hidden>
            {open ? <path d="M6 6l12 12M18 6L6 18" /> : <path d="M4 7h16M4 12h16M4 17h16" />}
          </svg>
          {open ? "Close" : "Menu"}
        </button>
        {open && (
          <nav
            id="site-menu"
            aria-label="Main"
            className="absolute inset-x-0 top-full flex flex-col gap-1 border-b border-line bg-court px-4 py-3 shadow-lg lg:hidden"
          >
            {items.map((i) => link(i, true))}
            <div className="mt-2 border-t border-line pt-3">{account(true)}</div>
          </nav>
        )}
      </div>
    </header>
  );
}
