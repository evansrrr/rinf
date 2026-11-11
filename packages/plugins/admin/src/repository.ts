import type { D1DatabaseLike } from "@rinf/core";

export interface RoleRow {
  id: string;
  name: string;
  created_at: number;
}

export interface RoleSummary extends RoleRow {
  permission_count: number;
  member_count: number;
}

export class RoleRepository {
  constructor(private db: D1DatabaseLike) {}

  async create(name: string): Promise<RoleRow> {
    const role: RoleRow = { id: crypto.randomUUID(), name, created_at: Date.now() };
    await this.db
      .prepare("INSERT INTO roles (id, name, created_at) VALUES (?, ?, ?)")
      .bind(role.id, role.name, role.created_at)
      .run();
    return role;
  }

  async findById(id: string): Promise<RoleRow | null> {
    return this.db.prepare("SELECT * FROM roles WHERE id = ?").bind(id).first<RoleRow>();
  }

  async findByName(name: string): Promise<RoleRow | null> {
    return this.db
      .prepare("SELECT * FROM roles WHERE name = ? COLLATE NOCASE")
      .bind(name)
      .first<RoleRow>();
  }

  async rename(id: string, name: string): Promise<void> {
    await this.db.prepare("UPDATE roles SET name = ? WHERE id = ?").bind(name, id).run();
  }

  async delete(id: string): Promise<void> {
    await this.db.prepare("DELETE FROM role_permissions WHERE role_id = ?").bind(id).run();
    await this.db.prepare("DELETE FROM user_roles WHERE role_id = ?").bind(id).run();
    await this.db.prepare("DELETE FROM roles WHERE id = ?").bind(id).run();
  }

  async list(): Promise<RoleSummary[]> {
    const result = await this.db
      .prepare(
        `SELECT r.id, r.name, r.created_at,
                (SELECT COUNT(*) FROM role_permissions rp WHERE rp.role_id = r.id) AS permission_count,
                (SELECT COUNT(*) FROM user_roles ur WHERE ur.role_id = r.id) AS member_count
         FROM roles r ORDER BY r.created_at ASC`
      )
      .all<RoleSummary>();
    return result.results;
  }

  async listPermissions(roleId: string): Promise<string[]> {
    const result = await this.db
      .prepare("SELECT permission FROM role_permissions WHERE role_id = ?")
      .bind(roleId)
      .all<{ permission: string }>();
    return result.results.map((row) => row.permission);
  }

  /** Replaces a role's permission set wholesale. */
  async setPermissions(roleId: string, permissions: string[]): Promise<void> {
    await this.db.prepare("DELETE FROM role_permissions WHERE role_id = ?").bind(roleId).run();
    for (const permission of permissions) {
      await this.db
        .prepare("INSERT OR IGNORE INTO role_permissions (role_id, permission) VALUES (?, ?)")
        .bind(roleId, permission)
        .run();
    }
  }

  async assignUser(userId: string, roleId: string): Promise<void> {
    await this.db
      .prepare("INSERT OR IGNORE INTO user_roles (user_id, role_id) VALUES (?, ?)")
      .bind(userId, roleId)
      .run();
  }

  async removeUser(userId: string, roleId: string): Promise<void> {
    await this.db
      .prepare("DELETE FROM user_roles WHERE user_id = ? AND role_id = ?")
      .bind(userId, roleId)
      .run();
  }

  async listUserRoleIds(userId: string): Promise<string[]> {
    const result = await this.db
      .prepare("SELECT role_id FROM user_roles WHERE user_id = ?")
      .bind(userId)
      .all<{ role_id: string }>();
    return result.results.map((row) => row.role_id);
  }

  async listMemberIds(roleId: string): Promise<string[]> {
    const result = await this.db
      .prepare("SELECT user_id FROM user_roles WHERE role_id = ?")
      .bind(roleId)
      .all<{ user_id: string }>();
    return result.results.map((row) => row.user_id);
  }
}
