/** Hard ceiling for an uploaded avatar. The client compresses far below this. */
export const MAX_AVATAR_BYTES = 2 * 1024 * 1024;

export type ImageContentType = "image/jpeg" | "image/png" | "image/webp";

export interface DetectedImage {
  contentType: ImageContentType;
  extension: "jpg" | "png" | "webp";
}

/**
 * Identifies an image by its leading bytes instead of a declared MIME type, which
 * the client controls. Takes bytes rather than a `File` so it stays dependency
 * free and unit-testable; the caller reads the first few bytes of the upload.
 *
 * GIF is deliberately not accepted: avatars render as a static circle, and an
 * animated image would only cost bandwidth.
 */
export function detectImageType(bytes: Uint8Array): DetectedImage | null {
  const at = (index: number) => bytes[index] ?? -1;
  const startsWith = (signature: number[], offset = 0) =>
    signature.every((byte, index) => at(offset + index) === byte);

  // JPEG: FF D8 FF
  if (at(0) === 0xff && at(1) === 0xd8 && at(2) === 0xff) {
    return { contentType: "image/jpeg", extension: "jpg" };
  }

  // PNG: 89 50 4E 47 0D 0A 1A 0A
  if (startsWith([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a])) {
    return { contentType: "image/png", extension: "png" };
  }

  // WebP: "RIFF" .... "WEBP"
  if (startsWith([0x52, 0x49, 0x46, 0x46]) && startsWith([0x57, 0x45, 0x42, 0x50], 8)) {
    return { contentType: "image/webp", extension: "webp" };
  }

  return null;
}
