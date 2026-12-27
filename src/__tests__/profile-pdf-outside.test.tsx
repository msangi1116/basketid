import { render, screen, within } from "@testing-library/react";
import { OutsideStatsSection, TechnicalEvaluationSection } from "@/app/profile/pdf/OutsideSections";
import type { ExternalStat } from "@/lib/external-stats";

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
  apg: "2.1",
  spg: null,
  bpg: null,
  fg_pct: "47.3",
  three_pct: null,
  ft_pct: null,
  source_note: "League website",
  created_at: "2026-01-01T00:00:00Z",
  ...over,
});

describe("PDF: stats from outside BasketID", () => {
  test("shows each season with big numbers under its own title", () => {
    render(<OutsideStatsSection rows={[row({})]} kind="player_provided" />);
    const section = screen.getByRole("region", { name: "Stats from outside BasketID" });
    expect(within(section).getByText("Navarro College · NJCAA Division I · 2024/25 · College / university")).toBeInTheDocument();
    expect(within(section).getByText("12.5")).toBeInTheDocument();
    expect(within(section).getByText("PPG")).toBeInTheDocument();
    expect(within(section).getByText("47.3%")).toBeInTheDocument();
    expect(within(section).queryByText("SPG")).not.toBeInTheDocument();
    expect(within(section).getByText("Source: League website")).toBeInTheDocument();
    expect(within(section).getByText(/Not included in the BasketID averages/)).toBeInTheDocument();
  });

  test("shows the current label when labels are on", () => {
    render(<OutsideStatsSection rows={[row({})]} kind="coach_verified" />);
    expect(screen.getByText("Coach-Verified")).toBeInTheDocument();
  });

  test("is never shown as Game-Derived", () => {
    render(<OutsideStatsSection rows={[row({})]} kind="game_derived" />);
    expect(screen.queryByText("Game-Derived")).not.toBeInTheDocument();
    expect(screen.getByText("Player-Provided")).toBeInTheDocument();
  });

  test("a PDF-only profile (labels off) shows no label", () => {
    render(<OutsideStatsSection rows={[row({})]} kind={null} />);
    for (const t of ["Player-Provided", "Team-Verified", "Coach-Verified", "Game-Derived"]) {
      expect(screen.queryByText(t)).not.toBeInTheDocument();
    }
  });

  test("nothing at all when there are no outside seasons", () => {
    const { container } = render(<OutsideStatsSection rows={[]} kind="player_provided" />);
    expect(container).toBeEmptyDOMElement();
  });

  test("newest season comes first", () => {
    render(
      <OutsideStatsSection
        rows={[row({ id: "a", season_label: "2022", team: "Old Team" }), row({ id: "b", season_label: "2025/26", team: "New Team" })]}
        kind={null}
      />
    );
    const headings = screen.getAllByRole("heading", { level: 3 }).map((h) => h.textContent);
    expect(headings[0]).toMatch(/^New Team/);
    expect(headings[1]).toMatch(/^Old Team/);
  });
});

describe("PDF: technical evaluation", () => {
  test("keeps the paragraphs and shows the label", () => {
    render(<TechnicalEvaluationSection text={"Quick first step.\n\nNeeds a left hand."} kind="team_verified" />);
    const section = screen.getByRole("region", { name: "Technical evaluation" });
    expect(within(section).getByText("Quick first step.")).toBeInTheDocument();
    expect(within(section).getByText("Needs a left hand.")).toBeInTheDocument();
    expect(within(section).getByText("Team-Verified")).toBeInTheDocument();
  });

  test("no label when labels are off, never Game-Derived", () => {
    const { rerender } = render(<TechnicalEvaluationSection text="Strong defender." kind={null} />);
    expect(screen.queryByText("Player-Provided")).not.toBeInTheDocument();
    rerender(<TechnicalEvaluationSection text="Strong defender." kind="game_derived" />);
    expect(screen.queryByText("Game-Derived")).not.toBeInTheDocument();
  });

  test("nothing when empty", () => {
    const { container } = render(<TechnicalEvaluationSection text={"  "} kind="player_provided" />);
    expect(container).toBeEmptyDOMElement();
  });
});
