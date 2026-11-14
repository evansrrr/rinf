import { describe, expect, it } from "vitest";
import { sha256 } from "./crypto";
import { hashPassword } from "./password";
import { changePassword, resetPassword, validateUsername } from "./service";
import { createFakeDb } from "./testing/fake-d1";

describe("validateUsername", () => {
  it("accepts a normal username", () => {
    expect(validateUsername("alice")).toBeNull();
    expect(validateUsername("alice_42")).toBeNull();
    expect(validateUsername("张三")).toBeNull();
  });

  it("rejects empty, too-short, and too-long usernames", () => {
    expect(validateUsername("")).not.toBeNull();
    expect(validateUsername("a")).not.toBeNull();
    expect(validateUsername("x".repeat(33))).not.toBeNull();
  });

  it("rejects whitespace and disallowed characters", () => {
    expect(validateUsername("al ice")).not.toBeNull();
    expect(validateUsername("alice@x")).not.toBeNull();
  });
});

async function setupUser(password = "old-password") {
  const state = { password_hash: await hashPassword(password) };
  const db = createFakeDb(({ query }) => {
    if (query.startsWith("SELECT * FROM users WHERE id = ?")) {
      return { id: "u1", username: "alice", password_hash: state.password_hash };
    }
    if (query.startsWith("UPDATE users SET password_hash")) {
      return {};
    }
    return undefined;
  });
  return { db, state };
}

function sessionDeletes(db: { queries: Array<{ query: string; params: unknown[] }> }) {
  return db.queries.filter((entry) => entry.query.startsWith("DELETE FROM sessions"));
}

describe("changePassword", () => {
  it("keeps the caller's session and revokes every other one", async () => {
    const { db } = await setupUser();

    const result = await changePassword(db, "u1", "old-password", "new-password-1", {
      keepSessionToken: "caller-token",
    });

    expect(result).toEqual({ ok: true });
    const deletes = sessionDeletes(db);
    expect(deletes).toHaveLength(1);
    expect(deletes[0].query).toContain("token_hash != ?");
    expect(deletes[0].params).toEqual(["u1", await sha256("caller-token")]);
  });

  it("revokes all sessions when no caller token is available", async () => {
    const { db } = await setupUser();

    const result = await changePassword(db, "u1", "old-password", "new-password-1");

    expect(result).toEqual({ ok: true });
    const deletes = sessionDeletes(db);
    expect(deletes).toHaveLength(1);
    expect(deletes[0].query).toBe("DELETE FROM sessions WHERE user_id = ?");
    expect(deletes[0].params).toEqual(["u1"]);
  });

  it("does not revoke anything when the current password is wrong", async () => {
    const { db } = await setupUser();

    const result = await changePassword(db, "u1", "not-the-password", "new-password-1");

    expect(result.ok).toBe(false);
    expect(sessionDeletes(db)).toHaveLength(0);
  });
});

describe("resetPassword", () => {
  it("revokes every session of the account after a reset", async () => {
    const db = createFakeDb(({ query }) => {
      if (query.startsWith("SELECT * FROM users WHERE email")) return { id: "u1" };
      return undefined;
    });

    expect(await resetPassword(db, "alice@school.edu", "new-password-1")).toBe(true);

    const deletes = sessionDeletes(db);
    expect(deletes).toHaveLength(1);
    expect(deletes[0].query).toBe("DELETE FROM sessions WHERE user_id = ?");
    expect(deletes[0].params).toEqual(["u1"]);
  });

  it("does nothing for an unknown email", async () => {
    const db = createFakeDb(() => undefined);

    expect(await resetPassword(db, "nobody@school.edu", "new-password-1")).toBe(false);
    expect(sessionDeletes(db)).toHaveLength(0);
  });
});
