import Anthropic from "@anthropic-ai/sdk";
import { betaZodOutputFormat } from "@anthropic-ai/sdk/helpers/beta/zod";
import path from "node:path";
import { boxScoreSheetSchema, sheetToDraft, type BoxScoreSheet, type DraftSheet } from "./boxscore-sheet";
import { TableNotFoundError, prepareImage, rebuildSheet, recognizeWords, type Pixels } from "./boxscore-tesseract";

// Server only. Reads a photographed FIBA box score page into a draft table.
// Swappable: the parse route only knows the OcrAdapter interface, and tests replace it with a fake.

// data: the page as an image file. pixels: the same page as raw RGBA, used by the free reader
export type PageImage = { data: Buffer; mediaType: "image/jpeg" | "image/png"; pixels?: Pixels };

export interface OcrAdapter {
  // Saved in box_score_upload.parser_version, so every submission records how it was read
  version: string;
  // Saved in box_score_upload.extraction
  extraction: "ocr_vision" | "ocr_tesseract";
  // Every cell as text; a cell the reader found nothing in is an empty string
  read(image: PageImage): Promise<DraftSheet>;
}

// The page can't be read as a box score (blurred, cut off, not a FIBA sheet). Ask for manual entry.
export class OcrUnreadableError extends Error {}
// The OCR service itself failed (no key, network, rate limit, refusal). Ask to retry or type by hand.
export class OcrServiceError extends Error {}

const MODEL = "claude-opus-5-5";

const SYSTEM = `You transcribe photographed basketball box scores into JSON. The pages are Genius Sports / FIBA LiveStats "Box Score" sheets: a header with the game number, date and venue, a line of period scores, then one table per team.

Each team table has the columns: No, Name, Min, FG M/A, 2P M/A, 3P M/A, FT M/A, OR, DR, TOT, AS, TO, ST, BS, PF, FD, +/-, EF, PTS. Below the players there is a "Team/Coach" row and a "Totals" row, then a legend.

Rules:
- Copy numbers exactly as printed. Never correct, compute or fill in a value; if a cell is unclear, give your best reading of what is printed.
- "M/A" cells like "5/11" become {"made": 5, "att": 11}.
- Min stays as printed text, "mm:ss".
- Leave out rows marked DNP (did not play), the Team/Coach row, and the legend.
- starter is true for rows marked with *; captain is true for rows marked (C). Leave those marks out of the name.
- Put the Totals row in "totals", not in "rows".
- Return the two teams in the order they appear on the page, with their period scores in order (Q1-Q4, then overtimes).
- If the image is not a readable FIBA box score, set readable to false, explain briefly in problem, and return an empty teams list.`;

export function anthropicVisionAdapter(): OcrAdapter {
  return {
    version: `anthropic-vision/1 ${MODEL}`,
    extraction: "ocr_vision",
    async read(image) {
      if (!process.env.ANTHROPIC_API_KEY) throw new OcrServiceError("Reading photos is not set up on this server yet (no API key).");
      // Reads ANTHROPIC_API_KEY on the server. Never exposed to the browser.
      const client = new Anthropic();
      let response;
      try {
        response = await client.beta.messages.parse({
          model: MODEL,
          max_tokens: 16000,
          // Careful transcription matters more than speed here
          output_config: { effort: "high", format: betaZodOutputFormat(boxScoreSheetSchema) },
          // If the model declines, the API retries on a fallback model in the same call
          betas: ["server-side-fallback-2026-07-01"],
          fallbacks: "default",
          system: SYSTEM,
          messages: [
            {
              role: "user",
              content: [
                { type: "image", source: { type: "base64", media_type: image.mediaType, data: image.data.toString("base64") } },
                { type: "text", text: "Transcribe this box score page." },
              ],
            },
          ],
        });
      } catch (err) {
        if (err instanceof Anthropic.RateLimitError) throw new OcrServiceError("The photo reader is busy. Try again in a minute.");
        if (err instanceof Anthropic.AuthenticationError) throw new OcrServiceError("The photo reader's API key was refused.");
        if (err instanceof Anthropic.APIError) throw new OcrServiceError(`The photo reader failed (${err.status ?? "network"}).`);
        throw new OcrServiceError("The photo reader could not be reached.");
      }

      if (response.stop_reason === "refusal") throw new OcrServiceError("The photo reader declined this page.");
      if (response.stop_reason === "max_tokens") throw new OcrUnreadableError("The page has more rows than expected.");
      const sheet = boxScoreSheetSchema.safeParse(response.parsed_output);
      if (!sheet.success) throw new OcrUnreadableError("The page could not be turned into a table.");
      // Numbers become text cells, the same shape the free reader returns
      return sheetToDraft(checkSheet(sheet.data));
    },
  };
}

// Shared by every adapter: a usable sheet has exactly two team tables with players in them
export function checkSheet(sheet: BoxScoreSheet): BoxScoreSheet {
  if (!sheet.readable) throw new OcrUnreadableError(sheet.problem || "The page is not a readable box score.");
  if (sheet.teams.length !== 2) throw new OcrUnreadableError(`Expected two team tables, found ${sheet.teams.length}.`);
  if (sheet.teams.some((t) => t.rows.length === 0)) throw new OcrUnreadableError("A team table has no player rows.");
  return sheet;
}

// ---------- free reader: Tesseract ----------

// English model shipped in the @tesseract.js-data/eng package, so nothing is downloaded at run time
export const TESSERACT_LANG_PATH = path.join(process.cwd(), "node_modules", "@tesseract.js-data", "eng", "4.0.0_best_int");

export function tesseractAdapter(): OcrAdapter {
  return {
    version: "tesseract.js/7.0.0 eng-4.0.0_best_int table/1",
    extraction: "ocr_tesseract",
    async read(image) {
      if (!image.pixels) throw new OcrServiceError("Free text recognition needs the page's pixels.");
      let words;
      try {
        words = await recognizeWords(await prepareImage(image.pixels), { langPath: TESSERACT_LANG_PATH });
      } catch (err) {
        // The underlying error stays attached for server logs; the manager sees the plain message
        throw new OcrServiceError("Free text recognition failed on this page.", { cause: err });
      }
      try {
        return rebuildSheet(words);
      } catch (err) {
        if (err instanceof TableNotFoundError) throw new OcrUnreadableError(err.message);
        throw new OcrUnreadableError("The page could not be turned into a table.");
      }
    },
  };
}

// ---------- choosing the reader ----------

// OCR_PROVIDER = "anthropic" (paid vision API) or "tesseract" (free, the default when unset)
export function ocrProvider(value = process.env.OCR_PROVIDER): "anthropic" | "tesseract" {
  const v = (value ?? "").trim().toLowerCase();
  if (v === "" || v === "tesseract") return "tesseract";
  if (v === "anthropic") return "anthropic";
  throw new OcrServiceError('OCR_PROVIDER must be "anthropic" or "tesseract".');
}

let adapter: OcrAdapter | null = null;

export function getOcrAdapter(): OcrAdapter {
  return (adapter ??= ocrProvider() === "anthropic" ? anthropicVisionAdapter() : tesseractAdapter());
}

// Tests use this to swap in a fake; nothing in the app calls it
export function setOcrAdapter(next: OcrAdapter | null) {
  adapter = next;
}
