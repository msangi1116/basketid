import { AUDIT_CSV_HEADER, auditCsv, auditFilterSchema, csvCell, dayRange, NO_AUDIT_FILTERS } from "@/lib/audit";

// FR4: the administrator can filter the audit log and export it as CSV

const ACTOR = "6f1c2a52-3b1e-4c8e-9a51-1d2e3f4a5b6c";

describe("audit filters", () => {
  test("no filters is valid", () => {
    expect(auditFilterSchema.safeParse(NO_AUDIT_FILTERS).success).toBe(true);
  });

  test("a user, table, change type and dates are accepted", () => {
    const f = { actor: ACTOR, table: "athlete", action: "UPDATE", from: "2026-10-01", to: "2026-10-31" };
    expect(auditFilterSchema.parse(f)).toEqual(f);
  });

  test("unknown tables, actions and malformed ids or dates are refused", () => {
    const bad = [
      { table: "app_user" },
      { table: "audit_log; drop table athlete" },
      { action: "TRUNCATE" },
      { actor: "not-a-uuid" },
      { from: "01/10/2026" },
      { to: "2026-13-01" },
    ];
    for (const b of bad) expect(auditFilterSchema.safeParse({ ...NO_AUDIT_FILTERS, ...b }).success).toBe(false);
  });

  test("the start date may not be after the end date", () => {
    const r = auditFilterSchema.safeParse({ ...NO_AUDIT_FILTERS, from: "2026-11-02", to: "2026-11-01" });
    expect(r.success).toBe(false);
    expect(r.error?.issues[0].message).toBe("The start date must be on or before the end date.");
  });

  test("the end date includes the whole of that day", () => {
    const { start, end } = dayRange("2026-11-01", "2026-11-01");
    expect(new Date(end!).getTime() - new Date(start!).getTime()).toBe(24 * 60 * 60 * 1000);
    expect(dayRange("", "")).toEqual({ start: null, end: null });
  });
});

describe("CSV export", () => {
  const row = {
    id: 7,
    created_at: "2026-11-01T08:30:00+00:00",
    action: "UPDATE",
    table_name: "athlete",
    record_id: "rec-1",
    actor_id: ACTOR,
    prev_hash: "aaa",
    hash: "bbb",
  };

  test("has a header and one line per row, with both hashes so the chain can be checked outside", () => {
    const csv = auditCsv([row, { ...row, id: 6, actor_id: null }], (id) => (id ? "Asha Manager" : "System"));
    const lines = csv.trimEnd().split("\r\n");
    expect(lines[0]).toBe(AUDIT_CSV_HEADER.join(","));
    expect(lines[1]).toBe(`7,2026-11-01T08:30:00+00:00,UPDATE,athlete,rec-1,${ACTOR},Asha Manager,aaa,bbb`);
    expect(lines[2]).toBe("6,2026-11-01T08:30:00+00:00,UPDATE,athlete,rec-1,,System,aaa,bbb");
  });

  test("commas, quotes and line breaks in names stay inside one cell", () => {
    expect(csvCell('Msangi, "Coach"')).toBe('"Msangi, ""Coach"""');
    expect(csvCell("two\nlines")).toBe('"two\nlines"');
  });

  test("a name that looks like a spreadsheet formula is made harmless", () => {
    expect(csvCell("=HYPERLINK(\"http://evil\")")).toBe("\"'=HYPERLINK(\"\"http://evil\"\")\"");
    expect(csvCell("+1+1")).toBe("'+1+1");
    expect(csvCell("-2")).toBe("'-2");
    expect(csvCell("@SUM(A1)")).toBe("'@SUM(A1)");
  });

  test("empty values become empty cells", () => {
    expect(csvCell(null)).toBe("");
    expect(csvCell(undefined)).toBe("");
  });
});
