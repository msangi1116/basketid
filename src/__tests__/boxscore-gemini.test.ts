/**
 * @jest-environment node
 */
import { ApiError, type GenerateContentParameters, type GenerateContentResponse } from "@google/genai";
import { createHash } from "node:crypto";
import type { SupabaseClient } from "@supabase/supabase-js";
import {
  GEMINI_FALLBACK_MODEL,
  GEMINI_MESSAGES,
  GEMINI_MODEL,
  GEMINI_RETRY_WAITS_MS,
  OcrServiceError,
  OcrUnreadableError,
  geminiAdapter,
  getOcrAdapter,
  ocrProvider,
  redactGeminiError,
  setOcrAdapter,
  type GeminiClient,
} from "@/lib/boxscore-ocr";
import { parseStoredPage } from "@/lib/boxscore-parse";
import { SUBMITTABLE_EXTRACTIONS, sheetToDraft, uploadPath } from "@/lib/boxscore-sheet";
import { PAGE_1 } from "./fixtures/veins-sample-sheets";

// The Gemini reader with a fake Gemini client: no real API call is ever made in Jest.

const page = { data: Buffer.from("fake jpeg bytes"), mediaType: "image/jpeg" as const };
// The retries' waits are recorded instead of really waiting
const noWait = () => ({ sleep: jest.fn(async (ms: number) => void ms) });

// Keeps the expected [gemini] error lines out of the test output
beforeEach(() => jest.spyOn(console, "error").mockImplementation(() => {}));
afterEach(() => jest.restoreAllMocks());

// A response shaped like the SDK's: text holds the JSON, candidates[0].finishReason says why it stopped
const reply = (text: string, extra: Record<string, unknown> = {}) =>
  ({ text, candidates: [{ finishReason: "STOP" }], ...extra }) as unknown as GenerateContentResponse;

function fakeClient(answer: () => Promise<GenerateContentResponse>) {
  const calls: GenerateContentParameters[] = [];
  const client: GeminiClient = {
    models: {
      generateContent: async (params) => {
        calls.push(params);
        return answer();
      },
    },
  };
  return { client, calls };
}

describe("Gemini reader", () => {
  test("returns the page through the same converter as the Anthropic reader, marked ocr_vision", async () => {
    const { client } = fakeClient(async () => reply(JSON.stringify(PAGE_1)));
    const adapter = geminiAdapter(client, noWait());
    expect(adapter.extraction).toBe("ocr_vision");
    expect(SUBMITTABLE_EXTRACTIONS).toContain(adapter.extraction);
    expect(adapter.version).toBe(`gemini/1 ${GEMINI_MODEL}`);
    expect(await adapter.read(page)).toEqual(sheetToDraft(PAGE_1));
  });

  test("sends the page image, the box score instructions and a strict JSON schema to the Flash model", async () => {
    const { client, calls } = fakeClient(async () => reply(JSON.stringify(PAGE_1)));
    await geminiAdapter(client, noWait()).read(page);
    const req = calls[0];
    expect(req.model).toBe(GEMINI_MODEL);
    expect(GEMINI_MODEL).toMatch(/flash/);
    const parts = (req.contents as { parts: { inlineData?: { mimeType: string; data: string }; text?: string }[] }[])[0].parts;
    expect(parts[0].inlineData).toEqual({ mimeType: "image/jpeg", data: page.data.toString("base64") });
    expect(String(req.config?.systemInstruction)).toContain("Genius Sports");
    expect(String(req.config?.systemInstruction)).toContain("Never correct, compute or fill in a value");
    expect(req.config?.responseMimeType).toBe("application/json");
    const schema = req.config?.responseJsonSchema as { $schema?: string; properties: Record<string, unknown>; required: string[] };
    expect(schema.$schema).toBeUndefined();
    expect(Object.keys(schema.properties)).toEqual(expect.arrayContaining(["readable", "teams"]));
  });

  test("a free-tier rate limit asks the manager to try again in a minute", async () => {
    const { client } = fakeClient(async () => {
      throw new ApiError({ message: "RESOURCE_EXHAUSTED", status: 429 });
    });
    const read = geminiAdapter(client, noWait()).read(page);
    await expect(read).rejects.toThrow(OcrServiceError);
    await expect(read).rejects.toThrow("The free Gemini reader is busy or has reached its limit. Try again in a minute.");
  });

  test("a refused key and other API failures are clear service errors", async () => {
    const refused = fakeClient(async () => {
      throw new ApiError({ message: "PERMISSION_DENIED", status: 403 });
    });
    await expect(geminiAdapter(refused.client, noWait()).read(page)).rejects.toThrow("The Gemini API key was refused.");
    const down = fakeClient(async () => {
      throw new ApiError({ message: "INTERNAL", status: 500 });
    });
    await expect(geminiAdapter(down.client, noWait()).read(page)).rejects.toThrow("The Gemini reader failed (500).");
    // Other errors are not retried
    expect(down.calls).toHaveLength(1);
    const offline = fakeClient(async () => {
      throw new TypeError("fetch failed");
    });
    await expect(geminiAdapter(offline.client, noWait()).read(page)).rejects.toThrow("could not be reached");
  });

  test("a blocked or declined page is a service error; a cut-off or malformed answer is unreadable", async () => {
    const blocked = fakeClient(async () => reply("", { promptFeedback: { blockReason: "OTHER" } }));
    await expect(geminiAdapter(blocked.client, noWait()).read(page)).rejects.toThrow(OcrServiceError);
    const safety = fakeClient(async () => reply("", { candidates: [{ finishReason: "SAFETY" }] }));
    await expect(geminiAdapter(safety.client, noWait()).read(page)).rejects.toThrow("declined");
    const cut = fakeClient(async () => reply('{"readable": true, "teams": [', { candidates: [{ finishReason: "MAX_TOKENS" }] }));
    await expect(geminiAdapter(cut.client, noWait()).read(page)).rejects.toThrow(OcrUnreadableError);
    const notJson = fakeClient(async () => reply("Here is the table: ..."));
    await expect(geminiAdapter(notJson.client, noWait()).read(page)).rejects.toThrow(OcrUnreadableError);
    const wrongShape = fakeClient(async () => reply(JSON.stringify({ readable: true, teams: "two" })));
    await expect(geminiAdapter(wrongShape.client, noWait()).read(page)).rejects.toThrow(OcrUnreadableError);
  });

  test("a page the model says is unreadable is reported as unreadable", async () => {
    const { client } = fakeClient(async () => reply(JSON.stringify({ ...PAGE_1, readable: false, problem: "The photo is blurred.", teams: [] })));
    await expect(geminiAdapter(client, noWait()).read(page)).rejects.toThrow(new OcrUnreadableError("The photo is blurred."));
  });

  test("without GEMINI_API_KEY it says it is not set up, and calls nothing", async () => {
    const before = process.env.GEMINI_API_KEY;
    delete process.env.GEMINI_API_KEY;
    await expect(geminiAdapter().read(page)).rejects.toThrow("not set up");
    if (before !== undefined) process.env.GEMINI_API_KEY = before;
  });
});

describe("choosing Gemini", () => {
  test("OCR_PROVIDER=gemini picks the Gemini reader", () => {
    expect(ocrProvider("gemini")).toBe("gemini");
    expect(ocrProvider(" Gemini ")).toBe("gemini");
    const before = process.env.OCR_PROVIDER;
    process.env.OCR_PROVIDER = "gemini";
    setOcrAdapter(null);
    expect(getOcrAdapter().version).toBe(`gemini/1 ${GEMINI_MODEL}`);
    if (before === undefined) delete process.env.OCR_PROVIDER;
    else process.env.OCR_PROVIDER = before;
    setOcrAdapter(null);
  });
});

describe("Gemini when Google is busy", () => {
  // Answers each call in turn: a status number throws that error, "ok" returns the page
  function scripted(answers: (number | "ok")[]) {
    const models: string[] = [];
    const client: GeminiClient = {
      models: {
        generateContent: async (params) => {
          models.push(params.model);
          const next = answers.shift();
          if (next === undefined) throw new Error("the test gave no answer for this call");
          if (next === "ok") return reply(JSON.stringify(PAGE_1));
          throw new ApiError({ message: `{"error":{"code":${next},"message":"Google says ${next}","status":"X"}}`, status: next });
        },
      },
    };
    return { client, models };
  }

  test("503 then 503 then success: retried after about 2 and 5 seconds, no fallback", async () => {
    const { client, models } = scripted([503, 503, "ok"]);
    const wait = noWait();
    const sheet = await geminiAdapter(client, wait).read(page);
    expect(sheet.teams[0].name).toBe("DAR CITY");
    expect(sheet.readBy).toBeUndefined();
    expect(models).toEqual([GEMINI_MODEL, GEMINI_MODEL, GEMINI_MODEL]);
    expect(wait.sleep.mock.calls.map((c) => c[0])).toEqual([2000, 5000]);
  });

  test("a rate limit (429) is retried too", async () => {
    const { client, models } = scripted([429, "ok"]);
    await geminiAdapter(client, noWait()).read(page);
    expect(models).toHaveLength(2);
  });

  test("retries up to 3 times with waits of 2, 5 and 10 seconds", () => {
    expect(GEMINI_RETRY_WAITS_MS).toEqual([2000, 5000, 10000]);
  });

  test("still 503 after the retries: the fallback model reads the page, and is recorded", async () => {
    const { client, models } = scripted([503, 503, 503, 503, "ok"]);
    const wait = noWait();
    const sheet = await geminiAdapter(client, wait).read(page);
    expect(models).toEqual([GEMINI_MODEL, GEMINI_MODEL, GEMINI_MODEL, GEMINI_MODEL, GEMINI_FALLBACK_MODEL]);
    expect(wait.sleep.mock.calls.map((c) => c[0])).toEqual([2000, 5000, 10000]);
    expect(sheet.readBy).toBe(`gemini/1 ${GEMINI_FALLBACK_MODEL}`);
    expect(GEMINI_FALLBACK_MODEL).not.toBe(GEMINI_MODEL);
    expect(GEMINI_FALLBACK_MODEL).toMatch(/flash-lite/);
  });

  test("the parse step saves the fallback model as the parser version", async () => {
    const { client } = scripted([503, 503, 503, 503, "ok"]);
    const bytes = new TextEncoder().encode("%PDF test");
    const hash = createHash("sha256").update(bytes).digest("hex");
    const supabase = { storage: { from: () => ({ download: async () => ({ data: new Blob([bytes as BlobPart]), error: null }) }) } } as unknown as SupabaseClient;
    const render = async () => ({ pages: 1, width: 1, height: 1, jpeg: Buffer.from("j"), pixels: { data: new Uint8ClampedArray(4), width: 1, height: 1 } });
    const result = await parseStoredPage(uploadPath("11111111-1111-1111-1111-111111111111", "22222222-2222-2222-2222-222222222222", hash), {
      supabase,
      adapter: geminiAdapter(client, noWait()),
      render,
    });
    expect(result).toMatchObject({ ok: true, parserVersion: `gemini/1 ${GEMINI_FALLBACK_MODEL}`, extraction: "ocr_vision" });
    expect(result.ok && "readBy" in result.sheet).toBe(false);
  });

  test("main and fallback both busy: the busy message, offering manual entry", async () => {
    const { client, models } = scripted([503, 503, 503, 503, 503]);
    await expect(geminiAdapter(client, noWait()).read(page)).rejects.toThrow(GEMINI_MESSAGES.busy);
    expect(GEMINI_MESSAGES.busy).toBe("Google's free reader is busy right now. Try again in a minute or type it by hand.");
    expect(models).toHaveLength(5);
  });

  test("a rate limit that lasts through the retries keeps the rate-limit message, without the fallback", async () => {
    const { client, models } = scripted([429, 429, 429, 429]);
    await expect(geminiAdapter(client, noWait()).read(page)).rejects.toThrow(GEMINI_MESSAGES.rateLimit);
    expect(models).toEqual([GEMINI_MODEL, GEMINI_MODEL, GEMINI_MODEL, GEMINI_MODEL]);
  });

  test("the fallback hitting a rate limit gives the rate-limit message", async () => {
    const { client } = scripted([503, 503, 503, 503, 429]);
    await expect(geminiAdapter(client, noWait()).read(page)).rejects.toThrow(GEMINI_MESSAGES.rateLimit);
  });

  test("Google's error body goes to the server log, for every failed try", async () => {
    const log = console.error as jest.Mock;
    const { client } = scripted([503, 503, 503, 503, 503]);
    await expect(geminiAdapter(client, noWait()).read(page)).rejects.toThrow();
    const lines = log.mock.calls.map((c) => String(c[0]));
    expect(lines).toHaveLength(5);
    expect(lines[0]).toBe(`[gemini] ${GEMINI_MODEL} attempt 1 failed (503): {"error":{"code":503,"message":"Google says 503","status":"X"}}`);
    expect(lines[4]).toContain(`${GEMINI_FALLBACK_MODEL} attempt 1 failed (503)`);
  });

  test("the log never contains the API key or the page image", async () => {
    const before = process.env.GEMINI_API_KEY;
    process.env.GEMINI_API_KEY = "AIzaSyTESTKEY000000000000000000000000";
    const image = Buffer.alloc(3000, 7).toString("base64");
    const client: GeminiClient = {
      models: {
        generateContent: async () => {
          throw new ApiError({ message: `bad request for key=${process.env.GEMINI_API_KEY} with data ${image}`, status: 400 });
        },
      },
    };
    await expect(geminiAdapter(client, noWait()).read(page)).rejects.toThrow("failed (400)");
    const logged = (console.error as jest.Mock).mock.calls.map((c) => String(c[0])).join("\n");
    expect(logged).toContain("[redacted key]");
    expect(logged).toContain("[long data removed]");
    expect(logged).not.toContain("AIzaSyTESTKEY");
    expect(logged).not.toContain(image.slice(0, 200));
    if (before === undefined) delete process.env.GEMINI_API_KEY;
    else process.env.GEMINI_API_KEY = before;
  });

  test("redaction leaves ordinary error text alone", () => {
    expect(redactGeminiError('{"error":{"code":503,"message":"The model is overloaded."}}')).toBe('{"error":{"code":503,"message":"The model is overloaded."}}');
  });
});
