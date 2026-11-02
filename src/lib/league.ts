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
  profile_code: string;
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
export type RosterPlayer = {
  athlete_id: string;
  jersey_number: number | null;
  athlete: {
    full_name: string;
    profile_code: string;
    playing_position: string | null;
    photo_path: string | null;
  } | null;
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

// Public players on the team's roster for one season, by jersey number
export async function getRoster(supabase: SupabaseClient, teamId: string, seasonId: string) {
  const { data } = await supabase
    .from("roster_entry")
    .select("athlete_id, jersey_number, athlete:athlete_id(full_name, profile_code, playing_position, photo_path)")
    .eq("team_id", teamId)
    .eq("season_id", seasonId)
    .order("jersey_number");
  return ((data as unknown as RosterPlayer[] | null) ?? []).filter((r) => r.athlete);
}

// Seasons in which the team has any public roster rows
export async function getRosterSeasonIds(supabase: SupabaseClient, teamId: string) {
  const { data } = await supabase.from("roster_entry").select("season_id").eq("team_id", teamId);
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

export const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
