"use client";

import { useRef, useState } from "react";
import { supabase } from "@/lib/supabase-browser";
import { PHOTO_BUCKET, ACCEPTED_TYPES, isPhotoPath, newPhotoPath, photoUrl, prepareImage } from "@/lib/photos";
import Button from "./Button";
import StatusMessage, { type Msg } from "./StatusMessage";

function initials(name: string) {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return "?";
  return (parts.length === 1 ? parts[0][0] : parts[0][0] + parts[parts.length - 1][0]).toUpperCase();
}

// Profile photo for one athlete: round preview, "Upload photo" and "Remove".
// Used by the player on /profile and by their team manager on /team.
export default function PhotoUploader({
  athleteId,
  photoPath,
  name,
  onChange,
}: {
  athleteId: string;
  photoPath: string | null;
  name: string;
  onChange: (path: string | null) => void;
}) {
  const input = useRef<HTMLInputElement>(null);
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<Msg>(null);
  const url = photoUrl(photoPath);

  async function upload(file: File) {
    setMsg(null);
    setBusy(true);
    let newPath: string | null = null;
    try {
      const blob = await prepareImage(file);
      newPath = newPhotoPath(athleteId);
      const { error: uploadError } = await supabase.storage
        .from(PHOTO_BUCKET)
        .upload(newPath, blob, { contentType: "image/jpeg", cacheControl: "3600", upsert: false });
      if (uploadError) throw new Error(`Upload failed: ${uploadError.message}`);

      const { error: saveError } = await supabase.from("athlete").update({ photo_path: newPath }).eq("id", athleteId);
      if (saveError) {
        await supabase.storage.from(PHOTO_BUCKET).remove([newPath]);
        throw new Error(`The photo was uploaded but could not be saved: ${saveError.message}`);
      }

      // The old file is no longer used
      if (isPhotoPath(photoPath)) await supabase.storage.from(PHOTO_BUCKET).remove([photoPath]);
      onChange(newPath);
      setMsg({ kind: "success", text: "Photo saved." });
    } catch (err) {
      setMsg({ kind: "error", text: (err as Error).message });
    } finally {
      setBusy(false);
      if (input.current) input.current.value = "";
    }
  }

  async function remove() {
    if (!window.confirm("Remove this profile photo?")) return;
    setMsg(null);
    setBusy(true);
    try {
      const { error } = await supabase.from("athlete").update({ photo_path: null }).eq("id", athleteId);
      if (error) throw new Error(error.message);
      if (isPhotoPath(photoPath)) await supabase.storage.from(PHOTO_BUCKET).remove([photoPath]);
      onChange(null);
      setMsg({ kind: "success", text: "Photo removed." });
    } catch (err) {
      setMsg({ kind: "error", text: (err as Error).message });
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="flex flex-col gap-4">
      <div className="flex flex-wrap items-center gap-4">
        <span className="flex size-24 shrink-0 items-center justify-center overflow-hidden rounded-full border-[3px] border-ball bg-raised font-display text-3xl font-extrabold">
          {url ? (
            // eslint-disable-next-line @next/next/no-img-element
            <img src={url} alt={`Profile photo of ${name || "this player"}`} width={96} height={96} className="size-full object-cover" />
          ) : (
            <span aria-hidden>{initials(name)}</span>
          )}
        </span>
        <div className="flex flex-1 flex-col gap-2">
          <input
            ref={input}
            type="file"
            accept={ACCEPTED_TYPES.join(",")}
            className="sr-only"
            tabIndex={-1}
            aria-hidden
            onChange={(e) => {
              const file = e.target.files?.[0];
              if (file) upload(file);
            }}
          />
          <Button disabled={busy} onClick={() => input.current?.click()}>
            {busy ? "Working…" : url ? "Replace photo" : "Upload photo"}
          </Button>
          {url && (
            <Button variant="secondary" disabled={busy} onClick={remove}>
              Remove
            </Button>
          )}
        </div>
      </div>
      <p className="text-sm text-steel">JPEG, PNG or WebP. Photos are resized and location data is removed before upload.</p>
      {msg && <StatusMessage msg={msg} />}
    </div>
  );
}
