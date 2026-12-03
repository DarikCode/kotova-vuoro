import { describe, expect, it } from "vitest";
import { MAX_SOURCE_BYTES, isPicture, photoPath, squareCrop } from "@/lib/photo";

describe("squareCrop", () => {
  it("cuts the middle of a landscape picture", () => {
    expect(squareCrop(1200, 800)).toEqual({ sx: 200, sy: 0, side: 800 });
  });
  it("cuts the middle of a portrait picture", () => {
    expect(squareCrop(600, 1000)).toEqual({ sx: 0, sy: 200, side: 600 });
  });
  it("keeps a square as it is", () => {
    expect(squareCrop(512, 512)).toEqual({ sx: 0, sy: 0, side: 512 });
  });
});

describe("photoPath", () => {
  const user = "20000000-0000-4000-a000-000000000001";
  it("puts the photo in the person's own folder", () => {
    expect(photoPath(user, "3F2A9c1e-77")).toBe(`${user}/3f2a9c1e-77.jpg`);
  });
  it("drops characters a file name must not have", () => {
    expect(photoPath(user, "../a b/c")).toBe(`${user}/abc.jpg`);
  });
  it("refuses an empty name", () => {
    expect(() => photoPath(user, "../")).toThrow();
  });
});

describe("isPicture", () => {
  it("accepts a picture", () => {
    expect(isPicture({ type: "image/heic", size: 3_000_000 })).toBe("ok");
  });
  it("refuses other files and very big ones", () => {
    expect(isPicture({ type: "application/pdf", size: 10 })).toBe("notPicture");
    expect(isPicture({ type: "image/jpeg", size: MAX_SOURCE_BYTES + 1 })).toBe("tooBig");
  });
});
