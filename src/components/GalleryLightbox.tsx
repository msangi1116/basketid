"use client";

import { useRef, useState } from "react";

type Photo = { id: string; url: string; caption: string | null };

// Tidy grid of photos; tapping one opens it large in a <dialog>.
// The browser's dialog moves focus into it, keeps keyboard focus inside, and closes on Escape.
export default function GalleryLightbox({ photos, name }: { photos: Photo[]; name: string }) {
  const dialog = useRef<HTMLDialogElement>(null);
  const [open, setOpen] = useState<Photo | null>(null);

  const alt = (p: Photo, i: number) => (p.caption ? `${name}: ${p.caption}` : `Photo ${i + 1} of ${name}`);

  function show(p: Photo) {
    setOpen(p);
    dialog.current?.showModal();
  }

  return (
    <>
      <ul className="grid grid-cols-2 gap-2 sm:grid-cols-3">
        {photos.map((p, i) => (
          <li key={p.id}>
            <figure className="flex flex-col gap-1">
              <button
                type="button"
                onClick={() => show(p)}
                aria-label={`Enlarge ${alt(p, i)}`}
                className="block aspect-square w-full overflow-hidden rounded-xl bg-raised focus:outline-none focus-visible:ring-2 focus-visible:ring-circuit"
              >
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img
                  src={p.url}
                  alt={alt(p, i)}
                  width={400}
                  height={400}
                  loading="lazy"
                  className="size-full object-cover"
                />
              </button>
              {p.caption && <figcaption className="text-sm text-steel break-words">{p.caption}</figcaption>}
            </figure>
          </li>
        ))}
      </ul>

      <dialog
        ref={dialog}
        aria-label={open ? alt(open, photos.indexOf(open)) : "Photo"}
        onClose={() => setOpen(null)}
        // A tap on the dark area around the photo closes it
        onClick={(e) => e.target === dialog.current && dialog.current?.close()}
        className="m-auto max-h-[95vh] w-[min(100vw-2rem,900px)] rounded-2xl border border-line bg-surface p-0 text-chalk backdrop:bg-black/80"
      >
        {open && (
          <div className="flex flex-col gap-3 p-3">
            <div className="flex items-start justify-between gap-3">
              <p className="min-w-0 pt-3 text-sm break-words">{open.caption ?? name}</p>
              <button
                type="button"
                autoFocus
                onClick={() => dialog.current?.close()}
                className="inline-flex min-h-12 min-w-12 shrink-0 items-center justify-center rounded-xl border border-circuit px-3 text-sm font-semibold text-circuit-soft focus:outline-none focus-visible:ring-2 focus-visible:ring-circuit"
              >
                Close
              </button>
            </div>
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img
              src={open.url}
              alt={alt(open, photos.indexOf(open))}
              width={1200}
              height={1200}
              className="mx-auto h-auto max-h-[75vh] w-auto max-w-full rounded-lg object-contain"
            />
          </div>
        )}
      </dialog>
    </>
  );
}
