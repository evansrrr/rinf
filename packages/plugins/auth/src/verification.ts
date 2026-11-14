import type { D1DatabaseLike } from "@rinf/core";
import { equalDigest, sha256 } from "./crypto";
import { UserRepository, type UserRow } from "./repository";

const CODE_TTL_MS = 10 * 60 * 1000; // 10 minutes
const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

/**
 * Wrong guesses allowed per issued code before it is burned. A 6-digit code has
 * a small space, so without a cap the full TTL could be spent guessing; the cap
 * bounds one code to 5 tries, and requesting a new code is itself rate limited
 * per email and per IP.
 */
export const MAX_CODE_ATTEMPTS = 5;

export type VerificationPurpose = "login" | "bind_email" | "reset_password";

export const VERIFICATION_PURPOSES: readonly VerificationPurpose[] = [
  "login",
  "bind_email",
  "reset_password",
];

export function isValidEmail(email: string): boolean {
  return EMAIL_PATTERN.test(email);
}

export function isVerificationPurpose(value: string): value is VerificationPurpose {
  return (VERIFICATION_PURPOSES as readonly string[]).includes(value);
}

/** Generates a cryptographically-random 6-digit code. */
export function generateCode(): string {
  const bytes = new Uint8Array(4);
  crypto.getRandomValues(bytes);
  const value = bytes.reduce((acc, byte) => acc * 256 + byte, 0) % 1_000_000;
  return value.toString().padStart(6, "0");
}

/**
 * Creates a verification code for an email and returns the raw code (so the
 * caller can hand it to an email sender). Only the hash is persisted.
 */
export async function createVerificationCode(
  db: D1DatabaseLike,
  email: string,
  purpose: VerificationPurpose = "login"
): Promise<{ code: string }> {
  const normalized = email.trim().toLowerCase();
  const code = generateCode();
  const codeHash = await sha256(code);

  await db
    .prepare("DELETE FROM verification_codes WHERE email = ? AND purpose = ?")
    .bind(normalized, purpose)
    .run();

  await db
    .prepare(
      "INSERT INTO verification_codes (id, email, code_hash, purpose, expires_at, created_at) VALUES (?, ?, ?, ?, ?, ?)"
    )
    .bind(crypto.randomUUID(), normalized, codeHash, purpose, Date.now() + CODE_TTL_MS, Date.now())
    .run();

  return { code };
}

/**
 * Validates a code and, on success, consumes it (one-time use).
 *
 * The live code is looked up by email + purpose — never by the submitted value —
 * so a wrong guess can be counted and the code burned after
 * `MAX_CODE_ATTEMPTS`. The digest comparison is constant time.
 */
export async function consumeVerificationCode(
  db: D1DatabaseLike,
  email: string,
  code: string,
  purpose: VerificationPurpose = "login"
): Promise<boolean> {
  const normalized = email.trim().toLowerCase();

  const row = await db
    .prepare(
      "SELECT id, code_hash, attempts FROM verification_codes WHERE email = ? AND purpose = ? AND expires_at > ? ORDER BY created_at DESC LIMIT 1"
    )
    .bind(normalized, purpose, Date.now())
    .first<{ id: string; code_hash: string; attempts: number }>();

  if (!row) return false;

  if (row.attempts >= MAX_CODE_ATTEMPTS) {
    await db.prepare("DELETE FROM verification_codes WHERE id = ?").bind(row.id).run();
    return false;
  }

  if (!equalDigest(await sha256(code.trim()), row.code_hash)) {
    await db
      .prepare("UPDATE verification_codes SET attempts = attempts + 1 WHERE id = ?")
      .bind(row.id)
      .run();
    return false;
  }

  await db.prepare("DELETE FROM verification_codes WHERE id = ?").bind(row.id).run();
  return true;
}

/** Finds the user for an email, or auto-registers one with a derived username. */
export async function getOrCreateUserByEmail(db: D1DatabaseLike, email: string): Promise<UserRow> {
  const users = new UserRepository(db);
  const existing = await users.findByEmail(email);
  if (existing) return existing;

  let base = email
    .split("@")[0]
    .toLowerCase()
    .replace(/[^\p{L}\p{N}_-]/gu, "")
    .slice(0, 24);
  if (base.length < 2) base = "user";

  let username = base;
  let suffix = 1;
  while (await users.findByUsername(username)) {
    username = `${base.slice(0, 30)}${suffix++}`;
  }

  return users.create({ username, email });
}
