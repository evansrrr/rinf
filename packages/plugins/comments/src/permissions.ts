import type { Permission } from "@rinf/core";

export const COMMENT_PERMISSIONS = {
  "comment:create": { id: "comment:create", description: "Create comments" },
  "comment:delete": { id: "comment:delete", description: "Delete comments" },
} as const satisfies Record<string, Permission>;
