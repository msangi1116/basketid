// Athlete photos live in the public Storage bucket "athlete-photos" at <athlete_id>/<random-uuid>.jpg.
// Only people who manage the athlete may add or delete files there (Storage rules in the database).

export const PHOTO_BUCKET = "athlete-photos";
export const ACCEPTED_TYPES = ["image/jpeg", "image/png", "image/webp"];
export const MAX_GALLERY = 6;
const MAX_BYTES = 2 * 1024 * 1024;
const MAX_SIDE = 1200;

// Exactly the shape this app writes, so a stored value can never point anywhere else
const PATH_PATTERN = /^[0-9a-f-]{36}\/[0-9a-f-]{36}\.jpg$/;

export const isPhotoPath = (path: string | null | undefined): path is string => !!path && PATH_PATTERN.test(path);

export function photoUrl(path: string | null | undefined) {
  if (!isPhotoPath(path)) return null;
  return `${process.env.NEXT_PUBLIC_SUPABASE_URL}/storage/v1/object/public/${PHOTO_BUCKET}/${path}`;
}

export function newPhotoPath(athleteId: string) {
  if (typeof crypto?.randomUUID !== "function") {
    throw new Error("This browser can't upload photos here. Open the site over https and try again.");
  }
  return `${athleteId}/${crypto.randomUUID()}.jpg`;
}

// Checks the file, then redraws it on a canvas: at most 1200px on the long side, JPEG at 0.85.
// Redrawing also drops hidden data such as the phone's location.
export async function prepareImage(file: File): Promise<Blob> {
  if (!ACCEPTED_TYPES.includes(file.type)) {
    throw new Error("Please choose a JPEG, PNG or WebP image.");
  }

  let source: ImageBitmap;
  try {
    // "from-image" turns phone photos the right way up
    source = await createImageBitmap(file, { imageOrientation: "from-image" });
  } catch {
    throw new Error("That image could not be read. Try a different photo.");
  }

  const scale = Math.min(1, MAX_SIDE / Math.max(source.width, source.height));
  const canvas = document.createElement("canvas");
  canvas.width = Math.round(source.width * scale);
  canvas.height = Math.round(source.height * scale);
  const ctx = canvas.getContext("2d");
  if (!ctx) throw new Error("This browser can't prepare photos. Try another browser.");
  // White behind see-through PNGs, since JPEG has no transparency
  ctx.fillStyle = "#ffffff";
  ctx.fillRect(0, 0, canvas.width, canvas.height);
  ctx.drawImage(source, 0, 0, canvas.width, canvas.height);
  source.close();

  const blob = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, "image/jpeg", 0.85));
  if (!blob) throw new Error("That image could not be prepared. Try a different photo.");
  if (blob.size > MAX_BYTES) throw new Error("That photo is still larger than 2 MB after resizing. Try a smaller one.");
  return blob;
}
