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

// Newest first
export async function getResults(supabase: SupabaseClient, seasonId: string, limit: number) {
  const { data } = await supabase
    .from("official_results")
    .select("game_id, game_date, venue, home_name, home_score, away_name, away_score")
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
