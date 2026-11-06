import { isPhotoPath, photoUrl } from "@/lib/photos";

const ATHLETE = "2541fef6-6473-4e03-a6b0-433fc242742a";
const FILE = "8e4e9b89-0000-4000-8000-123456789abc";

describe("photo path format", () => {
  beforeAll(() => {
    process.env.NEXT_PUBLIC_SUPABASE_URL = "https://example.supabase.co";
  });

  test("accepts <athlete_id>/<uuid>.jpg", () => {
    expect(isPhotoPath(`${ATHLETE}/${FILE}.jpg`)).toBe(true);
  });

  test.each([
    [null],
    [""],
    [`${FILE}.jpg`], // no athlete folder
    [`${ATHLETE}/${FILE}.png`], // only .jpg is ever written
    [`${ATHLETE}/../${FILE}.jpg`], // path tricks
    [`https://evil.example/${ATHLETE}/${FILE}.jpg`],
    [`${ATHLETE}/${FILE}.jpg?x=1`],
    [`${ATHLETE.toUpperCase()}/${FILE}.jpg`],
  ])("rejects %p", (path) => {
    expect(isPhotoPath(path)).toBe(false);
  });

  test("only valid paths become links, always into the athlete-photos bucket", () => {
    expect(photoUrl(`${ATHLETE}/${FILE}.jpg`)).toBe(
      `https://example.supabase.co/storage/v1/object/public/athlete-photos/${ATHLETE}/${FILE}.jpg`
    );
    expect(photoUrl("../../secret.jpg")).toBeNull();
  });
});
