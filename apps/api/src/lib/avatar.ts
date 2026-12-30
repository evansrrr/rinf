import { detectImageType, MAX_AVATAR_BYTES, type DetectedImage } from "@rinf/core";

export { MAX_AVATAR_BYTES };

export type AvatarValidation =
  | { ok: true; image: DetectedImage }
  | { ok: false; reason: "too_large" | "unsupported" };

/**
 * Size first (cheap), then the leading-byte signature. Client compression is a
 * convenience only; this is the actual control on what reaches R2.
 */
export async function validateAvatar(file: File): Promise<AvatarValidation> {
  if (file.size > MAX_AVATAR_BYTES) return { ok: false, reason: "too_large" };
  const bytes = new Uint8Array(await file.slice(0, 12).arrayBuffer());
  const image = detectImageType(bytes);
  if (!image) return { ok: false, reason: "unsupported" };
  return { ok: true, image };
}

/** True when `url` is an avatar this user owns (safe to delete from R2). */
export function isOwnAvatarUrl(url: string | null | undefined, userId: string): url is string {
  return Boolean(url && url.startsWith(`/avatars/${userId}/`));
}

/** R2 object key for a stored relative avatar URL (`/avatars/<key>`). */
export function avatarKeyFromUrl(url: string): string {
  return url.slice("/avatars/".length);
}

/** Stores the validated avatar in R2 and returns its stored relative URL. */
export async function storeAvatar(
  bucket: R2Bucket,
  userId: string,
  file: File,
  image: DetectedImage
): Promise<{ key: string; storedUrl: string }> {
  // Include a random suffix so two uploads in the same millisecond (or with the
  // same format) never reuse an immutable-cached R2 key.
  const key = `${userId}/${Date.now()}-${crypto.randomUUID()}.${image.extension}`;
  const bytes = await file.arrayBuffer();
  await bucket.put(key, bytes, { httpMetadata: { contentType: image.contentType } });
  return { key, storedUrl: `/avatars/${key}` };
}

/** Serves an R2 object for `GET /avatars/<key>`. */
export async function serveAvatar(request: Request, bucket: R2Bucket | undefined): Promise<Response> {
  if (request.method !== "GET" && request.method !== "HEAD") {
    return new Response("Method Not Allowed", { status: 405, headers: { Allow: "GET, HEAD" } });
  }
  if (!bucket) return new Response("Not Found", { status: 404 });

  const url = new URL(request.url);
  let key: string;
  try {
    key = decodeURIComponent(url.pathname.slice("/avatars/".length));
  } catch {
    return new Response("Not Found", { status: 404 });
  }
  if (!key) return new Response("Not Found", { status: 404 });

  const object = await bucket.get(key);
  if (!object) return new Response("Not Found", { status: 404 });

  return new Response(request.method === "HEAD" ? null : object.body, {
    headers: {
      // The content type is forced, so `nosniff` stops the browser from
      // treating an upload as anything but an image.
      "Content-Type": object.httpMetadata?.contentType ?? "image/jpeg",
      "X-Content-Type-Options": "nosniff",
      "Cache-Control": "public, max-age=31536000, immutable",
    },
  });
}
