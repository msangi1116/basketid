import { render, screen } from "@testing-library/react";
import ProvenanceChip from "@/components/ProvenanceChip";
import StatusMessage from "@/components/StatusMessage";

describe("trust labels", () => {
  test.each([
    ["player_provided", "Player-Provided"],
    ["team_verified", "Team-Verified"],
    ["game_derived", "Game-Derived"],
  ] as const)("%s is written in words, not shown by colour alone", (kind, text) => {
    render(<ProvenanceChip kind={kind} />);
    expect(screen.getByText(text)).toBeInTheDocument();
  });
});

describe("messages", () => {
  test("errors say Error in words and are announced straight away", () => {
    render(<StatusMessage msg={{ kind: "error", text: "Something failed." }} />);
    expect(screen.getByRole("alert")).toHaveTextContent("Error: Something failed.");
  });

  test("success messages are announced politely", () => {
    render(<StatusMessage msg={{ kind: "success", text: "Saved." }} />);
    expect(screen.getByRole("status")).toHaveTextContent("Saved.");
  });

  test("warnings say Check in words", () => {
    render(<StatusMessage msg={{ kind: "warning", text: "Numbers differ." }} />);
    expect(screen.getByRole("status")).toHaveTextContent("Check: Numbers differ.");
  });
});
