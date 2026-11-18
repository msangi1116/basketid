/**
 * @jest-environment node
 */
import { enlarge, greyAndStretch, groupLines, parseTsv, rebuildSheet, removeLines, TableNotFoundError, type Word } from "@/lib/boxscore-tesseract";
import { SUBMITTABLE_EXTRACTIONS } from "@/lib/boxscore-sheet";
import { allPass, fromEditRow, parseCount, runChecks, toEditRow } from "@/lib/boxscore-checks";

// Fake Tesseract output: words with boxes, laid out like a Genius Sports FIBA sheet. No real OCR runs here.

const X = { no: 140, name: 230, min: 760, fg: 900, two: 1040, three: 1170, ft: 1300, oreb: 1420, dreb: 1510, reb: 1600, ast: 1690, to: 1780, stl: 1860, blk: 1940, pf: 2020, fd: 2100, pm: 2190, eff: 2280, pts: 2370 };
const ORDER = Object.keys(X) as (keyof typeof X)[];
const HEAD = ["No", "Name", "Min", "FG", "2P", "3P", "FT", "OR", "DR", "TOT", "AS", "TO", "ST", "BS", "PF", "FD", "+/-", "EF", "PTS"];

// One word centred on x, on the line at y (top), 30 px tall
const w = (text: string, x: number, y: number, conf = 90): Word => ({ text, left: x - text.length * 8, top: y, width: text.length * 16, height: 30, conf });

// A line of cells in column order; "" leaves the cell out (nothing printed or nothing read)
function cells(values: string[], y: number): Word[] {
  const out: Word[] = [];
  values.forEach((v, i) => {
    if (!v) return;
    const key = ORDER[i];
    if (key === "name") v.split(" ").forEach((part, j) => out.push(w(part, X.name + 30 + j * 150, y)));
    else out.push(w(v, X[key], y));
  });
  return out;
}

const header = (y: number) => cells(HEAD, y);

// Consistent made-up rows: PTS = 2*(FG-3P) + 3*3P + FT, OR + DR = TOT, minutes total 200:00
const ROWS = [
  ["4", "Asha Mussa", "40:00", "7/14", "5/9", "2/5", "3/4", "1", "2", "3", "1", "1", "0", "0", "2", "1", "+5", "5", "19"],
  ["7", "Juma Ally", "40:00", "4/11", "3/7", "1/4", "0/0", "1", "2", "3", "1", "1", "0", "0", "2", "1", "-2", "5", "9"],
  ["10", "Neema Said", "40:00", "2/4", "2/3", "0/1", "2/2", "1", "2", "3", "1", "1", "0", "0", "2", "1", "0", "5", "6"],
  ["12", "Baraka Hassan", "40:00", "1/4", "1/4", "0/0", "1/2", "1", "2", "3", "1", "1", "0", "0", "2", "1", "+1", "5", "3"],
  ["23", "Rehema Omari", "40:00", "4/8", "4/6", "0/2", "0/1", "1", "2", "3", "1", "1", "0", "0", "2", "1", "+3", "5", "8"],
];
const TOTALS = ["", "", "200:00", "18/41", "15/29", "3/12", "6/9", "5", "10", "15", "5", "5", "0", "0", "10", "5", "", "25", "45"];

function page(opts: { first?: string[][]; dropHeader?: string } = {}): Word[] {
  const words: Word[] = [];
  let y = 100;
  words.push(w("Game", 300, y), w("12", 400, y)); // header text above the tables
  y = 300;
  for (const [title, rows] of [
    ["VEINS BC (VEI)", opts.first ?? ROWS],
    ["DAR CITY (DAR)", ROWS.map((r, i) => [String(30 + i), `Opponent ${"ABCDE"[i]}`, ...r.slice(2)])],
  ] as const) {
    title.split(" ").forEach((part, j) => words.push(w(part, 200 + j * 160, y)));
    y += 70;
    words.push(...header(y).filter((x) => x.text !== opts.dropHeader));
    y += 60;
    for (const r of rows) {
      words.push(...cells(r, y));
      y += 55;
    }
    words.push(...cells(["", "Team/Coach", "", "", "", "", "", "1", "2", "3"], y));
    y += 55;
    words.push(w("Totals", X.no + 40, y), ...cells(TOTALS, y));
    y += 55;
    words.push(w("Legend:", 200, y), w("DNP", 380, y), w("did", 480, y), w("not", 560, y), w("play", 640, y));
    y += 150;
  }
  return words;
}

describe("Tesseract TSV", () => {
  test("keeps only words (level 5) with their boxes, and skips empty ones", () => {
    const tsv = [
      "level\tpage_num\tblock_num\tpar_num\tline_num\tword_num\tleft\ttop\twidth\theight\tconf\ttext",
      "1\t1\t0\t0\t0\t0\t0\t0\t1600\t2264\t-1\t",
      "4\t1\t1\t1\t1\t0\t10\t20\t300\t30\t-1\t",
      "5\t1\t1\t1\t1\t1\t10\t20\t40\t30\t91.5\t7/14",
      "5\t1\t1\t1\t1\t2\t60\t21\t40\t30\t95\t  ",
      "5\t1\t1\t1\t1\t3\t110\t22\t60\t30\t88\tMussa",
    ].join("\n");
    expect(parseTsv(tsv)).toEqual([
      { text: "7/14", left: 10, top: 20, width: 40, height: 30, conf: 91.5, line: "1.1.1" },
      { text: "Mussa", left: 110, top: 22, width: 60, height: 30, conf: 88, line: "1.1.1" },
    ]);
  });

  test("words a little higher or lower (a tilted photo) stay on one line", () => {
    const lines = groupLines([w("4", 100, 200), w("Asha", 300, 212), w("19", 900, 190), w("7", 100, 260)]);
    expect(lines.map((l) => l.words.map((x) => x.text))).toEqual([["4", "Asha", "19"], ["7"]]);
  });
});

describe("rebuilding the two tables", () => {
  test("finds both teams, their rows and Totals, and leaves out Team/Coach, DNP and the legend", () => {
    const sheet = rebuildSheet(page());
    expect(sheet.teams.map((t) => [t.name, t.abbreviation, t.rows.length])).toEqual([
      ["VEINS BC", "VEI", 5],
      ["DAR CITY", "DAR", 5],
    ]);
    const asha = sheet.teams[0].rows[0];
    expect(asha).toMatchObject({ no: "4", name: "Asha Mussa", min: "40:00", fg: "7/14", two: "5/9", three: "2/5", ft: "3/4", reb: "3", plus_minus: "+5", pts: "19" });
    expect(sheet.teams[0].totals).toMatchObject({ min: "200:00", fg: "18/41", pts: "45", plus_minus: "" });
    expect(sheet.teams[0].rows.map((r) => r.name)).not.toContain("Team/Coach");
    // Nothing is guessed: the reader doesn't invent the period scores or header details
    expect(sheet.teams[0].quarter_scores).toEqual([]);
    expect(sheet.game_number).toBeNull();
  });

  test("a cleanly read table passes every check once rows are matched", () => {
    const team = rebuildSheet(page()).teams[0];
    const draft = team.rows.map((r, i) => fromEditRow(toEditRow(r, `a${i}`)));
    expect(allPass(runChecks(draft, parseCount(team.totals.pts), 40))).toBe(true);
  });

  test("a cell with nothing read under it stays empty", () => {
    const first = ROWS.map((r) => [...r]);
    first[1][17] = ""; // EF missing
    first[1][3] = ""; // FG missing
    const juma = rebuildSheet(page({ first })).teams[0].rows[1];
    expect(juma.eff).toBe("");
    expect(juma.fg).toBe("");
    expect(juma.two).toBe("3/7");
  });

  test("a cell split into pieces is joined back without guessing", () => {
    const words = page().filter((x) => x.text !== "7/14");
    words.push(w("7/", X.fg - 12, 435), w("14", X.fg + 14, 435));
    expect(rebuildSheet(words).teams[0].rows[0].fg).toBe("7/14");
  });

  test("text Tesseract misread is kept as read, for the manager to correct", () => {
    const first = ROWS.map((r) => [...r]);
    first[0][3] = "714"; // slash not read
    first[0][7] = "l"; // a 1 read as the letter l
    const row = rebuildSheet(page({ first })).teams[0].rows[0];
    expect(row.fg).toBe("714");
    expect(row.oreb).toBe("l");
    // ...and the checks then refuse it until it is fixed
    const draft = [fromEditRow(toEditRow(row, "a0"))];
    expect(runChecks(draft, 19, 40).find((c) => c.id === "ranges")?.pass).toBe(false);
  });

  test("starter (*) and captain (C) marks are read and taken out of the name", () => {
    const first = ROWS.map((r) => [...r]);
    first[0][0] = "*4";
    first[1][1] = "Juma Ally (C)";
    first[2][1] = "Neema Marc";
    const rows = rebuildSheet(page({ first })).teams[0].rows;
    expect(rows[0]).toMatchObject({ no: "4", starter: true, captain: false });
    expect(rows[1]).toMatchObject({ name: "Juma Ally", captain: true });
    // A name ending in C is not taken to be the captain
    expect(rows[2]).toMatchObject({ name: "Neema Marc", captain: false });
  });

  test("a DNP row is left out", () => {
    const first = [...ROWS, ["9", "Hamisi Juma", "DNP"]];
    const names = rebuildSheet(page({ first })).teams[0].rows.map((r) => r.name);
    expect(names).not.toContain("Hamisi Juma");
    expect(names).toHaveLength(5);
  });

  test("a header label Tesseract missed is placed between its neighbours", () => {
    const sheet = rebuildSheet(page({ dropHeader: "AS" }));
    expect(sheet.teams[0].rows[0].ast).toBe("1");
    expect(sheet.teams[0].rows[0].to).toBe("1");
  });

  test("fewer than two tables: a clear error, not a half table", () => {
    const words = page();
    const secondHeaderY = words.filter((x) => x.text === "PTS")[1].top;
    const oneTable = words.filter((x) => !(x.top === secondHeaderY && HEAD.includes(x.text)));
    expect(() => rebuildSheet(oneTable)).toThrow(TableNotFoundError);
    expect(() => rebuildSheet([])).toThrow("Found 0 of the 2 team tables");
  });
});

describe("the real Genius Sports layout", () => {
  // Two header rows (group names over "M/A %"), and a % column after every M/A column
  const R = { no: 140, name: 330, min: 760, fg: 880, fgp: 950, two: 1030, twop: 1100, three: 1170, threep: 1240, ft: 1310, ftp: 1380, oreb: 1450, dreb: 1510, reb: 1570, ast: 1640, to: 1700, stl: 1760, blk: 1820, pf: 1880, fd: 1940, pm: 2010, eff: 2080, pts: 2150 };
  const top = (y: number) => [
    w("No", R.no, y), w("Name", R.name, y), w("Min", R.min, y), w("Field", R.fg, y - 30), w("Goals", R.fgp, y - 30),
    w("2", R.two, y - 30), w("Points", R.twop, y - 30), w("Rebounds", R.dreb, y - 30),
    w("AS", R.ast, y), w("TO", R.to, y), w("ST", R.stl, y), w("BS", R.blk, y), w("Fouls", (R.pf + R.fd) / 2, y - 30),
    w("+/-", R.pm, y), w("EF", R.eff, y), w("PTS", R.pts, y),
  ];
  const sub = (y: number) => [
    w("M/A", R.fg, y), w("%", R.fgp, y), w("M/A", R.two, y), w("%", R.twop, y), w("M/A", R.three, y), w("%", R.threep, y),
    w("M/A", R.ft, y), w("%", R.ftp, y), w("OR", R.oreb, y), w("DR", R.dreb, y), w("TOT", R.reb, y), w("PF", R.pf, y), w("FD", R.fd, y),
  ];
  const row = (y: number, v: string[]) => {
    const keys = Object.keys(R) as (keyof typeof R)[];
    return v.flatMap((t, i) => (t ? (keys[i] === "name" ? t.split(" ").map((p, j) => w(p, R.name - 60 + j * 140, y)) : [w(t, R[keys[i]], y)]) : []));
  };
  // ALLY ABDALLAH's row from the sample sheet, with its percentages
  const ally = ["*4", "ALLY ABDALLAH", "39:08", "5/11", "45.5", "2/4", "50.0", "3/7", "42.9", "6/8", "75.0", "2", "4", "6", "10", "5", "3", "0", "1", "8", "30", "25", "19"];
  const words = (y0: number) => [...top(y0), ...sub(y0 + 40), ...row(y0 + 100, ally), w("Totals", R.no + 30, y0 + 160), ...row(y0 + 160, ["", "", "200:00", "", "", "", "", "", "", "", "", "", "", "", "", "", "", "", "", "", "", "", "19"])];

  test("reads the two-row header and drops the % columns", () => {
    const sheet = rebuildSheet([w("DAR", 200, 300), w("CITY", 330, 300), w("(DAR)", 460, 300), ...words(400), w("VEINS", 200, 900), w("(VNS)", 330, 900), ...words(1000)]);
    expect(sheet.teams.map((t) => [t.name, t.abbreviation])).toEqual([["DAR CITY", "DAR"], ["VEINS", "VNS"]]);
    expect(sheet.teams[0].rows[0]).toMatchObject({ no: "4", starter: true, name: "ALLY ABDALLAH", min: "39:08", fg: "5/11", two: "2/4", three: "3/7", ft: "6/8", oreb: "2", dreb: "4", reb: "6", ast: "10", pf: "1", fd: "8", plus_minus: "30", eff: "25", pts: "19" });
    // None of the percentages ended up in a stored cell
    expect(JSON.stringify(sheet.teams[0].rows[0])).not.toMatch(/45\.5|50\.0|42\.9|75\.0/);
  });

  test("Tesseract's own line ids group a tilted row that heights alone would split", () => {
    const tilted = [{ ...w("4", 100, 200), line: "1.1.1" }, { ...w("19", 2000, 260), line: "1.1.1" }, { ...w("7", 100, 250), line: "1.1.2" }];
    expect(groupLines(tilted).map((l) => l.words.map((x) => x.text))).toEqual([["4", "19"], ["7"]]);
    expect(parseTsv("5\t1\t2\t3\t4\t1\t10\t20\t40\t30\t90\t4")[0].line).toBe("2.3.4");
  });
});

describe("image clean-up before reading", () => {
  test("ruled table lines are erased, letter strokes are kept", () => {
    const W = 300;
    const H = 300;
    const grey = new Uint8ClampedArray(W * H).fill(255);
    for (let x = 0; x < W; x++) grey[150 * W + x] = 0; // a horizontal rule across the page
    for (let y = 0; y < H; y++) grey[y * W + 40] = 0; // a vertical rule down the page
    for (let y = 20; y < 30; y++) grey[y * W + 100] = 0; // a short stroke, like part of a letter
    removeLines(grey, W, H, 50);
    expect(grey[150 * W + 200]).toBe(255);
    expect(grey[200 * W + 40]).toBe(255);
    expect(grey[25 * W + 100]).toBe(0);
  });

  // n pixels of one RGB colour
  const fill = (spec: [number, number][]) => {
    const total = spec.reduce((s, [, n]) => s + n, 0);
    const data = new Uint8ClampedArray(total * 4);
    let p = 0;
    for (const [v, n] of spec) for (let k = 0; k < n; k++, p++) data.set([v, v, v, 255], p * 4);
    return { data, width: total, height: 1 };
  };

  test("paper becomes white and ink black, and a grey edge stays grey (strokes don't get fatter)", () => {
    // Like a real sheet: ink (30) and grey stroke edges (135) together are under 2% of the page.
    // Cutting at "darkest 2%" would land on the paper itself and turn every edge into solid ink.
    const out = greyAndStretch(fill([[240, 985], [30, 10], [135, 5]]));
    expect(out[0]).toBe(255); // paper
    expect(out[985]).toBe(0); // ink
    expect(out[997]).toBeGreaterThan(100); // edge: still grey, not turned into ink
    expect(out[997]).toBeLessThan(155);
  });

  test("an almost blank page is left as it is", () => {
    const out = greyAndStretch(fill([[230, 990], [215, 10]]));
    expect(out[0]).toBe(230);
    expect(out[995]).toBe(215);
  });

  test("enlarging doubles the size and keeps flat areas unchanged", () => {
    const grey = new Uint8ClampedArray([10, 10, 200, 200]);
    const big = enlarge(grey, 2, 2, 2);
    expect([big.width, big.height]).toEqual([4, 4]);
    expect(big.grey[0]).toBe(10); // top-left corner stays the dark value
    expect(big.grey[15]).toBe(200); // bottom-right corner stays the light value
  });
});

describe("storing a Tesseract read", () => {
  // Fix 10 allows text_layer, ocr_vision and manual_from_scan. Until db/11 is approved and run,
  // a page read by Tesseract must not be submitted (it would be refused, or recorded untruthfully).
  test("ocr_tesseract is not submittable until db/11 is run", () => {
    expect(SUBMITTABLE_EXTRACTIONS).toEqual(["text_layer", "ocr_vision", "manual_from_scan"]);
    expect(SUBMITTABLE_EXTRACTIONS).not.toContain("ocr_tesseract");
  });
});
