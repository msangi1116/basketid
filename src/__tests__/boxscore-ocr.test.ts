/**
 * @jest-environment node
 */
import type { Word } from "@/lib/boxscore-tesseract";

// Real Tesseract never runs in Jest: recognizeWords and prepareImage are replaced with fakes.
const fakeWords: { value: Word[] } = { value: [] };
jest.mock("@/lib/boxscore-tesseract", () => {
  const actual = jest.requireActual("@/lib/boxscore-tesseract");
  return {
    ...actual,
    prepareImage: jest.fn(async () => Buffer.from("png")),
    recognizeWords: jest.fn(async () => fakeWords.value),
  };
});

import { OcrServiceError, OcrUnreadableError, getOcrAdapter, ocrProvider, setOcrAdapter, tesseractAdapter } from "@/lib/boxscore-ocr";
import { recognizeWords } from "@/lib/boxscore-tesseract";

const page = { data: Buffer.from("jpeg"), mediaType: "image/jpeg" as const, pixels: { data: new Uint8ClampedArray(4), width: 1, height: 1 } };
const w = (text: string, x: number, y: number): Word => ({ text, left: x - 10, top: y, width: 20, height: 30, conf: 90 });
const HEAD = ["No", "Name", "Min", "FG", "2P", "3P", "FT", "OR", "DR", "TOT", "AS", "TO", "ST", "BS", "PF", "FD", "+/-", "EF", "PTS"];
const xs = HEAD.map((_, i) => (i < 2 ? 140 + i * 120 : 760 + (i - 2) * 95));
const table = (y: number, team: string) => [
  w(team, 300, y),
  ...HEAD.map((h, i) => w(h, xs[i], y + 70)),
  w("4", xs[0], y + 130),
  w("Asha", xs[1], y + 130),
  w("40:00", xs[2], y + 130),
  w("19", xs[18], y + 130),
];

describe("choosing the reader with OCR_PROVIDER", () => {
  test("unset or 'tesseract' gives the free reader; 'anthropic' the vision API", () => {
    expect(ocrProvider(undefined)).toBe("tesseract");
    expect(ocrProvider("")).toBe("tesseract");
    expect(ocrProvider(" Tesseract ")).toBe("tesseract");
    expect(ocrProvider("anthropic")).toBe("anthropic");
  });
  test("anything else is a clear setup error", () => {
    expect(() => ocrProvider("google")).toThrow(OcrServiceError);
    expect(() => ocrProvider("openai")).toThrow('OCR_PROVIDER must be "tesseract", "gemini" or "anthropic".');
  });
  test("the default adapter is Tesseract", () => {
    const before = process.env.OCR_PROVIDER;
    delete process.env.OCR_PROVIDER;
    setOcrAdapter(null);
    expect(getOcrAdapter().extraction).toBe("ocr_tesseract");
    process.env.OCR_PROVIDER = "anthropic";
    setOcrAdapter(null);
    expect(getOcrAdapter().extraction).toBe("ocr_vision");
    if (before === undefined) delete process.env.OCR_PROVIDER;
    else process.env.OCR_PROVIDER = before;
    setOcrAdapter(null);
  });
});

describe("Tesseract adapter", () => {
  test("marks its reads ocr_tesseract and returns text cells, empty where nothing was read", async () => {
    fakeWords.value = [...table(300, "VEINS"), ...table(700, "DAR")];
    const adapter = tesseractAdapter();
    expect(adapter.extraction).toBe("ocr_tesseract");
    expect(adapter.version).toMatch(/^tesseract\.js\/7\.0\.0/);
    const sheet = await adapter.read(page);
    expect(sheet.teams[0].rows[0]).toMatchObject({ no: "4", name: "Asha", min: "40:00", pts: "19", fg: "", reb: "" });
    expect(recognizeWords).toHaveBeenCalled();
  });

  test("no tables found: unreadable, so the page offers manual entry", async () => {
    fakeWords.value = [w("blurred", 100, 100)];
    await expect(tesseractAdapter().read(page)).rejects.toThrow(OcrUnreadableError);
  });

  test("without the page's pixels it can't run", async () => {
    await expect(tesseractAdapter().read({ data: Buffer.from("jpeg"), mediaType: "image/jpeg" })).rejects.toThrow(OcrServiceError);
  });

  test("Tesseract itself failing is a service error", async () => {
    (recognizeWords as jest.Mock).mockRejectedValueOnce(new Error("wasm failed"));
    await expect(tesseractAdapter().read(page)).rejects.toThrow(OcrServiceError);
  });
});
