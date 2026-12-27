import { z } from "zod";
import type { ProvenanceKind } from "@/components/ProvenanceChip";

// Stats from competitions that are not in BasketID (college, club, national team...) and the
// technical evaluation (database fix 14). Entered by the player. They are kept apart from BasketID
// season averages, which only ever come from Official games (player_game_stat), and they are never
// Game-Derived. The database checks the same limits again.

// The single label that covers the whole list (table 'athlete', record = athlete id)
export const EXTERNAL_STATS_FIELD = "external_stats";
export const TECHNICAL_EVALUATION_FIELD = "technical_evaluation";
export const TECHNICAL_EVALUATION_MAX = 2000;
export const MAX_EXTERNAL_ROWS = 20;

export const SECTION_TITLE = "Stats from outside BasketID";

export const LEVELS = [
  ["school", "School"],
  ["club", "Club"],
  ["college", "College / university"],
  ["national_team", "National team"],
  ["professional", "Professional"],
  ["other", "Other"],
] as const;
export type Level = (typeof LEVELS)[number][0];
export const levelText = (v: string | null | undefined) => LEVELS.find(([k]) => k === v)?.[1] ?? v ?? "";

export const EXTERNAL_STAT_COLUMNS =
  "id, athlete_id, competition, team, season_label, level, games, ppg, rpg, apg, spg, bpg, fg_pct, three_pct, ft_pct, source_note, created_at";

export type ExternalStat = {
  id: string;
  athlete_id: string;
  competition: string;
  team: string | null;
  season_label: string;
  level: string | null;
  games: number | null;
  // numeric columns can come back from the API as strings
  ppg: number | string | null;
  rpg: number | string | null;
  apg: number | string | null;
  spg: number | string | null;
  bpg: number | string | null;
  fg_pct: number | string | null;
  three_pct: number | string | null;
  ft_pct: number | string | null;
  source_note: string | null;
  created_at: string;
};

// The numbers, in the order they are shown
export const STAT_KEYS = [
  ["games", "Games"],
  ["ppg", "PPG"],
  ["rpg", "RPG"],
  ["apg", "APG"],
  ["spg", "SPG"],
  ["bpg", "BPG"],
  ["fg_pct", "FG%"],
  ["three_pct", "3P%"],
  ["ft_pct", "FT%"],
] as const;
export type StatKey = (typeof STAT_KEYS)[number][0];

// What the form holds: every value as typed
export type ExternalStatForm = {
  competition: string;
  team: string;
  season_label: string;
  level: string;
  source_note: string;
} & Record<StatKey, string>;

export const emptyExternalStatForm = (): ExternalStatForm => ({
  competition: "",
  team: "",
  season_label: "",
  level: "",
  source_note: "",
  games: "",
  ppg: "",
  rpg: "",
  apg: "",
  spg: "",
  bpg: "",
  fg_pct: "",
  three_pct: "",
  ft_pct: "",
});

const str = (v: unknown) => (v === null || v === undefined ? "" : String(v));

export function toExternalStatForm(row: ExternalStat): ExternalStatForm {
  return {
    competition: row.competition,
    team: row.team ?? "",
    season_label: row.season_label,
    level: row.level ?? "",
    source_note: row.source_note ?? "",
    ...(Object.fromEntries(STAT_KEYS.map(([k]) => [k, str(row[k])])) as Record<StatKey, string>),
  };
}

// "" → null; "12,5" → 12.5; anything else must be a number in range
const optionalNumber = (label: string, max: number, whole: boolean) =>
  z
    .string()
    .trim()
    .transform((s) => (s === "" ? null : Number(s.replace(",", "."))))
    .refine((n) => n === null || Number.isFinite(n), `${label} must be a number`)
    .refine((n) => n === null || !whole || Number.isInteger(n), `${label} must be a whole number`)
    .refine((n) => n === null || (n >= 0 && n <= max), `${label} must be between 0 and ${max}`)
    // The database keeps one decimal place
    .transform((n) => (n === null || whole ? n : Math.round(n * 10) / 10));

const optionalText = (label: string, max: number) =>
  z
    .string()
    .trim()
    .max(max, `${label} can be at most ${max} characters`)
    .transform((s) => s || null);

export const externalStatSchema = z
  .object({
    competition: z
      .string()
      .trim()
      .min(1, "Enter the competition or league")
      .max(120, "Competition can be at most 120 characters"),
    team: optionalText("Team", 120),
    season_label: z
      .string()
      .trim()
      .min(1, "Enter the season, for example 2024/25")
      .max(20, "Season can be at most 20 characters"),
    level: z
      .union([z.enum(LEVELS.map(([k]) => k) as [Level, ...Level[]]), z.literal("")], {
        error: "Choose a level from the list",
      })
      .transform((s) => s || null),
    games: optionalNumber("Games", 200, true),
    ppg: optionalNumber("Points per game", 100, false),
    rpg: optionalNumber("Rebounds per game", 100, false),
    apg: optionalNumber("Assists per game", 100, false),
    spg: optionalNumber("Steals per game", 100, false),
    bpg: optionalNumber("Blocks per game", 100, false),
    fg_pct: optionalNumber("FG%", 100, false),
    three_pct: optionalNumber("3P%", 100, false),
    ft_pct: optionalNumber("FT%", 100, false),
    source_note: optionalText("Where the numbers come from", 300),
  })
  .refine((v) => STAT_KEYS.some(([k]) => v[k] !== null), {
    message: "Enter at least one number, for example games or points per game",
    path: ["games"],
  });

export type ExternalStatValues = z.output<typeof externalStatSchema>;

export const technicalEvaluationSchema = z
  .string()
  .max(TECHNICAL_EVALUATION_MAX, `The technical evaluation can be at most ${TECHNICAL_EVALUATION_MAX} characters`)
  .transform((s) => s.trim() || null);

// "12.5" / 12.5 → "12.5"; percentages get a % sign; empty → null
export function statText(key: StatKey, value: number | string | null | undefined): string | null {
  if (value === null || value === undefined || value === "") return null;
  const n = Number(value);
  if (!Number.isFinite(n)) return null;
  if (key === "games") return String(Math.round(n));
  const text = n.toFixed(1);
  return key.endsWith("_pct") ? `${text}%` : text;
}

// The filled numbers of one row, as big-number tiles
export function statTiles(row: Pick<ExternalStat, StatKey>) {
  return STAT_KEYS.flatMap(([key, label]) => {
    const value = statText(key, row[key]);
    return value === null ? [] : [{ key, label, value }];
  });
}

// "Navarro College · NJCAA D1 · 2024/25 · College / university"
export function rowHeading(row: Pick<ExternalStat, "competition" | "team" | "season_label" | "level">) {
  return [row.team, row.competition, row.season_label, levelText(row.level)].filter(Boolean).join(" · ");
}

// Newest season first. Season labels are free text ("2024/25", "2023"), so sort by the first year in them.
export function sortExternalStats<T extends Pick<ExternalStat, "season_label" | "created_at">>(rows: T[]) {
  const year = (s: string) => Number(/\d{4}/.exec(s)?.[0] ?? 0);
  return [...rows].sort(
    (a, b) => year(b.season_label) - year(a.season_label) || b.created_at.localeCompare(a.created_at)
  );
}

// What a coach reads in a verification request: one line per season, or null when there are none
export function externalStatsSummary(rows: ExternalStat[]): string | null {
  if (rows.length === 0) return null;
  return sortExternalStats(rows)
    .map((r) => {
      const nums = statTiles(r)
        .map((t) => `${t.value} ${t.label}`)
        .join(", ");
      return `${rowHeading(r)}${nums ? `: ${nums}` : ""}`;
    })
    .join("\n");
}

// These details can be Player-Provided, Team-Verified or Coach-Verified, never Game-Derived.
// The database refuses Game-Derived for them; this keeps the screen honest even so.
export const outsideKind = (kind: ProvenanceKind): ProvenanceKind =>
  kind === "game_derived" ? "player_provided" : kind;
