/**
 * @jest-environment node
 */
import { ApiError, type GenerateContentParameters, type GenerateContentResponse } from "@google/genai";
import { GEMINI_MODEL, OcrServiceError, OcrUnreadableError, geminiAdapter, getOcrAdapter, ocrProvider, setOcrAdapter, type GeminiClient } from "@/lib/boxscore-ocr";
import { SUBMITTABLE_EXTRACTIONS, sheetToDraft } from "@/lib/boxscore-sheet";
import { PAGE_1 } from "./fixtures/veins-sample-sheets";

// The Gemini reader with a fake Gemini client: no real API call is ever made in Jest.

const page = { data: Buffer.from("fake jpeg bytes"), mediaType: "image/jpeg" as const };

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
    const adapter = geminiAdapter(client);
    expect(adapter.extraction).toBe("ocr_vision");
    expect(SUBMITTABLE_EXTRACTIONS).toContain(adapter.extraction);
    expect(adapter.version).toBe(`gemini/1 ${GEMINI_MODEL}`);
    expect(await adapter.read(page)).toEqual(sheetToDraft(PAGE_1));
  });

  test("sends the page image, the box score instructions and a strict JSON schema to the Flash model", async () => {
    const { client, calls } = fakeClient(async () => reply(JSON.stringify(PAGE_1)));
    await geminiAdapter(client).read(page);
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
    const read = geminiAdapter(client).read(page);
    await expect(read).rejects.toThrow(OcrServiceError);
    await expect(read).rejects.toThrow("The free Gemini reader is busy or has reached its limit. Try again in a minute.");
  });

  test("a refused key and other API failures are clear service errors", async () => {
    const refused = fakeClient(async () => {
      throw new ApiError({ message: "PERMISSION_DENIED", status: 403 });
    });
    await expect(geminiAdapter(refused.client).read(page)).rejects.toThrow("The Gemini API key was refused.");
    const down = fakeClient(async () => {
      throw new ApiError({ message: "UNAVAILABLE", status: 503 });
    });
    await expect(geminiAdapter(down.client).read(page)).rejects.toThrow("The Gemini reader failed (503).");
    const offline = fakeClient(async () => {
      throw new TypeError("fetch failed");
    });
    await expect(geminiAdapter(offline.client).read(page)).rejects.toThrow("could not be reached");
  });

  test("a blocked or declined page is a service error; a cut-off or malformed answer is unreadable", async () => {
    const blocked = fakeClient(async () => reply("", { promptFeedback: { blockReason: "OTHER" } }));
    await expect(geminiAdapter(blocked.client).read(page)).rejects.toThrow(OcrServiceError);
    const safety = fakeClient(async () => reply("", { candidates: [{ finishReason: "SAFETY" }] }));
    await expect(geminiAdapter(safety.client).read(page)).rejects.toThrow("declined");
    const cut = fakeClient(async () => reply('{"readable": true, "teams": [', { candidates: [{ finishReason: "MAX_TOKENS" }] }));
    await expect(geminiAdapter(cut.client).read(page)).rejects.toThrow(OcrUnreadableError);
    const notJson = fakeClient(async () => reply("Here is the table: ..."));
    await expect(geminiAdapter(notJson.client).read(page)).rejects.toThrow(OcrUnreadableError);
    const wrongShape = fakeClient(async () => reply(JSON.stringify({ readable: true, teams: "two" })));
    await expect(geminiAdapter(wrongShape.client).read(page)).rejects.toThrow(OcrUnreadableError);
  });

  test("a page the model says is unreadable is reported as unreadable", async () => {
    const { client } = fakeClient(async () => reply(JSON.stringify({ ...PAGE_1, readable: false, problem: "The photo is blurred.", teams: [] })));
    await expect(geminiAdapter(client).read(page)).rejects.toThrow(new OcrUnreadableError("The photo is blurred."));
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
