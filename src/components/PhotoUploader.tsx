"use client";

import { useRef, useState } from "react";
import { supabase } from "@/lib/supabase-browser";
import {
  PHOTO_BUCKET,
  ACCEPTED_TYPES,
  isPhotoPath,
  newPhotoPath,
  photoUrl,
  prepareCover,
  prepareImage,
} from "@/lib/photos";
import { initials } from "@/lib/public-athlete";
import Button from "./Button";
import StatusMessage, { type Msg } from "./StatusMessage";

// Profile photo (round) or cover picture (16:9 band) for one athlete: upload, replace and remove.
// Used by the player on /profile and by their team manager on /team.
const VARIANTS = {
  photo: {
    column: "photo_path",
    prepare: prepareImage,
    noun: "photo",
    hint: "JPEG, PNG or WebP. Photos are resized and location data is removed before upload.",
  },
  cover: {
    column: "cover_path",
    prepare: prepareCover,
    noun: "cover",
    hint: "JPEG, PNG or WebP. Cropped to 16:9 (1600 × 900) from the middle; location data is removed.",
  },
} as const;

export default function PhotoUploader({
  athleteId,
  photoPath,
  name,
  onChange,
  variant = "photo",
}: {
  athleteId: string;
  photoPath: string | null;
  name: string;
  onChange: (path: string | null) => void;
  variant?: keyof typeof VARIANTS;
}) {
  const v = VARIANTS[variant];
  const input = useRef<HTMLInputElement>(null);
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<Msg>(null);
  const url = photoUrl(photoPath);

  async function upload(file: File) {
    setMsg(null);
    setBusy(true);
    try {
      const blob = await v.prepare(file);
      const newPath = newPhotoPath(athleteId);
      const { error: uploadError } = await supabase.storage
        .from(PHOTO_BUCKET)
        .upload(newPath, blob, { contentType: "image/jpeg", cacheControl: "3600", upsert: false });
      if (uploadError) throw new Error(`Upload failed: ${uploadError.message}`);

      // A normal athlete update, so the change is recorded in the audit log
      const { error: saveError } = await supabase.from("athlete").update({ [v.column]: newPath }).eq("id", athleteId);
      if (saveError) {
        await supabase.storage.from(PHOTO_BUCKET).remove([newPath]);
        throw new Error(`The ${v.noun} was uploaded but could not be saved: ${saveError.message}`);
      }

      // The old file is no longer used
      if (isPhotoPath(photoPath)) await supabase.storage.from(PHOTO_BUCKET).remove([photoPath]);
      onChange(newPath);
      setMsg({ kind: "success", text: variant === "cover" ? "Cover saved." : "Photo saved." });
    } catch (err) {
      setMsg({ kind: "error", text: (err as Error).message });
    } finally {
      setBusy(false);
      if (input.current) input.current.value = "";
    }
  }

  async function remove() {
    if (!window.confirm(variant === "cover" ? "Remove this cover picture?" : "Remove this profile photo?")) return;
    setMsg(null);
    setBusy(true);
    try {
      const { error } = await supabase.from("athlete").update({ [v.column]: null }).eq("id", athleteId);
      if (error) throw new Error(error.message);
      if (isPhotoPath(photoPath)) await supabase.storage.from(PHOTO_BUCKET).remove([photoPath]);
      onChange(null);
      setMsg({ kind: "success", text: variant === "cover" ? "Cover removed." : "Photo removed." });
    } catch (err) {
      setMsg({ kind: "error", text: (err as Error).message });
    } finally {
      setBusy(false);
    }
  }

  const preview =
    variant === "cover" ? (
      // The 16:9 box keeps its height whether or not there is a picture
      <span className="block aspect-video w-full overflow-hidden rounded-xl border border-line bg-raised">
        {url ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img src={url} alt={`Cover picture of ${name || "this player"}`} width={1600} height={900} className="size-full object-cover" />
        ) : (
          <span className="flex size-full items-center justify-center text-sm text-steel">No cover picture yet</span>
        )}
      </span>
    ) : (
      <span className="flex size-24 shrink-0 items-center justify-center overflow-hidden rounded-full border-[3px] border-ball bg-raised font-display text-3xl font-extrabold">
        {url ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img src={url} alt={`Profile photo of ${name || "this player"}`} width={96} height={96} className="size-full object-cover" />
        ) : (
          <span aria-hidden>{initials(name)}</span>
        )}
      </span>
    );

  return (
    <div className="flex flex-col gap-4">
      <div className={variant === "cover" ? "flex flex-col gap-3" : "flex flex-wrap items-center gap-4"}>
        {preview}
        <div className="flex flex-1 flex-col gap-2 sm:flex-row">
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
            {busy ? "Working…" : url ? `Replace ${v.noun}` : `Upload ${v.noun}`}
          </Button>
          {url && (
            <Button variant="secondary" disabled={busy} onClick={remove}>
              Remove
            </Button>
          )}
        </div>
      </div>
      <p className="text-sm text-steel">{v.hint}</p>
      {msg && <StatusMessage msg={msg} />}
    </div>
  );
}
