import {
  emptyExternalStatForm,
  externalStatSchema,
  externalStatsSummary,
  outsideKind,
  rowHeading,
  sortExternalStats,
  statText,
  statTiles,
  technicalEvaluationSchema,
  toExternalStatForm,
  type ExternalStat,
  type ExternalStatForm,
} from "@/lib/external-stats";
import { REQUEST_FIELDS, fieldLabel, requestSchema } from "@/lib/verification";
import { seasonAverages } from "@/lib/public-athlete";

const form = (over: Partial<ExternalStatForm>): ExternalStatForm => ({
  ...emptyExternalStatForm(),
  competition: "NJCAA Division I",
  season_label: "2024/25",
  ppg: "12.5",
  ...over,
});

const row = (over: Partial<ExternalStat>): ExternalStat => ({
  id: "r1",
  athlete_id: "a1",
  competition: "NJCAA Division I",
  team: "Navarro College",
  season_label: "2024/25",
  level: "college",
  games: 28,
  ppg: "12.5",
  rpg: "6.0",
  apg: null,
  spg: null,
  bpg: null,
  fg_pct: "47.3",
  three_pct: null,
  ft_pct: null,
  source_note: null,
  created_at: "2026-01-01T00:00:00Z",
  ...over,
});

describe("outside-league stat validation", () => {
  test("a normal season is accepted; empty boxes become null", () => {
    const v = externalStatSchema.parse(form({ games: "28", fg_pct: "47.3", team: "  ", level: "college" }));
    expect(v).toMatchObject({ competition: "NJCAA Division I", team: null, level: "college", games: 28, ppg: 12.5, fg_pct: 47.3 });
    expect(v.rpg).toBeNull();
    expect(v.source_note).toBeNull();
  });

  test("competition and season are required", () => {
    expect(externalStatSchema.safeParse(form({ competition: "  " })).success).toBe(false);
    expect(externalStatSchema.safeParse(form({ season_label: "" })).success).toBe(false);
  });

  test("at least one number is needed", () => {
    const p = externalStatSchema.safeParse(form({ ppg: "" }));
    expect(p.success).toBe(false);
  });

  test.each([
    ["games", "201"],
    ["games", "-1"],
    ["games", "12.5"],
    ["ppg", "100.1"],
    ["rpg", "-0.5"],
    ["fg_pct", "101"],
    ["three_pct", "abc"],
    ["ft_pct", "1e3"],
  ] as const)("%s = %s is refused (same ranges as the database)", (key, value) => {
    expect(externalStatSchema.safeParse(form({ [key]: value })).success).toBe(false);
  });

  test("edges are allowed, a decimal comma works and values keep one decimal", () => {
    const v = externalStatSchema.parse(form({ games: "200", ppg: "100", fg_pct: "0", three_pct: "33,333" }));
    expect(v).toMatchObject({ games: 200, ppg: 100, fg_pct: 0, three_pct: 33.3 });
  });

  test("text lengths match the database", () => {
    expect(externalStatSchema.safeParse(form({ competition: "x".repeat(121) })).success).toBe(false);
    expect(externalStatSchema.safeParse(form({ team: "x".repeat(121) })).success).toBe(false);
    expect(externalStatSchema.safeParse(form({ season_label: "x".repeat(21) })).success).toBe(false);
    expect(externalStatSchema.safeParse(form({ source_note: "x".repeat(301) })).success).toBe(false);
    expect(externalStatSchema.safeParse(form({ source_note: "x".repeat(300) })).success).toBe(true);
  });

  test("only levels from the list", () => {
    expect(externalStatSchema.safeParse(form({ level: "nba" })).success).toBe(false);
    expect(externalStatSchema.parse(form({ level: "" })).level).toBeNull();
  });

  test("a saved row goes back into the form unchanged", () => {
    const f = toExternalStatForm(row({}));
    expect(f).toMatchObject({ competition: "NJCAA Division I", team: "Navarro College", games: "28", ppg: "12.5", apg: "" });
    expect(externalStatSchema.safeParse(f).success).toBe(true);
  });
});

describe("technical evaluation validation", () => {
  test("at most 2000 characters; blank becomes null", () => {
    expect(technicalEvaluationSchema.safeParse("x".repeat(2001)).success).toBe(false);
    expect(technicalEvaluationSchema.parse("x".repeat(2000))).toHaveLength(2000);
    expect(technicalEvaluationSchema.parse("   ")).toBeNull();
  });
});

describe("showing outside stats", () => {
  test("numbers are formatted and only filled ones become tiles", () => {
    expect(statText("ppg", "12.5")).toBe("12.5");
    expect(statText("rpg", 6)).toBe("6.0");
    expect(statText("fg_pct", "47.3")).toBe("47.3%");
    expect(statText("games", 28)).toBe("28");
    expect(statText("apg", null)).toBeNull();
    expect(statTiles(row({})).map((t) => t.label)).toEqual(["Games", "PPG", "RPG", "FG%"]);
  });

  test("heading and newest season first", () => {
    expect(rowHeading(row({}))).toBe("Navarro College · NJCAA Division I · 2024/25 · College / university");
    const sorted = sortExternalStats([
      row({ id: "old", season_label: "2022" }),
      row({ id: "new", season_label: "2025/26" }),
      row({ id: "mid", season_label: "2024/25" }),
    ]);
    expect(sorted.map((r) => r.id)).toEqual(["new", "mid", "old"]);
  });

  test("a coach reads one line per season", () => {
    expect(externalStatsSummary([])).toBeNull();
    expect(externalStatsSummary([row({})])).toBe(
      "Navarro College · NJCAA Division I · 2024/25 · College / university: 28 Games, 12.5 PPG, 6.0 RPG, 47.3% FG%"
    );
  });

  test("never shown as Game-Derived", () => {
    expect(outsideKind("game_derived")).toBe("player_provided");
    expect(outsideKind("team_verified")).toBe("team_verified");
    expect(outsideKind("coach_verified")).toBe("coach_verified");
  });

  test("BasketID averages only come from game lines, never from outside stats", () => {
    // seasonAverages takes Official game lines only; outside rows have no place in it
    expect(seasonAverages([])).toBeNull();
    const avg = seasonAverages([{ submission_id: "s", points: 10, rebounds: 2, assists: 1 }]);
    expect(avg).toEqual({ games: 1, points: "10.0", rebounds: "2.0", assists: "1.0" });
  });
});

describe("asking for outside stats and the evaluation to be checked", () => {
  test("both can be asked for, by name", () => {
    const names = REQUEST_FIELDS.map(([f]) => f);
    expect(names).toEqual(expect.arrayContaining(["external_stats", "technical_evaluation"]));
    expect(fieldLabel("external_stats")).toBe("Stats from outside BasketID");
    expect(fieldLabel("technical_evaluation")).toBe("Technical evaluation");
    const ok = requestSchema.safeParse({
      verifier_id: "00000000-0000-4000-8000-000000000001",
      fields: ["external_stats", "technical_evaluation"],
      note: "",
    });
    expect(ok.success).toBe(true);
  });

  test("all eleven at once is allowed, the date of birth still is not", () => {
    const all = REQUEST_FIELDS.map(([f]) => f);
    expect(all).toHaveLength(11);
    const id = "00000000-0000-4000-8000-000000000001";
    expect(requestSchema.safeParse({ verifier_id: id, fields: all, note: "" }).success).toBe(true);
    expect(requestSchema.safeParse({ verifier_id: id, fields: [...all, "date_of_birth"], note: "" }).success).toBe(false);
  });
});
