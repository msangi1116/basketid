// The player's A4 profile PDF (/profile/pdf): helpers and print rules.
// On paper: off-white page, dark green panels (the BasketID palette), gold headings.
// PROFILE_PDF_CSS is used on screen and in print.
// The browser's print dialog makes the PDF ("Save as PDF"), as for the Player Card.

// .pdf-dark keeps the panels dark green in both the dark and the light theme, so the screen preview
// and the saved PDF always look the same. The values are the "Tanzania Night" tokens from DESIGN.md.
export const PROFILE_PDF_CSS = `
.pdf-dark {
  --color-surface: #0D2119; --color-raised: #14301F; --color-line: #2E4D41; --color-outline: #62877A;
  --color-chalk: #F4F1E8; --color-steel: #B5C5BC; --color-ball: #FFC72C; --color-ball-soft: #FFD866;
  --color-circuit: #FF8A3D; --color-circuit-soft: #FFB283; --color-player: #CBD5CF; --color-player-line: #93A99F;
  color: var(--color-chalk);
}
@page { size: A4; margin: 10mm; }
@media print {
  html, body { background: #fff !important; }
  main { padding: 0 !important; max-width: none !important; gap: 0 !important; }
  .pdf-doc { max-width: none !important; border: 0 !important; border-radius: 0 !important;
             padding: 0 !important; box-shadow: none !important; }
  .pdf-doc, .pdf-doc * { -webkit-print-color-adjust: exact; print-color-adjust: exact; }
  .pdf-keep { break-inside: avoid; }
  .pdf-page-break { break-before: page; }
}
`;

// A dark green panel and its heading, for the sections of the PDF
export const PDF_PANEL = "pdf-dark pdf-keep rounded-2xl border border-line bg-surface p-4 text-chalk";
export const PDF_HEADING = "mb-3 font-display text-[18px] uppercase tracking-wider text-ball";

// "Remesha ,Urunani, Navarro college" → ["Remesha", "Urunani", "Navarro college"].
// Splits on commas, semicolons and new lines, trims, and drops repeats (case-insensitive).
export function splitList(text: string | null | undefined): string[] {
  if (!text) return [];
  const seen = new Set<string>();
  const out: string[] = [];
  for (const part of text.split(/[,;\n]+/)) {
    const item = part.replace(/^[-•*\s]+/, "").trim();
    const key = item.toLowerCase();
    if (item && !seen.has(key)) {
      seen.add(key);
      out.push(item);
    }
  }
  return out;
}

// "2024-01-01" (stored for a year-only entry) → "2024"; "2024-05-12" → "May 2024"; null → ""
export function achievementWhen(achievedOn: string | null | undefined): string {
  if (!achievedOn) return "";
  if (achievedOn.endsWith("-01-01")) return achievedOn.slice(0, 4);
  const d = new Date(`${achievedOn}T00:00:00`);
  if (Number.isNaN(d.getTime())) return "";
  return d.toLocaleDateString("en-GB", { month: "short", year: "numeric" });
}

export const AVAILABILITY_TEXT: Record<string, string> = {
  available: "Available",
  open_to_offers: "Open to offers",
  not_available: "Not available",
};

// Paragraphs of a long text, so "About" and "Playing style" keep the player's line breaks
export const paragraphs = (text: string | null | undefined) =>
  (text ?? "")
    .split(/\n\s*\n|\r\n\s*\r\n/)
    .map((p) => p.trim())
    .filter(Boolean);

// A safe file name for the saved PDF (the print dialog uses the page title)
export function pdfTitle(fullName: string) {
  const clean = fullName.replace(/[^\p{L}\p{N} _-]/gu, "").replace(/\s+/g, " ").trim();
  return `${clean || "Player"} - Player Profile`;
}
