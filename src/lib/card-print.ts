// Print rules for the Player Card (/p/[code]/card): one A6 portrait page (105 × 148 mm).
// On paper: white background, dark text; gold kept for the border and jersey number,
// and a dark gold for accent text so it stays readable on white (6.4:1).
// The card is laid out at its screen width (420px) and scaled to fit the 97 mm wide printable area.
// Written in millimetres: Chrome ignores the "A6" keyword (it knows A5 and larger, not A6)
export const CARD_PAGE_SIZE = "105mm 148mm";

export const CARD_PRINT_CSS = `
@page { size: ${CARD_PAGE_SIZE}; margin: 4mm; }
@media print {
  html, body { background: #fff !important; }
  main { padding: 0 !important; max-width: none !important; gap: 0 !important; }
  .pc-card { background: #fff !important; color: #111 !important; border-color: #E0A800 !important;
             width: 420px !important; max-width: none !important; margin: 0 auto !important;
             padding: 14px !important; gap: 10px !important; border-radius: 14px !important;
             zoom: 0.8; break-inside: avoid;
             -webkit-print-color-adjust: exact; print-color-adjust: exact; }
  .pc-card * { color: #111 !important; }
  .pc-card .pc-muted { color: #444 !important; }
  .pc-card .pc-accent { color: #7A5A00 !important; }
  .pc-card .pc-tile { background: #f4f4f5 !important; padding: 6px 8px !important; }
  .pc-card .pc-tile dd { font-size: 18px !important; }
  /* Trust labels on one line, so each row of tiles stays short */
  .pc-card .pc-tile dd:last-child > * { white-space: nowrap; font-size: 10px !important; padding: 1px 6px !important; }
  /* Cover band stays in colour on paper, but short, to keep the card on one page */
  .pc-card .pc-cover { height: 16mm !important; margin: -14px -14px 0 !important;
                       -webkit-print-color-adjust: exact; print-color-adjust: exact; }
  .pc-card .pc-photo { width: 64px !important; height: 64px !important; border-width: 3px !important; }
  .pc-card h1 { font-size: 24px !important; }
  .pc-card h2 { font-size: 14px !important; margin-bottom: 4px !important; }
  .pc-card .pc-facts { grid-template-columns: repeat(3, minmax(0, 1fr)) !important; gap: 6px !important; }
  .pc-card .pc-qr { width: 84px !important; height: 84px !important; }
  .pc-card .pc-jersey { font-size: 64px !important; -webkit-text-stroke-color: #E0A800 !important; color: transparent !important; }
  .pc-card section, .pc-card footer { padding-top: 8px !important; }
}
`;
