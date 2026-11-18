/**
 * @jest-environment node
 */
import { createHash } from "node:crypto";
import { readFileSync } from "node:fs";
import path from "node:path";
import { PDFDocument } from "pdf-lib";
import type { SupabaseClient } from "@supabase/supabase-js";
import { parseStoredPage } from "@/lib/boxscore-parse";
import { MAX_PDF_BYTES, sheetToDraft, uploadPath, type BoxScoreSheet, type DraftSheet } from "@/lib/boxscore-sheet";
import { fromEditRow, gameMinutesFromQuarters, parseCount, runChecks, toEditRow, toStatLine } from "@/lib/boxscore-checks";
import { guessOurTable, matchRows, type RosterOption } from "@/lib/boxscore-match";
import type { OcrAdapter } from "@/lib/boxscore-ocr";
import { PAGE_1, PAGE_2 } from "./fixtures/veins-sample-sheets";

// The real sample file (two games, phone photos) through the real parse step, with the reader faked:
// the fake returns a hand transcription of each page (fixtures/veins-sample-sheets.ts). No OCR runs.
// pdfjs can't load in Jest, so drawing the page is faked too; that part is checked in a production build.

const FILE = path.join(__dirname, "fixtures", "veins-fiba-sample-2-games.pdf");
const TEAM = "11111111-1111-1111-1111-111111111111";
const GAME = "22222222-2222-2222-2222-222222222222";

// One standalone PDF per page, the same way the upload page splits a file in the browser
async function splitPages() {
  const src = await PDFDocument.load(readFileSync(FILE));
  const pages: Uint8Array[] = [];
  for (let i = 0; i < src.getPageCount(); i++) {
    const one = await PDFDocument.create();
    const [copied] = await one.copyPages(src, [i]);
    one.addPage(copied);
    pages.push(await one.save());
  }
  return pages;
}

const sha = (b: Uint8Array) => createHash("sha256").update(b).digest("hex");

function storageWith(bytes: Uint8Array) {
  return {
    storage: { from: () => ({ download: async () => ({ data: new Blob([bytes as BlobPart]), error: null }) }) },
  } as unknown as SupabaseClient;
}

const fakeRender = async () => ({ pages: 1, width: 1600, height: 2375, jpeg: Buffer.from("jpeg"), pixels: { data: new Uint8ClampedArray(4), width: 1, height: 1 } });
const fakeReader = (sheet: BoxScoreSheet): OcrAdapter => ({ version: "fixture/1", extraction: "ocr_vision", read: async () => sheetToDraft(sheet) });

async function parsePage(index: number, sheet: BoxScoreSheet) {
  const pages = await splitPages();
  const bytes = pages[index];
  const result = await parseStoredPage(uploadPath(TEAM, GAME, sha(bytes)), { supabase: storageWith(bytes), adapter: fakeReader(sheet), render: fakeRender });
  if (!result.ok) throw new Error(result.message);
  return result.sheet;
}

// A roster with the names written the way a manager might type them (mixed case, extra spaces)
const rosterFor = (draft: DraftSheet, team: number): RosterOption[] =>
  draft.teams[team].rows.map((r, i) => ({
    athlete_id: `p${i}`,
    full_name: r.name
      .toLowerCase()
      .replace(/\b\w/g, (c) => c.toUpperCase())
      .replace(" ", "  "),
    jersey_number: r.no ? Number(r.no) : null,
  }));

function checkTeam(draft: DraftSheet, team: number) {
  const t = draft.teams[team];
  const matches = matchRows(t.rows, rosterFor(draft, team));
  const rows = t.rows.map((r, i) => fromEditRow(toEditRow(r, matches[i].athleteId)));
  return { matches, rows, checks: runChecks(rows, parseCount(t.totals.pts), gameMinutesFromQuarters(t.quarter_scores)) };
}

describe("the sample file itself", () => {
  test("has two pages, each under the 5 MB limit once split, with different fingerprints", async () => {
    const pages = await splitPages();
    expect(pages).toHaveLength(2);
    for (const p of pages) {
      expect(p.byteLength).toBeLessThan(MAX_PDF_BYTES);
      expect((await PDFDocument.load(p)).getPageCount()).toBe(1);
    }
    expect(sha(pages[0])).not.toBe(sha(pages[1]));
  });
});

describe("page 1: Dar City 73, Veins 48", () => {
  test("the parse step returns both tables with their final scores", async () => {
    const draft = await parsePage(0, PAGE_1);
    expect(draft.teams.map((t) => [t.name, t.totals.pts])).toEqual([
      ["DAR CITY", "73"],
      ["VEINS", "48"],
    ]);
    // DNP rows are not players who played
    expect(draft.teams.map((t) => t.rows.length)).toEqual([11, 12]);
    expect(draft.teams[0].rows.map((r) => r.name)).not.toContain("MHAGACH ATIBU");
  });

  test("Veins is recognised as the manager's table, and its score and the opponent's are right", async () => {
    const draft = await parsePage(0, PAGE_1);
    const ours = guessOurTable(draft.teams, "Veins");
    expect(ours).toBe(1);
    expect(parseCount(draft.teams[ours!].totals.pts)).toBe(48);
    expect(parseCount(draft.teams[1 - ours!].totals.pts)).toBe(73);
  });

  test("every row matches the roster and every check passes, for both teams", async () => {
    const draft = await parsePage(0, PAGE_1);
    for (const team of [0, 1]) {
      const { matches, checks } = checkTeam(draft, team);
      expect(matches.every((m) => m.athleteId)).toBe(true);
      expect(checks.filter((c) => !c.pass)).toEqual([]);
    }
  });

  test("rows whose jersey number is hidden by the clip are matched by name", async () => {
    const draft = await parsePage(0, PAGE_1);
    const { matches } = checkTeam(draft, 0);
    const hidden = draft.teams[0].rows.flatMap((r, i) => (r.no === "" ? [{ name: r.name, how: matches[i].how }] : []));
    expect(hidden).toEqual([
      { name: "SHALOM IKEDIGWE", how: "name" },
      { name: "FOYIUS NGAIZA", how: "name" },
    ]);
  });

  test("Dar City's minutes add up to 200:01 (rounded times) and still pass", async () => {
    const { rows, checks } = checkTeam(await parsePage(0, PAGE_1), 0);
    expect(checks.find((c) => c.id === "minutes")).toMatchObject({ pass: true, detail: "Players: 200:01." });
    expect(rows).toHaveLength(11);
  });

  test("a row becomes a player_game_stat line with whole minutes, rounded down", async () => {
    const { rows } = checkTeam(await parsePage(0, PAGE_1), 0);
    expect(toStatLine(rows[0])).toMatchObject({ minutes: 39, points: 19, fg_made: 5, fg_att: 11, three_made: 3, ft_made: 6, rebounds: 6, plus_minus: 30, efficiency: 25 });
  });

  test("starters and the captain are kept", async () => {
    const draft = await parsePage(0, PAGE_1);
    expect(draft.teams[0].rows.filter((r) => r.starter).map((r) => r.no)).toEqual(["4", "6", "7", "13", "14"]);
    expect(draft.teams[1].rows.find((r) => r.captain)?.name).toBe("RONALDO KISOBWE");
  });
});

describe("page 2: Magone BC 53, Veins BC 67", () => {
  test("the parse step returns both tables with their final scores", async () => {
    const draft = await parsePage(1, PAGE_2);
    expect(draft.teams.map((t) => [t.name, t.totals.pts])).toEqual([
      ["MAGONE BC", "53"],
      ["VEINS BC", "67"],
    ]);
    expect(draft.teams.map((t) => t.rows.length)).toEqual([8, 12]);
  });

  test("Veins BC is recognised as the manager's table, and its score and the opponent's are right", async () => {
    const draft = await parsePage(1, PAGE_2);
    const ours = guessOurTable(draft.teams, "Veins");
    expect(ours).toBe(1);
    expect(parseCount(draft.teams[ours!].totals.pts)).toBe(67);
    expect(parseCount(draft.teams[1 - ours!].totals.pts)).toBe(53);
  });

  test("every row matches the roster and every check passes, for both teams", async () => {
    const draft = await parsePage(1, PAGE_2);
    for (const team of [0, 1]) {
      const { matches, checks } = checkTeam(draft, team);
      expect(matches.every((m) => m.athleteId)).toBe(true);
      expect(checks.filter((c) => !c.pass)).toEqual([]);
    }
  });

  test("quarter scores add up to each final score", () => {
    for (const t of PAGE_2.teams) expect(t.quarter_scores.reduce((a, b) => a + b, 0)).toBe(t.totals.pts);
    for (const t of PAGE_1.teams) expect(t.quarter_scores.reduce((a, b) => a + b, 0)).toBe(t.totals.pts);
  });

  test("one wrong cell is caught: a misread PTS fails the formula and the total", async () => {
    const draft = await parsePage(1, PAGE_2);
    const t = draft.teams[1];
    const matches = matchRows(t.rows, rosterFor(draft, 1));
    const rows = t.rows.map((r, i) => fromEditRow(toEditRow(i === 4 ? { ...r, pts: "18" } : r, matches[i].athleteId)));
    const failing = runChecks(rows, parseCount(t.totals.pts), 40).filter((c) => !c.pass).map((c) => c.id);
    expect(failing).toEqual(["points-total", "points-formula"]);
  });
});
