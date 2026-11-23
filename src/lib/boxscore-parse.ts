import { createHash } from "node:crypto";
import type { SupabaseClient } from "@supabase/supabase-js";
import { BUCKET, MAX_PDF_BYTES, UPLOAD_PATH, type ParseResponse } from "./boxscore-sheet";
import { OcrServiceError, OcrUnreadableError, type OcrAdapter } from "./boxscore-ocr";
import { PdfReadError, renderFirstPage } from "./pdf-render";

// Server only. The whole parse step: read the stored page, check it, turn it into an image, OCR it.
// Returns a draft table. It never writes to the database or to Storage.

type Deps = {
  // A client acting as the signed-in user, so the bucket's own rules decide whether the file may be read
  supabase: SupabaseClient;
  adapter: OcrAdapter;
  render?: typeof renderFirstPage;
};

const fail = (reason: Extract<ParseResponse, { ok: false }>["reason"], message: string): ParseResponse => ({ ok: false, reason, message });

export async function parseStoredPage(path: string, { supabase, adapter, render = renderFirstPage }: Deps): Promise<ParseResponse> {
  const m = UPLOAD_PATH.exec(path);
  if (!m) return fail("bad_request", "That is not a box score upload.");
  const expectedHash = m[3];

  const { data, error } = await supabase.storage.from(BUCKET).download(path);
  // Not found and not allowed look the same from Storage, on purpose
  if (error || !data) return fail("not_allowed", "The uploaded page could not be opened. It may belong to another team.");
  if (data.size > MAX_PDF_BYTES) return fail("too_large", "The page is over 5 MB.");

  const bytes = new Uint8Array(await data.arrayBuffer());
  const hash = createHash("sha256").update(bytes).digest("hex");
  if (hash !== expectedHash) return fail("bad_request", "The stored file does not match its fingerprint (SHA-256).");

  let image;
  try {
    image = await render(bytes, 1600);
  } catch (err) {
    return fail("unreadable", err instanceof PdfReadError ? err.message : "The page could not be drawn as an image.");
  }
  if (image.pages !== 1) return fail("not_one_page", `Upload one game page at a time (this file has ${image.pages} pages).`);

  try {
    const { readBy, ...sheet } = await adapter.read({ data: image.jpeg, mediaType: "image/jpeg", pixels: image.pixels });
    // readBy: the model that actually read the page, when it wasn't the adapter's usual one (a fallback)
    return { ok: true, sheet, parserVersion: readBy ?? adapter.version, extraction: adapter.extraction };
  } catch (err) {
    if (err instanceof OcrUnreadableError) return fail("unreadable", err.message);
    if (err instanceof OcrServiceError) return fail("ocr_failed", err.message);
    return fail("ocr_failed", "The page could not be read.");
  }
}
