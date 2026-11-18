-- Fix 11: allow "ocr_tesseract" in box_score_upload.extraction
-- STATUS: PROPOSED, NOT RUN. Waiting for approval.
--
-- Why: the box score upload can now read pages with free text recognition (Tesseract). Each upload
-- records how its numbers were read, and fix 10 only allows text_layer, ocr_vision and manual_from_scan.
-- Storing a Tesseract read as "ocr_vision" would be untrue, so the app keeps Submit switched off for
-- Tesseract reads until this fix is run (src/lib/boxscore-sheet.ts, SUBMITTABLE_EXTRACTIONS).
--
-- What it changes: only the list of allowed values for box_score_upload.extraction.
-- Existing rows are unaffected (every value they can hold stays allowed). No policy, grant, trigger
-- or other column changes. The other check on the table (a parser version is required unless the
-- numbers were typed from a scan) already covers ocr_tesseract and is left as it is.
--
-- Before running, confirm the constraint's name (Postgres names an inline column check
-- <table>_<column>_check). This should return exactly one row:
--
--   select conname, pg_get_constraintdef(oid)
--   from pg_constraint
--   where conrelid = 'public.box_score_upload'::regclass
--     and pg_get_constraintdef(oid) ilike '%extraction%text_layer%';
--
-- If the name differs, put it in the drop statement below. If the name is wrong, the drop fails
-- and the whole transaction is rolled back, so nothing is left half-changed.

begin;

alter table public.box_score_upload
  drop constraint box_score_upload_extraction_check;

alter table public.box_score_upload
  add constraint box_score_upload_extraction_check
  check (extraction in ('text_layer', 'ocr_vision', 'ocr_tesseract', 'manual_from_scan'));

commit;
