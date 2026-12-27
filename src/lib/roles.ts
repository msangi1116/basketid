// Display names for the app_user.role values
export const ROLE_LABELS: Record<string, string> = {
  player: "Player",
  team_manager: "Team Manager",
  league_admin: "League Administrator",
};

export const roleLabel = (role: string) => ROLE_LABELS[role] ?? role;

// The same names in Kiswahili
export const ROLE_LABELS_SW: Record<string, string> = {
  player: "Mchezaji",
  team_manager: "Meneja wa Timu",
  league_admin: "Msimamizi wa Ligi",
};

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
export type SidebarItem = { label: string; sw?: string; href: string; fallback?: string; soon?: boolean };

export const SIDEBAR_ITEMS: Record<string, SidebarItem[]> = {
  player: [
    { label: "Dashboard", sw: "Dashibodi", href: "/dashboard" },
    { label: "My profile", sw: "Wasifu wangu", href: "/profile" },
    { label: "Stats and progress", sw: "Takwimu na maendeleo", href: "/dashboard#stats" },
    { label: "Games", sw: "Mechi", href: "/dashboard#games" },
    { label: "Verification", sw: "Uthibitisho", href: "/profile#verification" },
    { label: "My profile PDF", sw: "PDF ya wasifu wangu", href: "/profile/pdf" },
    { label: "My athlete card", sw: "Kadi yangu ya mchezaji", href: "/p/{code}/card", fallback: "/profile#visibility" },
    { label: "Public profile link", sw: "Kiungo cha wasifu wa umma", href: "/p/{code}", fallback: "/profile#visibility" },
    { label: "News and opportunities", sw: "Habari na fursa", href: "/board" },
    { label: "Settings", sw: "Mipangilio", href: "/settings" },
  ],
  team_manager: [
    { label: "Dashboard", sw: "Dashibodi", href: "/dashboard" },
    { label: "Roster", sw: "Kikosi", href: "/team#roster" },
    { label: "Verification requests", sw: "Maombi ya uthibitisho", href: "/team#requests" },
    { label: "Verification queue", sw: "Foleni ya uthibitisho", href: "/team#verify" },
    { label: "Upload box score PDF", sw: "Pakia PDF ya alama", href: "/team/box-scores/upload" },
    { label: "Enter box score by hand", sw: "Weka alama kwa mkono", href: "/team#box-scores" },
    { label: "Games and results", sw: "Mechi na matokeo", href: "/dashboard#games" },
    { label: "Team insights", sw: "Uchambuzi wa timu", href: "/dashboard#insights" },
    { label: "Post to the board", sw: "Chapisha kwenye ubao", href: "/board/manage" },
  ],
  league_admin: [
    { label: "Dashboard", sw: "Dashibodi", href: "/dashboard" },
    { label: "Game results", sw: "Matokeo ya mechi", href: "/admin#game-results" },
    { label: "Users and roles", sw: "Watumiaji na nafasi", href: "/admin#managers" },
    { label: "Leagues and teams", sw: "Ligi na timu", href: "/admin#seasons" },
    { label: "Verification requests", sw: "Maombi ya uthibitisho", href: "/team#requests" },
    { label: "Verification", sw: "Uthibitisho", href: "/team#verify" },
    { label: "Board: post and review", sw: "Ubao: chapisha na kagua", href: "/board/manage" },
    { label: "Audit log", sw: "Kumbukumbu za ukaguzi", href: "/admin/audit" },
    { label: "Settings", sw: "Mipangilio", href: "/settings" },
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
