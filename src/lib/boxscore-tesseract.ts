// Free text recognition (Tesseract) for photographed Genius Sports FIBA box scores. Server only.
//
// Tesseract reads words and where they are; it does not understand tables. So this file:
//   1. makes the page easier to read (greyscale, stronger contrast, twice the size),
//   2. asks Tesseract for every word with its box (TSV output),
//   3. groups words into lines by their height on the page,
//   4. finds the two header lines ("No Name Min FG 2P 3P FT OR DR TOT AS TO ST BS PF FD +/- EF PTS"),
//   5. puts each word under the header column it sits below.
// A cell with no word under it stays empty. Nothing is guessed or corrected: the manager checks every row.
//
// Imports only packages and types from other project files (types disappear when the file runs), so
// scripts/try-ocr.mjs can load this file with plain Node.

import { createCanvas } from "@napi-rs/canvas";
import type { DraftSheet, DraftTeam, SheetRowText, SheetTotalsText } from "./boxscore-sheet";

export class TableNotFoundError extends Error {}

// line: Tesseract's own line id ("block.paragraph.line") when known. Tesseract finds lines allowing for a
// tilted photo, which grouping by height alone can't do across a whole page.
export type Word = { text: string; left: number; top: number; width: number; height: number; conf: number; line?: string };
type Line = { words: Word[]; y: number };

// ---------- 2. Tesseract's TSV output ----------

// Columns: level page_num block_num par_num line_num word_num left top width height conf text. Level 5 = one word.
export function parseTsv(tsv: string): Word[] {
  const words: Word[] = [];
  for (const raw of tsv.split(/\r?\n/)) {
    const f = raw.split("\t");
    if (f.length < 12 || f[0] !== "5") continue;
    const text = f.slice(11).join("\t").trim();
    if (!text) continue;
    words.push({ text, left: +f[6], top: +f[7], width: +f[8], height: +f[9], conf: +f[10], line: `${f[2]}.${f[3]}.${f[4]}` });
  }
  return words;
}

// ---------- 3. lines ----------

const centreY = (w: Word) => w.top + w.height / 2;
const centreX = (w: Word) => w.left + w.width / 2;
const median = (xs: number[]) => {
  const s = [...xs].sort((a, b) => a - b);
  return s.length ? s[Math.floor(s.length / 2)] : 0;
};

// Words whose middles are within 70% of a typical word height belong to the same line (generous, for slightly tilted photos)
export function groupLines(words: Word[]): Line[] {
  // Tesseract's own lines when every word has one
  if (words.length && words.every((w) => w.line)) {
    const byId = new Map<string, Word[]>();
    for (const w of words) byId.set(w.line!, [...(byId.get(w.line!) ?? []), w]);
    return [...byId.values()]
      .map((ws) => ({ words: ws.sort((a, b) => a.left - b.left), y: ws.reduce((t, x) => t + centreY(x), 0) / ws.length }))
      .sort((a, b) => a.y - b.y);
  }
  const h = median(words.map((w) => w.height)) || 10;
  const tolerance = 0.7 * h;
  const lines: Line[] = [];
  for (const w of [...words].sort((a, b) => centreY(a) - centreY(b))) {
    const y = centreY(w);
    const line = lines.find((l) => Math.abs(l.y - y) <= tolerance);
    if (line) {
      line.words.push(w);
      line.y = line.words.reduce((s, x) => s + centreY(x), 0) / line.words.length;
    } else lines.push({ words: [w], y });
  }
  for (const l of lines) l.words.sort((a, b) => a.left - b.left);
  return lines.sort((a, b) => a.y - b.y);
}

// ---------- 4. header lines and column positions ----------

type Key = "no" | "name" | "min" | keyof Omit<SheetTotalsText, "min">;

// In the order they appear on a Genius Sports sheet, with the spellings Tesseract tends to produce
const COLUMNS: { key: Key; labels: string[] }[] = [
  { key: "no", labels: ["NO", "NO.", "#"] },
  { key: "name", labels: ["NAME", "PLAYER"] },
  { key: "min", labels: ["MIN", "MINS", "MIN."] },
  { key: "fg", labels: ["FG", "FGM/A", "FGM-A"] },
  { key: "two", labels: ["2P", "2PM/A", "2PT", "2PTS"] },
  { key: "three", labels: ["3P", "3PM/A", "3PT", "3PTS"] },
  { key: "ft", labels: ["FT", "FTM/A"] },
  { key: "oreb", labels: ["OR", "OREB"] },
  { key: "dreb", labels: ["DR", "DREB"] },
  { key: "reb", labels: ["TOT", "REB"] },
  { key: "ast", labels: ["AS", "AST"] },
  { key: "to", labels: ["TO"] },
  { key: "stl", labels: ["ST", "STL"] },
  { key: "blk", labels: ["BS", "BLK"] },
  { key: "pf", labels: ["PF"] },
  { key: "fd", labels: ["FD"] },
  { key: "plus_minus", labels: ["+/-", "+/", "+-", "+/—", "+/–", "+/=", "±"] },
  { key: "eff", labels: ["EF", "EFF"] },
  { key: "pts", labels: ["PTS", "PTS."] },
];
const STAT_KEYS = COLUMNS.map((c) => c.key).filter((k) => k !== "no" && k !== "name") as (keyof SheetTotalsText)[];

const label = (t: string) => t.toUpperCase().replace(/[|,:;.]+$/, "").replace(/^[|]+/, "");

// The real Genius Sports sheet has a two-row header: group names on top ("Field Goals", "2 Points",
// "3 Points", "Free Throws", "Rebounds", "Fouls") with No, Name, Min, AS, TO, ST, BS, +/-, EF, PTS,
// and below them "M/A %" four times, "OR DR TOT" and "PF FD". The "%" columns are not stored.
const MA_LABELS = ["M/A", "MA", "M/4", "WA", "W/A", "MIA", "N/A", "M/IA", "MA."];
const PCT_LABELS = ["%", "9%", "%.", "Y%"];
const SUB_LABELS: Partial<Record<Key, string[]>> = { oreb: ["OR"], dreb: ["DR"], reb: ["TOT"], pf: ["PF"], fd: ["FD"] };

export type Layout = {
  cols: Map<Key, number>;
  // Middles of the "%" columns: words under them are dropped
  ignore: number[];
  // Line indexes of the first and last header rows; player rows start after the last one
  firstHeaderLine: number;
  lastHeaderLine: number;
};

function topHeader(line: Line): Map<Key, number> | null {
  const found = new Map<Key, number>();
  for (const w of line.words) {
    const t = label(w.text);
    const col = COLUMNS.find((c) => !found.has(c.key) && c.labels.includes(t));
    if (col) found.set(col.key, centreX(w));
  }
  // A real header has the anchors either side of the numbers and several other labels
  if (found.size < 6 || !found.has("min") || !found.has("pts")) return null;
  return found;
}

// The second header row, if there is one: positions of M/A, %, OR, DR, TOT, PF, FD
function subHeader(line: Line | undefined) {
  if (!line) return null;
  const ma: number[] = [];
  const pct: number[] = [];
  const named = new Map<Key, number>();
  for (const w of line.words) {
    const t = label(w.text);
    if (MA_LABELS.includes(t)) ma.push(centreX(w));
    else if (PCT_LABELS.includes(t)) pct.push(centreX(w));
    else {
      const key = (Object.keys(SUB_LABELS) as Key[]).find((k) => !named.has(k) && SUB_LABELS[k]!.includes(t));
      if (key) named.set(key, centreX(w));
    }
  }
  return ma.length + pct.length + named.size >= 3 ? { ma: ma.sort((a, b) => a - b), pct: pct.sort((a, b) => a - b), named } : null;
}

export function findLayouts(lines: Line[]): Layout[] {
  const layouts: Layout[] = [];
  for (let i = 0; i < lines.length; i++) {
    const top = topHeader(lines[i]);
    if (!top) continue;
    const sub = subHeader(lines[i + 1]);
    const found = new Map(top);
    let ignore: number[] = [];
    if (sub) {
      for (const [k, x] of sub.named) found.set(k, x);
      // Only trust the M/A positions when all four were read; otherwise the gaps are filled in below
      if (sub.ma.length === 4) {
        (["fg", "two", "three", "ft"] as const).forEach((k, j) => found.set(k, sub.ma[j]));
        // Each "%" sits right of its M/A, about halfway to the next group
        const nextX = [sub.ma[1], sub.ma[2], sub.ma[3], found.get("oreb") ?? sub.ma[3] + (sub.ma[3] - sub.ma[2])];
        ignore = sub.pct.length === 4 ? sub.pct : sub.ma.map((x, j) => x + (nextX[j] - x) / 2);
      } else ignore = sub.pct;
    }
    layouts.push({ cols: fillColumns(found), ignore, firstHeaderLine: i, lastHeaderLine: sub ? i + 1 : i });
    if (sub) i++;
  }
  return layouts;
}

// Columns Tesseract missed in the header are placed between the neighbours it did find
function fillColumns(found: Map<Key, number>): Map<Key, number> {
  const known = COLUMNS.map((c, i) => ({ i, x: found.get(c.key) })).filter((k) => k.x !== undefined) as { i: number; x: number }[];
  const out = new Map<Key, number>();
  COLUMNS.forEach((c, i) => {
    const x = found.get(c.key);
    if (x !== undefined) return out.set(c.key, x);
    const before = [...known].reverse().find((k) => k.i < i);
    const after = known.find((k) => k.i > i);
    if (before && after) out.set(c.key, before.x + ((after.x - before.x) * (i - before.i)) / (after.i - before.i));
    else if (before) {
      const step = known.length > 1 ? (known[known.length - 1].x - known[0].x) / (known[known.length - 1].i - known[0].i) : 40;
      out.set(c.key, before.x + step * (i - before.i));
    } else if (after) out.set(c.key, after.x - 40 * (after.i - i));
  });
  return out;
}

// ---------- 5. rows ----------

// "Did not play" and similar rows are left out
const SKIP_LINE = /\b(DNP|DND|NWT)\b|did not play/i;
const JERSEY = /^\*?\d{1,2}\*?$/;

function cellsFor(words: Word[], { cols, ignore }: Layout): Partial<Record<keyof SheetTotalsText, string>> {
  const out: Partial<Record<keyof SheetTotalsText, string>> = {};
  const xs: { k: keyof SheetTotalsText | null; x: number }[] = [...STAT_KEYS.map((k) => ({ k, x: cols.get(k)! })), ...ignore.map((x) => ({ k: null, x }))];
  for (const w of words) {
    const cx = centreX(w);
    const nearest = xs.reduce((best, c) => (Math.abs(c.x - cx) < Math.abs(best.x - cx) ? c : best));
    // Under a "%" column: not stored
    if (!nearest.k) continue;
    // Pieces of one cell ("5/" and "11") are joined without a space
    out[nearest.k] = (out[nearest.k] ?? "") + w.text;
  }
  return out;
}

const emptyTotals = (): SheetTotalsText => Object.fromEntries(STAT_KEYS.map((k) => [k, ""])) as SheetTotalsText;

function readRow(line: Line, layout: Layout): SheetRowText | null {
  const minX = layout.cols.get("min")!;
  const fgX = layout.cols.get("fg")!;
  // Words left of halfway between Min and FG belong to No and Name; the rest are numbers
  const split = minX - (fgX - minX) / 2;
  const left = line.words.filter((w) => centreX(w) < split);
  const right = line.words.filter((w) => centreX(w) >= split);
  if (left.length === 0 || SKIP_LINE.test(line.words.map((w) => w.text).join(" "))) return null;

  let starter = false;
  const noParts: string[] = [];
  const nameParts: string[] = [];
  for (const w of left) {
    if (w.text === "*") starter = true;
    else if (nameParts.length === 0 && JERSEY.test(w.text)) {
      if (w.text.includes("*")) starter = true;
      noParts.push(w.text.replace(/\*/g, ""));
    } else nameParts.push(w.text);
  }
  // A row starts with a jersey number; anything else (Team/Coach, legend, headings) is not a player row
  if (noParts.length === 0) return null;

  let captain = false;
  let name = nameParts.join(" ");
  if (/\*/.test(name)) {
    starter = true;
    name = name.replace(/\*/g, " ");
  }
  // Only the printed "(C)" mark counts; a name ending in the letter C is not guessed to be the captain
  if (/\(C\)/.test(name)) {
    captain = true;
    name = name.replace(/\(C\)/, " ");
  }
  name = name.replace(/\s+/g, " ").trim();

  return { ...emptyTotals(), ...cellsFor(right, layout), no: noParts.join(""), name, starter, captain };
}

function readTotals(line: Line, layout: Layout): SheetTotalsText {
  const minX = layout.cols.get("min")!;
  const fgX = layout.cols.get("fg")!;
  const split = minX - (fgX - minX) / 2;
  return { ...emptyTotals(), ...cellsFor(line.words.filter((w) => centreX(w) >= split), layout) };
}

// The team's name is the nearest line above its header with some letters, e.g. "VEINS BC (VEI)"
function teamName(lines: Line[], headerIndex: number, fallback: string) {
  for (let i = headerIndex - 1; i >= Math.max(0, headerIndex - 4); i--) {
    const text = lines[i].words.map((w) => w.text).join(" ");
    // Skip the column-group line ("Field Goals 2 Points ... Rebounds Fouls") between the name and the header
    if (!/[A-Za-z]{2}/.test(text) || /\b(goals|points|throws|rebounds|fouls)\b/i.test(text)) continue;
    const beforeCoach = text.split(/\bcoach\b/i)[0].trim();
    const abbreviation = /\(([A-Z0-9]{2,5})\)/.exec(beforeCoach)?.[1] ?? null;
    const name = beforeCoach.replace(/\([A-Z0-9]{2,5}\)/, "").trim();
    if (name) return { name, abbreviation };
  }
  return { name: fallback, abbreviation: null };
}

export function rebuildSheet(words: Word[]): DraftSheet {
  const lines = groupLines(words);
  const headers = findLayouts(lines);
  if (headers.length < 2) throw new TableNotFoundError(`Found ${headers.length} of the 2 team tables. The photo may be blurred, tilted or cut off.`);

  const teams: DraftTeam[] = headers.slice(0, 2).map((h, t) => {
    const end = t === 0 ? headers[1].firstHeaderLine : lines.length;
    const rows: SheetRowText[] = [];
    let totals = emptyTotals();
    for (let i = h.lastHeaderLine + 1; i < end; i++) {
      const first = lines[i].words[0]?.text ?? "";
      if (/^totals?$/i.test(first)) {
        totals = readTotals(lines[i], h);
        break; // the legend follows
      }
      const row = readRow(lines[i], h);
      if (row) rows.push(row);
    }
    return { ...teamName(lines, h.firstHeaderLine, `Team ${t + 1}`), quarter_scores: [], rows, totals };
  });

  if (teams.some((t) => t.rows.length === 0)) throw new TableNotFoundError("A team table was found but no player rows could be read.");
  return { game_number: null, date: null, venue: null, teams };
}

// ---------- 1. image clean-up, and running Tesseract ----------

export type Pixels = { data: Uint8ClampedArray; width: number; height: number };

// Greyscale and stronger contrast, one byte per pixel. A scanned sheet is mostly paper, so the paper
// shade (the median) becomes white and the darkest ink (the darkest 0.5%) becomes black, with everything
// between spread out evenly. (Cutting at fixed percentages both ends would turn grey paper into ink.)
export function greyAndStretch({ data, width, height }: Pixels): Uint8ClampedArray {
  const grey = new Uint8ClampedArray(width * height);
  const hist = new Array<number>(256).fill(0);
  for (let p = 0, i = 0; p < grey.length; p++, i += 4) {
    const g = Math.round(0.299 * data[i] + 0.587 * data[i + 1] + 0.114 * data[i + 2]);
    grey[p] = g;
    hist[g]++;
  }
  const at = (share: number) => {
    let v = 0;
    for (let acc = hist[0]; v < 255 && acc < grey.length * share; acc += hist[++v]);
    return v;
  };
  let ink = at(0.005);
  let paper = at(0.5);
  // Too little difference to stretch safely (an almost blank or very faint page): leave the shades as they are
  if (paper - ink < 40) {
    ink = 0;
    paper = 255;
  }
  const range = paper - ink;
  for (let p = 0; p < grey.length; p++) grey[p] = ((grey[p] - ink) * 255) / range;
  return grey;
}

// Enlarge a greyscale image with bilinear smoothing (Tesseract reads small print better when it is bigger)
export function enlarge(grey: Uint8ClampedArray, width: number, height: number, scale: number) {
  const W = Math.round(width * scale);
  const H = Math.round(height * scale);
  const out = new Uint8ClampedArray(W * H);
  for (let y = 0; y < H; y++) {
    const sy = Math.min(height - 1, Math.max(0, (y + 0.5) / scale - 0.5));
    const y0 = Math.floor(sy);
    const y1 = Math.min(height - 1, y0 + 1);
    const fy = sy - y0;
    for (let x = 0; x < W; x++) {
      const sx = Math.min(width - 1, Math.max(0, (x + 0.5) / scale - 0.5));
      const x0 = Math.floor(sx);
      const x1 = Math.min(width - 1, x0 + 1);
      const fx = sx - x0;
      const top = grey[y0 * width + x0] * (1 - fx) + grey[y0 * width + x1] * fx;
      const bottom = grey[y1 * width + x0] * (1 - fx) + grey[y1 * width + x1] * fx;
      out[y * W + x] = top * (1 - fy) + bottom * fy;
    }
  }
  return { grey: out, width: W, height: H };
}

// Erases the table's ruled lines, which Tesseract otherwise reads as "l", "I" or "J" inside the cells.
// A line is a straight dark run longer than minRun (4% of the page: far longer than any letter stroke).
// A pixel continues a run when it, or its neighbour one pixel across, is dark, so slightly tilted lines
// in a phone photo still count. Works in place.
export function removeLines(grey: Uint8ClampedArray, width: number, height: number, minRun = Math.round(Math.min(width, height) * 0.04)) {
  const DARK = 140;
  const dark = (x: number, y: number) => grey[y * width + x] < DARK;
  const mask = new Uint8Array(width * height);
  for (let y = 0; y < height; y++) {
    let start = -1;
    for (let x = 0; x <= width; x++) {
      const d = x < width && (dark(x, y) || (y > 0 && dark(x, y - 1)) || (y < height - 1 && dark(x, y + 1)));
      if (d) {
        if (start < 0) start = x;
      } else if (start >= 0) {
        if (x - start >= minRun) for (let k = start; k < x; k++) mask[y * width + k] = 1;
        start = -1;
      }
    }
  }
  for (let x = 0; x < width; x++) {
    let start = -1;
    for (let y = 0; y <= height; y++) {
      const d = y < height && (dark(x, y) || (x > 0 && dark(x - 1, y)) || (x < width - 1 && dark(x + 1, y)));
      if (d) {
        if (start < 0) start = y;
      } else if (start >= 0) {
        if (y - start >= minRun) for (let k = start; k < y; k++) mask[k * width + x] = 1;
        start = -1;
      }
    }
  }
  for (let p = 0; p < mask.length; p++) if (mask[p]) grey[p] = 255;
}

// The page as Tesseract reads it: greyscale, stronger contrast, twice the size, ruled lines removed, saved as PNG.
// Works on raw pixels and only uses the canvas to save the PNG (decoding images inside the
// bundled server is unreliable).
export async function prepareImage(pixels: Pixels, scale = 2): Promise<Buffer> {
  const big = enlarge(greyAndStretch(pixels), pixels.width, pixels.height, scale);
  removeLines(big.grey, big.width, big.height);
  const canvas = createCanvas(big.width, big.height);
  const ctx = canvas.getContext("2d");
  const image = ctx.getImageData(0, 0, big.width, big.height);
  for (let p = 0, i = 0; p < big.grey.length; p++, i += 4) {
    image.data[i] = image.data[i + 1] = image.data[i + 2] = big.grey[p];
    image.data[i + 3] = 255;
  }
  ctx.putImageData(image, 0, 0);
  return canvas.encode("png");
}

export type TesseractOptions = {
  // Folder holding eng.traineddata.gz (from the @tesseract.js-data/eng package), so nothing is downloaded at run time
  langPath: string;
  // Tesseract page segmentation mode. 6 = one uniform block of text, which read table cells best in testing
  psm?: number;
  // Only these characters can be read, so stray marks don't turn into symbols like "®" or "§"
  whitelist?: string | null;
};

export const DEFAULT_WHITELIST = "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789/:+-*().,'& ";

export async function recognizeWords(image: Buffer, { langPath, psm = 6, whitelist = DEFAULT_WHITELIST }: TesseractOptions): Promise<Word[]> {
  const { createWorker } = await import("tesseract.js");
  const worker = await createWorker("eng", 1, { langPath, cacheMethod: "none", gzip: true });
  try {
    await worker.setParameters({
      tessedit_pageseg_mode: String(psm) as never,
      preserve_interword_spaces: "1",
      ...(whitelist ? { tessedit_char_whitelist: whitelist } : {}),
    });
    const { data } = await worker.recognize(image, {}, { tsv: true });
    return parseTsv(data.tsv ?? "");
  } finally {
    await worker.terminate();
  }
}
