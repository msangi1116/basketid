import { createCanvas } from "@napi-rs/canvas";

// Server only. Turns page 1 of a PDF into a JPEG no wider than maxWidth, for the OCR adapter.
// Phone scans are one big photo inside the PDF, so drawing the page gives back that photo, resized.

export class PdfReadError extends Error {}

export async function renderFirstPage(bytes: Uint8Array, maxWidth = 1600) {
  // Load the worker code into this process first: pdfjs then uses it directly instead of looking for
  // a worker file on disk, which a bundled server build can't find
  await import("pdfjs-dist/legacy/build/pdf.worker.mjs");
  const pdfjs = await import("pdfjs-dist/legacy/build/pdf.mjs");
  // A scanned page needs no fonts. (pdfjs 6 no longer uses eval at all.)
  const task = pdfjs.getDocument({ data: bytes, disableFontFace: true, useSystemFonts: false });
  let pdf;
  try {
    pdf = await task.promise;
  } catch {
    await task.destroy();
    throw new PdfReadError("The file is not a readable PDF.");
  }
  try {
    const page = await pdf.getPage(1);
    const base = page.getViewport({ scale: 1 });
    // Fill the width limit (small pages are enlarged up to 4x so the numbers stay legible)
    const scale = Math.min(maxWidth / base.width, 4);
    const viewport = page.getViewport({ scale });
    const canvas = createCanvas(Math.min(maxWidth, Math.floor(viewport.width)), Math.floor(viewport.height));
    const ctx = canvas.getContext("2d");
    ctx.fillStyle = "#ffffff";
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    // pdfjs expects a browser canvas; @napi-rs/canvas provides the same drawing API in Node
    await page.render({ canvas: canvas as unknown as HTMLCanvasElement, viewport }).promise;
    const jpeg = await canvas.encode("jpeg", 85);
    // The raw pixels too (RGBA), for the free reader's clean-up, so it never has to decode the JPEG again
    const pixels = { data: ctx.getImageData(0, 0, canvas.width, canvas.height).data, width: canvas.width, height: canvas.height };
    return { pages: pdf.numPages, width: canvas.width, height: canvas.height, jpeg, pixels };
  } finally {
    await task.destroy();
  }
}
