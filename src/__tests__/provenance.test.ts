import { getFieldLabels, latestLabels, toKind } from "@/lib/public-athlete";
import { fakeSupabase } from "./fake-supabase";

describe("newest label wins", () => {
  test("the first row for a field (newest) is its current label", () => {
    const label = latestLabels([
      { field_name: "height_cm", provenance: "team_verified" }, // newest
      { field_name: "height_cm", provenance: "player_provided" }, // older
    ]);
    expect(label("height_cm")).toBe("team_verified");
  });

  test("each field is looked up on its own", () => {
    const label = latestLabels([
      { field_name: "region", provenance: "player_provided" },
      { field_name: "height_cm", provenance: "team_verified" },
    ]);
    expect(label("region")).toBe("player_provided");
    expect(label("height_cm")).toBe("team_verified");
  });

  test("a field with no row counts as Player-Provided", () => {
    expect(latestLabels([])("weight_kg")).toBe("player_provided");
  });

  test("unexpected values never show as a stronger label", () => {
    expect(toKind("admin_override")).toBe("player_provided");
    expect(toKind(null)).toBe("player_provided");
    expect(toKind("game_derived")).toBe("game_derived");
  });

  test("labels are requested newest first", async () => {
    const { client, calls } = fakeSupabase([{ field_name: "region", provenance: "team_verified" }]);
    const label = await getFieldLabels(client, "athlete-1");
    expect(calls).toContainEqual(["order", "set_at", { ascending: false }]);
    expect(calls).toContainEqual(["eq", "table_name", "athlete"]);
    expect(label("region")).toBe("team_verified");
  });
});
