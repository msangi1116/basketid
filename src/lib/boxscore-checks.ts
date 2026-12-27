import { COUNT_KEYS, PAIR_KEYS, type SheetRow, type SheetRowText } from "./boxscore-sheet";

export { COUNT_KEYS, PAIR_KEYS };

// Checks run on the manager's reviewed table before Submit. Every check must pass.
// The database (fix 10) enforces the same arithmetic again, so a bypassed check still can't save bad numbers.

// A reviewed row: the sheet's numbers (possibly edited) plus the roster player it belongs to
export type DraftRow = SheetRow & { athleteId: string | null };

export type Check = { id: string; label: string; pass: boolean; detail: string };

// "32:15" -> 1935 seconds. Also accepts "32" (whole minutes) and "0:45". null when unreadable.
export function parseMinutes(text: string): number | null {
  const t = text.trim();
  const m = /^(\d{1,3})(?::([0-5]\d))?$/.exec(t);
  if (!m) return null;
  return Number(m[1]) * 60 + Number(m[2] ?? 0);
}

export const formatSeconds = (s: number) => `${Math.floor(s / 60)}:${String(s % 60).padStart(2, "0")}`;

// player_game_stat.minutes holds whole minutes, rounded down
export const wholeMinutes = (seconds: number) => Math.floor(seconds / 60);

// PTS = 2*(FG - 3P) + 3*3P + FT
export const formulaPoints = (r: Pick<SheetRow, "fg" | "three" | "ft">) => 2 * (r.fg.made - r.three.made) + 3 * r.three.made + r.ft.made;

const isInt = (n: unknown) => typeof n === "number" && Number.isInteger(n);
const who = (r: DraftRow) => `#${r.no} ${r.name}`.trim();
const list = (rows: DraftRow[]) => rows.map(who).join(", ");

// Ranges the database accepts (existing player_game_stat checks plus fix 10)
function outOfRange(r: DraftRow): string[] {
  const problems: string[] = [];
  const seconds = parseMinutes(r.min);
  if (seconds === null) problems.push(`minutes "${r.min}" unreadable`);
  else if (wholeMinutes(seconds) > 60) problems.push("over 60 minutes");
  const counts: [string, number, number][] = [
    ["FGA", r.fg.att, 100], ["FGM", r.fg.made, 100], ["2PA", r.two.att, 100], ["2PM", r.two.made, 100],
    ["3PA", r.three.att, 100], ["3PM", r.three.made, 100], ["FTA", r.ft.att, 60], ["FTM", r.ft.made, 60],
    ["OR", r.oreb, 60], ["DR", r.dreb, 60], ["TOT", r.reb, 100], ["AS", r.ast, 100], ["TO", r.to, 50],
    ["ST", r.stl, 50], ["BS", r.blk, 50], ["PF", r.pf, 6], ["FD", r.fd, 30], ["PTS", r.pts, 200],
  ];
  for (const [label, v, max] of counts) if (!isInt(v) || v < 0 || v > max) problems.push(`${label} must be 0 to ${max}`);
  if (!isInt(r.plus_minus) || r.plus_minus < -200 || r.plus_minus > 200) problems.push("+/- must be -200 to 200");
  if (!isInt(r.eff) || r.eff < -100 || r.eff > 200) problems.push("EF must be -100 to 200");
  return problems;
}

// gameMinutes: regulation 40, or longer with overtime (each overtime adds 5)
// totalsPts: PTS on the Totals row (NaN when it is empty or unreadable)
export function runChecks(rows: DraftRow[], totalsPts: number, gameMinutes: number): Check[] {
  const checks: Check[] = [];

  const bad = rows.map((r) => ({ r, p: outOfRange(r) })).filter((x) => x.p.length);
  checks.push({
    id: "ranges",
    label: "Every cell is a whole number in range",
    pass: bad.length === 0,
    detail: bad.length ? bad.map((x) => `${who(x.r)}: ${x.p.join("; ")}`).join(". ") : `${rows.length} rows checked.`,
  });

  const sum = rows.reduce((s, r) => s + (isInt(r.pts) ? r.pts : 0), 0);
  checks.push({
    id: "points-total",
    label: "Players' points add up to the Totals row",
    pass: rows.length > 0 && Number.isInteger(totalsPts) && sum === totalsPts,
    detail: `Players: ${sum}. Totals row: ${Number.isInteger(totalsPts) ? totalsPts : "not read"}.`,
  });

  const wrongPts = rows.filter((r) => r.pts !== formulaPoints(r));
  checks.push({
    id: "points-formula",
    label: "Each player's PTS = 2×(FG − 3P) + 3×3P + FT",
    pass: wrongPts.length === 0,
    detail: wrongPts.length
      ? wrongPts.map((r) => `${who(r)}: PTS ${r.pts}, shots give ${formulaPoints(r)}`).join(". ")
      : "Every row matches.",
  });

  const wrongFg = rows.filter((r) => r.fg.made !== r.two.made + r.three.made || r.fg.att !== r.two.att + r.three.att);
  checks.push({
    id: "field-goals",
    label: "FG = 2P + 3P (made and attempted)",
    pass: wrongFg.length === 0,
    detail: wrongFg.length ? `Check ${list(wrongFg)}.` : "Every row matches.",
  });

  const overMade = rows.filter((r) => [r.fg, r.two, r.three, r.ft].some((p) => p.made > p.att));
  checks.push({
    id: "made-attempted",
    label: "Made is never more than attempted",
    pass: overMade.length === 0,
    detail: overMade.length ? `Check ${list(overMade)}.` : "Every row matches.",
  });

  const wrongReb = rows.filter((r) => r.oreb + r.dreb !== r.reb);
  checks.push({
    id: "rebounds",
    label: "OR + DR = TOT",
    pass: wrongReb.length === 0,
    detail: wrongReb.length ? wrongReb.map((r) => `${who(r)}: ${r.oreb} + ${r.dreb} ≠ ${r.reb}`).join(". ") : "Every row matches.",
  });

  const seconds = rows.map((r) => parseMinutes(r.min));
  const expected = gameMinutes * 5 * 60;
  const total = seconds.reduce<number>((s, x) => s + (x ?? 0), 0);
  // The sheet prints each player's time rounded to the second, so the sum can be off by up to a second
  // per player (the real sample sheet's Dar City table adds up to 200:01)
  const slack = rows.length;
  checks.push({
    id: "minutes",
    label: `Minutes add up to ${formatSeconds(expected)} (${gameMinutes}-minute game × 5 players, within a second per player)`,
    pass: seconds.every((x) => x !== null) && Math.abs(total - expected) <= slack,
    detail: seconds.some((x) => x === null) ? "Some minutes can't be read." : `Players: ${formatSeconds(total)}.`,
  });

  const unassigned = rows.filter((r) => !r.athleteId);
  checks.push({
    id: "assigned",
    label: "Every row is matched to a roster player",
    pass: unassigned.length === 0,
    detail: unassigned.length ? `Choose a player for ${list(unassigned)}.` : "All rows matched.",
  });

  const seenPlayer = new Map<string, number>();
  const seenNo = new Map<string, number>();
  for (const r of rows) {
    if (r.athleteId) seenPlayer.set(r.athleteId, (seenPlayer.get(r.athleteId) ?? 0) + 1);
    const no = r.no.trim();
    if (no) seenNo.set(no, (seenNo.get(no) ?? 0) + 1);
  }
  const dupPlayers = rows.filter((r) => r.athleteId && seenPlayer.get(r.athleteId)! > 1);
  const dupNos = [...seenNo.entries()].filter(([, n]) => n > 1).map(([no]) => `#${no}`);
  checks.push({
    id: "duplicates",
    label: "No player or jersey number appears twice",
    pass: dupPlayers.length === 0 && dupNos.length === 0,
    detail:
      [dupPlayers.length ? `Same player chosen for ${list(dupPlayers)}` : "", dupNos.length ? `Jersey ${dupNos.join(", ")} repeated` : ""]
        .filter(Boolean)
        .join(". ") || "No duplicates.",
  });

  return checks;
}

export const allPass = (checks: Check[]) => checks.every((c) => c.pass);

// Game length guessed from the sheet: 40 minutes plus 5 for each overtime period
export const gameMinutesFromQuarters = (quarterScores: number[]) => 40 + 5 * Math.max(0, quarterScores.length - 4);

// ---------- editing ----------

// What the review table holds: every cell as the text in its box, so a half-typed value is never lost
// and a cell the reader left empty stays empty. Shooting cells are "made/attempted", as printed on the sheet.
export type EditRow = SheetRowText & { athleteId: string | null };

export const toEditRow = (r: SheetRowText, athleteId: string | null): EditRow => ({ ...r, athleteId });

// Whole numbers only; anything else becomes NaN, which the range check then reports
export function parseCount(text: string) {
  const t = text.trim().replace(/^\+/, "");
  return /^-?\d+$/.test(t) ? Number(t) : NaN;
}

export function parsePair(text: string) {
  const m = /^\s*(\d+)\s*[/-]\s*(\d+)\s*$/.exec(text);
  return m ? { made: Number(m[1]), att: Number(m[2]) } : { made: NaN, att: NaN };
}

export function fromEditRow(e: EditRow): DraftRow {
  const r = { no: e.no, name: e.name, min: e.min, starter: e.starter, captain: e.captain, athleteId: e.athleteId } as DraftRow;
  for (const k of PAIR_KEYS) r[k] = parsePair(e[k]);
  for (const k of COUNT_KEYS) r[k] = parseCount(e[k]);
  return r;
}

// One reviewed row as a player_game_stat line (column names from basketid_schema.sql and fix 10)
export function toStatLine(r: DraftRow) {
  return {
    athlete_id: r.athleteId!,
    played: true,
    minutes: wholeMinutes(parseMinutes(r.min) ?? 0),
    points: r.pts,
    rebounds: r.reb,
    assists: r.ast,
    steals: r.stl,
    blocks: r.blk,
    turnovers: r.to,
    fouls: r.pf,
    fg_made: r.fg.made,
    fg_att: r.fg.att,
    two_made: r.two.made,
    two_att: r.two.att,
    three_made: r.three.made,
    three_att: r.three.att,
    ft_made: r.ft.made,
    ft_att: r.ft.att,
    off_reb: r.oreb,
    def_reb: r.dreb,
    fouls_drawn: r.fd,
    plus_minus: r.plus_minus,
    efficiency: r.eff,
  };
}

// Matches one review row to a roster player (after "Add to roster" or "Did you mean ...?"). The checks are
// worked out from the rows on every render, so they update as soon as this runs.
export const assignRow = (rows: EditRow[], index: number, athleteId: string): EditRow[] =>
  rows.map((r, j) => (j === index ? { ...r, athleteId } : r));
