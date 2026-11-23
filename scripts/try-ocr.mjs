#!/usr/bin/env node
// Try the free box score reader (Tesseract) on one page of a PDF, locally. Nothing is uploaded,
// nothing is written to the database, and no API key is used.
//
//   node scripts/try-ocr.mjs                                   page 1 of the sample fixture
//   node scripts/try-ocr.mjs path/to/file.pdf --page 2         another page or file
//   node scripts/try-ocr.mjs --psm 11                          another Tesseract page layout mode (default 6)
//   node scripts/try-ocr.mjs --no-whitelist                    let Tesseract read any character
//   node scripts/try-ocr.mjs --lines                           also print every line of words found
//   node scripts/try-ocr.mjs --save-image out.png              keep the cleaned-up image Tesseract read
//
// Needs Node 22.18 or newer (it loads the app's TypeScript files directly). Run from the project folder.

import { readFile, writeFile } from "node:fs/promises";
import path from "node:path";
import { PDFDocument } from "pdf-lib";
import { renderFirstPage } from "../src/lib/pdf-render.ts";
import { groupLines, prepareImage, rebuildSheet, recognizeWords, TableNotFoundError } from "../src/lib/boxscore-tesseract.ts";

const args = process.argv.slice(2);
const flag = (name) => {
  const i = args.indexOf(name);
  return i === -1 ? null : args[i + 1];
};
const file = args.find((a, i) => !a.startsWith("--") && !args[i - 1]?.startsWith("--")) ?? "src/__tests__/fixtures/veins-fiba-sample-2-games.pdf";
const pageNo = Number(flag("--page") ?? 1);
const psm = Number(flag("--psm") ?? 6);
const whitelist = args.includes("--no-whitelist") ? null : undefined;
const langPath = path.join(process.cwd(), "node_modules", "@tesseract.js-data", "eng", "4.0.0_best_int");

let bytes;
try {
  bytes = await readFile(file);
} catch {
  console.error(`Can't open ${file}. Put the sample PDF there, or pass a path.`);
  process.exit(1);
}

// One page on its own, as the upload page does in the browser
const src = await PDFDocument.load(bytes);
if (pageNo < 1 || pageNo > src.getPageCount()) {
  console.error(`The file has ${src.getPageCount()} pages; --page must be 1 to ${src.getPageCount()}.`);
  process.exit(1);
}
const one = await PDFDocument.create();
const [copied] = await one.copyPages(src, [pageNo - 1]);
one.addPage(copied);

console.log(`Reading ${file}, page ${pageNo} of ${src.getPageCount()} (Tesseract page mode ${psm})…`);
const started = Date.now();
const rendered = await renderFirstPage(await one.save(), 1600);
const cleaned = await prepareImage(rendered.pixels);
if (flag("--save-image")) await writeFile(flag("--save-image"), cleaned);
const words = await recognizeWords(cleaned, { langPath, psm, whitelist });
console.log(`Image ${rendered.width}×${rendered.height}, ${words.length} words found in ${((Date.now() - started) / 1000).toFixed(1)} s.\n`);

if (args.includes("--lines")) {
  for (const line of groupLines(words)) console.log(`  y=${Math.round(line.y)}  ${line.words.map((w) => w.text).join(" ")}`);
  console.log("");
}

const COLS = ["min", "fg", "two", "three", "ft", "oreb", "dreb", "reb", "ast", "to", "stl", "blk", "pf", "fd", "plus_minus", "eff", "pts"];
const HEAD = ["MIN", "FG", "2P", "3P", "FT", "OR", "DR", "TOT", "AS", "TO", "ST", "BS", "PF", "FD", "+/-", "EF", "PTS"];
const show = (v) => (v === "" ? "·" : v);

try {
  const sheet = rebuildSheet(words);
  for (const team of sheet.teams) {
    console.log(`== ${team.name}${team.abbreviation ? ` (${team.abbreviation})` : ""}: ${team.rows.length} rows`);
    console.log(["No", "Name".padEnd(22), ...HEAD.map((h) => h.padStart(6))].join(" "));
    for (const r of team.rows) {
      const marks = `${r.starter ? "*" : ""}${r.captain ? "(C)" : ""}`;
      console.log([show(r.no).padStart(2), `${r.name} ${marks}`.trim().slice(0, 22).padEnd(22), ...COLS.map((k) => show(r[k]).padStart(6))].join(" "));
    }
    console.log(["  ", "Totals".padEnd(22), ...COLS.map((k) => show(team.totals[k]).padStart(6))].join(" "));
    console.log("");
  }
  console.log("· = empty cell (nothing read there). Compare every row with the sheet.");
} catch (err) {
  if (err instanceof TableNotFoundError) {
    console.error(`No table: ${err.message}\nTry --lines to see what was read, or --psm 4 / --psm 11.`);
    process.exit(2);
  }
  throw err;
}
