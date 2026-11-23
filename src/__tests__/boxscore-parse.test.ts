/**
 * @jest-environment node
 */
import { createHash } from "node:crypto";
import type { SupabaseClient } from "@supabase/supabase-js";
import { parseStoredPage } from "@/lib/boxscore-parse";
import { OcrServiceError, OcrUnreadableError, checkSheet, type OcrAdapter } from "@/lib/boxscore-ocr";
import { allPass, fromEditRow, parseCount, runChecks, toEditRow } from "@/lib/boxscore-checks";
import { guessOurTable, matchRows } from "@/lib/boxscore-match";
import { sheetToDraft } from "@/lib/boxscore-sheet";
import { draftSheet, sheet } from "./boxscore-sample";

// The parse step with a mocked OCR adapter and a fake Storage. The real vision API is never called.

const TEAM = "11111111-1111-1111-1111-111111111111";
const GAME = "22222222-2222-2222-2222-222222222222";
const pdf = new TextEncoder().encode("%PDF-1.7 test page");
const hash = createHash("sha256").update(pdf).digest("hex");
const path = `${TEAM}/${GAME}/${hash}.pdf`;

// Records every call. Only storage.download is allowed; anything else would be a write or an extra read.
function fakeSupabase(file: Uint8Array | null) {
  const calls: string[] = [];
  const client = {
    from: (t: string) => {
      calls.push(`from:${t}`);
      throw new Error("the parser must not touch tables");
    },
    rpc: (f: string) => {
      calls.push(`rpc:${f}`);
      throw new Error("the parser must not call database functions");
    },
    storage: {
      from: (bucket: string) => ({
        download: async (p: string) => {
          calls.push(`download:${bucket}/${p}`);
          return file ? { data: new Blob([file as BlobPart]), error: null } : { data: null, error: new Error("Object not found") };
        },
        upload: () => {
          calls.push("upload");
          throw new Error("the parser must not upload");
        },
      }),
    },
  };
  return { client: client as unknown as SupabaseClient, calls };
}

const pixels = { data: new Uint8ClampedArray(4), width: 1, height: 1 };
const onePage = async () => ({ pages: 1, width: 1600, height: 2263, jpeg: Buffer.from("jpeg"), pixels });
const mockAdapter = (read: OcrAdapter["read"]): OcrAdapter => ({ version: "mock/1", extraction: "ocr_vision", read });

describe("parse route logic", () => {
  test("returns the adapter's draft and only ever downloads the file", async () => {
    const { client, calls } = fakeSupabase(pdf);
    const read = jest.fn(async () => sheetToDraft(checkSheet(sheet())));
    const result = await parseStoredPage(path, { supabase: client, adapter: mockAdapter(read), render: onePage });
    expect(result).toMatchObject({ ok: true, parserVersion: "mock/1", extraction: "ocr_vision" });
    expect(calls).toEqual([`download:box-score-pdfs/${path}`]);
    expect(read).toHaveBeenCalledWith({ data: Buffer.from("jpeg"), mediaType: "image/jpeg", pixels });
  });

  test("the image sent to the adapter is rendered at most 1600 px wide", async () => {
    const { client } = fakeSupabase(pdf);
    const render = jest.fn(onePage);
    await parseStoredPage(path, { supabase: client, adapter: mockAdapter(async () => draftSheet()), render });
    expect(render).toHaveBeenCalledWith(expect.any(Uint8Array), 1600);
  });

  test("a mocked page goes through matching and checks and is ready to submit", async () => {
    const { client } = fakeSupabase(pdf);
    const result = await parseStoredPage(path, { supabase: client, adapter: mockAdapter(async () => draftSheet()), render: onePage });
    if (!result.ok) throw new Error(result.message);
    const ours = guessOurTable(result.sheet.teams, "Veins");
    expect(ours).toBe(1);
    const team = result.sheet.teams[ours!];
    const roster = team.rows.map((r, i) => ({ athlete_id: `a${i}`, full_name: r.name, jersey_number: Number(r.no) }));
    const matches = matchRows(team.rows, roster);
    const draft = team.rows.map((r, i) => fromEditRow(toEditRow(r, matches[i].athleteId)));
    expect(allPass(runChecks(draft, parseCount(team.totals.pts), 40))).toBe(true);
  });

  test("a path outside the agreed layout is refused before any download", async () => {
    const { client, calls } = fakeSupabase(pdf);
    const r = await parseStoredPage(`${GAME}/${hash}.pdf`, { supabase: client, adapter: mockAdapter(async () => draftSheet()), render: onePage });
    expect(r).toMatchObject({ ok: false, reason: "bad_request" });
    expect(calls).toEqual([]);
  });

  test("a file the user may not read gives the same answer as a missing one", async () => {
    const { client } = fakeSupabase(null);
    const r = await parseStoredPage(path, { supabase: client, adapter: mockAdapter(async () => draftSheet()), render: onePage });
    expect(r).toMatchObject({ ok: false, reason: "not_allowed" });
  });

  test("a file whose SHA-256 doesn't match its name is refused", async () => {
    const { client } = fakeSupabase(new TextEncoder().encode("something else"));
    const r = await parseStoredPage(path, { supabase: client, adapter: mockAdapter(async () => draftSheet()), render: onePage });
    expect(r).toMatchObject({ ok: false, reason: "bad_request" });
  });

  test("over 5 MB is refused without rendering", async () => {
    const big = new Uint8Array(5 * 1024 * 1024 + 1);
    const bigPath = `${TEAM}/${GAME}/${createHash("sha256").update(big).digest("hex")}.pdf`;
    const { client } = fakeSupabase(big);
    const render = jest.fn(onePage);
    const r = await parseStoredPage(bigPath, { supabase: client, adapter: mockAdapter(async () => draftSheet()), render });
    expect(r).toMatchObject({ ok: false, reason: "too_large" });
    expect(render).not.toHaveBeenCalled();
  });

  test("more than one page is refused without calling the adapter", async () => {
    const { client } = fakeSupabase(pdf);
    const read = jest.fn(async () => draftSheet());
    const r = await parseStoredPage(path, { supabase: client, adapter: mockAdapter(read), render: async () => ({ ...(await onePage()), pages: 2 }) });
    expect(r).toMatchObject({ ok: false, reason: "not_one_page" });
    expect(read).not.toHaveBeenCalled();
  });

  test("unreadable pages and service failures become clear messages", async () => {
    const { client } = fakeSupabase(pdf);
    const unreadable = await parseStoredPage(path, {
      supabase: client,
      adapter: mockAdapter(async () => sheetToDraft(checkSheet({ ...sheet(), readable: false, problem: "The photo is blurred." }))),
      render: onePage,
    });
    expect(unreadable).toEqual({ ok: false, reason: "unreadable", message: "The photo is blurred." });
    const down = await parseStoredPage(path, {
      supabase: client,
      adapter: mockAdapter(async () => {
        throw new OcrServiceError("The photo reader is busy. Try again in a minute.");
      }),
      render: onePage,
    });
    expect(down).toMatchObject({ ok: false, reason: "ocr_failed" });
  });

  test("a sheet without exactly two team tables is unreadable", () => {
    expect(() => checkSheet({ ...sheet(), teams: [sheet().teams[0]] })).toThrow(OcrUnreadableError);
  });
});
