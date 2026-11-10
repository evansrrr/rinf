import type { Permission } from "@rinf/core";

export const AUTH_PERMISSIONS = {
  "auth:login": { id: "auth:login", description: "Sign in" },
  "auth:register": { id: "auth:register", description: "Create an account" },
  "auth:edit-profile": { id: "auth:edit-profile", description: "Edit own profile" },
} as const satisfies Record<string, Permission>;
