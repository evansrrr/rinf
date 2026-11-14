import { describe, expect, it } from "vitest";
import { detectImageType, MAX_AVATAR_BYTES } from "./image";

const jpeg = new Uint8Array([0xff, 0xd8, 0xff, 0xe0, 0x00, 0x10, 0x4a, 0x46]);
const png = new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0x00, 0x00]);
const webp = new Uint8Array([
  0x52, 0x49, 0x46, 0x46, 0x24, 0x00, 0x00, 0x00, 0x57, 0x45, 0x42, 0x50,
]);

describe("detectImageType", () => {
  it("recognises the formats the UI accepts", () => {
    expect(detectImageType(jpeg)).toEqual({ contentType: "image/jpeg", extension: "jpg" });
    expect(detectImageType(png)).toEqual({ contentType: "image/png", extension: "png" });
    expect(detectImageType(webp)).toEqual({ contentType: "image/webp", extension: "webp" });
  });

  it("rejects everything else, including a RIFF container that is not WebP", () => {
    // GIF: an image, but not one avatars render.
    expect(detectImageType(new Uint8Array([0x47, 0x49, 0x46, 0x38, 0x39, 0x61]))).toBeNull();
    // "RIFF" followed by "WAVE" — audio in the same container family.
    expect(
      detectImageType(new Uint8Array([0x52, 0x49, 0x46, 0x46, 0, 0, 0, 0, 0x57, 0x41, 0x56, 0x45]))
    ).toBeNull();
    // HTML disguised as an upload.
    expect(detectImageType(new TextEncoder().encode("<script>alert(1)</script>"))).toBeNull();
    expect(detectImageType(new Uint8Array())).toBeNull();
  });

  it("does not read past a truncated header", () => {
    expect(detectImageType(new Uint8Array([0xff, 0xd8]))).toBeNull();
    expect(detectImageType(new Uint8Array([0x89, 0x50]))).toBeNull();
  });
});

describe("MAX_AVATAR_BYTES", () => {
  it("is 2 MB, matching what the UI advertises", () => {
    expect(MAX_AVATAR_BYTES).toBe(2 * 1024 * 1024);
  });
});
