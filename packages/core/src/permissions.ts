export interface Permission {
  id: string;
  description?: string;
}

export const CORE_PERMISSIONS = {
  "post:create": { id: "post:create", description: "Create posts" },
  "post:read": { id: "post:read", description: "Read posts" },
  "post:delete": { id: "post:delete", description: "Delete posts" },
} as const;
