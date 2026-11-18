import { createClient } from "@supabase/supabase-js";
import { z } from "zod";
import { getOcrAdapter, type OcrAdapter } from "@/lib/boxscore-ocr";
import { parseStoredPage } from "@/lib/boxscore-parse";
import { UPLOAD_PATH, type ParseResponse } from "@/lib/boxscore-sheet";

// POST /api/box-scores/parse  { path: "<team_id>/<game_id>/<sha256>.pdf" }
// Team managers and league administrators only. Reads the page the browser already uploaded to the
// private bucket (the browser uploads directly, because Vercel refuses request bodies over 4.5 MB),
// and returns a draft table. Nothing is written to the database here.

// Reading a photo can take a while
export const maxDuration = 60;

const bodySchema = z.object({ path: z.string().regex(UPLOAD_PATH) });

const reply = (status: number, body: ParseResponse) => Response.json(body, { status, headers: { "Cache-Control": "no-store" } });

export async function POST(request: Request) {
  const token = /^Bearer (.+)$/.exec(request.headers.get("authorization") ?? "")?.[1];
  if (!token) return reply(401, { ok: false, reason: "not_allowed", message: "Sign in first." });

  let body: z.infer<typeof bodySchema>;
  try {
    body = bodySchema.parse(await request.json());
  } catch {
    return reply(400, { ok: false, reason: "bad_request", message: "That is not a box score upload." });
  }

  // Acts as the signed-in user with the public anon key: every read below goes through RLS.
  // No service-role key is used anywhere in this route.
  const supabase = createClient(process.env.NEXT_PUBLIC_SUPABASE_URL!, process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!, {
    global: { headers: { Authorization: `Bearer ${token}` } },
    auth: { persistSession: false, autoRefreshToken: false },
  });
  const { data: userData, error: userError } = await supabase.auth.getUser(token);
  if (userError || !userData.user) return reply(401, { ok: false, reason: "not_allowed", message: "Your session has ended. Sign in again." });

  const { data: appUser } = await supabase.from("app_user").select("role").eq("id", userData.user.id).maybeSingle();
  const role = appUser?.role as string | undefined;
  if (role !== "team_manager" && role !== "league_admin") {
    return reply(403, { ok: false, reason: "not_allowed", message: "Only team managers and league administrators can read box scores." });
  }

  // OCR_PROVIDER picks the reader: "tesseract" (free, the default) or "anthropic"
  let adapter: OcrAdapter;
  try {
    adapter = getOcrAdapter();
  } catch (err) {
    return reply(500, { ok: false, reason: "ocr_failed", message: (err as Error).message });
  }

  const result = await parseStoredPage(body.path, { supabase, adapter });
  if (result.ok) return reply(200, result);
  const status = { not_allowed: 403, bad_request: 400, too_large: 413, not_one_page: 422, unreadable: 422, ocr_failed: 502 }[result.reason];
  return reply(status, result);
}
