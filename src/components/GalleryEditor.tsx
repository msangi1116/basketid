"use client";

import { useEffect, useRef, useState } from "react";
import { z } from "zod";
import { supabase } from "@/lib/supabase-browser";
import { PHOTO_BUCKET, ACCEPTED_TYPES, MAX_GALLERY, isPhotoPath, newPhotoPath, photoUrl, prepareImage } from "@/lib/photos";
import Button from "./Button";
import FormField from "./FormField";
import StatusMessage, { type Msg } from "./StatusMessage";

type Photo = { id: string; path: string; caption: string | null };

const captionSchema = z.string().max(120, "Captions can be at most 120 characters").nullable();

// Up to 6 gallery photos for one athlete, each with a caption and a delete button
export default function GalleryEditor({ athleteId, name }: { athleteId: string; name: string }) {
  const input = useRef<HTMLInputElement>(null);
  const [photos, setPhotos] = useState<Photo[]>([]);
  const [captions, setCaptions] = useState<Record<string, string>>({});
  const [busy, setBusy] = useState("");
  const [msg, setMsg] = useState<Msg>(null);

  async function load(id: string) {
    const { data, error } = await supabase
      .from("athlete_photo")
      .select("id, path, caption")
      .eq("athlete_id", id)
      .order("created_at");
    if (error) {
      setMsg({ kind: "error", text: `Could not load your photos: ${error.message}` });
      return;
    }
    const rows = (data as Photo[]) ?? [];
    setPhotos(rows);
    setCaptions(Object.fromEntries(rows.map((p) => [p.id, p.caption ?? ""])));
  }

  useEffect(() => {
    (async () => {
      await load(athleteId);
    })();
  }, [athleteId]);

  async function add(file: File) {
    setMsg(null);
    if (photos.length >= MAX_GALLERY) {
      setMsg({ kind: "error", text: `Your gallery is full. It can hold ${MAX_GALLERY} photos; delete one first.` });
      return;
    }
    setBusy("add");
    let path: string | null = null;
    try {
      const blob = await prepareImage(file);
      path = newPhotoPath(athleteId);
      const { error: uploadError } = await supabase.storage
        .from(PHOTO_BUCKET)
        .upload(path, blob, { contentType: "image/jpeg", cacheControl: "3600", upsert: false });
      if (uploadError) throw new Error(`Upload failed: ${uploadError.message}`);

      const { error } = await supabase.from("athlete_photo").insert({ athlete_id: athleteId, path });
      if (error) {
        await supabase.storage.from(PHOTO_BUCKET).remove([path]);
        throw new Error(
          error.message.includes("at most 6")
            ? `Your gallery is full. It can hold ${MAX_GALLERY} photos; delete one first.`
            : `The photo could not be added: ${error.message}`
        );
      }
      await load(athleteId);
      setMsg({ kind: "success", text: "Photo added." });
    } catch (err) {
      setMsg({ kind: "error", text: (err as Error).message });
    } finally {
      setBusy("");
      if (input.current) input.current.value = "";
    }
  }

  async function saveCaption(p: Photo) {
    setMsg(null);
    const parsed = captionSchema.safeParse(captions[p.id]?.trim() || null);
    if (!parsed.success) return setMsg({ kind: "error", text: parsed.error.issues[0].message });
    setBusy(`caption-${p.id}`);
    const { error } = await supabase.from("athlete_photo").update({ caption: parsed.data }).eq("id", p.id);
    setBusy("");
    if (error) return setMsg({ kind: "error", text: error.message });
    await load(athleteId);
    setMsg({ kind: "success", text: "Caption saved." });
  }

  async function remove(p: Photo) {
    if (!window.confirm("Delete this photo?")) return;
    setMsg(null);
    setBusy(`delete-${p.id}`);
    const { error } = await supabase.from("athlete_photo").delete().eq("id", p.id);
    if (!error && isPhotoPath(p.path)) await supabase.storage.from(PHOTO_BUCKET).remove([p.path]);
    setBusy("");
    if (error) return setMsg({ kind: "error", text: error.message });
    await load(athleteId);
    setMsg({ kind: "success", text: "Photo deleted." });
  }

  return (
    <div className="flex flex-col gap-4">
      <p className="text-sm text-steel">
        {photos.length} of {MAX_GALLERY} photos. Add game or training photos for scouts.
      </p>
      {photos.length > 0 && (
        <ul className="grid gap-3 sm:grid-cols-2">
          {photos.map((p, i) => {
            const url = photoUrl(p.path);
            const changed = (captions[p.id] ?? "") !== (p.caption ?? "");
            return (
              <li key={p.id} className="flex flex-col gap-3 rounded-xl bg-raised p-3">
                <div className="aspect-square w-full overflow-hidden rounded-lg bg-court">
                  {url && (
                    // eslint-disable-next-line @next/next/no-img-element
                    <img
                      src={url}
                      alt={`Gallery photo ${i + 1} of ${name || "this player"}`}
                      width={400}
                      height={400}
                      loading="lazy"
                      className="size-full object-cover"
                    />
                  )}
                </div>
                <FormField
                  label={`Caption for photo ${i + 1}`}
                  maxLength={120}
                  value={captions[p.id] ?? ""}
                  onChange={(e) => setCaptions((c) => ({ ...c, [p.id]: e.target.value }))}
                />
                <div className="grid grid-cols-2 gap-2">
                  <Button
                    variant="secondary"
                    size="sm"
                    disabled={!changed || busy === `caption-${p.id}`}
                    onClick={() => saveCaption(p)}
                  >
                    Save caption
                  </Button>
                  <Button
                    variant="secondary"
                    size="sm"
                    disabled={busy === `delete-${p.id}`}
                    onClick={() => remove(p)}
                    aria-label={`Delete photo ${i + 1}`}
                  >
                    Delete
                  </Button>
                </div>
              </li>
            );
          })}
        </ul>
      )}
      <input
        ref={input}
        type="file"
        accept={ACCEPTED_TYPES.join(",")}
        className="sr-only"
        tabIndex={-1}
        aria-hidden
        onChange={(e) => {
          const file = e.target.files?.[0];
          if (file) add(file);
        }}
      />
      <Button
        variant="secondary"
        disabled={busy === "add" || photos.length >= MAX_GALLERY}
        onClick={() => input.current?.click()}
      >
        {busy === "add" ? "Uploading…" : photos.length >= MAX_GALLERY ? "Gallery full (6 of 6)" : "+ Add photo"}
      </Button>
      {msg && <StatusMessage msg={msg} />}
    </div>
  );
}
