// Display names for the app_user.role values
export const ROLE_LABELS: Record<string, string> = {
  player: "Player",
  team_manager: "Team Manager",
  league_admin: "League Administrator",
};

export const roleLabel = (role: string) => ROLE_LABELS[role] ?? role;

// Each role's own page, where people land after signing in
export const HOME_FOR_ROLE: Record<string, string> = {
  player: "/profile",
  team_manager: "/team",
  league_admin: "/admin",
};
