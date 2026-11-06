import {
  boxScoreSchema,
  describeReconcile,
  isLocked,
  pointsMismatch,
  pointsTotal,
  teamGameStatus,
  type Submission,
} from "@/lib/box-scores";

const player = (points: number, extra: Partial<{ rebounds: number; assists: number; played: boolean }> = {}) => ({
  athlete_id: "a",
  points,
  rebounds: 0,
  assists: 0,
  played: true,
  ...extra,
});

describe("box score: player points against the team score", () => {
  test("adds up the players' points as typed", () => {
    expect(pointsTotal(["20", "15", "0", ""])).toBe(35);
    expect(pointsTotal(["abc", "10"])).toBe(10);
  });

  test("flags a final score that differs from the players' points", () => {
    expect(pointsMismatch("70", 65)).toBe(true);
  });

  test("no warning when they are equal, or before a score is typed", () => {
    expect(pointsMismatch("65", 65)).toBe(false);
    expect(pointsMismatch("", 65)).toBe(false);
    expect(pointsMismatch("  ", 0)).toBe(false);
  });
});

describe("box score form checks", () => {
  test("accepts a normal entry, including players who did not play", () => {
    const r = boxScoreSchema.safeParse({
      team_score: 70,
      opponent_score: 65,
      stats: [player(40), player(30), player(0, { played: false })],
    });
    expect(r.success).toBe(true);
  });

  test.each([
    ["negative points", { team_score: 70, opponent_score: 65, stats: [player(-1)] }],
    ["decimal points", { team_score: 70, opponent_score: 65, stats: [player(2.5)] }],
    ["too many points", { team_score: 70, opponent_score: 65, stats: [player(201)] }],
    ["a score over 300", { team_score: 301, opponent_score: 65, stats: [] }],
    ["a missing score", { team_score: NaN, opponent_score: 65, stats: [] }],
    ["too many rebounds", { team_score: 70, opponent_score: 65, stats: [player(5, { rebounds: 101 })] }],
  ])("rejects %s", (_name, input) => {
    expect(boxScoreSchema.safeParse(input).success).toBe(false);
  });
});

describe("reconciliation status in plain words", () => {
  const sub = (status: string): Submission => ({
    id: "s",
    game_id: "g",
    team_id: "t",
    status,
    team_score: 70,
    opponent_score: 65,
  });

  test("status line for the team manager", () => {
    expect(teamGameStatus(undefined, "scheduled")).toBe("Waiting for your entry");
    expect(teamGameStatus(sub("pending"), "scheduled")).toBe("Waiting for the other team");
    expect(teamGameStatus(sub("reconciled"), "scheduled")).toBe("Reconciled (waiting for the administrator)");
    expect(teamGameStatus(sub("disputed"), "scheduled")).toBe("Disputed: check both entries");
    expect(teamGameStatus(sub("pending"), "official")).toBe("Official");
  });

  test("reconciled and official entries are locked", () => {
    expect(isLocked(sub("reconciled"), null)).toBe(true);
    expect(isLocked(sub("official"), null)).toBe(true);
    expect(isLocked(sub("pending"), "official")).toBe(true);
    expect(isLocked(sub("disputed"), null)).toBe(false);
  });

  test("reconcile_game answers", () => {
    expect(describeReconcile("reconciled").kind).toBe("success");
    expect(describeReconcile({ status: "disputed" }).kind).toBe("warning");
    expect(describeReconcile("waiting").text).toMatch(/not submitted yet/);
  });
});
