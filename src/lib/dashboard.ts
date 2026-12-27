import type { ProvenanceKind } from "@/components/ProvenanceChip";

// Calculations behind the three dashboards. No database calls here, so all of it can be tested directly.

const round1 = (n: number) => Math.round(n * 10) / 10;

// ---------- reconciliation and provenance ----------

export type ReconState = "pending" | "reconciled" | "disputed" | "official";

export const RECON_LABELS: Record<ReconState, string> = {
  pending: "Pending",
  reconciled: "Reconciled",
  disputed: "Disputed",
  official: "Official",
};

// The state of one team's entry, taking the game itself into account (an Official game wins)
export function reconState(gameStatus: string | null | undefined, submissionStatus: string | null | undefined): ReconState {
  if (gameStatus === "official" || submissionStatus === "official") return "official";
  if (submissionStatus === "disputed" || gameStatus === "disputed") return "disputed";
  if (submissionStatus === "reconciled" || gameStatus === "reconciled") return "reconciled";
  return "pending";
}

// A stat line from an Official game is Game-Derived. Before that it is the team's own entry, so Team-Verified.
export const gameProvenance = (state: ReconState): ProvenanceKind => (state === "official" ? "game_derived" : "team_verified");

// ---------- player: games and averages ----------

export type GameLine = {
  gameId: string;
  date: string;
  opponent: string;
  points: number;
  rebounds: number;
  assists: number;
  state: ReconState;
};

export type PerGame = { games: number; ppg: number; rpg: number; apg: number };

// Per-game averages, one decimal. Empty list gives zeros with games = 0.
export function perGame(lines: Pick<GameLine, "points" | "rebounds" | "assists">[]): PerGame {
  const games = lines.length;
  if (games === 0) return { games: 0, ppg: 0, rpg: 0, apg: 0 };
  const avg = (k: "points" | "rebounds" | "assists") => round1(lines.reduce((s, l) => s + (l[k] || 0), 0) / games);
  return { games, ppg: avg("points"), rpg: avg("rebounds"), apg: avg("assists") };
}

// Only Official games count towards averages and charts, the same rule as the public profile
export const officialOnly = <T extends { state: ReconState }>(lines: T[]) => lines.filter((l) => l.state === "official");

// Oldest first, for a chart that reads left to right
export const chronological = <T extends { date: string }>(lines: T[]) =>
  [...lines].sort((a, b) => a.date.localeCompare(b.date));

export type Split = { size: number; first: PerGame; last: PerGame };

// First n games against the last n games (n = 4). With fewer than 2n games the two groups are made
// smaller so they never share a game; with fewer than 2 games there is nothing to compare.
export function firstVsLast(lines: GameLine[], n = 4): Split | null {
  const ordered = chronological(lines);
  const size = Math.min(n, Math.floor(ordered.length / 2));
  if (size < 1) return null;
  return { size, first: perGame(ordered.slice(0, size)), last: perGame(ordered.slice(-size)) };
}

export const change = (before: number, after: number) => round1(after - before);

// Average of each teammate's per-game numbers (players with no games are left out)
export function teamAverage(rows: { games: number; ppg: number; rpg: number; apg: number }[]): PerGame | null {
  const played = rows.filter((r) => r.games > 0);
  if (played.length === 0) return null;
  const mean = (k: "ppg" | "rpg" | "apg") => round1(played.reduce((s, r) => s + Number(r[k] || 0), 0) / played.length);
  return { games: played.length, ppg: mean("ppg"), rpg: mean("rpg"), apg: mean("apg") };
}

export type RadarAxis = { label: string; player: number; team: number; max: number };

// One axis per stat. Each axis gets its own scale, a quarter above the larger of the two values,
// so neither shape touches the edge and small stats such as assists are still readable.
export function radarAxes(player: PerGame, team: PerGame): RadarAxis[] {
  const axis = (label: string, p: number, t: number) => ({ label, player: p, team: t, max: Math.max(p, t, 1) * 1.25 });
  return [axis("Points", player.ppg, team.ppg), axis("Rebounds", player.rpg, team.rpg), axis("Assists", player.apg, team.apg)];
}

// ---------- player: profile completeness, checklist and trust labels ----------

// Profile fields counted by the completeness ring. Same list as the progress bar on /profile.
export const COMPLETENESS_FIELDS = [
  ["photo_path", "Profile photo"],
  ["full_name", "Full name"],
  ["date_of_birth", "Date of birth"],
  ["region", "Region"],
  ["jersey_number", "Jersey number"],
  ["playing_position", "Main position"],
  ["secondary_position", "Second position"],
  ["dominant_hand", "Dominant hand"],
  ["playing_style", "Playing style"],
  ["height_cm", "Height"],
  ["wingspan_cm", "Wingspan"],
  ["weight_kg", "Weight"],
  ["former_clubs", "Former clubs"],
  ["leagues", "Leagues"],
  ["availability", "Availability"],
  ["bio", "About me"],
] as const;

type FieldValues = Partial<Record<string, string | number | boolean | null | undefined>>;

const isFilled = (key: string, v: FieldValues[string]) => {
  if (v === null || v === undefined) return false;
  if (key === "availability") return v !== "not_set" && v !== "";
  return typeof v === "string" ? v.trim() !== "" : true;
};

export function completeness(values: FieldValues) {
  const missing = COMPLETENESS_FIELDS.filter(([k]) => !isFilled(k, values[k])).map(([, label]) => label);
  const total = COMPLETENESS_FIELDS.length;
  const filled = total - missing.length;
  return { filled, total, percent: Math.round((filled / total) * 100), missing };
}

// Fields a team manager can verify (the same list as "Verify details" on /team)
export const VERIFIABLE_FIELDS = [
  "full_name",
  "date_of_birth",
  "playing_position",
  "height_cm",
  "wingspan_cm",
  "weight_kg",
  "dominant_hand",
  "region",
] as const;

// How many of the player's filled-in verifiable fields carry each label.
// Empty fields are left out: there is nothing to trust or distrust yet.
export function trustMix(values: FieldValues, labelOf: (field: string) => ProvenanceKind) {
  const mix: Record<ProvenanceKind, number> = { player_provided: 0, team_verified: 0, coach_verified: 0, game_derived: 0 };
  for (const f of VERIFIABLE_FIELDS) if (isFilled(f, values[f])) mix[labelOf(f)] += 1;
  return mix;
}

export type ChecklistItem = { label: string; done: boolean; href: string };

export function profileChecklist(input: {
  values: FieldValues;
  isPublic: boolean;
  highlights: number;
  teamVerifiedFields: number;
  onRoster: boolean;
}): ChecklistItem[] {
  const v = input.values;
  return [
    { label: "Add a profile photo", done: isFilled("photo_path", v.photo_path), href: "/profile" },
    { label: "Add your date of birth (kept private)", done: isFilled("date_of_birth", v.date_of_birth), href: "/profile" },
    { label: "Add your position and height", done: isFilled("playing_position", v.playing_position) && isFilled("height_cm", v.height_cm), href: "/profile" },
    { label: "Write a short About me", done: isFilled("bio", v.bio), href: "/profile" },
    { label: "Add a highlight video link", done: input.highlights > 0, href: "/profile" },
    { label: "Join a team roster (ask your team manager)", done: input.onRoster, href: "/profile" },
    { label: "Get details verified by your team or a coach", done: input.teamVerifiedFields > 0, href: "/profile#verification" },
    { label: "Make your profile public", done: input.isPublic, href: "/profile#visibility" },
  ];
}

// ---------- team manager ----------

// The fields that must be Team-Verified (or Game-Derived) before a player leaves the verification queue
export const CORE_VERIFY_FIELDS = ["full_name", "date_of_birth", "playing_position", "height_cm"] as const;

export type LabelRow = { record_id: string; field_name: string; provenance: string; set_at?: string };

// Current label per athlete and field, given rows sorted newest first
export function currentLabels(rows: LabelRow[]) {
  const map = new Map<string, string>();
  for (const r of rows) {
    const key = `${r.record_id}:${r.field_name}`;
    if (!map.has(key)) map.set(key, r.provenance);
  }
  return map;
}

export function verifiedCoreFields(athleteId: string, labels: Map<string, string>) {
  return CORE_VERIFY_FIELDS.filter((f) => {
    const l = labels.get(`${athleteId}:${f}`);
    return l === "team_verified" || l === "game_derived";
  }).length;
}

export type TeamGame = {
  id: string;
  game_date: string;
  status: string | null;
  submissionStatus: string | null;
  hasSubmission: boolean;
};

export type BoxScoreBuckets = {
  needsEntry: TeamGame[];
  waiting: TeamGame[];
  disputed: TeamGame[];
  reconciled: TeamGame[];
  official: TeamGame[];
  upcoming: TeamGame[];
};

// Sorts the team's games into what still needs doing. `today` is "YYYY-MM-DD".
export function boxScoreBuckets(games: TeamGame[], today: string): BoxScoreBuckets {
  const b: BoxScoreBuckets = { needsEntry: [], waiting: [], disputed: [], reconciled: [], official: [], upcoming: [] };
  for (const g of games) {
    const state = reconState(g.status, g.submissionStatus);
    if (state === "official") b.official.push(g);
    else if (!g.hasSubmission) (g.game_date.slice(0, 10) > today ? b.upcoming : b.needsEntry).push(g);
    else if (state === "disputed") b.disputed.push(g);
    else if (state === "reconciled") b.reconciled.push(g);
    else b.waiting.push(g);
  }
  return b;
}

export type OfficialResult = {
  home_team_id: string;
  away_team_id: string;
  home_score: number;
  away_score: number;
};

export function teamRecord(results: OfficialResult[], teamId: string) {
  let wins = 0;
  let losses = 0;
  let ties = 0;
  for (const r of results) {
    const home = r.home_team_id === teamId;
    if (!home && r.away_team_id !== teamId) continue;
    const ours = home ? r.home_score : r.away_score;
    const theirs = home ? r.away_score : r.home_score;
    if (ours > theirs) wins++;
    else if (ours < theirs) losses++;
    else ties++;
  }
  return { wins, losses, ties, played: wins + losses + ties };
}

export type Todo = { label: string; href: string };

export function managerTodos(c: { rosterSize: number; toVerify: number; needsEntry: number; disputed: number }): Todo[] {
  const plural = (n: number, one: string, many: string) => `${n} ${n === 1 ? one : many}`;
  const todos: Todo[] = [];
  if (c.rosterSize === 0) todos.push({ label: "Add players to this season's roster", href: "/team#roster" });
  if (c.needsEntry > 0) todos.push({ label: `Enter the box score for ${plural(c.needsEntry, "game", "games")}`, href: "/team#box-scores" });
  if (c.disputed > 0) todos.push({ label: `Check ${plural(c.disputed, "disputed game", "disputed games")} against your scoresheet`, href: "/team#box-scores" });
  if (c.toVerify > 0) todos.push({ label: `Verify details for ${plural(c.toVerify, "player", "players")}`, href: "/team#verify" });
  return todos;
}

// ---------- league administrator ----------

// Fixed labels, so the chart reads the same on every phone and Node version
const MONTH_LABELS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];

export type MonthCount = { month: string; label: string; count: number };

// New athletes in each of the last `months` calendar months (oldest first), counted in UTC
export function athletesPerMonth(createdAt: (string | null)[], months: number, now: Date): MonthCount[] {
  const out: MonthCount[] = [];
  for (let i = months - 1; i >= 0; i--) {
    const d = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth() - i, 1));
    out.push({
      month: d.toISOString().slice(0, 7),
      label: MONTH_LABELS[d.getUTCMonth()],
      count: 0,
    });
  }
  const index = new Map(out.map((m, i) => [m.month, i]));
  for (const t of createdAt) {
    if (!t) continue;
    const d = new Date(t);
    if (Number.isNaN(d.getTime())) continue;
    const i = index.get(d.toISOString().slice(0, 7));
    if (i !== undefined) out[i].count += 1;
  }
  return out;
}

// Games where reconcile_game() found the two teams' entries don't match, and that are not yet Official.
// The dashboard reads the state reconcile_game() stored rather than running it again, because running it
// changes the submissions.
export function openDiscrepancies(
  submissions: { game_id: string; status: string | null }[],
  gameStatus: (gameId: string) => string | null | undefined
) {
  const ids = new Set<string>();
  for (const s of submissions) if (s.status === "disputed" && gameStatus(s.game_id) !== "official") ids.add(s.game_id);
  return [...ids];
}
