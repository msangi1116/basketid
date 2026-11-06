import { cleanHandle, isValidHandle, socialLinks } from "@/lib/social";

describe("cleaning handles", () => {
  test.each([
    ["@myname", "myname"],
    ["  @@myname ", "myname"],
    ["https://www.instagram.com/my.name/", "my.name"],
    ["instagram.com/my_name?igsh=abc", "my_name"],
    ["https://www.tiktok.com/@dancer.tz", "dancer.tz"],
    ["https://youtube.com/@hoops-tz?si=xyz", "hoops-tz"],
    ["https://www.youtube.com/c/HoopsTZ", "HoopsTZ"],
    ["https://x.com/baller_255", "baller_255"],
    ["plainname", "plainname"],
  ])("%s -> %s", (input, expected) => {
    expect(cleanHandle(input)).toBe(expected);
  });
});

describe("checking handles (same patterns as the database)", () => {
  test("accepts normal handles", () => {
    expect(isValidHandle("instagram", "my.name_1")).toBe(true);
    expect(isValidHandle("tiktok", "dancer.tz")).toBe(true);
    expect(isValidHandle("youtube", "hoops-tz")).toBe(true);
    expect(isValidHandle("x_handle", "baller_255")).toBe(true);
  });

  test("rejects spaces and symbols", () => {
    expect(isValidHandle("instagram", "my name")).toBe(false);
    expect(isValidHandle("tiktok", "dancer!")).toBe(false);
    expect(isValidHandle("x_handle", "baller.255")).toBe(false); // X allows no dots
    expect(isValidHandle("instagram", "my-name")).toBe(false); // only YouTube allows dashes
  });

  test("rejects handles that are too long", () => {
    expect(isValidHandle("instagram", "a".repeat(30))).toBe(true);
    expect(isValidHandle("instagram", "a".repeat(31))).toBe(false);
    expect(isValidHandle("tiktok", "a".repeat(31))).toBe(false);
    expect(isValidHandle("youtube", "a".repeat(40))).toBe(true);
    expect(isValidHandle("youtube", "a".repeat(41))).toBe(false);
    expect(isValidHandle("x_handle", "a".repeat(15))).toBe(true);
    expect(isValidHandle("x_handle", "a".repeat(16))).toBe(false);
  });

  test("rejects empty handles", () => {
    expect(isValidHandle("instagram", "")).toBe(false);
  });

  test("a pasted link that is not a profile does not pass", () => {
    expect(isValidHandle("instagram", cleanHandle("https://evil.example/<script>"))).toBe(false);
  });
});

describe("follow links", () => {
  test("are built from valid handles only, with fixed sites", () => {
    const links = socialLinks({ instagram: "my.name", tiktok: "bad handle", youtube: "hoops", x_handle: null });
    expect(links.map((l) => l.href)).toEqual(["https://instagram.com/my.name", "https://youtube.com/@hoops"]);
  });
});
