"use client";

import Button from "./Button";

// Opens the browser's print dialog, where "Save as PDF" is one of the choices. Hidden on the printout.
export default function PrintButton() {
  return (
    <Button onClick={() => window.print()} className="print:hidden">
      Save as PDF
    </Button>
  );
}
