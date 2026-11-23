import {
  allPass,
  formulaPoints,
  fromEditRow,
  gameMinutesFromQuarters,
  parseCount,
  parseMinutes,
  parsePair,
  runChecks,
  toEditRow,
  toStatLine,
  wholeMinutes,
  type DraftRow,
} from "@/lib/boxscore-checks";
import { fiveRows, rowText, totalsOf } from "./boxscore-sample";

const draft = (ids = true): DraftRow[] => fiveRows().map((r, i) => ({ ...r, athleteId: ids ? `a${i}` : null }));
const byId = (checks: ReturnType<typeof runChecks>, id: string) => checks.find((c) => c.id === id)!;

describe("reading cells", () => {
  test("minutes mm:ss to seconds, rounded down to whole minutes for the database", () => {
    expect(parseMinutes("32:15")).toBe(1935);
    expect(parseMinutes("0:45")).toBe(45);
    expect(parseMinutes("12")).toBe(720);
    expect(parseMinutes("12:60")).toBeNull();
    expect(parseMinutes("DNP")).toBeNull();
    expect(wholeMinutes(1935)).toBe(32);
    expect(wholeMinutes(59)).toBe(0);
  });
  test("counts and made/attempted pairs", () => {
    expect(parseCount("7")).toBe(7);
    expect(parseCount("+5")).toBe(5);
    expect(parseCount("-3")).toBe(-3);
    expect(parseCount("")).toBeNaN();
    expect(parseCount("4.5")).toBeNaN();
    expect(parsePair("5/11")).toEqual({ made: 5, att: 11 });
    expect(parsePair(" 5 - 11 ")).toEqual({ made: 5, att: 11 });
    expect(parsePair("5/")).toEqual({ made: NaN, att: NaN });
  });
  test("an edited row reads back to the same numbers", () => {
    const r = fiveRows()[0];
    expect(fromEditRow(toEditRow(rowText(r), "a0"))).toEqual({ ...r, athleteId: "a0" });
  });
  test("game length: 40 minutes, plus 5 per overtime", () => {
    expect(gameMinutesFromQuarters([20, 20, 20, 20])).toBe(40);
    expect(gameMinutesFromQuarters([20, 20, 20, 20, 10, 8])).toBe(50);
  });
});

describe("checks before submit", () => {
  test("a consistent table passes every check", () => {
    const rows = draft();
    const checks = runChecks(rows, totalsOf(rows).pts, 40);
    expect(checks.filter((c) => !c.pass)).toEqual([]);
    expect(allPass(checks)).toBe(true);
  });

  test("PTS formula: 2*(FG - 3P) + 3*3P + FT", () => {
    const r = fiveRows()[0]; // 2P 5, 3P 2, FT 3 -> FG 7
    expect(formulaPoints(r)).toBe(2 * (7 - 2) + 3 * 2 + 3);
    const rows = draft();
    rows[0] = { ...rows[0], pts: rows[0].pts + 1 };
    const checks = runChecks(rows, rows.reduce((s, x) => s + x.pts, 0), 40);
    expect(byId(checks, "points-formula").pass).toBe(false);
    expect(byId(checks, "points-formula").detail).toContain("#4 Asha Mussa");
    expect(byId(checks, "points-total").pass).toBe(true);
  });

  test("players' points must equal the Totals row", () => {
    const rows = draft();
    const checks = runChecks(rows, 999, 40);
    expect(byId(checks, "points-total").pass).toBe(false);
  });

  test("minutes must add up to 200:00, or the overtime length", () => {
    const rows = draft();
    rows[1] = { ...rows[1], min: "39:00" };
    expect(byId(runChecks(rows, totalsOf(rows).pts, 40), "minutes").pass).toBe(false);
    // Rounding: within a second per player still passes (5 players: 199:55 to 200:05)
    const rounded = draft();
    rounded[1] = { ...rounded[1], min: "40:01" };
    expect(byId(runChecks(rounded, totalsOf(rounded).pts, 40), "minutes").pass).toBe(true);
    rounded[2] = { ...rounded[2], min: "40:05" };
    expect(byId(runChecks(rounded, totalsOf(rounded).pts, 40), "minutes").pass).toBe(false); // 200:06
    const ot = draft().map((r) => ({ ...r, min: "45:00" }));
    expect(byId(runChecks(ot, totalsOf(ot).pts, 45), "minutes").pass).toBe(true);
    expect(byId(runChecks(ot, totalsOf(ot).pts, 40), "minutes").pass).toBe(false);
  });

  test("OR + DR = TOT and FG = 2P + 3P", () => {
    const rows = draft();
    rows[2] = { ...rows[2], reb: rows[2].reb + 1 };
    rows[3] = { ...rows[3], fg: { made: rows[3].fg.made, att: rows[3].fg.att + 1 } };
    const checks = runChecks(rows, totalsOf(rows).pts, 40);
    expect(byId(checks, "rebounds").pass).toBe(false);
    expect(byId(checks, "field-goals").pass).toBe(false);
  });

  test("made can't exceed attempted", () => {
    const rows = draft();
    rows[0] = { ...rows[0], ft: { made: 5, att: 4 }, pts: rows[0].pts + 2 };
    expect(byId(runChecks(rows, totalsOf(rows).pts, 40), "made-attempted").pass).toBe(false);
  });

  test("every row needs a roster player, and no player or jersey twice", () => {
    const unmatched = draft(false);
    expect(byId(runChecks(unmatched, totalsOf(unmatched).pts, 40), "assigned").pass).toBe(false);
    const dup = draft();
    dup[1] = { ...dup[1], athleteId: "a0", no: "4" };
    const d = byId(runChecks(dup, totalsOf(dup).pts, 40), "duplicates");
    expect(d.pass).toBe(false);
    expect(d.detail).toContain("#4");
  });

  test("cells outside the database's ranges are caught before submit", () => {
    const rows = draft();
    rows[0] = { ...rows[0], pf: 7 };
    rows[1] = { ...rows[1], ast: NaN };
    const c = byId(runChecks(rows, totalsOf(rows).pts, 40), "ranges");
    expect(c.pass).toBe(false);
    expect(c.detail).toContain("PF must be 0 to 6");
    expect(c.detail).toContain("AS must be 0 to 100");
  });

  test("an empty table never passes", () => {
    expect(allPass(runChecks([], totalsOf([]).pts, 40))).toBe(false);
  });
});

describe("saving", () => {
  test("a reviewed row becomes a player_game_stat line with whole minutes", () => {
    const line = toStatLine({ ...fiveRows()[0], min: "32:59", athleteId: "a0" });
    expect(line).toMatchObject({
      athlete_id: "a0",
      played: true,
      minutes: 32,
      points: 19, // 2*5 + 3*2 + 3
      fg_made: 7,
      fg_att: 14,
      three_made: 2,
      three_att: 5,
      ft_made: 3,
      ft_att: 4,
      off_reb: 1,
      def_reb: 2,
      rebounds: 3,
      fouls: 2,
      fouls_drawn: 1,
    });
  });
});
