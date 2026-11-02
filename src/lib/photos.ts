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

async function loadImage(file: File) {
  if (!ACCEPTED_TYPES.includes(file.type)) {
    throw new Error("Please choose a JPEG, PNG or WebP image.");
  }
  try {
    // "from-image" turns phone photos the right way up
    return await createImageBitmap(file, { imageOrientation: "from-image" });
  } catch {
    throw new Error("That image could not be read. Try a different photo.");
  }
}

// Redraws part of the image onto a new canvas and saves it as JPEG at 0.85.
// Redrawing also drops hidden data such as the phone's location.
async function toJpeg(
  source: ImageBitmap,
  crop: { sx: number; sy: number; sw: number; sh: number },
  width: number,
  height: number
) {
  const canvas = document.createElement("canvas");
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext("2d");
  if (!ctx) throw new Error("This browser can't prepare photos. Try another browser.");
  // White behind see-through PNGs, since JPEG has no transparency
  ctx.fillStyle = "#ffffff";
  ctx.fillRect(0, 0, width, height);
  ctx.drawImage(source, crop.sx, crop.sy, crop.sw, crop.sh, 0, 0, width, height);
  source.close();

  const blob = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, "image/jpeg", 0.85));
  if (!blob) throw new Error("That image could not be prepared. Try a different photo.");
  if (blob.size > MAX_BYTES) throw new Error("That photo is still larger than 2 MB after resizing. Try a smaller one.");
  return blob;
}

// Profile and gallery photos: at most 1200px on the long side, nothing cut off
export async function prepareImage(file: File): Promise<Blob> {
  const source = await loadImage(file);
  const scale = Math.min(1, MAX_SIDE / Math.max(source.width, source.height));
  return toJpeg(
    source,
    { sx: 0, sy: 0, sw: source.width, sh: source.height },
    Math.round(source.width * scale),
    Math.round(source.height * scale)
  );
}

export const COVER_WIDTH = 1600;
export const COVER_HEIGHT = 900;

// Cover pictures: exactly 1600 x 900 (16:9), keeping the middle of the image
export async function prepareCover(file: File): Promise<Blob> {
  const source = await loadImage(file);
  const target = COVER_WIDTH / COVER_HEIGHT;
  const wide = source.width / source.height > target;
  const sw = wide ? source.height * target : source.width;
  const sh = wide ? source.height : source.width / target;
  return toJpeg(
    source,
    { sx: (source.width - sw) / 2, sy: (source.height - sh) / 2, sw, sh },
    COVER_WIDTH,
    COVER_HEIGHT
  );
}
