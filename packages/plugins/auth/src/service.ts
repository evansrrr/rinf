import type { D1DatabaseLike } from "@rinf/core";
import { sha256 } from "./crypto";
import { hashPassword, verifyPassword } from "./password";
import { SessionRepository, UserRepository, type UserRow } from "./repository";
import type { PublicUser } from "./types";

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
  await new SessionRepository(db).create(userId, tokenHash, Date.now() + SESSION_TTL_MS);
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

/** Resolves a map of author id -> public user for a list of posts. */
export async function getPostAuthors(
  db: D1DatabaseLike,
  posts: Array<{ author_id?: string | null }>
): Promise<Map<string, PublicUser>> {
  const ids = [...new Set(posts.map((post) => post.author_id).filter((id): id is string => Boolean(id)))];
  const users = new UserRepository(db);
  const map = new Map<string, PublicUser>();
  for (const id of ids) {
    const row = await users.findById(id);
    if (row) map.set(id, toPublicUser(row));
  }
  return map;
}
