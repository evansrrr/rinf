import type { D1DatabaseLike } from "@rinf/core";
import { sha256 } from "./crypto";
import { hashPassword, verifyPassword } from "./password";
import { SessionRepository, UserRepository, type UserRow } from "./repository";
import type { PublicUser } from "./types";
import { isValidEmail } from "./verification";

const SESSION_TTL_MS = 30 * 24 * 60 * 60 * 1000; // 30 days
export const SESSION_COOKIE = "rinf_session";
export const USERNAME_PATTERN = /^[\p{L}\p{N}_-]{2,32}$/u;

function toPublicUser(row: UserRow): PublicUser {
  return {
    id: row.id,
    username: row.username,
    displayName: row.display_name ?? row.username,
    avatarUrl: row.avatar_url,
  };
}

export function validateUsername(username: string): string | null {
  if (!username) return "Username is required.";
  if (username.length < 2 || username.length > 32) {
    return "Username must be between 2 and 32 characters.";
  }
  if (!USERNAME_PATTERN.test(username)) {
    return "Username may only contain letters, numbers, underscores, and hyphens.";
  }
  return null;
}

export interface RegisterInput {
  username: string;
  password: string;
  displayName?: string;
  bio?: string;
  avatarUrl?: string;
}

export type RegisterResult = { user: PublicUser } | { error: string };

export async function registerUser(db: D1DatabaseLike, input: RegisterInput): Promise<RegisterResult> {
  const usernameError = validateUsername(input.username);
  if (usernameError) return { error: usernameError };
  if (!input.password || input.password.length < 8) {
    return { error: "Password must be at least 8 characters." };
  }

  const users = new UserRepository(db);
  if (await users.findByUsername(input.username)) {
    return { error: "That username is already taken." };
  }

  const passwordHash = await hashPassword(input.password);
  const row = await users.create({
    username: input.username,
    displayName: input.displayName,
    bio: input.bio,
    avatarUrl: input.avatarUrl,
    passwordHash,
  });

  return { user: toPublicUser(row) };
}

export async function loginUser(
  db: D1DatabaseLike,
  username: string,
  password: string
): Promise<PublicUser | null> {
  const users = new UserRepository(db);
  const row = await users.findByUsername(username);
  if (!row || !row.password_hash) return null;
  if (!(await verifyPassword(password, row.password_hash))) return null;
  return toPublicUser(row);
}

/** Creates a session and returns the raw opaque token to set in the cookie. */
export async function createSession(db: D1DatabaseLike, userId: string): Promise<string> {
  const token = crypto.randomUUID().replace(/-/g, "") + crypto.randomUUID().replace(/-/g, "");
  const tokenHash = await sha256(token);
  const sessions = new SessionRepository(db);
  await sessions.deleteExpired(Date.now());
  await sessions.create(userId, tokenHash, Date.now() + SESSION_TTL_MS);
  return token;
}

export function readCookie(request: Request, name: string): string | null {
  const header = request.headers.get("Cookie");
  if (!header) return null;
  for (const part of header.split(";")) {
    const [key, ...rest] = part.trim().split("=");
    if (key === name) return rest.join("=") || "";
  }
  return null;
}

export function sessionCookie(token: string, secure: boolean, maxAgeSeconds: number): string {
  const parts = [
    `${SESSION_COOKIE}=${token}`,
    "Path=/",
    "HttpOnly",
    "SameSite=Lax",
    `Max-Age=${maxAgeSeconds}`,
  ];
  if (secure) parts.push("Secure");
  return parts.join("; ");
}

export async function getCurrentUser(
  db: D1DatabaseLike,
  request: Request
): Promise<PublicUser | null> {
  const token = readCookie(request, SESSION_COOKIE);
  if (!token) return null;

  const tokenHash = await sha256(token);
  const session = await new SessionRepository(db).findByTokenHash(tokenHash, Date.now());
  if (!session) return null;

  const user = await new UserRepository(db).findById(session.user_id);
  return user ? toPublicUser(user) : null;
}

export async function deleteSession(db: D1DatabaseLike, request: Request): Promise<void> {
  const token = readCookie(request, SESSION_COOKIE);
  if (!token) return;
  const tokenHash = await sha256(token);
  await new SessionRepository(db).deleteByTokenHash(tokenHash);
}

export async function getUserByUsername(
  db: D1DatabaseLike,
  username: string
): Promise<PublicUser | null> {
  const row = await new UserRepository(db).findByUsername(username);
  return row ? toPublicUser(row) : null;
}

export interface UserProfile extends PublicUser {
  bio: string | null;
}

export async function getUserProfile(
  db: D1DatabaseLike,
  username: string
): Promise<UserProfile | null> {
  const row = await new UserRepository(db).findByUsername(username);
  if (!row) return null;
  return { ...toPublicUser(row), bio: row.bio };
}

/** Returns the user's bound email, or null. Only for the account owner. */
export async function getUserEmail(db: D1DatabaseLike, userId: string): Promise<string | null> {
  const row = await new UserRepository(db).findById(userId);
  return row?.email ?? null;
}

/** Whether the account has a password set (email-only accounts do not). */
export async function hasPassword(db: D1DatabaseLike, userId: string): Promise<boolean> {
  const row = await new UserRepository(db).findById(userId);
  return Boolean(row?.password_hash);
}

export interface UpdateProfileInput {
  displayName?: string | null;
  bio?: string | null;
  avatarUrl?: string | null;
}

export async function updateProfile(
  db: D1DatabaseLike,
  userId: string,
  input: UpdateProfileInput
): Promise<PublicUser | null> {
  const row = await new UserRepository(db).update(userId, {
    display_name: input.displayName,
    bio: input.bio,
    avatar_url: input.avatarUrl,
  });
  return row ? toPublicUser(row) : null;
}

/** Resolves a map of user id -> public user for a list of ids. */
export async function getUsersByIds(
  db: D1DatabaseLike,
  ids: string[]
): Promise<Map<string, PublicUser>> {
  const rows = await new UserRepository(db).findByIds(ids);
  const map = new Map<string, PublicUser>();
  for (const row of rows) map.set(row.id, toPublicUser(row));
  return map;
}

/** Resolves a map of author id -> public user for a list of posts. */
export async function getPostAuthors(
  db: D1DatabaseLike,
  posts: Array<{ author_id?: string | null }>
): Promise<Map<string, PublicUser>> {
  const ids = posts.map((post) => post.author_id).filter((id): id is string => Boolean(id));
  return getUsersByIds(db, ids);
}

export type BindEmailResult = { ok: true } | { ok: false; error: string };

export async function setUserEmail(
  db: D1DatabaseLike,
  userId: string,
  email: string
): Promise<BindEmailResult> {
  const normalized = email.trim().toLowerCase();
  if (!isValidEmail(normalized)) return { ok: false, error: "That email address is not valid." };
  const bound = await new UserRepository(db).setEmail(userId, normalized);
  if (!bound) return { ok: false, error: "That email is already in use." };
  return { ok: true };
}

export type ChangePasswordResult = { ok: true } | { ok: false; error: string };

export interface ChangePasswordOptions {
  /**
   * Session token of the request performing the change. When provided, that
   * session survives and every other session of the account is revoked — a
   * password change is also "sign out everywhere else", otherwise a stolen
   * session would outlive the credential it was obtained with.
   */
  keepSessionToken?: string | null;
}

export async function changePassword(
  db: D1DatabaseLike,
  userId: string,
  currentPassword: string,
  newPassword: string,
  options: ChangePasswordOptions = {}
): Promise<ChangePasswordResult> {
  const users = new UserRepository(db);
  const row = await users.findById(userId);
  if (!row) return { ok: false, error: "User not found." };

  // A password-less account (email-only) may set a password without a current one.
  if (row.password_hash && !(await verifyPassword(currentPassword, row.password_hash))) {
    return { ok: false, error: "Current password is incorrect." };
  }

  if (!newPassword || newPassword.length < 8) {
    return { ok: false, error: "New password must be at least 8 characters." };
  }

  await users.setPassword(userId, await hashPassword(newPassword));

  const keepHash = options.keepSessionToken ? await sha256(options.keepSessionToken) : null;
  await new SessionRepository(db).deleteByUserIdExcept(userId, keepHash);

  return { ok: true };
}

/**
 * Sets a new password for the account owning `email`, and revokes every one of
 * its sessions. Called from the reset-code flow, where there is no "current"
 * session to preserve: if the account was compromised, the attacker's session
 * must die with the old password.
 */
export async function resetPassword(
  db: D1DatabaseLike,
  email: string,
  newPassword: string
): Promise<boolean> {
  if (!newPassword || newPassword.length < 8) return false;

  const users = new UserRepository(db);
  const row = await users.findByEmail(email.trim().toLowerCase());
  if (!row) return false;

  await users.setPassword(row.id, await hashPassword(newPassword));
  await new SessionRepository(db).deleteByUserId(row.id);
  return true;
}

export interface DeleteAccountOptions {
  /**
   * When true, the user's posts and comments are deleted outright. When false
   * (default), their author_id is nulled so community content is preserved as
   * Anonymous.
   */
  purgeContent?: boolean;
}

/**
 * Deletes a user and everything tied to their identity. By default posts and
 * comments are anonymized (author_id set to null) so community content is
 * preserved; with `purgeContent` they are removed entirely. Sessions and
 * verification codes are always removed.
 *
 * Note: `comments` is owned by the comments plugin, but it is a documented
 * downstream of auth within this monorepo, so its `author_id` column is
 * handled here to keep the account-deletion flow atomic.
 */
export async function deleteAccount(
  db: D1DatabaseLike,
  userId: string,
  options: DeleteAccountOptions = {}
): Promise<void> {
  const users = new UserRepository(db);
  const user = await users.findById(userId);
  if (!user) return;

  if (options.purgeContent) {
    await db.prepare("DELETE FROM posts WHERE author_id = ?").bind(userId).run();
    await db.prepare("DELETE FROM comments WHERE author_id = ?").bind(userId).run();
  } else {
    await db.prepare("UPDATE posts SET author_id = NULL WHERE author_id = ?").bind(userId).run();
    await db.prepare("UPDATE comments SET author_id = NULL WHERE author_id = ?").bind(userId).run();
  }

  await new SessionRepository(db).deleteByUserId(userId);
  if (user.email) {
    await db.prepare("DELETE FROM verification_codes WHERE email = ?").bind(user.email).run();
  }

  await users.delete(userId);
}

export interface SessionInfo {
  id: string;
  current: boolean;
  createdAt: number;
  expiresAt: number;
}

/** Lists the current user's active sessions, flagging the one making the request. */
export async function listUserSessions(
  db: D1DatabaseLike,
  request: Request,
  userId: string
): Promise<SessionInfo[]> {
  const token = readCookie(request, SESSION_COOKIE);
  const currentHash = token ? await sha256(token) : null;

  const rows = await new SessionRepository(db).listByUserId(userId, Date.now());
  return rows.map((row) => ({
    id: row.id,
    current: row.token_hash === currentHash,
    createdAt: row.created_at,
    expiresAt: row.expires_at,
  }));
}

/** Revokes a single session, but only if it belongs to the given user. */
export async function revokeSession(
  db: D1DatabaseLike,
  userId: string,
  sessionId: string
): Promise<void> {
  const session = await db
    .prepare("SELECT user_id FROM sessions WHERE id = ?")
    .bind(sessionId)
    .first<{ user_id: string }>();
  if (!session || session.user_id !== userId) return;

  await new SessionRepository(db).deleteById(sessionId);
}

/** Revokes every session for the user except the one making the request. */
export async function revokeOtherSessions(
  db: D1DatabaseLike,
  request: Request,
  userId: string
): Promise<void> {
  const token = readCookie(request, SESSION_COOKIE);
  if (!token) return;

  await new SessionRepository(db).deleteByUserIdExcept(userId, await sha256(token));
}
