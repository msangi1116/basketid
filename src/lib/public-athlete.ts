import type { SupabaseClient } from "@supabase/supabase-js";
import type { ProvenanceKind } from "@/components/ProvenanceChip";

// What anonymous visitors may see of an athlete. Never add date_of_birth, phone or address here.
export const PUBLIC_COLUMNS =
  "id, full_name, playing_position, secondary_position, dominant_hand, height_cm, wingspan_cm, weight_kg, jersey_number, region, bio, playing_style, former_clubs, leagues, international_ready, availability, photo_path, cover_path, instagram, tiktok, youtube, x_handle";

export type PublicAthlete = {
  id: string;
  full_name: string;
  playing_position: string | null;
  secondary_position: string | null;
  dominant_hand: string | null;
  height_cm: number | null;
  wingspan_cm: number | null;
  weight_kg: number | null;
  jersey_number: number | null;
  region: string | null;
  bio: string | null;
  playing_style: string | null;
  former_clubs: string | null;
  leagues: string | null;
  international_ready: boolean;
  availability: string;
  photo_path: string | null;
  cover_path: string | null;
  instagram: string | null;
  tiktok: string | null;
  youtube: string | null;
  x_handle: string | null;
};

// The database only returns athletes whose profile is public
export async function getPublicAthlete(supabase: SupabaseClient, code: string) {
  const { data } = await supabase.from("athlete").select(PUBLIC_COLUMNS).eq("profile_code", code).maybeSingle();
  return (data as PublicAthlete | null) ?? null;
}

export const POSITION_NAMES: Record<string, string> = {
  PG: "Point guard",
  SG: "Shooting guard",
  SF: "Small forward",
  PF: "Power forward",
  C: "Center",
};

export const positionText = (p: string) => `${POSITION_NAMES[p] ?? p} (${p})`;

export function initials(name: string) {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return "?";
  const letters = parts.length === 1 ? parts[0][0] : parts[0][0] + parts[parts.length - 1][0];
  return letters.toUpperCase();
}

export function feetInches(cm: number) {
  const totalInches = Math.round(cm / 2.54);
  return `${Math.floor(totalInches / 12)}'${totalInches % 12}"`;
}

const PROVENANCE_KINDS: ProvenanceKind[] = ["player_provided", "team_verified", "game_derived"];

// Anything missing or unexpected is shown as Player-Provided, never as a stronger label
export function toKind(value: string | null | undefined): ProvenanceKind {
  return PROVENANCE_KINDS.includes(value as ProvenanceKind) ? (value as ProvenanceKind) : "player_provided";
}

// Current label per athlete field: the newest field_provenance row wins (rows must come newest first)
export async function getFieldLabels(supabase: SupabaseClient, athleteId: string) {
  const { data } = await supabase
    .from("field_provenance")
    .select("field_name, provenance")
    .eq("table_name", "athlete")
    .eq("record_id", athleteId)
    .order("set_at", { ascending: false });
  return latestLabels((data as ProvenanceRow[] | null) ?? []);
}

export type ProvenanceRow = { field_name: string; provenance: string };

// Given label rows sorted newest first, the current label of a field is the first one found;
// a field with no row counts as Player-Provided
export function latestLabels(rows: ProvenanceRow[]) {
  return (field: string) => toKind(rows.find((x) => x.field_name === field)?.provenance);
}

export type StatLine = { submission_id: string; points: number | null; rebounds: number | null; assists: number | null };

// The database only returns lines from Official games of public players; "Did not play" lines are left out
export async function getStatLines(supabase: SupabaseClient, athleteId: string) {
  const { data } = await supabase
    .from("player_game_stat")
    .select("submission_id, points, rebounds, assists")
    .eq("athlete_id", athleteId)
    .eq("played", true);
  return (data as StatLine[] | null) ?? [];
}

// Sum of each stat divided by the number of games, with one decimal.
// Every line is one Official game the player played in, so games played = number of lines.
export function seasonAverages(lines: StatLine[]) {
  const games = lines.length;
  if (games === 0) return null;
  const avg = (key: "points" | "rebounds" | "assists") =>
    (lines.reduce((sum, l) => sum + (l[key] ?? 0), 0) / games).toFixed(1);
  return { games, points: avg("points"), rebounds: avg("rebounds"), assists: avg("assists") };
}

// One Official game the player played in, with the season it belongs to
export type SeasonLine = {
  season_id: string;
  points: number | null;
  rebounds: number | null;
  assists: number | null;
};
export type SeasonInfo = { id: string; name: string; start_date: string | null };
export type CareerRow = {
  seasonId: string | null;
  name: string;
  games: number;
  points: number;
  rebounds: number;
  assists: number;
  ppg: string;
  rpg: string;
  apg: string;
};

function careerRow(seasonId: string | null, name: string, lines: SeasonLine[]): CareerRow {
  const sum = (key: "points" | "rebounds" | "assists") => lines.reduce((s, l) => s + (l[key] ?? 0), 0);
  const games = lines.length;
  const per = (total: number) => (games ? (total / games).toFixed(1) : "0.0");
  const [points, rebounds, assists] = [sum("points"), sum("rebounds"), sum("assists")];
  return { seasonId, name, games, points, rebounds, assists, ppg: per(points), rpg: per(rebounds), apg: per(assists) };
}

// Totals per season (newest season first) and for the whole career. Career per-game figures are
// career totals divided by career games, not an average of the season averages.
export function careerTotals(lines: SeasonLine[], seasons: SeasonInfo[]) {
  if (lines.length === 0) return null;
  const info = new Map(seasons.map((s) => [s.id, s]));
  const bySeason = new Map<string, SeasonLine[]>();
  for (const l of lines) bySeason.set(l.season_id, [...(bySeason.get(l.season_id) ?? []), l]);
  const rows = [...bySeason.entries()]
    .map(([id, ls]) => ({ row: careerRow(id, info.get(id)?.name ?? "Unknown season", ls), start: info.get(id)?.start_date ?? "" }))
    .sort((a, b) => b.start.localeCompare(a.start) || a.row.name.localeCompare(b.row.name))
    .map((x) => x.row);
  return { seasons: rows, career: careerRow(null, "Career", lines) };
}

export const HAND_LABELS: Record<string, string> = { right: "Right", left: "Left", both: "Both" };
