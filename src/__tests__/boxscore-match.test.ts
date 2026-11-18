import { guessOurTable, matchRows, normaliseName, type RosterOption } from "@/lib/boxscore-match";

const roster: RosterOption[] = [
  { athlete_id: "asha", full_name: "Asha Mussa", jersey_number: 4 },
  { athlete_id: "juma", full_name: "Juma Ally", jersey_number: 7 },
  { athlete_id: "neema", full_name: "Néema  Said", jersey_number: 10 },
  { athlete_id: "baraka", full_name: "Baraka Hassan", jersey_number: 12 },
  { athlete_id: "ben", full_name: "Benjamin Hassan", jersey_number: 15 },
];

describe("name normalising", () => {
  test("case, accents, punctuation and spacing are ignored", () => {
    expect(normaliseName("  NÉEMA   said ")).toBe("neema said");
    expect(normaliseName("Ali-Juma O'Neil")).toBe("ali juma o neil");
  });
});

describe("matching rows to the roster", () => {
  test("by normalised name first, in any word order", () => {
    const m = matchRows(
      [
        { no: "99", name: "ASHA MUSSA" },
        { no: "99", name: "Ally, Juma" },
        { no: "1", name: "neema said" },
      ],
      roster
    );
    expect(m.map((x) => [x.athleteId, x.how])).toEqual([
      ["asha", "name"],
      ["juma", "name"],
      ["neema", "name"],
    ]);
  });

  test("initial and surname when only one player fits", () => {
    expect(matchRows([{ no: "", name: "A. Mussa" }], roster)[0]).toEqual({ athleteId: "asha", how: "name" });
    // B. Hassan could be Baraka or Benjamin: not guessed from the name
    expect(matchRows([{ no: "", name: "B. Hassan" }], roster)[0]).toEqual({ athleteId: null, how: null });
  });

  test("then by jersey number when the name doesn't match", () => {
    expect(matchRows([{ no: "12", name: "B. Hassan" }], roster)[0]).toEqual({ athleteId: "baraka", how: "jersey" });
    expect(matchRows([{ no: "07", name: "Unknown" }], roster)[0]).toEqual({ athleteId: "juma", how: "jersey" });
  });

  test("a name match is never overridden by a jersey match, and no player is used twice", () => {
    const m = matchRows(
      [
        { no: "4", name: "Juma Ally" }, // name says Juma even though #4 is Asha's number
        { no: "7", name: "Someone Else" }, // #7 belongs to Juma, already taken
      ],
      roster
    );
    expect(m[0]).toEqual({ athleteId: "juma", how: "name" });
    expect(m[1]).toEqual({ athleteId: null, how: null });
  });

  test("unmatched rows are left for the manager", () => {
    expect(matchRows([{ no: "55", name: "Visitor" }], roster)[0].athleteId).toBeNull();
  });
});

describe("guessing which table is ours", () => {
  const teams = [
    { name: "Dar City", abbreviation: "DAR" },
    { name: "Veins BC", abbreviation: "VEI" },
  ];
  test("matches the team name, ignoring 'BC'", () => {
    expect(guessOurTable(teams, "Veins")).toBe(1);
    expect(guessOurTable(teams, "Veins Basketball Club")).toBe(1);
    expect(guessOurTable(teams, "Dar City Basketball")).toBe(0);
  });
  test("no clear winner: the manager chooses", () => {
    expect(guessOurTable(teams, "Arusha Stars")).toBeNull();
    expect(guessOurTable([{ name: "City A", abbreviation: null }, { name: "City B", abbreviation: null }], "City")).toBeNull();
  });
});
