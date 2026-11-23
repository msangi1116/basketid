import { z } from "zod";

// The shape of one Genius Sports FIBA box score page, as the OCR adapter must return it.
// Kept simple (no ranges or patterns) so it can also be sent to the vision model as its output format;
// the real checks happen in boxscore-checks.ts, after the manager has reviewed every cell.

const int = z.number().int();
const madeAtt = z.object({ made: int, att: int });

const statFields = {
  min: z.string().describe('Minutes played exactly as printed, "mm:ss"'),
  fg: madeAtt.describe("FG M/A"),
  two: madeAtt.describe("2P M/A"),
  three: madeAtt.describe("3P M/A"),
  ft: madeAtt.describe("FT M/A"),
  oreb: int.describe("OR"),
  dreb: int.describe("DR"),
  reb: int.describe("TOT"),
  ast: int.describe("AS"),
  to: int.describe("TO"),
  stl: int.describe("ST"),
  blk: int.describe("BS"),
  pf: int.describe("PF"),
  fd: int.describe("FD"),
  eff: int.describe("EF"),
  pts: int.describe("PTS"),
};

export const sheetRowSchema = z.object({
  no: z.string().describe('Jersey number as printed, e.g. "7" or "00"'),
  name: z.string().describe("Player name as printed, without the * or (C) marks"),
  starter: z.boolean().describe("True when the row is marked * (starter)"),
  captain: z.boolean().describe("True when the row is marked (C) (captain)"),
  ...statFields,
  plus_minus: int.describe("+/-"),
});

export const sheetTotalsSchema = z.object({
  ...statFields,
  plus_minus: int.nullable().describe("+/- on the Totals row, or null when blank"),
});

export const sheetTeamSchema = z.object({
  name: z.string(),
  abbreviation: z.string().nullable(),
  quarter_scores: z.array(int).describe("Points per period in order: Q1, Q2, Q3, Q4, then any overtimes"),
  rows: z.array(sheetRowSchema).describe("Players who played. Leave out DNP rows, the Team/Coach rows and the legend"),
  totals: sheetTotalsSchema,
});

export const boxScoreSheetSchema = z.object({
  readable: z.boolean().describe("False when the page is not a readable FIBA box score"),
  problem: z.string().nullable().describe("When not readable, a short reason; otherwise null"),
  game_number: z.string().nullable(),
  date: z.string().nullable().describe("Game date as printed"),
  venue: z.string().nullable(),
  teams: z.array(sheetTeamSchema).describe("The two team tables, in the order they appear on the page"),
});

export type SheetRow = z.infer<typeof sheetRowSchema>;
export type SheetTotals = z.infer<typeof sheetTotalsSchema>;
export type SheetTeam = z.infer<typeof sheetTeamSchema>;
export type BoxScoreSheet = z.infer<typeof boxScoreSheetSchema>;

// ---------- the draft the review screen works on ----------

// Every cell as text, exactly as read. An empty string means the reader found nothing there:
// the free reader leaves cells empty rather than guess. Shooting cells are "made/attempted".
export const PAIR_KEYS = ["fg", "two", "three", "ft"] as const;
export const COUNT_KEYS = ["oreb", "dreb", "reb", "ast", "to", "stl", "blk", "pf", "fd", "plus_minus", "eff", "pts"] as const;
export type PairKey = (typeof PAIR_KEYS)[number];
export type CountKey = (typeof COUNT_KEYS)[number];

export type SheetTotalsText = { min: string } & Record<PairKey | CountKey, string>;
export type SheetRowText = SheetTotalsText & { no: string; name: string; starter: boolean; captain: boolean };
export type DraftTeam = { name: string; abbreviation: string | null; quarter_scores: number[]; rows: SheetRowText[]; totals: SheetTotalsText };
export type DraftSheet = { game_number: string | null; date: string | null; venue: string | null; teams: DraftTeam[] };

const cells = (r: SheetTotals): SheetTotalsText => {
  const t = { min: r.min } as SheetTotalsText;
  for (const k of PAIR_KEYS) t[k] = `${r[k].made}/${r[k].att}`;
  for (const k of COUNT_KEYS) t[k] = r[k] === null || r[k] === undefined ? "" : String(r[k]);
  return t;
};

// The vision reader's numbers as text cells
export function sheetToDraft(s: BoxScoreSheet): DraftSheet {
  return {
    game_number: s.game_number,
    date: s.date,
    venue: s.venue,
    teams: s.teams.map((t) => ({
      name: t.name,
      abbreviation: t.abbreviation,
      quarter_scores: t.quarter_scores,
      rows: t.rows.map((r) => ({ ...cells(r), no: r.no, name: r.name, starter: r.starter, captain: r.captain })),
      totals: cells(t.totals),
    })),
  };
}

// How the numbers were read, as stored in box_score_upload.extraction
export type Extraction = "text_layer" | "ocr_vision" | "ocr_tesseract" | "manual_from_scan";

// The values the database check on box_score_upload.extraction allows today (fix 10).
// "ocr_tesseract" needs db/11_ocr_tesseract_extraction.sql; add it here only after that has been run.
export const SUBMITTABLE_EXTRACTIONS: readonly Extraction[] = ["text_layer", "ocr_vision", "manual_from_scan"];

// What /api/box-scores/parse returns. A draft only: nothing in it has been saved anywhere.
export type ParseResponse =
  | { ok: true; sheet: DraftSheet; parserVersion: string; extraction: "ocr_vision" | "ocr_tesseract" }
  | { ok: false; reason: "unreadable" | "too_large" | "not_one_page" | "ocr_failed" | "not_allowed" | "bad_request"; message: string };

// Private bucket from db fix 10
export const BUCKET = "box-score-pdfs";

// Storage path the database rules accept: <team_id>/<game_id>/<sha256>.pdf (db fix 10)
export const UPLOAD_PATH = /^([0-9a-f-]{36})\/([0-9a-f-]{36})\/([0-9a-f]{64})\.pdf$/;
export const uploadPath = (teamId: string, gameId: string, sha256: string) => `${teamId}/${gameId}/${sha256}.pdf`;

// Same limit as the bucket and box_score_upload.file_bytes
export const MAX_PDF_BYTES = 5 * 1024 * 1024;
