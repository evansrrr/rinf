import type { D1DatabaseLike } from "@rinf/core";

export interface UserRow {
  id: string;
  username: string;
  display_name: string | null;
  bio: string | null;
  avatar_url: string | null;
  email: string | null;
  password_hash: string | null;
  is_super_admin: number;
  created_at: number;
  updated_at: number;
}

export interface NewUser {
  username: string;
  displayName?: string;
  bio?: string;
  avatarUrl?: string;
  email?: string;
  passwordHash?: string;
  isSuperAdmin?: boolean;
}

export interface UserPatch {
  display_name?: string | null;
  bio?: string | null;
  avatar_url?: string | null;
}

export interface SessionRow {
  id: string;
  token_hash: string;
  user_id: string;
  expires_at: number;
  created_at: number;
}

export class UserRepository {
  constructor(private db: D1DatabaseLike) {}

  async findByUsername(username: string): Promise<UserRow | null> {
    return this.db
      .prepare("SELECT * FROM users WHERE username = ? COLLATE NOCASE")
      .bind(username)
      .first<UserRow>();
  }

  async findByEmail(email: string): Promise<UserRow | null> {
    return this.db
      .prepare("SELECT * FROM users WHERE email = ? COLLATE NOCASE")
      .bind(email)
      .first<UserRow>();
  }

  async findById(id: string): Promise<UserRow | null> {
    return this.db.prepare("SELECT * FROM users WHERE id = ?").bind(id).first<UserRow>();
  }

  /**
   * Resolves many users in one query. Used wherever a page needs to decorate a
   * list of posts/comments with authors — one `IN (...)` beats N `findById`
   * round trips, which on D1 is the difference between one subrequest and N.
   */
  async findByIds(ids: string[]): Promise<UserRow[]> {
    const unique = [...new Set(ids)].filter(Boolean);
    if (unique.length === 0) return [];

    const placeholders = unique.map(() => "?").join(", ");
    const result = await this.db
      .prepare(`SELECT * FROM users WHERE id IN (${placeholders})`)
      .bind(...unique)
      .all<UserRow>();
    return result.results;
  }

  /** Lists users, most recent first, with an optional username prefix filter. */
  async list(limit = 100, offset = 0, usernamePrefix?: string): Promise<UserRow[]> {
    if (usernamePrefix) {
      // Treat `_` and `%` as literal username characters so the prefix filter
      // cannot turn into a wildcard scan.
      const escaped = usernamePrefix.replace(/[\\%_]/g, "\\$&");
      const result = await this.db
        .prepare(
          "SELECT * FROM users WHERE username LIKE ? ESCAPE '\\' ORDER BY created_at DESC, id ASC LIMIT ? OFFSET ?"
        )
        .bind(`${escaped}%`, limit, offset)
        .all<UserRow>();
      return result.results;
    }
    const result = await this.db
      .prepare("SELECT * FROM users ORDER BY created_at DESC LIMIT ? OFFSET ?")
      .bind(limit, offset)
      .all<UserRow>();
    return result.results;
  }

  async create(user: NewUser): Promise<UserRow> {
    const now = Date.now();
    const row: UserRow = {
      id: crypto.randomUUID(),
      username: user.username,
      display_name: user.displayName ?? null,
      bio: user.bio ?? null,
      avatar_url: user.avatarUrl ?? null,
      email: user.email ?? null,
      password_hash: user.passwordHash ?? null,
      is_super_admin: user.isSuperAdmin ? 1 : 0,
      created_at: now,
      updated_at: now,
    };

    await this.db
      .prepare(
        "INSERT INTO users (id, username, display_name, bio, avatar_url, email, password_hash, is_super_admin, created_at, updated_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)"
      )
      .bind(
        row.id,
        row.username,
        row.display_name,
        row.bio,
        row.avatar_url,
        row.email,
        row.password_hash,
        row.is_super_admin,
        row.created_at,
        row.updated_at
      )
      .run();

    return row;
  }

  async update(id: string, patch: UserPatch): Promise<UserRow | null> {
    const current = await this.findById(id);
    if (!current) return null;

    const displayName = patch.display_name !== undefined ? patch.display_name : current.display_name;
    const bio = patch.bio !== undefined ? patch.bio : current.bio;
    const avatarUrl = patch.avatar_url !== undefined ? patch.avatar_url : current.avatar_url;

    await this.db
      .prepare("UPDATE users SET display_name = ?, bio = ?, avatar_url = ?, updated_at = ? WHERE id = ?")
      .bind(displayName, bio, avatarUrl, Date.now(), id)
      .run();

    return this.findById(id);
  }

  /** Binds an email to a user. Returns false if another user already uses it. */
  async setEmail(id: string, email: string): Promise<boolean> {
    const existing = await this.findByEmail(email);
    if (existing && existing.id !== id) return false;

    await this.db
      .prepare("UPDATE users SET email = ?, updated_at = ? WHERE id = ?")
      .bind(email, Date.now(), id)
      .run();

    return true;
  }

  async setPassword(id: string, passwordHash: string): Promise<void> {
    await this.db
      .prepare("UPDATE users SET password_hash = ?, updated_at = ? WHERE id = ?")
      .bind(passwordHash, Date.now(), id)
      .run();
  }

  /** Marks a user as super admin and syncs their password (deployer-managed). */
  async setSuperAdmin(id: string, passwordHash: string): Promise<void> {
    await this.db
      .prepare("UPDATE users SET is_super_admin = 1, password_hash = ?, updated_at = ? WHERE id = ?")
      .bind(passwordHash, Date.now(), id)
      .run();
  }

  async delete(id: string): Promise<void> {
    await this.db.prepare("DELETE FROM users WHERE id = ?").bind(id).run();
  }
}

export class SessionRepository {
  constructor(private db: D1DatabaseLike) {}

  async create(userId: string, tokenHash: string, expiresAt: number): Promise<void> {
    await this.db
      .prepare(
        "INSERT INTO sessions (id, token_hash, user_id, expires_at, created_at) VALUES (?, ?, ?, ?, ?)"
      )
      .bind(crypto.randomUUID(), tokenHash, userId, expiresAt, Date.now())
      .run();
  }

  async findByTokenHash(tokenHash: string, now: number): Promise<SessionRow | null> {
    return this.db
      .prepare("SELECT * FROM sessions WHERE token_hash = ? AND expires_at > ?")
      .bind(tokenHash, now)
      .first<SessionRow>();
  }

  async deleteByTokenHash(tokenHash: string): Promise<void> {
    await this.db.prepare("DELETE FROM sessions WHERE token_hash = ?").bind(tokenHash).run();
  }

  async deleteByUserId(userId: string): Promise<void> {
    await this.db.prepare("DELETE FROM sessions WHERE user_id = ?").bind(userId).run();
  }

  /**
   * Revokes every session of a user, optionally keeping one (identified by its
   * token hash) alive — used after a password change so the device that made the
   * change stays signed in while every other device is kicked out.
   */
  async deleteByUserIdExcept(userId: string, keepTokenHash: string | null): Promise<void> {
    if (!keepTokenHash) {
      await this.deleteByUserId(userId);
      return;
    }
    await this.db
      .prepare("DELETE FROM sessions WHERE user_id = ? AND token_hash != ?")
      .bind(userId, keepTokenHash)
      .run();
  }

  /** Lists a user's active (non-expired) sessions, most recent first. */
  async listByUserId(userId: string, now: number): Promise<SessionRow[]> {
    const result = await this.db
      .prepare("SELECT * FROM sessions WHERE user_id = ? AND expires_at > ? ORDER BY created_at DESC")
      .bind(userId, now)
      .all<SessionRow>();
    return result.results;
  }

  /** Deletes a single session by its id. */
  async deleteById(id: string): Promise<void> {
    await this.db.prepare("DELETE FROM sessions WHERE id = ?").bind(id).run();
  }

  /** Deletes every expired session (best-effort cleanup). */
  async deleteExpired(now: number): Promise<void> {
    await this.db.prepare("DELETE FROM sessions WHERE expires_at <= ?").bind(now).run();
  }
}
