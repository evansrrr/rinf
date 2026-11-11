import { describe, expect, it } from "vitest";
import {
  DEFAULT_PERMISSIONS,
  isDefaultPermission,
  PERMISSION_CATALOG,
  PERMISSION_LIST,
} from "./permissions";

describe("permission catalog", () => {
  it("has a non-empty, unique set of permissions", () => {
    expect(PERMISSION_LIST.length).toBeGreaterThan(0);
    const ids = PERMISSION_LIST.map((p) => p.id);
    expect(new Set(ids).size).toBe(ids.length);
  });

  it("every default permission exists in the catalog", () => {
    const catalogIds = new Set(PERMISSION_LIST.map((p) => p.id));
    for (const id of DEFAULT_PERMISSIONS) {
      expect(catalogIds.has(id)).toBe(true);
    }
  });

  it("classifies default vs. role-granted permissions", () => {
    expect(isDefaultPermission("post:create")).toBe(true);
    expect(isDefaultPermission("comment:delete:own_post")).toBe(true);
    expect(isDefaultPermission("post:moderate")).toBe(false);
    expect(isDefaultPermission("post:delete:any")).toBe(false);
    expect(isDefaultPermission("comment:delete:any")).toBe(false);
  });

  it("moderate permission exists for review flow", () => {
    expect(PERMISSION_CATALOG["post:moderate"]).toBeDefined();
  });
});
