import { sheetToDraft, type BoxScoreSheet, type DraftSheet, type SheetRow, type SheetRowText, type SheetTeam, type SheetTotals } from "@/lib/boxscore-sheet";

// Builds internally consistent box score rows for tests. These are made-up numbers, not a real game.

export function row(no: string, name: string, s: { min: string; two: [number, number]; three: [number, number]; ft: [number, number]; oreb?: number; dreb?: number }): SheetRow {
  const [twoM, twoA] = s.two;
  const [threeM, threeA] = s.three;
  const [ftM, ftA] = s.ft;
  const oreb = s.oreb ?? 1;
  const dreb = s.dreb ?? 2;
  return {
    no,
    name,
    starter: false,
    captain: false,
    min: s.min,
    fg: { made: twoM + threeM, att: twoA + threeA },
    two: { made: twoM, att: twoA },
    three: { made: threeM, att: threeA },
    ft: { made: ftM, att: ftA },
    oreb,
    dreb,
    reb: oreb + dreb,
    ast: 1,
    to: 1,
    stl: 0,
    blk: 0,
    pf: 2,
    fd: 1,
    plus_minus: 0,
    eff: 5,
    pts: 2 * twoM + 3 * threeM + ftM,
  };
}

export function totalsOf(rows: SheetRow[]): SheetTotals {
  const sum = (f: (r: SheetRow) => number) => rows.reduce((s, r) => s + f(r), 0);
  const pair = (k: "fg" | "two" | "three" | "ft") => ({ made: sum((r) => r[k].made), att: sum((r) => r[k].att) });
  return {
    min: "200:00",
    fg: pair("fg"),
    two: pair("two"),
    three: pair("three"),
    ft: pair("ft"),
    oreb: sum((r) => r.oreb),
    dreb: sum((r) => r.dreb),
    reb: sum((r) => r.reb),
    ast: sum((r) => r.ast),
    to: sum((r) => r.to),
    stl: sum((r) => r.stl),
    blk: sum((r) => r.blk),
    pf: sum((r) => r.pf),
    fd: sum((r) => r.fd),
    plus_minus: null,
    eff: sum((r) => r.eff),
    pts: sum((r) => r.pts),
  };
}

// Five players, 40:00 each = 200:00
export function fiveRows(): SheetRow[] {
  return [
    row("4", "Asha Mussa", { min: "40:00", two: [5, 9], three: [2, 5], ft: [3, 4] }),
    row("7", "Juma Ally", { min: "40:00", two: [3, 7], three: [1, 4], ft: [0, 0] }),
    row("10", "Neema Said", { min: "40:00", two: [2, 3], three: [0, 1], ft: [2, 2] }),
    row("12", "Baraka Hassan", { min: "40:00", two: [1, 4], three: [0, 0], ft: [1, 2] }),
    row("23", "Rehema Omari", { min: "40:00", two: [4, 6], three: [0, 2], ft: [0, 1] }),
  ];
}

export function team(name: string, abbreviation: string, rows: SheetRow[]): SheetTeam {
  const t = totalsOf(rows);
  return { name, abbreviation, quarter_scores: [Math.floor(t.pts / 4), Math.floor(t.pts / 4), Math.floor(t.pts / 4), t.pts - 3 * Math.floor(t.pts / 4)], rows, totals: t };
}

export function sheet(): BoxScoreSheet {
  const other = fiveRows().map((r, i) => ({ ...r, no: String(30 + i), name: `Opponent ${i + 1}` }));
  return {
    readable: true,
    problem: null,
    game_number: "12",
    date: "1 Nov 2026",
    venue: "Test Arena",
    teams: [team("Dar City", "DAR", other), team("Veins BC", "VEI", fiveRows())],
  };
}

// The same sheet as the readers hand it to the review screen: every cell as text
export const draftSheet = (): DraftSheet => sheetToDraft(sheet());

export function rowText(r: SheetRow): SheetRowText {
  return sheetToDraft({ ...sheet(), teams: [team("x", "X", [r]), team("y", "Y", [r])] }).teams[0].rows[0];
}
