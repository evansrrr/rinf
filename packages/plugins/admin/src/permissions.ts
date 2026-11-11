import type { Permission } from "@rinf/core";

export interface CatalogPermission extends Permission {
  category: "posts" | "comments" | "moderation";
}

/**
 * The fixed, system-defined permission catalog. These are the only permissions
 * that can be assigned to roles — the set is not user-extensible. Permission
 * enforcement happens in the route/action that owns the corresponding object
 * (posts, comments, moderation).
 */
export const PERMISSION_CATALOG = {
  // Posts
  "post:create": { id: "post:create", description: "Create posts", category: "posts" },
  "post:edit:own": { id: "post:edit:own", description: "Edit own posts", category: "posts" },
  "post:delete:own": { id: "post:delete:own", description: "Delete own posts", category: "posts" },
  "post:edit:any": { id: "post:edit:any", description: "Edit any post", category: "posts" },
  "post:delete:any": { id: "post:delete:any", description: "Delete any post", category: "posts" },
  // Comments
  "comment:create": { id: "comment:create", description: "Create comments", category: "comments" },
  "comment:edit:own": { id: "comment:edit:own", description: "Edit own comments", category: "comments" },
  "comment:delete:own": { id: "comment:delete:own", description: "Delete own comments", category: "comments" },
  "comment:delete:own_post": {
    id: "comment:delete:own_post",
    description: "Delete comments on own posts",
    category: "comments",
  },
  "comment:edit:any": { id: "comment:edit:any", description: "Edit any comment", category: "comments" },
  "comment:delete:any": { id: "comment:delete:any", description: "Delete any comment", category: "comments" },
  // Moderation
  "post:moderate": {
    id: "post:moderate",
    description: "Moderate (approve/reject) posts",
    category: "moderation",
  },
} as const satisfies Record<string, CatalogPermission>;

export const PERMISSION_LIST = Object.values(PERMISSION_CATALOG) as CatalogPermission[];

export const PERMISSION_CATEGORIES = ["posts", "comments", "moderation"] as const;
export type PermissionCategory = (typeof PERMISSION_CATEGORIES)[number];

/**
 * Permissions every signed-in user holds by default, without being assigned to
 * any role. These mirror the baseline actions a member can perform on their own
 * content. Advanced permissions (`*:any`, `post:moderate`) require role
 * assignment (or super-admin).
 */
export const DEFAULT_PERMISSIONS: readonly string[] = [
  "post:create",
  "post:edit:own",
  "post:delete:own",
  "comment:create",
  "comment:edit:own",
  "comment:delete:own",
  "comment:delete:own_post",
];

export function isDefaultPermission(id: string): boolean {
  return DEFAULT_PERMISSIONS.includes(id);
}
