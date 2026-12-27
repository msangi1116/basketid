import {
  athletesPerMonth,
  boxScoreBuckets,
  completeness,
  COMPLETENESS_FIELDS,
  currentLabels,
  firstVsLast,
  gameProvenance,
  managerTodos,
  officialOnly,
  openDiscrepancies,
  perGame,
  profileChecklist,
  radarAxes,
  reconState,
  teamAverage,
  teamRecord,
  trustMix,
  verifiedCoreFields,
  type GameLine,
  type TeamGame,
} from "@/lib/dashboard";

const game = (date: string, points: number, rebounds = 0, assists = 0, state: GameLine["state"] = "official"): GameLine => ({
  gameId: date,
  date,
  opponent: "Opp",
  points,
  rebounds,
  assists,
  state,
});

describe("reconciliation state and trust label of a game line", () => {
  test("an Official game wins over the submission's own status", () => {
    expect(reconState("official", "pending")).toBe("official");
    expect(reconState(null, "official")).toBe("official");
  });
  test("disputed, reconciled and pending", () => {
    expect(reconState("scheduled", "disputed")).toBe("disputed");
    expect(reconState(null, "reconciled")).toBe("reconciled");
    expect(reconState(null, null)).toBe("pending");
  });
  test("only Official games are Game-Derived", () => {
    expect(gameProvenance("official")).toBe("game_derived");
    expect(gameProvenance("reconciled")).toBe("team_verified");
    expect(gameProvenance("pending")).toBe("team_verified");
  });
  test("officialOnly drops lines that are not Official", () => {
    expect(officialOnly([game("2026-01-01", 5), game("2026-01-02", 9, 0, 0, "disputed")])).toHaveLength(1);
  });
});

describe("per-game averages", () => {
  test("no games gives zeros", () => {
    expect(perGame([])).toEqual({ games: 0, ppg: 0, rpg: 0, apg: 0 });
  });
  test("rounded to one decimal", () => {
    // (12 + 8 + 15) / 3 = 11.67 -> 11.7
    expect(perGame([game("a", 12, 1, 0), game("b", 8, 1, 0), game("c", 15, 2, 1)])).toEqual({ games: 3, ppg: 11.7, rpg: 1.3, apg: 0.3 });
  });
});

describe("first 4 against last 4 games", () => {
  test("uses the 4 oldest and the 4 newest games whatever the input order", () => {
    const lines = [10, 20, 30, 40, 50, 60, 70, 80].map((p, i) => game(`2026-01-0${i + 1}`, p));
    const split = firstVsLast([...lines].reverse());
    expect(split?.size).toBe(4);
    expect(split?.first.ppg).toBe(25); // 10..40
    expect(split?.last.ppg).toBe(65); // 50..80
  });
  test("with fewer than 8 games the groups shrink and never overlap", () => {
    const split = firstVsLast([game("2026-01-01", 4), game("2026-01-02", 6), game("2026-01-03", 8), game("2026-01-04", 10), game("2026-01-05", 12)]);
    expect(split?.size).toBe(2);
    expect(split?.first.ppg).toBe(5);
    expect(split?.last.ppg).toBe(11);
  });
  test("one game: nothing to compare", () => {
    expect(firstVsLast([game("2026-01-01", 4)])).toBeNull();
  });
});

describe("team average and radar", () => {
  test("mean of teammates who played", () => {
    expect(
      teamAverage([
        { games: 3, ppg: 10, rpg: 4, apg: 2 },
        { games: 2, ppg: 20, rpg: 6, apg: 4 },
        { games: 0, ppg: 99, rpg: 99, apg: 99 },
      ])
    ).toEqual({ games: 2, ppg: 15, rpg: 5, apg: 3 });
  });
  test("no teammates with games gives null", () => {
    expect(teamAverage([])).toBeNull();
  });
  test("each axis scales to a quarter above the larger value", () => {
    const axes = radarAxes({ games: 1, ppg: 20, rpg: 4, apg: 0 }, { games: 1, ppg: 10, rpg: 8, apg: 0 });
    expect(axes.map((a) => a.label)).toEqual(["Points", "Rebounds", "Assists"]);
    expect(axes[0].max).toBe(25);
    expect(axes[1].max).toBe(10);
    expect(axes[2].max).toBe(1.25); // never 0, so nothing divides by 0
  });
});

describe("profile completeness, checklist and trust mix", () => {
  test("empty profile is 0%, every field missing", () => {
    const c = completeness({});
    expect(c.percent).toBe(0);
    expect(c.missing).toHaveLength(COMPLETENESS_FIELDS.length);
  });
  test("blank text and availability 'not_set' do not count", () => {
    const c = completeness({ full_name: "Asha", bio: "   ", availability: "not_set", jersey_number: 0 });
    expect(c.filled).toBe(2); // name and jersey 0
  });
  test("full profile is 100%", () => {
    const all = Object.fromEntries(COMPLETENESS_FIELDS.map(([k]) => [k, k === "availability" ? "available" : "x"]));
    expect(completeness(all).percent).toBe(100);
  });
  test("trust mix counts only filled verifiable fields", () => {
    const label = (f: string): "team_verified" | "player_provided" => (f === "full_name" ? "team_verified" : "player_provided");
    expect(trustMix({ full_name: "Asha", region: "Arusha", wingspan_cm: null }, label)).toEqual({
      player_provided: 1,
      team_verified: 1,
      coach_verified: 0,
      game_derived: 0,
    });
  });
  test("checklist marks done items", () => {
    const items = profileChecklist({
      values: { photo_path: "a.jpg", date_of_birth: "2008-01-01", playing_position: "PG" },
      isPublic: true,
      highlights: 0,
      teamVerifiedFields: 2,
      onRoster: false,
    });
    const done = (label: string) => items.find((i) => i.label.startsWith(label))?.done;
    expect(done("Add a profile photo")).toBe(true);
    expect(done("Add your position and height")).toBe(false); // height missing
    expect(done("Add a highlight")).toBe(false);
    expect(done("Get details verified")).toBe(true);
    expect(done("Make your profile public")).toBe(true);
  });
});

describe("team manager", () => {
  test("current label is the newest row; Game-Derived counts as verified", () => {
    const labels = currentLabels([
      { record_id: "a", field_name: "full_name", provenance: "team_verified" },
      { record_id: "a", field_name: "full_name", provenance: "player_provided" },
      { record_id: "a", field_name: "height_cm", provenance: "player_provided" },
      { record_id: "a", field_name: "playing_position", provenance: "game_derived" },
    ]);
    expect(verifiedCoreFields("a", labels)).toBe(2);
    expect(verifiedCoreFields("b", labels)).toBe(0);
  });

  test("games are sorted into what needs doing", () => {
    const g = (id: string, game_date: string, status: string | null, submissionStatus: string | null): TeamGame => ({
      id,
      game_date,
      status,
      submissionStatus,
      hasSubmission: submissionStatus !== null,
    });
    const b = boxScoreBuckets(
      [
        g("past-no-entry", "2026-11-01", "scheduled", null),
        g("future", "2026-12-01", "scheduled", null),
        g("waiting", "2026-11-02", null, "pending"),
        g("disputed", "2026-11-03", null, "disputed"),
        g("reconciled", "2026-11-04", null, "reconciled"),
        g("official", "2026-11-05", "official", "reconciled"),
      ],
      "2026-11-18"
    );
    expect(b.needsEntry.map((x) => x.id)).toEqual(["past-no-entry"]);
    expect(b.upcoming.map((x) => x.id)).toEqual(["future"]);
    expect(b.waiting.map((x) => x.id)).toEqual(["waiting"]);
    expect(b.disputed.map((x) => x.id)).toEqual(["disputed"]);
    expect(b.reconciled.map((x) => x.id)).toEqual(["reconciled"]);
    expect(b.official.map((x) => x.id)).toEqual(["official"]);
  });

  test("a game today with no entry needs one", () => {
    const b = boxScoreBuckets([{ id: "t", game_date: "2026-11-18", status: null, submissionStatus: null, hasSubmission: false }], "2026-11-18");
    expect(b.needsEntry).toHaveLength(1);
  });

  test("record from Official results, home or away", () => {
    const r = teamRecord(
      [
        { home_team_id: "us", away_team_id: "x", home_score: 70, away_score: 60 },
        { home_team_id: "x", away_team_id: "us", home_score: 80, away_score: 75 },
        { home_team_id: "us", away_team_id: "y", home_score: 50, away_score: 50 },
        { home_team_id: "x", away_team_id: "y", home_score: 1, away_score: 0 },
      ],
      "us"
    );
    expect(r).toEqual({ wins: 1, losses: 1, ties: 1, played: 3 });
  });

  test("to-do list only lists what is open, with correct plurals", () => {
    expect(managerTodos({ rosterSize: 5, toVerify: 0, needsEntry: 0, disputed: 0 })).toEqual([]);
    const todos = managerTodos({ rosterSize: 0, toVerify: 1, needsEntry: 2, disputed: 1 }).map((t) => t.label);
    expect(todos).toEqual([
      "Add players to this season's roster",
      "Enter the box score for 2 games",
      "Check 1 disputed game against your scoresheet",
      "Verify details for 1 player",
    ]);
  });
});

describe("league administrator", () => {
  test("new athletes per month, last 3 months, oldest first", () => {
    const months = athletesPerMonth(
      ["2026-11-02T10:00:00Z", "2026-11-30T23:00:00Z", "2026-09-15T00:00:00Z", "2026-08-31T00:00:00Z", null, "bad"],
      3,
      new Date("2026-11-18T12:00:00Z")
    );
    expect(months.map((m) => [m.month, m.count])).toEqual([
      ["2026-09", 1],
      ["2026-10", 0],
      ["2026-11", 2],
    ]);
    expect(months.map((m) => m.label)).toEqual(["Sep", "Oct", "Nov"]);
  });

  test("open discrepancies: disputed and not yet Official, one per game", () => {
    const status: Record<string, string> = { g1: "disputed", g2: "official", g3: "scheduled" };
    expect(
      openDiscrepancies(
        [
          { game_id: "g1", status: "disputed" },
          { game_id: "g1", status: "disputed" },
          { game_id: "g2", status: "disputed" },
          { game_id: "g3", status: "pending" },
        ],
        (id) => status[id]
      )
    ).toEqual(["g1"]);
  });
});
