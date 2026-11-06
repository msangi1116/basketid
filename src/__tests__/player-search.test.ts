import { filtersToParams, needsPerPlayerCheck, parsePlayerFilters, verifiedAthletes } from "@/lib/player-search";

// FR14: the /players filters (team, height range, age group, verified) read from the address bar

const TEAM = "6f1c2a52-3b1e-4c8e-9a51-1d2e3f4a5b6c";

describe("reading the filters", () => {
  test("no filters", () => {
    expect(parsePlayerFilters({})).toEqual({
      q: "",
      position: "",
      region: "",
      team: "",
      heightMin: null,
      heightMax: null,
      ageGroup: "",
      verified: false,
    });
  });

  test("every filter set", () => {
    const f = parsePlayerFilters({
      q: " Neema ",
      position: "PG",
      region: "Dar es Salaam",
      team: TEAM,
      hmin: "170",
      hmax: "195",
      age: "U18",
      verified: "1",
    });
    expect(f).toEqual({
      q: "Neema",
      position: "PG",
      region: "Dar es Salaam",
      team: TEAM,
      heightMin: 170,
      heightMax: 195,
      ageGroup: "U18",
      verified: true,
    });
    expect(needsPerPlayerCheck(f)).toBe(true);
  });

  test("bad values are dropped, not passed to the database", () => {
    const f = parsePlayerFilters({
      position: "XX",
      team: "1 or 1=1",
      hmin: "abc",
      hmax: "999",
      age: "1990",
      verified: "yes",
      q: "x".repeat(61),
    });
    expect(f).toMatchObject({ position: "", team: "", heightMin: null, heightMax: null, ageGroup: "", verified: false, q: "" });
    expect(needsPerPlayerCheck(f)).toBe(false);
  });

  test("heights outside 100–260 cm or with decimals are ignored", () => {
    expect(parsePlayerFilters({ hmin: "99", hmax: "261" })).toMatchObject({ heightMin: null, heightMax: null });
    expect(parsePlayerFilters({ hmin: "180.5" }).heightMin).toBeNull();
  });

  test("a range typed the wrong way round is swapped", () => {
    expect(parsePlayerFilters({ hmin: "200", hmax: "180" })).toMatchObject({ heightMin: 180, heightMax: 200 });
  });

  test("only the first value of a repeated parameter is used", () => {
    expect(parsePlayerFilters({ position: ["C", "PG"] }).position).toBe("C");
  });

  test("there is no birth-year filter: a date of birth is never searched", () => {
    expect(Object.keys(parsePlayerFilters({ birth_year: "2008", dob: "2008-01-01" }))).not.toEqual(
      expect.arrayContaining(["birthYear", "dob", "date_of_birth"])
    );
  });

  test("filters survive the round trip into a Load more link", () => {
    const f = parsePlayerFilters({ team: TEAM, hmin: "170", age: "U20", verified: "1" });
    const params = Object.fromEntries(filtersToParams(f));
    expect(params).toEqual({ team: TEAM, hmin: "170", age: "U20", verified: "1" });
    expect(parsePlayerFilters(params)).toEqual(f);
  });
});

describe("verified status (newest label wins)", () => {
  const row = (record_id: string, field_name: string, provenance: string) => ({ record_id, field_name, provenance });

  test("a player with a current Team-Verified field counts as verified", () => {
    expect(verifiedAthletes([row("a", "height_cm", "team_verified")])).toEqual(new Set(["a"]));
  });

  test("a verification that was later replaced by a Player-Provided label does not count", () => {
    // Newest first: the player edited their height after it was verified
    const rows = [row("a", "height_cm", "player_provided"), row("a", "height_cm", "team_verified")];
    expect(verifiedAthletes(rows).has("a")).toBe(false);
  });

  test("one verified field is enough, and players are kept apart", () => {
    const rows = [
      row("a", "height_cm", "player_provided"),
      row("a", "region", "team_verified"),
      row("b", "region", "player_provided"),
      row("b", "height_cm", "game_derived"),
    ];
    expect(verifiedAthletes(rows)).toEqual(new Set(["a"]));
  });

  test("no labels means not verified", () => {
    expect(verifiedAthletes([]).size).toBe(0);
  });
});
