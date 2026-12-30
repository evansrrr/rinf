import { z } from "@hono/zod-openapi";
import { isoDateTimeSchema, paginatedSchema, paginationQuerySchema, userSummarySchema } from "./common";

export const permissionCategorySchema = z
  .enum(["posts", "comments", "moderation"])
  .openapi("PermissionCategory");

export const permissionSchema = z
  .object({
    id: z.string().openapi({ example: "post:moderate" }),
    description: z.string(),
    category: permissionCategorySchema,
  })
  .openapi("Permission");

export const permissionListResponseSchema = z
  .object({ items: z.array(permissionSchema) })
  .openapi("PermissionListResponse");

export const roleSummarySchema = z
  .object({
    id: z.string(),
    name: z.string(),
    permissionCount: z.number().int().min(0),
    memberCount: z.number().int().min(0),
    createdAt: isoDateTimeSchema,
  })
  .openapi("RoleSummary");

export const roleDetailSchema = roleSummarySchema
  .extend({
    permissions: z.array(z.string()),
    members: z.array(userSummarySchema),
  })
  .openapi("RoleDetail");

export const roleListResponseSchema = z
  .object({ items: z.array(roleSummarySchema) })
  .openapi("RoleListResponse");

export const roleNameRequestSchema = z
  .object({
    name: z.string().trim().min(2).max(40).openapi({ description: "Role name (trimmed, 2-40 chars, unique case-insensitively)." }),
  })
  .openapi("RoleNameRequest");

export const setRolePermissionsRequestSchema = z
  .object({
    permissions: z.array(z.string()).openapi({ description: "Complete permission set for the role." }),
  })
  .openapi("SetRolePermissionsRequest");

export const roleMemberRequestSchema = z
  .object({
    username: z.string().min(1).openapi({ example: "alice" }),
  })
  .openapi("RoleMemberRequest");

export const adminUserSchema = userSummarySchema
  .extend({
    email: z.string().nullable(),
    roleIds: z.array(z.string()),
    createdAt: isoDateTimeSchema,
  })
  .openapi("AdminUser");

export const adminUserListQuerySchema = z.object({
  q: z.string().max(64).optional().openapi({ description: "Optional username prefix filter." }),
  page: paginationQuerySchema.shape.page,
  pageSize: paginationQuerySchema.shape.pageSize,
});

export const adminUserListResponseSchema = paginatedSchema(adminUserSchema, "AdminUserListResponse");

export const adminSummaryResponseSchema = z
  .object({
    roleCount: z.number().int().min(0),
    pendingPostCount: z.number().int().min(0),
    moderation: z.object({ prePublishReview: z.boolean() }),
  })
  .openapi("AdminSummaryResponse");

export const adminAuthSettingsSchema = z
  .object({
    anonymousPosting: z.boolean(),
    profile: z.object({
      nickname: z.boolean(),
      bio: z.boolean(),
      avatar: z.boolean(),
      userPage: z.boolean(),
    }),
    credential: z.object({
      password: z.boolean(),
      email: z.boolean(),
    }),
    verification: z.object({
      rateLimit: z.boolean(),
      emailMinuteMax: z.number().int().min(0),
      emailDayMax: z.number().int().min(0),
      ipMinuteMax: z.number().int().min(0),
      ipHourMax: z.number().int().min(0),
    }),
    login: z.object({
      rateLimit: z.boolean(),
      maxAttempts: z.number().int().min(0),
      windowMinutes: z.number().int().min(0),
    }),
    deletion: z.object({ purgeContent: z.boolean() }),
  })
  .openapi("AdminAuthSettings");

export const adminSettingsSchema = z
  .object({
    auth: adminAuthSettingsSchema,
    comments: z.object({ allowAnonymous: z.boolean() }),
    moderation: z.object({ prePublishReview: z.boolean() }),
    markdown: z.object({ enabled: z.boolean() }),
    oauth: z.object({ github: z.boolean(), google: z.boolean(), oidc: z.boolean() }),
    analytics: z.object({ enabled: z.boolean() }),
  })
  .openapi("AdminSettings");

const adminAuthSettingsPatchSchema = z
  .object({
    anonymousPosting: z.boolean().optional(),
    profile: z
      .object({
        nickname: z.boolean().optional(),
        bio: z.boolean().optional(),
        avatar: z.boolean().optional(),
        userPage: z.boolean().optional(),
      })
      .optional(),
    credential: z
      .object({
        password: z.boolean().optional(),
        email: z.boolean().optional(),
      })
      .optional(),
    verification: z
      .object({
        rateLimit: z.boolean().optional(),
        emailMinuteMax: z.number().int().min(0).optional(),
        emailDayMax: z.number().int().min(0).optional(),
        ipMinuteMax: z.number().int().min(0).optional(),
        ipHourMax: z.number().int().min(0).optional(),
      })
      .optional(),
    login: z
      .object({
        rateLimit: z.boolean().optional(),
        maxAttempts: z.number().int().min(0).optional(),
        windowMinutes: z.number().int().min(0).optional(),
      })
      .optional(),
    deletion: z
      .object({
        purgeContent: z.boolean().optional(),
      })
      .optional(),
  })
  .openapi("AdminAuthSettingsPatch");

export const updateAdminSettingsRequestSchema = z
  .object({
    auth: adminAuthSettingsPatchSchema.optional(),
    comments: z.object({ allowAnonymous: z.boolean().optional() }).optional(),
    moderation: z.object({ prePublishReview: z.boolean().optional() }).optional(),
    markdown: z.object({ enabled: z.boolean().optional() }).optional(),
    oauth: z
      .object({
        github: z.boolean().optional(),
        google: z.boolean().optional(),
        oidc: z.boolean().optional(),
      })
      .optional(),
    analytics: z.object({ enabled: z.boolean().optional() }).optional(),
  })
  .openapi("UpdateAdminSettingsRequest");
