export type AvatarTier = "small" | "medium" | "large";

export interface AvatarTierConfig {
  label: string;
  maxSize: number;
  quality: number;
}

export const AVATAR_TIERS: Record<AvatarTier, AvatarTierConfig> = {
  small: { label: "Small (128px)", maxSize: 128, quality: 0.6 },
  medium: { label: "Medium (256px)", maxSize: 256, quality: 0.75 },
  large: { label: "Large (512px)", maxSize: 512, quality: 0.85 },
};

export const DEFAULT_AVATAR_TIER: AvatarTier = "medium";

/**
 * Client-side image compression. Scales the image down to the tier's maximum
 * dimension and re-encodes as JPEG at the tier's quality. Runs in the browser
 * only (invoked from an event handler), so it never executes during SSR.
 */
export async function compressImage(file: File, tier: AvatarTier): Promise<Blob> {
  const { maxSize, quality } = AVATAR_TIERS[tier];
  const bitmap = await createImageBitmap(file);

  const scale = Math.min(1, maxSize / Math.max(bitmap.width, bitmap.height));
  const width = Math.max(1, Math.round(bitmap.width * scale));
  const height = Math.max(1, Math.round(bitmap.height * scale));

  const canvas = document.createElement("canvas");
  canvas.width = width;
  canvas.height = height;
  const context = canvas.getContext("2d");
  if (!context) throw new Error("Canvas 2D is not supported.");

  context.drawImage(bitmap, 0, 0, width, height);
  bitmap.close();

  return new Promise<Blob>((resolve, reject) => {
    canvas.toBlob(
      (blob) => (blob ? resolve(blob) : reject(new Error("Image compression failed."))),
      "image/jpeg",
      quality
    );
  });
}
