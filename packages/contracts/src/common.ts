import { z } from "@hono/zod-openapi";

export const DEFAULT_PAGE_SIZE = 20;
export const MAX_PAGE_SIZE = 100;
export const MAX_PAGE = 2000;

/** ISO 8601 UTC timestamp, e.g. `2026-01-01T00:00:00.000Z`. */
export const isoDateTimeSchema = z
  .string()
  .datetime({ offset: false, precision: 3 })
  .openapi({
    format: "date-time",
    description: "ISO 8601 timestamp in UTC (`Date.prototype.toISOString()` format).",
    example: "2026-01-01T00:00:00.000Z",
  });

export const paginationQuerySchema = z.object({
  page: z.coerce
    .number()
    .int()
    .min(1)
    .max(MAX_PAGE)
    .default(1)
    .openapi({ description: "1-based page number.", example: 1 }),
  pageSize: z.coerce
    .number()
    .int()
    .min(1)
    .max(MAX_PAGE_SIZE)
    .default(DEFAULT_PAGE_SIZE)
    .openapi({ description: `Items per page (1-${MAX_PAGE_SIZE}).`, example: DEFAULT_PAGE_SIZE }),
});

export type PaginationQuery = z.infer<typeof paginationQuerySchema>;

export const paginationSchema = z
  .object({
    page: z.number().int().min(1),
    pageSize: z.number().int().min(1),
    hasMore: z.boolean().openapi({
      description: "True when at least one more page exists after this one.",
    }),
  })
  .openapi("Pagination");

export type Pagination = z.infer<typeof paginationSchema>;

export const pageQuerySchema = z.object({
  page: z.coerce
    .number()
    .int()
    .min(1)
    .max(MAX_PAGE)
    .default(1)
    .openapi({ example: 1 }),
});

export const idParamSchema = z.object({
  id: z.string().min(1).openapi({ example: "00000000-0000-0000-0000-000000000000" }),
});

export const usernameParamSchema = z.object({
  username: z.string().min(1).openapi({ example: "alice" }),
});

/**
 * Builds the standard paginated list envelope:
 * `{ items, pagination: { page, pageSize, hasMore } }`.
 */
export function paginatedSchema<T extends z.ZodType>(item: T, name: string) {
  return z
    .object({
      items: z.array(item),
      pagination: paginationSchema,
    })
    .openapi(name);
}

export const userSummarySchema = z
  .object({
    id: z.string(),
    username: z.string(),
    displayName: z.string(),
    avatarUrl: z
      .string()
      .nullable()
      .openapi({
        description: "Absolute image URL, or null when the user has no avatar.",
        example: "https://forum.example.com/avatars/user-id/1700000000000.jpg",
      }),
  })
  .openapi("UserSummary");

export type UserSummary = z.infer<typeof userSummarySchema>;

export const userProfileSchema = userSummarySchema
  .extend({
    bio: z.string().nullable().openapi({
      description: "Profile bio, or null when not set or hidden by deployment settings.",
    }),
  })
  .openapi("UserProfile");

export const viewerSchema = z
  .object({
    user: userSummarySchema.nullable().openapi({
      description: "Signed-in user, or null for anonymous callers.",
    }),
    permissions: z
      .array(z.string())
      .openapi({ description: "Effective permissions (defaults + roles; all for super admin)." }),
    isSuperAdmin: z.boolean(),
    canModerate: z
      .boolean()
      .openapi({ description: "True when the viewer can access moderation endpoints." }),
  })
  .openapi("Viewer");

export type Viewer = z.infer<typeof viewerSchema>;

export const okResponseSchema = z.object({ ok: z.literal(true) }).openapi("OkResponse");

/** Shortcut used in OpenAPI route definitions for an empty JSON object body. */
export const emptyObjectSchema = z.object({}).strict();
