// Display names for the app_user.role values
export const ROLE_LABELS: Record<string, string> = {
  player: "Player",
  team_manager: "Team Manager",
  league_admin: "League Administrator",
};

export const roleLabel = (role: string) => ROLE_LABELS[role] ?? role;

// Where people land after signing in: one dashboard that shows the right version for their role
export const HOME_FOR_ROLE: Record<string, string> = {
  player: "/dashboard",
  team_manager: "/dashboard",
  league_admin: "/dashboard",
};

export const isRole = (role: string | null | undefined): role is keyof typeof ROLE_LABELS =>
  !!role && role in ROLE_LABELS;

// ---------- dashboard sidebar ----------

// `href` may contain "{code}", the player's profile code. Such an item needs a public profile,
// otherwise the public page would not open; `fallback` is used instead.
// `soon` marks an item whose page is not built yet: it is shown, but not as a link.
export type SidebarItem = { label: string; href: string; fallback?: string; soon?: boolean };

export const SIDEBAR_ITEMS: Record<string, SidebarItem[]> = {
  player: [
    { label: "Dashboard", href: "/dashboard" },
    { label: "My profile", href: "/profile" },
    { label: "Stats and progress", href: "/dashboard#stats" },
    { label: "Games", href: "/dashboard#games" },
    { label: "Verification", href: "/dashboard#trust" },
    { label: "My athlete card", href: "/p/{code}/card", fallback: "/profile#visibility" },
    { label: "Public profile link", href: "/p/{code}", fallback: "/profile#visibility" },
    { label: "Settings", href: "/settings" },
  ],
  team_manager: [
    { label: "Dashboard", href: "/dashboard" },
    { label: "Roster", href: "/team#roster" },
    { label: "Verification queue", href: "/team#verify" },
    { label: "Upload box score PDF", href: "/team/box-scores/upload", soon: true },
    { label: "Enter box score by hand", href: "/team#box-scores" },
    { label: "Games and results", href: "/dashboard#games" },
    { label: "Team insights", href: "/dashboard#insights" },
  ],
  league_admin: [
    { label: "Dashboard", href: "/dashboard" },
    { label: "Game results", href: "/admin#game-results" },
    { label: "Box score uploads", href: "/admin/box-scores", soon: true },
    { label: "Users and roles", href: "/admin#managers" },
    { label: "Leagues and teams", href: "/admin#seasons" },
    { label: "Verification", href: "/team#verify" },
    { label: "Audit log", href: "/admin/audit" },
    { label: "Settings", href: "/settings" },
  ],
};

// The sidebar for a role with the player's links filled in. A player without a public profile
// is sent to the visibility switch instead of a public page that would not open.
export function sidebarFor(role: string | null, profile: { code: string | null; isPublic: boolean } | null) {
  const items = (role && SIDEBAR_ITEMS[role]) || [];
  return items.map((item) => {
    if (!item.href.includes("{code}")) return item;
    const href =
      profile?.code && profile.isPublic
        ? item.href.replace("{code}", encodeURIComponent(profile.code))
        : (item.fallback ?? "/profile");
    return { ...item, href };
  });
}

// Whether a sidebar link is the page being shown. Links with a "#section" only match that section,
// so "Dashboard" and "Dashboard → Games" are not both highlighted.
export function isActiveLink(href: string, pathname: string, hash: string) {
  const [path, section = ""] = href.split("#");
  if (path !== pathname) return false;
  return section ? hash === `#${section}` : hash === "" || !hash;
}
