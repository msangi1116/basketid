import { z } from "zod";

// Filters and CSV export for the /admin/audit page.

// The tables that have an audit trigger in the database
export const AUDITED_TABLES = [
  "athlete",
  "roster_entry",
  "game",
  "box_score_submission",
  "player_game_stat",
  "achievement",
  "field_provenance",
  "athlete_photo",
] as const;
export const AUDIT_ACTIONS = ["INSERT", "UPDATE", "DELETE"] as const;

const day = z.iso.date();
export const auditFilterSchema = z
  .object({
    actor: z.union([z.literal(""), z.uuid()]),
    table: z.union([z.literal(""), z.enum(AUDITED_TABLES)]),
    action: z.union([z.literal(""), z.enum(AUDIT_ACTIONS)]),
    from: z.union([z.literal(""), day]),
    to: z.union([z.literal(""), day]),
  })
  .refine((f) => !f.from || !f.to || f.from <= f.to, { message: "The start date must be on or before the end date.", path: ["to"] });

export type AuditFilters = z.infer<typeof auditFilterSchema>;
export const NO_AUDIT_FILTERS: AuditFilters = { actor: "", table: "", action: "", from: "", to: "" };

// "From" and "to" are whole days in the viewer's own time zone; "to" includes the whole of that day
export function dayRange(from: string, to: string) {
  const start = from ? new Date(`${from}T00:00:00`).toISOString() : null;
  let end: string | null = null;
  if (to) {
    const next = new Date(`${to}T00:00:00`);
    next.setDate(next.getDate() + 1);
    end = next.toISOString();
  }
  return { start, end };
}

export type AuditCsvRow = {
  id: number;
  created_at: string;
  action: string;
  table_name: string;
  record_id: string | null;
  actor_id: string | null;
  prev_hash: string;
  hash: string;
};

// One CSV cell. Text that a spreadsheet would run as a formula (=, +, -, @, tab, return) gets a
// leading apostrophe, so opening the export can never run anything.
export function csvCell(value: string | number | null | undefined) {
  let text = value === null || value === undefined ? "" : String(value);
  if (/^[=+\-@\t\r]/.test(text)) text = `'${text}`;
  return /[",\r\n]/.test(text) ? `"${text.replace(/"/g, '""')}"` : text;
}

export const AUDIT_CSV_HEADER = ["row", "time_utc", "action", "table", "record_id", "actor_id", "actor_name", "prev_hash", "hash"];

export function auditCsv(rows: AuditCsvRow[], actorName: (id: string | null) => string) {
  const lines = [AUDIT_CSV_HEADER.join(",")];
  for (const r of rows) {
    lines.push(
      [r.id, r.created_at, r.action, r.table_name, r.record_id, r.actor_id, actorName(r.actor_id), r.prev_hash, r.hash]
        .map(csvCell)
        .join(",")
    );
  }
  // Windows line endings, which spreadsheets on every system read correctly
  return lines.join("\r\n") + "\r\n";
}
