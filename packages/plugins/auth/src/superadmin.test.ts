import { describe, expect, it } from "vitest";
import { reconcileSuperAdmin } from "./superadmin";
import { createFakeDb } from "./testing/fake-d1";

const SELECT_ALL = "SELECT id FROM users WHERE is_super_admin = 1";
const SELECT_OTHERS = "SELECT id FROM users WHERE is_super_admin = 1 AND lower(username) <> lower(?)";

describe("reconcileSuperAdmin", () => {
  it("demotes every super admin and kills their sessions when the secrets are gone", async () => {
    const db = createFakeDb(({ query }) => {
      if (query === SELECT_ALL) return [{ id: "u1" }, { id: "u2" }];
      return undefined;
    });

    await expect(reconcileSuperAdmin(db, null)).resolves.toBe(2);

    expect(db.batches).toHaveLength(1);
    const [demote, revoke] = db.batches[0];
    expect(demote.query).toContain("UPDATE users SET is_super_admin = 0");
    expect(demote.params).toEqual([expect.any(Number), "u1", "u2"]);
    expect(revoke.query).toBe("DELETE FROM sessions WHERE user_id IN (?, ?)");
    expect(revoke.params).toEqual(["u1", "u2"]);
  });

  it("keeps the configured account and demotes any other super admin", async () => {
    const db = createFakeDb(({ query, params }) => {
      if (query === SELECT_OTHERS) {
        expect(params).toEqual(["admin"]);
        return [{ id: "stale" }];
      }
      return undefined;
    });

    await expect(reconcileSuperAdmin(db, "admin")).resolves.toBe(1);

    const [demote] = db.batches[0];
    expect(demote.params).toEqual([expect.any(Number), "stale"]);
  });

  it("does no writes when the super admin already matches the environment", async () => {
    const db = createFakeDb(({ query }) => {
      if (query === SELECT_OTHERS) return [];
      return undefined;
    });

    await expect(reconcileSuperAdmin(db, "admin")).resolves.toBe(0);
    expect(db.batches).toHaveLength(0);
    expect(db.queries).toHaveLength(0);
  });

  it("treats a blank configured username as 'no super admin configured'", async () => {
    const db = createFakeDb(({ query }) => {
      if (query === SELECT_ALL) return [{ id: "u1" }];
      return undefined;
    });

    await expect(reconcileSuperAdmin(db, "   ")).resolves.toBe(1);
  });
});
