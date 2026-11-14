/** Shared, dependency-free hashing used for sessions and verification codes. */
export async function sha256(input: string): Promise<string> {
  const bytes = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(input));
  return Array.from(new Uint8Array(bytes), (b) => b.toString(16).padStart(2, "0")).join("");
}

/**
 * Compares two secrets without an early exit.
 *
 * Both sides are hashed first, which does two things: it equalises the length
 * (the comparison itself cannot leak how long the expected value is) and it
 * reduces the work to a fixed 64-character walk. Used for deployer-configured
 * credentials and one-time codes, where a plain `===` would let an attacker
 * time responses and recover the value byte by byte.
 */
export async function constantTimeEqual(a: string, b: string): Promise<boolean> {
  const [left, right] = await Promise.all([sha256(a), sha256(b)]);
  return equalDigest(left, right);
}

/**
 * Constant-time comparison of two already-computed hex digests. Both sides have
 * a fixed length, so the walk below leaks nothing about their contents.
 */
export function equalDigest(a: string, b: string): boolean {
  if (a.length !== b.length) return false;
  let diff = 0;
  for (let i = 0; i < a.length; i++) {
    diff |= a.charCodeAt(i) ^ b.charCodeAt(i);
  }
  return diff === 0;
}
