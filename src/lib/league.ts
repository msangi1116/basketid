import { createClient, type SupabaseClient } from "@supabase/supabase-js";

// League data for public pages. Everything here comes from the public views
// (official_results, team_standings, player_season_stats), so only Official games are counted.

export type Season = { id: string; name: string; start_date: string | null; end_date: string | null };
export type Standing = {
  team_id: string;
  team_name: string;
  played: number;
  wins: number;
  losses: number;
  points_for: number;
  points_against: number;
  points_diff: number;
};
export type Result = {
  game_id: string;
  game_date: string;
  venue: string | null;
  home_team_id: string;
  away_team_id: string;
  home_name: string;
  home_score: number;
  away_name: string;
  away_score: number;
};
export type PlayerStat = {
  athlete_id: string;
  full_name: string;
  // null for listed players without a public profile
  profile_code: string | null;
  team_name: string | null;
  games: number;
  ppg: number;
  rpg: number;
  apg: number;
};
export type StatKey = "ppg" | "rpg" | "apg";

export const publicClient = () =>
  createClient(process.env.NEXT_PUBLIC_SUPABASE_URL!, process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!);

export async function getSeason(supabase: SupabaseClient, id: string) {
  const { data } = await supabase.from("season").select("id, name, start_date, end_date").eq("id", id).maybeSingle();
  return (data as Season | null) ?? null;
}

export async function getLatestSeason(supabase: SupabaseClient) {
  const { data } = await supabase
    .from("season")
    .select("id, name, start_date, end_date")
    .order("start_date", { ascending: false, nullsFirst: false })
    .limit(1)
    .maybeSingle();
  return (data as Season | null) ?? null;
}

// Sorted by wins, then points difference
export async function getStandings(supabase: SupabaseClient, seasonId: string) {
  const { data } = await supabase
    .from("team_standings")
    .select("team_id, team_name, played, wins, losses, points_for, points_against, points_diff")
    .eq("season_id", seasonId);
  return ((data as Standing[] | null) ?? []).sort(
    (a, b) => b.wins - a.wins || b.points_diff - a.points_diff || a.team_name.localeCompare(b.team_name)
  );
}

const RESULT_COLUMNS = "game_id, game_date, venue, home_team_id, away_team_id, home_name, home_score, away_name, away_score";

// Newest first
export async function getResults(supabase: SupabaseClient, seasonId: string, limit: number) {
  const { data } = await supabase
    .from("official_results")
    .select(RESULT_COLUMNS)
    .eq("season_id", seasonId)
    .order("game_date", { ascending: false })
    .limit(limit);
  return (data as Result[] | null) ?? [];
}

export async function getTopPlayers(supabase: SupabaseClient, seasonId: string, key: StatKey, limit: number) {
  const { data } = await supabase
    .from("player_season_stats")
    .select("athlete_id, full_name, profile_code, team_name, games, ppg, rpg, apg")
    .eq("season_id", seasonId)
    .gt("games", 0)
    .order(key, { ascending: false })
    .limit(limit);
  return (data as PlayerStat[] | null) ?? [];
}

export function formatDate(d: string | null) {
  if (!d) return "";
  const date = new Date(d.length === 10 ? `${d}T00:00:00` : d);
  return Number.isNaN(date.getTime())
    ? d
    : date.toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric" });
}

export const signed = (n: number) => (n > 0 ? `+${n}` : String(n));

// ---------- teams ----------

export type Team = { id: string; name: string; region: string | null };
// From the team_roster_public view: public profiles and listed players.
// profile_code and playing_position are null for listed players without a public profile.
export type RosterPlayer = {
  athlete_id: string;
  jersey_number: number | null;
  full_name: string;
  profile_code: string | null;
  playing_position: string | null;
  has_profile: boolean;
  photo_path: string | null;
};

export async function getSeasons(supabase: SupabaseClient) {
  const { data } = await supabase
    .from("season")
    .select("id, name, start_date, end_date")
    .order("start_date", { ascending: false, nullsFirst: false });
  return (data as Season[] | null) ?? [];
}

// Every team with how many public players have ever been on its roster
export async function getTeamsWithCounts(supabase: SupabaseClient) {
  const [t, r] = await Promise.all([
    supabase.from("team").select("id, name, region").order("name"),
    // The database only returns roster rows of public players
    supabase.from("roster_entry").select("team_id, athlete_id"),
  ]);
  const players = new Map<string, Set<string>>();
  for (const row of (r.data as { team_id: string; athlete_id: string }[] | null) ?? []) {
    if (!players.has(row.team_id)) players.set(row.team_id, new Set());
    players.get(row.team_id)!.add(row.athlete_id);
  }
  return ((t.data as Team[] | null) ?? []).map((team) => ({ ...team, publicPlayers: players.get(team.id)?.size ?? 0 }));
}

export async function getTeam(supabase: SupabaseClient, id: string) {
  const { data } = await supabase.from("team").select("id, name, region").eq("id", id).maybeSingle();
  return (data as Team | null) ?? null;
}

// The team's record in each season it has Official games in
export async function getTeamRecords(supabase: SupabaseClient, teamId: string) {
  const { data } = await supabase
    .from("team_standings")
    .select("season_id, played, wins, losses, points_for, points_against, points_diff")
    .eq("team_id", teamId);
  return (data as (Omit<Standing, "team_id" | "team_name"> & { season_id: string })[] | null) ?? [];
}

// Photos only for players with a public profile; nothing else is ever read about listed players
async function photosFor(supabase: SupabaseClient, profileIds: string[]) {
  if (profileIds.length === 0) return new Map<string, string | null>();
  const { data } = await supabase.from("athlete").select("id, photo_path").in("id", profileIds);
  return new Map(((data as { id: string; photo_path: string | null }[] | null) ?? []).map((a) => [a.id, a.photo_path]));
}

// Public profiles and listed players on the team's roster for one season, by jersey number
export async function getRoster(supabase: SupabaseClient, teamId: string, seasonId: string): Promise<RosterPlayer[]> {
  const { data } = await supabase
    .from("team_roster_public")
    .select("athlete_id, jersey_number, full_name, profile_code, playing_position, has_profile")
    .eq("team_id", teamId)
    .eq("season_id", seasonId)
    .order("jersey_number");
  const rows = (data as Omit<RosterPlayer, "photo_path">[] | null) ?? [];
  const photos = await photosFor(supabase, rows.filter((r) => r.has_profile && r.profile_code).map((r) => r.athlete_id));
  return rows.map((r) => ({ ...r, photo_path: r.has_profile ? photos.get(r.athlete_id) ?? null : null }));
}

// Seasons in which the team has any public or listed players
export async function getRosterSeasonIds(supabase: SupabaseClient, teamId: string) {
  const { data } = await supabase.from("team_roster_public").select("season_id").eq("team_id", teamId);
  return [...new Set(((data as { season_id: string }[] | null) ?? []).map((r) => r.season_id))];
}

export async function getTeamResults(supabase: SupabaseClient, teamId: string, limit: number) {
  const { data } = await supabase
    .from("official_results")
    .select(RESULT_COLUMNS)
    .or(`home_team_id.eq.${teamId},away_team_id.eq.${teamId}`)
    .order("game_date", { ascending: false })
    .limit(limit);
  return (data as Result[] | null) ?? [];
}

// Headline numbers for the home page. The database only counts what the public may see.
export async function getLiveCounts(supabase: SupabaseClient) {
  const [games, players, teams] = await Promise.all([
    supabase.from("official_results").select("game_id", { count: "exact", head: true }),
    supabase.from("athlete").select("id", { count: "exact", head: true }),
    supabase.from("team").select("id", { count: "exact", head: true }),
  ]);
  return { games: games.count ?? 0, players: players.count ?? 0, teams: teams.count ?? 0 };
}

export type FeaturedPlayer = PlayerStat & { playing_position: string | null; photo_path: string | null };

// The season's top scorers (public profiles and listed players). Position and photo are read
// only for players with a public profile; listed players show just their name and stats.
export async function getFeaturedPlayers(supabase: SupabaseClient, seasonId: string, limit: number) {
  const top = await getTopPlayers(supabase, seasonId, "ppg", limit);
  const profileIds = top.filter((p) => p.profile_code).map((p) => p.athlete_id);
  if (profileIds.length === 0) return top.map((p) => ({ ...p, playing_position: null, photo_path: null }));
  const { data } = await supabase.from("athlete").select("id, playing_position, photo_path").in("id", profileIds);
  const extra = new Map(
    ((data as { id: string; playing_position: string | null; photo_path: string | null }[] | null) ?? []).map((a) => [a.id, a])
  );
  return top.map((p) => {
    const a = p.profile_code ? extra.get(p.athlete_id) : undefined;
    return { ...p, playing_position: a?.playing_position ?? null, photo_path: a?.photo_path ?? null };
  });
}

export const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
