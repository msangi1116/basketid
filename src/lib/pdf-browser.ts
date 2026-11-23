// Browser only. Splitting a multi-page PDF into one-page files, fingerprinting them, and drawing previews.
// The PDF libraries are loaded only when a manager picks a file, so no other page pays for them.

export type PdfPage = { index: number; bytes: Uint8Array; size: number };

// One standalone PDF per page (a single-page file comes back as one entry)
export async function splitPages(file: ArrayBuffer): Promise<PdfPage[]> {
  const { PDFDocument } = await import("pdf-lib");
  const src = await PDFDocument.load(file, { ignoreEncryption: false });
  const pages: PdfPage[] = [];
  for (let i = 0; i < src.getPageCount(); i++) {
    const one = await PDFDocument.create();
    const [copied] = await one.copyPages(src, [i]);
    one.addPage(copied);
    const bytes = await one.save();
    pages.push({ index: i, bytes, size: bytes.byteLength });
  }
  return pages;
}

// Lower-case hex SHA-256, the same form the database and the server route check
export async function sha256Hex(bytes: Uint8Array) {
  const digest = await crypto.subtle.digest("SHA-256", bytes as BufferSource);
  return [...new Uint8Array(digest)].map((b) => b.toString(16).padStart(2, "0")).join("");
}

// A small JPEG preview of a one-page PDF, as a data: URL
export async function previewPage(bytes: Uint8Array, width = 320): Promise<string> {
  const pdfjs = await import("pdfjs-dist");
  if (!pdfjs.GlobalWorkerOptions.workerSrc) {
    pdfjs.GlobalWorkerOptions.workerSrc = new URL("pdfjs-dist/build/pdf.worker.min.mjs", import.meta.url).toString();
  }
  // pdfjs takes ownership of the buffer it is given, so hand it a copy
  const task = pdfjs.getDocument({ data: bytes.slice() });
  try {
    const pdf = await task.promise;
    const page = await pdf.getPage(1);
    const base = page.getViewport({ scale: 1 });
    const viewport = page.getViewport({ scale: width / base.width });
    const canvas = document.createElement("canvas");
    canvas.width = Math.floor(viewport.width);
    canvas.height = Math.floor(viewport.height);
    await page.render({ canvas, viewport }).promise;
    return canvas.toDataURL("image/jpeg", 0.7);
  } finally {
    await task.destroy();
  }
}
