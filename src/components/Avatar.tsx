import { photoUrl } from "@/lib/photos";
import { initials } from "@/lib/public-athlete";

// Round photo with an orange ring, or the player's initials when there is no photo
export default function Avatar({
  name,
  photoPath,
  size = 48,
}: {
  name: string;
  photoPath: string | null;
  size?: number;
}) {
  const url = photoUrl(photoPath);
  return (
    <span
      className="flex shrink-0 items-center justify-center overflow-hidden rounded-full border-2 border-ball bg-raised font-display font-extrabold"
      style={{ width: size, height: size, fontSize: size * 0.38 }}
    >
      {url ? (
        // eslint-disable-next-line @next/next/no-img-element
        <img src={url} alt={`Photo of ${name}`} width={size} height={size} loading="lazy" className="size-full object-cover" />
      ) : (
        <span aria-hidden>{initials(name)}</span>
      )}
    </span>
  );
}
