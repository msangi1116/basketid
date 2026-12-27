import { achievementWhen, paragraphs, pdfTitle, splitList } from "@/lib/profile-pdf";

describe("profile PDF helpers", () => {
  test("splits club and league lists and drops repeats", () => {
    expect(splitList("Remesha ,Urunani ,Navarro college")).toEqual(["Remesha", "Urunani", "Navarro college"]);
    expect(splitList("League A – Bujumbura ,League A – Bujumbura ,D1 Juco Njcaa – Texas")).toEqual([
      "League A – Bujumbura",
      "D1 Juco Njcaa – Texas",
    ]);
    expect(splitList("- Savio\n- Hoop Warriors; savio")).toEqual(["Savio", "Hoop Warriors"]);
    expect(splitList(null)).toEqual([]);
  });

  test("year-only achievements show the year", () => {
    expect(achievementWhen("2023-01-01")).toBe("2023");
    expect(achievementWhen("2024-05-12")).toBe("May 2024");
    expect(achievementWhen(null)).toBe("");
  });

  test("keeps the player's paragraphs", () => {
    expect(paragraphs("One.\n\nTwo.\n")).toEqual(["One.", "Two."]);
    expect(paragraphs(null)).toEqual([]);
  });

  test("file name has no characters that break saving", () => {
    expect(pdfTitle("Saidy “Chidy” Shabani")).toBe("Saidy Chidy Shabani - Player Profile");
    expect(pdfTitle("***")).toBe("Player - Player Profile");
  });
});
