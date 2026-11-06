import { careerTotals, type SeasonLine } from "@/lib/public-athlete";
import { CARD_PAGE_SIZE, CARD_PRINT_CSS } from "@/lib/card-print";

// FR11: career totals across seasons, from Official games only (the database only returns those lines)

const line = (season_id: string, points: number | null, rebounds: number | null, assists: number | null): SeasonLine => ({
  season_id,
  points,
  rebounds,
  assists,
});
const SEASONS = [
  { id: "s24", name: "2024 season", start_date: "2024-01-15" },
  { id: "s25", name: "2025 season", start_date: "2025-01-15" },
];

describe("career totals", () => {
  test("no games means no career table", () => {
    expect(careerTotals([], SEASONS)).toBeNull();
  });

  test("totals per season, newest season first, and for the whole career", () => {
    const result = careerTotals(
      [line("s24", 10, 4, 2), line("s24", 20, 6, 4), line("s25", 30, 2, 9)],
      SEASONS
    )!;
    expect(result.seasons.map((s) => s.name)).toEqual(["2025 season", "2024 season"]);
    expect(result.seasons[1]).toMatchObject({ games: 2, points: 30, rebounds: 10, assists: 6, ppg: "15.0" });
    expect(result.career).toMatchObject({ seasonId: null, name: "Career", games: 3, points: 60, rebounds: 12, assists: 15 });
  });

  test("career per game is career total divided by career games, not an average of season averages", () => {
    // Season averages 15.0 and 30.0 would average 22.5; the real career figure is 60 / 3 = 20.0
    const result = careerTotals([line("s24", 10, 0, 0), line("s24", 20, 0, 0), line("s25", 30, 0, 0)], SEASONS)!;
    expect(result.career.ppg).toBe("20.0");
  });

  test("a stat left empty counts as 0", () => {
    const result = careerTotals([line("s25", null, 3, null)], SEASONS)!;
    expect(result.career).toMatchObject({ points: 0, rebounds: 3, assists: 0, rpg: "3.0" });
  });

  test("a season missing from the season list is still counted", () => {
    const result = careerTotals([line("gone", 8, 1, 1)], SEASONS)!;
    expect(result.seasons[0].name).toBe("Unknown season");
    expect(result.career.points).toBe(8);
  });
});

// FR13: the Player Card prints on A6
describe("Player Card print size", () => {
  test("the page size is A6 portrait (105 × 148 mm), not A5", () => {
    // In millimetres, because Chrome ignores the "A6" keyword and would fall back to the printer's paper
    expect(CARD_PAGE_SIZE).toBe("105mm 148mm");
    expect(CARD_PRINT_CSS).toMatch(/@page\s*\{\s*size:\s*105mm 148mm;/);
    expect(CARD_PRINT_CSS).not.toMatch(/size:\s*A[0-9]/);
  });

  test("the scaled card fits the A6 printable width (105 mm minus two 4 mm margins)", () => {
    const width = Number(CARD_PRINT_CSS.match(/width:\s*(\d+)px !important/)![1]);
    const zoom = Number(CARD_PRINT_CSS.match(/zoom:\s*([\d.]+)/)![1]);
    const mm = (width * zoom * 25.4) / 96;
    expect(mm).toBeLessThanOrEqual(105 - 2 * 4);
  });
});
