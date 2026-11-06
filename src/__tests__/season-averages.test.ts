import { getStatLines, seasonAverages, type StatLine } from "@/lib/public-athlete";
import { fakeSupabase } from "./fake-supabase";

const line = (points: number, rebounds: number, assists: number): StatLine => ({
  submission_id: "s",
  points,
  rebounds,
  assists,
});

describe("season averages", () => {
  test("no games gives no averages (the card is hidden)", () => {
    expect(seasonAverages([])).toBeNull();
  });

  test("sum divided by games played", () => {
    expect(seasonAverages([line(10, 4, 2), line(20, 6, 4)])).toEqual({
      games: 2,
      points: "15.0",
      rebounds: "5.0",
      assists: "3.0",
    });
  });

  test("rounds to one decimal", () => {
    // (12 + 8 + 15) / 3 = 11.666... -> 11.7 ; (1 + 1 + 2) / 3 = 1.333... -> 1.3
    const avg = seasonAverages([line(12, 1, 0), line(8, 1, 0), line(15, 2, 1)]);
    expect(avg).toMatchObject({ games: 3, points: "11.7", rebounds: "1.3", assists: "0.3" });
  });

  test("missing numbers count as 0", () => {
    const avg = seasonAverages([{ submission_id: "s", points: null, rebounds: 4, assists: null }]);
    expect(avg).toMatchObject({ points: "0.0", rebounds: "4.0", assists: "0.0" });
  });

  test("only lines where the player played are asked for", async () => {
    const { client, calls } = fakeSupabase([]);
    await getStatLines(client, "athlete-1");
    expect(calls).toContainEqual(["from", "player_game_stat"]);
    expect(calls).toContainEqual(["eq", "athlete_id", "athlete-1"]);
    expect(calls).toContainEqual(["eq", "played", true]);
    // "Official games only" is enforced by the database rules: see scripts/security-checks.mjs, check 4
  });
});
