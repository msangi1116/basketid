// Display names for the app_user.role values
export const ROLE_LABELS: Record<string, string> = {
  player: "Player",
  team_manager: "Team Manager",
  league_admin: "League Administrator",
};

export const roleLabel = (role: string) => ROLE_LABELS[role] ?? role;
