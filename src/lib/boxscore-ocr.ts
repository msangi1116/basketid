import Anthropic from "@anthropic-ai/sdk";
import { betaZodOutputFormat } from "@anthropic-ai/sdk/helpers/beta/zod";
import { ApiError as GeminiApiError, GoogleGenAI, type GenerateContentParameters, type GenerateContentResponse } from "@google/genai";
import path from "node:path";
import { z } from "zod";
import { boxScoreSheetSchema, sheetToDraft, type BoxScoreSheet, type DraftSheet } from "./boxscore-sheet";
import { TableNotFoundError, prepareImage, rebuildSheet, recognizeWords, type Pixels } from "./boxscore-tesseract";

// Gemini model used when OCR_PROVIDER=gemini: the newest stable Flash model with a free tier on the
// Gemini API (checked on Google's pricing and models pages, November 2026)
export const GEMINI_MODEL = "gemini-3.8-flash";
// Used once if GEMINI_MODEL is still overloaded (503) after its retries: the newest stable Flash-Lite
// model, also on the free tier. A smaller, separate model is less often overloaded at the same moment.
export const GEMINI_FALLBACK_MODEL = "gemini-3.5-flash-lite";

// Server only. Reads a photographed FIBA box score page into a draft table.
// Swappable: the parse route only knows the OcrAdapter interface, and tests replace it with a fake.
// Readers: "tesseract" (free, local, the default), "gemini" (free tier API), "anthropic" (paid API).

// data: the page as an image file. pixels: the same page as raw RGBA, used by the free reader
export type PageImage = { data: Buffer; mediaType: "image/jpeg" | "image/png"; pixels?: Pixels };

export interface OcrAdapter {
  // Saved in box_score_upload.parser_version, so every submission records how it was read
  version: string;
  // Saved in box_score_upload.extraction
  extraction: "ocr_vision" | "ocr_tesseract";
  // Every cell as text; a cell the reader found nothing in is an empty string.
  // readBy: set when this read used something other than `version` (for example a fallback model)
  read(image: PageImage): Promise<DraftSheet & { readBy?: string }>;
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

// ---------- free tier API: Gemini ----------

// The same output shape as the Anthropic reader, as a plain JSON Schema for Gemini's structured output
const SHEET_JSON_SCHEMA = (() => {
  const schema = { ...(z.toJSONSchema(boxScoreSheetSchema) as Record<string, unknown>) };
  delete schema.$schema;
  return schema;
})();

// The part of the Gemini client this reader uses, so tests can pass a fake
export type GeminiClient = { models: { generateContent(params: GenerateContentParameters): Promise<GenerateContentResponse> } };

const GEMINI_DECLINED = new Set(["SAFETY", "PROHIBITED_CONTENT", "BLOCKLIST", "SPII", "RECITATION", "IMAGE_SAFETY"]);

// Waits before each retry when Google answers 503 (overloaded) or 429 (rate limit): about 2, 5 and 10 s
export const GEMINI_RETRY_WAITS_MS = [2000, 5000, 10000];

export const GEMINI_MESSAGES = {
  busy: "Google's free reader is busy right now. Try again in a minute or type it by hand.",
  rateLimit: "The free Gemini reader is busy or has reached its limit. Try again in a minute.",
} as const;

const isGeminiStatus = (err: unknown, ...statuses: number[]) => err instanceof GeminiApiError && statuses.includes(err.status);

// Google's error body for the server log. The API key travels in a request header, not in the error, but
// anything key-like is removed anyway, and so is any long base64 run (the page image is never logged).
export function redactGeminiError(text: string) {
  let out = text;
  const key = process.env.GEMINI_API_KEY;
  if (key) out = out.split(key).join("[redacted key]");
  return out.replace(/AIza[0-9A-Za-z_-]{20,}/g, "[redacted key]").replace(/[A-Za-z0-9+/=]{200,}/g, "[long data removed]");
}

function logGeminiError(model: string, attempt: number, err: unknown) {
  const status = err instanceof GeminiApiError ? err.status : "no status";
  const body = err instanceof Error ? err.message : String(err);
  // Server console only; the browser gets the plain message from toServiceError
  console.error(`[gemini] ${model} attempt ${attempt} failed (${status}): ${redactGeminiError(body)}`);
}

// The message the manager sees for an error that ended the read
function toServiceError(err: unknown) {
  if (err instanceof GeminiApiError) {
    if (err.status === 503) return new OcrServiceError(GEMINI_MESSAGES.busy, { cause: err });
    // The free tier allows only a few requests per minute and per day
    if (err.status === 429) return new OcrServiceError(GEMINI_MESSAGES.rateLimit, { cause: err });
    if (err.status === 401 || err.status === 403) return new OcrServiceError("The Gemini API key was refused.", { cause: err });
    return new OcrServiceError(`The Gemini reader failed (${err.status}).`, { cause: err });
  }
  return new OcrServiceError("The Gemini reader could not be reached.", { cause: err });
}

type GeminiOptions = {
  // Tests pass a fake that doesn't wait; the server really waits
  sleep?: (ms: number) => Promise<void>;
};

const realSleep = (ms: number) => new Promise<void>((resolve) => setTimeout(resolve, ms));

export function geminiAdapter(client?: GeminiClient, { sleep = realSleep }: GeminiOptions = {}): OcrAdapter {
  // Tries one model, retrying after 503 and 429 with the waits above; rethrows the last error
  async function withRetries(ai: GeminiClient, params: GenerateContentParameters) {
    for (let attempt = 1; ; attempt++) {
      try {
        return await ai.models.generateContent(params);
      } catch (err) {
        logGeminiError(params.model, attempt, err);
        const retriesUsed = attempt - 1;
        if (!isGeminiStatus(err, 503, 429) || retriesUsed >= GEMINI_RETRY_WAITS_MS.length) throw err;
        await sleep(GEMINI_RETRY_WAITS_MS[retriesUsed]);
      }
    }
  }

  return {
    version: `gemini/1 ${GEMINI_MODEL}`,
    // A vision model reading the photo, like the Anthropic reader: a value the database already allows
    extraction: "ocr_vision",
    async read(image) {
      if (!client && !process.env.GEMINI_API_KEY) throw new OcrServiceError("Reading photos with Gemini is not set up on this server yet (no API key).");
      // Reads GEMINI_API_KEY on the server only. Never exposed to the browser.
      const ai = client ?? new GoogleGenAI({ apiKey: process.env.GEMINI_API_KEY });
      const request = (model: string): GenerateContentParameters => ({
        model,
        contents: [
          {
            role: "user",
            parts: [{ inlineData: { mimeType: image.mediaType, data: image.data.toString("base64") } }, { text: "Transcribe this box score page." }],
          },
        ],
        // Same instructions and the same strict JSON shape as the Anthropic reader
        config: { systemInstruction: SYSTEM, responseMimeType: "application/json", responseJsonSchema: SHEET_JSON_SCHEMA, maxOutputTokens: 16000 },
      });

      let response: GenerateContentResponse;
      let usedModel = GEMINI_MODEL;
      try {
        response = await withRetries(ai, request(GEMINI_MODEL));
      } catch (err) {
        // Still overloaded after the retries: one try on the smaller fallback model. Only one, so the
        // whole read stays inside the parse route's 60-second limit.
        if (!isGeminiStatus(err, 503)) throw toServiceError(err);
        usedModel = GEMINI_FALLBACK_MODEL;
        try {
          response = await ai.models.generateContent(request(GEMINI_FALLBACK_MODEL));
        } catch (fallbackErr) {
          logGeminiError(GEMINI_FALLBACK_MODEL, 1, fallbackErr);
          throw toServiceError(fallbackErr);
        }
      }

      if (response.promptFeedback?.blockReason) throw new OcrServiceError("The Gemini reader declined this page.");
      const finish = response.candidates?.[0]?.finishReason;
      if (finish && GEMINI_DECLINED.has(finish)) throw new OcrServiceError("The Gemini reader declined this page.");
      if (finish === "MAX_TOKENS") throw new OcrUnreadableError("The page has more rows than expected.");
      let json: unknown;
      try {
        json = JSON.parse(response.text ?? "");
      } catch {
        throw new OcrUnreadableError("The page could not be turned into a table.");
      }
      const sheet = boxScoreSheetSchema.safeParse(json);
      if (!sheet.success) throw new OcrUnreadableError("The page could not be turned into a table.");
      // Same checks and the same text-cell converter as the Anthropic reader
      const draft = sheetToDraft(checkSheet(sheet.data));
      // Record the fallback model in box_score_upload.parser_version when it did the reading
      return usedModel === GEMINI_MODEL ? draft : { ...draft, readBy: `gemini/1 ${usedModel}` };
    },
  };
}

// ---------- choosing the reader ----------

export type OcrProvider = "anthropic" | "gemini" | "tesseract";

// OCR_PROVIDER = "tesseract" (free, local, the default when unset), "gemini" (free tier API) or "anthropic" (paid API)
export function ocrProvider(value = process.env.OCR_PROVIDER): OcrProvider {
  const v = (value ?? "").trim().toLowerCase();
  if (v === "" || v === "tesseract") return "tesseract";
  if (v === "anthropic" || v === "gemini") return v;
  throw new OcrServiceError('OCR_PROVIDER must be "tesseract", "gemini" or "anthropic".');
}

let adapter: OcrAdapter | null = null;

export function getOcrAdapter(): OcrAdapter {
  if (adapter) return adapter;
  const provider = ocrProvider();
  adapter = provider === "anthropic" ? anthropicVisionAdapter() : provider === "gemini" ? geminiAdapter() : tesseractAdapter();
  return adapter;
}

// Tests use this to swap in a fake; nothing in the app calls it
export function setOcrAdapter(next: OcrAdapter | null) {
  adapter = next;
}
