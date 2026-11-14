import { describe, expect, it } from "vitest";
import type { D1DatabaseLike, D1PreparedStatementLike, D1Result } from "@rinf/core";
import { getViewerFlags } from "./service";

/** Returns a canned row for the single query `getViewerFlags` issues. */
function makeDb(row: { is_admin: number; can_moderate: number } | null) {
  const db: D1DatabaseLike = {
    prepare(_query: string): D1PreparedStatementLike {
      const statement: D1PreparedStatementLike = {
        bind() {
          return statement;
        },
        async all<T>(): Promise<D1Result<T>> {
          return { results: [] };
        },
        async first<T>(): Promise<T | null> {
          return row as T | null;
        },
        async run() {
          return {};
        },
      };
      return statement;
    },
  };
  return db;
}

describe("getViewerFlags", () => {
  it("reports the super admin as both admin and moderator", async () => {
    await expect(getViewerFlags(makeDb({ is_admin: 1, can_moderate: 0 }), "u1")).resolves.toEqual({
      isAdmin: true,
      canModerate: true,
    });
  });

  it("grants moderation without admin to a role holder", async () => {
    await expect(getViewerFlags(makeDb({ is_admin: 0, can_moderate: 1 }), "u1")).resolves.toEqual({
      isAdmin: false,
      canModerate: true,
    });
  });

  it("gives a plain member neither flag", async () => {
    await expect(getViewerFlags(makeDb({ is_admin: 0, can_moderate: 0 }), "u1")).resolves.toEqual({
      isAdmin: false,
      canModerate: false,
    });
  });

  it("treats a missing user row as unprivileged", async () => {
    await expect(getViewerFlags(makeDb(null), "ghost")).resolves.toEqual({
      isAdmin: false,
      canModerate: false,
    });
  });
});
