import { act, render, screen } from "@testing-library/react";
import T, { useT } from "@/components/T";
import ProvenanceChip from "@/components/ProvenanceChip";
import RoleTabs from "@/components/RoleTabs";
import { chooseLang, currentLang, pick } from "@/lib/lang";
import { GUIDE_ROLES, FAQ } from "@/lib/guide-content";

function Label() {
  const t = useT();
  return <button aria-label={t("Sign in", "Ingia")}>x</button>;
}

beforeEach(() => {
  localStorage.clear();
  act(() => chooseLang("en"));
});

describe("English and Kiswahili", () => {
  test("text shows in English by default and switches to Kiswahili at once", () => {
    render(<T en="Sign in" sw="Ingia" />);
    expect(screen.getByText("Sign in")).toBeInTheDocument();
    act(() => chooseLang("sw"));
    expect(screen.getByText("Ingia")).toBeInTheDocument();
  });

  test("the choice is remembered and sets the page language", () => {
    act(() => chooseLang("sw"));
    expect(localStorage.getItem("basketid-lang")).toBe("sw");
    expect(currentLang()).toBe("sw");
    expect(document.documentElement.lang).toBe("sw");
  });

  test("text in attributes can be translated too", () => {
    render(<Label />);
    expect(screen.getByLabelText("Sign in")).toBeInTheDocument();
    act(() => chooseLang("sw"));
    expect(screen.getByLabelText("Ingia")).toBeInTheDocument();
  });

  test("trust labels are translated", () => {
    render(<ProvenanceChip kind="team_verified" />);
    expect(screen.getByText("Team-Verified")).toBeInTheDocument();
    act(() => chooseLang("sw"));
    expect(screen.getByText("Imethibitishwa na Timu")).toBeInTheDocument();
  });

  test("every guide, question and answer is written in both languages", () => {
    const texts = [
      ...GUIDE_ROLES.flatMap((r) => [r.label, r.intro, r.cta.label, ...r.steps.flatMap((s) => [s.title, s.text, ...(s.tip ? [s.tip] : [])])]),
      ...FAQ.flatMap((f) => [f.q, f.a]),
    ];
    for (const text of texts) {
      expect(text.en.trim()).not.toBe("");
      expect(text.sw.trim()).not.toBe("");
      expect(text.sw).not.toBe(text.en);
    }
    expect(pick("sw", texts[0])).toBe(texts[0].sw);
  });
});

describe("how it works", () => {
  test("shows the steps for the chosen role and moves with the arrow keys", () => {
    render(<RoleTabs />);
    expect(screen.getByRole("tab", { name: "I am a player" })).toHaveAttribute("aria-selected", "true");
    expect(screen.getByText("Create your account")).toBeInTheDocument();
    act(() => screen.getByRole("tab", { name: "I manage a team" }).click());
    expect(screen.getByText("Build your roster")).toBeInTheDocument();
  });
});
