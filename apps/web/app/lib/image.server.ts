import { detectImageType, MAX_AVATAR_BYTES, type DetectedImage } from "@rinf/core";

export { MAX_AVATAR_BYTES };
export type { DetectedImage };

/**
 * Server-side avatar validation.
 *
 * The browser compresses the image before upload, but that is a convenience, not
 * a control: `compressImage` runs on the client and any request can bypass it.
 * This is what actually decides whether bytes reach R2.
 */

/** Reads enough leading bytes to identify the format, then sniffs them. */
export async function detectFileImageType(file: File): Promise<DetectedImage | null> {
  const bytes = new Uint8Array(await file.slice(0, 12).arrayBuffer());
  return detectImageType(bytes);
}

export type AvatarValidation =
  | { ok: true; image: DetectedImage }
  | { ok: false; reason: "too_large" | "unsupported" };

/** Size first (cheap), then the byte signature. */
export async function validateAvatar(file: File): Promise<AvatarValidation> {
  if (file.size > MAX_AVATAR_BYTES) {
    return { ok: false, reason: "too_large" };
  }

  const image = await detectFileImageType(file);
  if (!image) {
    return { ok: false, reason: "unsupported" };
  }

  return { ok: true, image };
}

/**
 * True when `url` is an avatar this user owns, i.e. safe to delete. The prefix
 * check keeps a crafted URL from pointing the cleanup at somebody else's object.
 * Typed as a predicate so callers can delete without a second null check.
 */
export function isOwnAvatarUrl(url: string | null | undefined, userId: string): url is string {
  return Boolean(url && url.startsWith(`/avatars/${userId}/`));
}

/** R2 object key for a stored avatar URL. */
export function avatarKeyFromUrl(url: string): string {
  return url.slice("/avatars/".length);
}
