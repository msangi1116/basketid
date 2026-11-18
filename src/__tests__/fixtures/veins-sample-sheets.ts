import type { BoxScoreSheet, SheetRow, SheetTotals } from "@/lib/boxscore-sheet";

// A hand transcription of the two pages of veins-fiba-sample-2-games.pdf, in the shape a box score
// reader returns. Used as the fake reader's answer in boxscore-fixture.test.ts, so Jest never runs OCR.
//
// Copied from the printed sheet, not corrected. Notes:
// - Page 1: the binder clip hides the jersey numbers of SHALOM IKEDIGWE and FOYIUS NGAIZA. They are
//   left empty (as a reader would), so those two rows must be matched by name.
// - Page 1, Dar City: the players' minutes add up to 200:01, because each time is printed rounded.
// - Page 2: the same Veins player is printed "SAM AGUTU" here and "SAM GUTU" on page 1.
// - Game numbers are too blurred to read with certainty, so they are left empty.
// - DNP rows, the Team/Coach rows and the % columns are not included, as the readers are told.
// - Quarter scores come from the five-minute score boxes.

// [No, Name, Min, FG, 2P, 3P, FT, OR, DR, TOT, AS, TO, ST, BS, PF, FD, +/-, EF, PTS]; "*" before No = starter, "(C)" = captain
type Cells = [string, string, string, string, string, string, string, ...number[]];
type TotalsCells = [string, string, string, string, string, ...number[]];

const pair = (s: string) => {
  const [made, att] = s.split("/").map(Number);
  return { made, att };
};

function stats(min: string, fg: string, two: string, three: string, ft: string, n: number[]): SheetTotals {
  const [oreb, dreb, reb, ast, to, stl, blk, pf, fd, plus_minus, eff, pts] = n;
  return { min, fg: pair(fg), two: pair(two), three: pair(three), ft: pair(ft), oreb, dreb, reb, ast, to, stl, blk, pf, fd, plus_minus, eff, pts };
}

function row([no, name, min, fg, two, three, ft, ...n]: Cells): SheetRow {
  const captain = name.endsWith("(C)");
  return {
    ...stats(min, fg, two, three, ft, n),
    plus_minus: n[9],
    no: no.replace("*", ""),
    name: name.replace("(C)", "").trim(),
    starter: no.startsWith("*"),
    captain,
  };
}

const totals = ([min, fg, two, three, ft, ...n]: TotalsCells): SheetTotals => stats(min, fg, two, three, ft, n);

export const PAGE_1: BoxScoreSheet = {
  readable: true,
  problem: null,
  game_number: null,
  date: "Sat 19 Sep 2026",
  venue: "DON BOSCO OYSTERBAY",
  teams: [
    {
      name: "DAR CITY",
      abbreviation: "DAR",
      quarter_scores: [14, 20, 11, 28],
      rows: (
        [
          ["*4", "ALLY ABDALLAH", "39:08", "5/11", "2/4", "3/7", "6/8", 2, 4, 6, 10, 5, 3, 0, 1, 8, 30, 25, 19],
          ["5", "ETHAN BILLY", "00:52", "0/1", "0/0", "0/1", "0/0", 0, 0, 0, 0, 1, 0, 0, 1, 0, -5, -2, 0],
          ["*6", "CHEIKH DIALLO", "36:43", "10/21", "6/7", "4/14", "1/2", 1, 4, 5, 2, 4, 1, 0, 1, 2, 23, 17, 25],
          ["*7", "AMIN JUMA (C)", "20:30", "0/2", "0/2", "0/0", "1/2", 0, 2, 2, 0, 0, 1, 2, 4, 1, 2, 3, 1],
          ["", "SHALOM IKEDIGWE", "19:56", "5/6", "5/5", "0/1", "1/4", 1, 6, 7, 2, 4, 2, 2, 2, 2, 10, 16, 11],
          ["", "FOYIUS NGAIZA", "05:15", "0/2", "0/2", "0/0", "0/0", 1, 1, 2, 0, 3, 0, 0, 1, 0, 2, -3, 0],
          ["10", "FELIX LUHAMBA", "00:11", "0/0", "0/0", "0/0", "0/0", 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0],
          ["11", "JONAS MUSHI", "22:37", "2/5", "2/2", "0/3", "0/0", 0, 3, 3, 2, 1, 1, 0, 1, 0, 25, 6, 4],
          ["12", "BRIAN RUHASHA", "00:34", "0/0", "0/0", "0/0", "0/0", 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0],
          ["*13", "ELIJAH MYKELABA", "31:14", "5/7", "5/7", "0/0", "3/4", 1, 5, 6, 4, 4, 5, 1, 5, 3, 29, 22, 13],
          ["*14", "NKOSINATHI SIBANYONI", "23:01", "0/1", "0/1", "0/0", "0/0", 3, 6, 9, 3, 5, 5, 1, 4, 0, 9, 12, 0],
        ] as Cells[]
      ).map(row),
      totals: totals(["200:00", "27/56", "20/30", "7/26", "12/20", 10, 32, 42, 23, 28, 18, 6, 20, 16, 25, 97, 73]),
    },
    {
      name: "VEINS",
      abbreviation: "VNS",
      quarter_scores: [14, 8, 15, 11],
      rows: (
        [
          ["*2", "ALEX BWANA", "08:19", "1/2", "1/1", "0/1", "0/2", 1, 0, 1, 2, 2, 0, 0, 1, 2, -11, 0, 2],
          ["3", "BARAKA SABIBI", "20:07", "0/4", "0/3", "0/1", "2/3", 0, 0, 0, 0, 3, 2, 0, 1, 1, -18, -4, 2],
          ["4", "ALEX MAYUNGA", "21:05", "2/10", "1/5", "1/5", "0/0", 1, 2, 3, 0, 3, 0, 0, 4, 1, 4, -3, 5],
          ["*7", "RONALDO KISOBWE (C)", "30:45", "0/3", "0/1", "0/2", "0/0", 2, 1, 3, 4, 2, 3, 0, 1, 1, -8, 5, 0],
          ["9", "SAIDI HABIBU", "13:27", "0/2", "0/1", "0/1", "0/0", 0, 1, 1, 0, 4, 0, 0, 1, 0, -11, -5, 0],
          ["10", "KENNETH MOLLEL", "02:25", "0/0", "0/0", "0/0", "0/0", 0, 0, 0, 0, 1, 1, 0, 0, 0, -6, 0, 0],
          ["11", "EMMANUEL MULUMBA", "07:43", "1/1", "1/1", "0/0", "0/0", 0, 0, 0, 0, 1, 0, 0, 0, 0, 0, 1, 2],
          ["12", "ISHRACK KHAMIS", "07:48", "1/5", "0/1", "1/4", "2/2", 0, 2, 2, 1, 0, 2, 0, 1, 1, -17, 6, 5],
          ["13", "MESHACK ITENDA", "27:59", "3/7", "3/7", "0/0", "2/5", 2, 8, 10, 0, 6, 3, 1, 3, 6, -5, 9, 8],
          ["*14", "JORDAN MANANG", "13:33", "0/2", "0/2", "0/0", "0/0", 2, 2, 4, 1, 3, 0, 0, 2, 1, -22, 0, 0],
          ["*15", "THIRRY BIRIDWA", "36:04", "8/17", "6/9", "2/8", "6/8", 0, 6, 6, 0, 3, 4, 0, 2, 6, -21, 20, 24],
          ["*77", "SAM GUTU", "10:45", "0/4", "0/2", "0/2", "0/0", 1, 0, 1, 0, 0, 0, 0, 0, 0, -10, -3, 0],
        ] as Cells[]
      ).map(row),
      totals: totals(["200:00", "16/57", "12/33", "4/24", "12/20", 11, 23, 34, 8, 29, 15, 1, 16, 19, -25, 28, 48]),
    },
  ],
};

export const PAGE_2: BoxScoreSheet = {
  readable: true,
  problem: null,
  game_number: null,
  date: "Sun 06 Sep 2026",
  venue: "DON BOSCO OYSTERBAY",
  teams: [
    {
      name: "MAGONE BC",
      abbreviation: "MGC",
      quarter_scores: [5, 11, 17, 20],
      rows: (
        [
          ["1", "HUSSEIN YUSUPH", "18:56", "3/4", "3/4", "0/0", "0/0", 2, 0, 2, 0, 0, 1, 0, 3, 2, -5, 8, 6],
          ["*3", "BOFIO JEPHINE", "40:00", "5/13", "5/13", "0/0", "3/5", 2, 10, 12, 1, 3, 1, 5, 3, 5, -14, 19, 13],
          ["*4", "PASCAL KALINGA", "20:26", "1/7", "1/5", "0/2", "6/8", 0, 3, 3, 3, 3, 0, 0, 1, 4, -10, 3, 8],
          ["*5", "EVANS KAMOLA (C)", "29:42", "2/7", "1/3", "1/4", "0/2", 0, 3, 3, 0, 3, 3, 1, 3, 1, -16, 2, 5],
          ["*6", "GEORGE KISENA", "19:17", "1/3", "0/1", "1/2", "0/0", 0, 1, 1, 3, 1, 2, 0, 0, 0, -1, 6, 3],
          ["7", "ALLY SONGORO", "11:21", "2/5", "1/3", "1/2", "0/0", 0, 0, 0, 0, 1, 0, 0, 0, 0, 2, 1, 5],
          ["*8", "GALU PAMBE", "35:35", "4/22", "4/19", "0/3", "0/0", 2, 1, 3, 1, 7, 3, 0, 5, 2, -11, -10, 8],
          ["10", "SIMEO ROBERT", "24:43", "2/9", "2/6", "0/3", "1/2", 2, 3, 5, 2, 0, 2, 0, 0, 2, -13, 6, 5],
        ] as Cells[]
      ).map(row),
      totals: totals(["200:00", "20/70", "17/54", "3/16", "10/17", 11, 25, 36, 10, 18, 12, 6, 16, 16, -14, 42, 53]),
    },
    {
      name: "VEINS BC",
      abbreviation: "VNS",
      quarter_scores: [11, 14, 26, 16],
      rows: (
        [
          ["*3", "BARAKA SABIBI", "24:40", "6/10", "5/8", "1/2", "3/3", 0, 1, 1, 1, 7, 2, 0, 3, 1, 20, 9, 16],
          ["*7", "RONALDO KISOBWE (C)", "12:21", "3/6", "2/4", "1/2", "0/0", 3, 6, 9, 0, 0, 0, 0, 0, 0, 14, 13, 7],
          ["8", "ENGLIBERT MACHUMU", "12:41", "0/1", "0/1", "0/0", "0/0", 1, 1, 2, 1, 1, 3, 1, 1, 0, 11, 5, 0],
          ["9", "SAIDI HABIBU", "20:04", "2/9", "1/5", "1/4", "2/2", 1, 6, 7, 3, 5, 1, 0, 1, 2, -2, 6, 7],
          ["10", "KENNETH MOLLEL", "25:49", "8/13", "8/13", "0/0", "3/4", 4, 3, 7, 2, 2, 2, 0, 1, 2, 10, 22, 19],
          ["11", "EMMANUEL MULUMBA", "16:52", "1/4", "1/4", "0/0", "2/2", 0, 3, 3, 0, 2, 0, 0, 2, 1, 18, 2, 4],
          ["12", "ISHRACK KHAMIS", "16:16", "1/4", "0/0", "1/4", "0/0", 0, 3, 3, 2, 1, 0, 0, 1, 1, -9, 4, 3],
          ["13", "MESHACK ITENDA", "12:54", "2/5", "2/5", "0/0", "0/0", 0, 4, 4, 0, 2, 2, 0, 0, 2, -5, 5, 4],
          ["*14", "JORDAN MANANG", "10:29", "0/1", "0/1", "0/0", "0/0", 1, 3, 4, 1, 0, 0, 0, 1, 0, 1, 4, 0],
          ["*16", "ALEX MAYUNGA", "20:50", "1/5", "1/2", "0/3", "0/2", 1, 3, 4, 5, 4, 1, 0, 3, 4, 13, 2, 2],
          ["32", "JORDAN PAMBA", "03:22", "0/1", "0/1", "0/0", "0/0", 0, 1, 1, 0, 1, 0, 0, 2, 0, -4, -1, 0],
          ["*77", "SAM AGUTU", "23:42", "2/5", "1/2", "1/3", "0/2", 1, 6, 7, 3, 3, 1, 0, 1, 1, 7, 8, 5],
        ] as Cells[]
      ).map(row),
      totals: totals(["200:00", "26/64", "21/46", "5/18", "10/15", 15, 42, 57, 18, 29, 12, 1, 16, 14, 14, 83, 67]),
    },
  ],
};
