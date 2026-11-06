import fs from "node:fs";
import path from "node:path";
import type { SupabaseClient } from "@supabase/supabase-js";
import { ATHLETE_SELECT_COLUMNS, fetchDateOfBirth } from "@/lib/athlete-dob";

// Every source file in src/, except these tests
function sourceFiles(dir = path.join(process.cwd(), "src")): string[] {
  return fs.readdirSync(dir, { withFileTypes: true }).flatMap((e) => {
    const full = path.join(dir, e.name);
    if (e.isDirectory()) return e.name === "__tests__" ? [] : sourceFiles(full);
    return /\.(ts|tsx)$/.test(e.name) ? [full] : [];
  });
}
const files = sourceFiles().map((f) => ({ name: path.relative(process.cwd(), f), source: fs.readFileSync(f, "utf8") }));

// Single-line text in quotes that looks like a column list, such as "id, full_name, region"
const columnLists = (source: string) =>
  [...source.matchAll(/(["'`])((?:\\.|(?!\1)[^\\\n])*)\1/g)]
    .map((m) => m[2])
    .filter((t) => /^\s*[a-z_*]+(\s*,\s*[a-z_*!.:()]+)+\s*$/i.test(t));

describe("athlete columns", () => {
  test("the scan sees the app's source files", () => {
    expect(files.length).toBeGreaterThan(20);
  });

  test.each(files.map((f) => [f.name, f.source]))("%s never selects athlete with * or with no columns", (_name, source) => {
    // .from("athlete") ... .select("*") or .select() in the same chain
    expect(source).not.toMatch(/from\(\s*["'`]athlete["'`]\s*\)(?:(?!\.from\()[\s\S]){0,600}?\.select\(\s*(\)|["'`]\s*\*)/);
  });

  test.each(files.map((f) => [f.name, f.source]))("%s never reads date_of_birth with .select", (_name, source) => {
    // Any .select("...") text, and any column list such as "id, full_name, ..." that a select could use
    for (const m of source.matchAll(/\.select\(\s*(["'`])([\s\S]*?)\1/g)) {
      expect(m[2]).not.toMatch(/\bdate_of_birth\b/);
    }
    for (const text of columnLists(source)) {
      expect(text).not.toMatch(/\bdate_of_birth\b/);
    }
  });

  test("the allowed column list has no date of birth and is exactly the agreed list", () => {
    expect(ATHLETE_SELECT_COLUMNS).not.toMatch(/date_of_birth|\*/);
    expect(ATHLETE_SELECT_COLUMNS.split(",").map((c) => c.trim())).toEqual([
      "id", "user_id", "created_by", "full_name", "playing_position", "height_cm", "region", "bio",
      "public_profile", "profile_code", "created_at", "secondary_position", "dominant_hand", "wingspan_cm",
      "weight_kg", "jersey_number", "former_clubs", "leagues", "playing_style", "international_ready",
      "availability", "photo_path", "instagram", "tiktok", "youtube", "x_handle", "cover_path", "league_listed",
    ]);
  });
});

describe("date of birth through athlete_dob()", () => {
  const client = (answer: { data: unknown; error: { message: string } | null }) => {
    const calls: unknown[][] = [];
    const c = { rpc: (...a: unknown[]) => (calls.push(a), Promise.resolve(answer)) };
    return { client: c as unknown as SupabaseClient, calls };
  };

  test("calls athlete_dob with the athlete id", async () => {
    const { client: c, calls } = client({ data: "2006-04-12", error: null });
    await expect(fetchDateOfBirth(c, "a-1")).resolves.toBe("2006-04-12");
    expect(calls).toEqual([["athlete_dob", { p_athlete: "a-1" }]]);
  });

  test("reads a one-row table answer as well", async () => {
    const { client: c } = client({ data: [{ athlete_dob: "2006-04-12" }], error: null });
    await expect(fetchDateOfBirth(c, "a-1")).resolves.toBe("2006-04-12");
  });

  test("not set gives null", async () => {
    const { client: c } = client({ data: null, error: null });
    await expect(fetchDateOfBirth(c, "a-1")).resolves.toBeNull();
  });

  test("a refusal is an error, never mistaken for 'not set'", async () => {
    const { client: c } = client({ data: null, error: { message: "not allowed" } });
    await expect(fetchDateOfBirth(c, "a-1")).rejects.toThrow("not allowed");
  });
});
