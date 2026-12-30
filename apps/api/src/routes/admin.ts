import { createRoute, z } from "@hono/zod-openapi";
import { PostRepository, type D1DatabaseLike } from "@rinf/core";
import {
  adminAnalyticsQuerySchema,
  adminAnalyticsResponseSchema,
  adminSettingsSchema,
  adminSummaryResponseSchema,
  adminUserListQuerySchema,
  adminUserListResponseSchema,
  idParamSchema,
  okResponseSchema,
  permissionListResponseSchema,
  roleDetailSchema,
  roleListResponseSchema,
  roleMemberRequestSchema,
  roleNameRequestSchema,
  roleSummarySchema,
  setRolePermissionsRequestSchema,
  updateAdminSettingsRequestSchema,
} from "@rinf/contracts";
import {
  assignRoleToUser,
  createRole,
  deleteRole,
  getRole,
  listPendingPosts,
  listRoleMemberIds,
  listRoles,
  listUserRoleIdsForUsers,
  PERMISSION_LIST,
  removeRoleFromUser,
  renameRole,
  setRolePermissions,
  type RoleRow,
  type RoleSummary,
} from "@rinf/plugin-admin";
import { ANALYTICS_SETTING_KEYS, AnalyticsRepository } from "@rinf/plugin-analytics";
import {
  AUTH_SETTING_KEYS,
  UserRepository,
  type UserRow,
} from "@rinf/plugin-auth";
import { COMMENT_SETTING_KEYS } from "@rinf/plugin-comments";
import { MARKDOWN_SETTING_KEYS } from "@rinf/plugin-markdown";
import { OAUTH_SETTING_KEYS } from "@rinf/plugin-oauth";
import { ApiError, invalidField, notFound } from "../errors";
import { requireSuperAdmin, type ApiContext } from "../guards";
import { apiPath, jsonResponse, standardErrors, type ApiApp } from "../openapi";
import { serializeUserSummary, toIso } from "../serializers";
import {
  analyticsSettings,
  authSettings,
  markdownSettings,
  moderationSettings,
  oauthSettings,
  setSetting,
  storedCommentSettings,
  userByUsername,
  usersById,
} from "../services";

const roleMemberParamSchema = z.object({
  id: z.string().min(1),
  userId: z.string().min(1),
});

function roleErrorToApi(error: string): ApiError {
  if (error.includes("already exists")) return new ApiError(409, "role_name_taken", error);
  if (error.includes("between 2 and 40")) return new ApiError(400, "role_name_invalid", error);
  if (error.includes("not found")) return new ApiError(404, "role_not_found", error);
  return new ApiError(400, "validation_failed", error);
}

function roleSummaryPayload(role: RoleSummary | RoleRow) {
  return {
    id: role.id,
    name: role.name,
    permissionCount: "permission_count" in role ? role.permission_count : 0,
    memberCount: "member_count" in role ? role.member_count : 0,
    createdAt: toIso(role.created_at),
  };
}

async function roleDetailPayload(c: ApiContext, roleId: string) {
  const db = c.get("db");
  const role = await getRole(db, roleId);
  if (!role) return null;
  const memberIds = await listRoleMemberIds(db, roleId);
  const members = await usersById(db, memberIds);
  const origin = c.get("publicOrigin");
  return {
    ...roleSummaryPayload(role),
    permissions: role.permissions,
    members: memberIds
      .map((id) => members.get(id))
      .filter((user): user is NonNullable<typeof user> => Boolean(user))
      .map((user) => serializeUserSummary(user, origin)!),
  };
}

async function adminSettingsPayload(db: D1DatabaseLike) {
  const [auth, comments, moderation, markdown, oauth, analytics] = await Promise.all([
    authSettings(db),
    storedCommentSettings(db),
    moderationSettings(db),
    markdownSettings(db),
    oauthSettings(db),
    analyticsSettings(db),
  ]);
  return {
    auth: {
      anonymousPosting: auth.anonymousPosting,
      profile: {
        nickname: auth.profile.nickname,
        bio: auth.profile.bio,
        avatar: auth.profile.avatar,
        userPage: auth.profile.userPage,
      },
      credential: {
        password: auth.credential.password,
        email: auth.credential.email,
      },
      verification: {
        rateLimit: auth.verification.rateLimit,
        emailMinuteMax: auth.verification.emailMinuteMax,
        emailDayMax: auth.verification.emailDayMax,
        ipMinuteMax: auth.verification.ipMinuteMax,
        ipHourMax: auth.verification.ipHourMax,
      },
      login: {
        rateLimit: auth.login.rateLimit,
        maxAttempts: auth.login.maxAttempts,
        windowMinutes: auth.login.windowMinutes,
      },
      deletion: { purgeContent: auth.deletion.purgeContent },
    },
    comments: { allowAnonymous: comments.allowAnonymous },
    moderation: { prePublishReview: moderation.prePublishReview },
    markdown: { enabled: markdown.enabled },
    oauth: { github: oauth.github, google: oauth.google, oidc: oauth.oidc },
    analytics: { enabled: analytics.enabled },
  };
}

function boolSetting(value: boolean): string {
  return value ? "true" : "false";
}

function adminUserPayload(user: UserRow, roleIds: string[], origin: string) {
  return {
    ...serializeUserSummary(
      {
        id: user.id,
        username: user.username,
        displayName: user.display_name ?? user.username,
        avatarUrl: user.avatar_url,
      },
      origin
    )!,
    email: user.email,
    roleIds,
    createdAt: toIso(user.created_at),
  };
}

// ---- routes ----

const summaryRoute = createRoute({
  method: "get",
  path: apiPath("/admin"),
  tags: ["Admin"],
  summary: "Admin dashboard summary",
  description:
    "Super-admin only. Counts of roles and posts awaiting moderation, plus the current pre-publication review flag.",
  responses: {
    200: jsonResponse("Dashboard summary.", adminSummaryResponseSchema),
    ...standardErrors(),
  },
});

const getSettingsRoute = createRoute({
  method: "get",
  path: apiPath("/admin/settings"),
  tags: ["Admin"],
  summary: "Read site settings",
  description:
    "Super-admin only. Returns the admin-manageable deployment settings. `auth.enabled` (deployment-level) and UI-only preferences are not part of the API.",
  responses: {
    200: jsonResponse("Current settings.", adminSettingsSchema),
    ...standardErrors(),
  },
});

const updateSettingsRoute = createRoute({
  method: "patch",
  path: apiPath("/admin/settings"),
  tags: ["Admin"],
  summary: "Update site settings",
  description:
    "Super-admin only. Partial update: only the fields present are written. Boolean flags are stored as deployment feature toggles; integer rate-limit fields must be non-negative integers. `auth.enabled` cannot be changed here.",
  request: {
    body: {
      required: true,
      content: { "application/json": { schema: updateAdminSettingsRequestSchema } },
    },
  },
  responses: {
    200: jsonResponse("Updated settings.", adminSettingsSchema),
    ...standardErrors(),
  },
});

const permissionsRoute = createRoute({
  method: "get",
  path: apiPath("/admin/permissions"),
  tags: ["Admin"],
  summary: "List the permission catalog",
  description:
    "Super-admin only. The fixed catalog of assignable permissions, grouped by category (posts, comments, moderation).",
  responses: {
    200: jsonResponse("Permission catalog.", permissionListResponseSchema),
    ...standardErrors(),
  },
});

const listRolesRoute = createRoute({
  method: "get",
  path: apiPath("/admin/roles"),
  tags: ["Admin"],
  summary: "List roles",
  description: "Super-admin only. All identity groups (roles) with permission and member counts.",
  responses: {
    200: jsonResponse("Roles.", roleListResponseSchema),
    ...standardErrors(),
  },
});

const createRoleRouteDef = createRoute({
  method: "post",
  path: apiPath("/admin/roles"),
  tags: ["Admin"],
  summary: "Create a role",
  description:
    "Super-admin only. Role names are trimmed, 2-40 characters, and unique case-insensitively.",
  request: {
    body: {
      required: true,
      content: { "application/json": { schema: roleNameRequestSchema } },
    },
  },
  responses: {
    201: jsonResponse("Role created.", roleSummarySchema),
    ...standardErrors(),
  },
});

const getRoleRoute = createRoute({
  method: "get",
  path: apiPath("/admin/roles/{id}"),
  tags: ["Admin"],
  summary: "Get a role with permissions and members",
  description: "Super-admin only.",
  request: { params: idParamSchema },
  responses: {
    200: jsonResponse("Role detail.", roleDetailSchema),
    ...standardErrors(),
  },
});

const renameRoleRoute = createRoute({
  method: "patch",
  path: apiPath("/admin/roles/{id}"),
  tags: ["Admin"],
  summary: "Rename a role",
  description: "Super-admin only. Same name rules as creating a role.",
  request: {
    params: idParamSchema,
    body: {
      required: true,
      content: { "application/json": { schema: roleNameRequestSchema } },
    },
  },
  responses: {
    200: jsonResponse("Renamed role.", roleDetailSchema),
    ...standardErrors(),
  },
});

const deleteRoleRoute = createRoute({
  method: "delete",
  path: apiPath("/admin/roles/{id}"),
  tags: ["Admin"],
  summary: "Delete a role",
  description:
    "Super-admin only. Deletes the role and its permission grants and member assignments. Users themselves are not deleted.",
  request: { params: idParamSchema },
  responses: {
    200: jsonResponse("Role deleted.", okResponseSchema),
    ...standardErrors(),
  },
});

const setRolePermissionsRoute = createRoute({
  method: "put",
  path: apiPath("/admin/roles/{id}/permissions"),
  tags: ["Admin"],
  summary: "Replace a role's permissions",
  description:
    "Super-admin only. Sets the complete permission list for the role. Unknown permission ids are ignored; default permissions cannot be revoked from users by roles.",
  request: {
    params: idParamSchema,
    body: {
      required: true,
      content: { "application/json": { schema: setRolePermissionsRequestSchema } },
    },
  },
  responses: {
    200: jsonResponse("Updated role.", roleDetailSchema),
    ...standardErrors(),
  },
});

const addRoleMemberRoute = createRoute({
  method: "post",
  path: apiPath("/admin/roles/{id}/members"),
  tags: ["Admin"],
  summary: "Assign a user to a role by username",
  description: "Super-admin only. Idempotent when the user is already a member.",
  request: {
    params: idParamSchema,
    body: {
      required: true,
      content: { "application/json": { schema: roleMemberRequestSchema } },
    },
  },
  responses: {
    200: jsonResponse("Updated role.", roleDetailSchema),
    ...standardErrors(),
  },
});

const removeRoleMemberRoute = createRoute({
  method: "delete",
  path: apiPath("/admin/roles/{id}/members/{userId}"),
  tags: ["Admin"],
  summary: "Remove a member from a role",
  description: "Super-admin only. Idempotent when the user is not a member.",
  request: { params: roleMemberParamSchema },
  responses: {
    200: jsonResponse("Updated role.", roleDetailSchema),
    ...standardErrors(),
  },
});

const analyticsRoute = createRoute({
  method: "get",
  path: apiPath("/admin/analytics"),
  tags: ["Admin"],
  summary: "Read visit analytics",
  description:
    "Super-admin only. Daily rollup totals for the last `days` UTC days (inclusive of today), zero-filled for days without events, plus up to ten most-viewed posts. Post titles are null when the post is no longer published.",
  request: { query: adminAnalyticsQuerySchema },
  responses: {
    200: jsonResponse("Analytics summary.", adminAnalyticsResponseSchema),
    ...standardErrors(),
  },
});

const listUsersRoute = createRoute({
  method: "get",
  path: apiPath("/admin/users"),
  tags: ["Admin"],
  summary: "List users",
  description:
    "Super-admin only. Users newest first, optionally filtered by username prefix (`q`). Each entry includes bound email and assigned role ids.",
  request: { query: adminUserListQuerySchema },
  responses: {
    200: jsonResponse("Paginated users.", adminUserListResponseSchema),
    ...standardErrors(),
  },
});

export function registerAdminRoutes(api: ApiApp): void {
  api.openapi(summaryRoute, async (c) => {
    requireSuperAdmin(c);
    const db = c.get("db");
    const [roles, pending, moderation] = await Promise.all([
      listRoles(db),
      listPendingPosts(db),
      moderationSettings(db),
    ]);
    return c.json(
      {
        roleCount: roles.length,
        pendingPostCount: pending.length,
        moderation: { prePublishReview: moderation.prePublishReview },
      },
      200
    );
  });

  api.openapi(getSettingsRoute, async (c) => {
    requireSuperAdmin(c);
    return c.json(await adminSettingsPayload(c.get("db")), 200);
  });

  api.openapi(updateSettingsRoute, async (c) => {
    requireSuperAdmin(c);
    const db = c.get("db");
    const body = c.req.valid("json");
    const updates: Array<[string, string]> = [];

    if (body.auth) {
      const auth = body.auth;
      if (auth.anonymousPosting !== undefined) {
        updates.push([AUTH_SETTING_KEYS.anonymousPosting, boolSetting(auth.anonymousPosting)]);
      }
      if (auth.profile) {
        const { nickname, bio, avatar, userPage } = auth.profile;
        if (nickname !== undefined) {
          updates.push([AUTH_SETTING_KEYS.profileNickname, boolSetting(nickname)]);
        }
        if (bio !== undefined) updates.push([AUTH_SETTING_KEYS.profileBio, boolSetting(bio)]);
        if (avatar !== undefined) {
          updates.push([AUTH_SETTING_KEYS.profileAvatar, boolSetting(avatar)]);
        }
        if (userPage !== undefined) {
          updates.push([AUTH_SETTING_KEYS.profileUserPage, boolSetting(userPage)]);
        }
      }
      if (auth.credential) {
        if (auth.credential.password !== undefined) {
          updates.push([
            AUTH_SETTING_KEYS.credentialPassword,
            boolSetting(auth.credential.password),
          ]);
        }
        if (auth.credential.email !== undefined) {
          updates.push([AUTH_SETTING_KEYS.credentialEmail, boolSetting(auth.credential.email)]);
        }
      }
      if (auth.verification) {
        const v = auth.verification;
        if (v.rateLimit !== undefined) {
          updates.push([AUTH_SETTING_KEYS.verificationRateLimit, boolSetting(v.rateLimit)]);
        }
        if (v.emailMinuteMax !== undefined) {
          updates.push([
            AUTH_SETTING_KEYS.verificationEmailMinuteMax,
            String(v.emailMinuteMax),
          ]);
        }
        if (v.emailDayMax !== undefined) {
          updates.push([AUTH_SETTING_KEYS.verificationEmailDayMax, String(v.emailDayMax)]);
        }
        if (v.ipMinuteMax !== undefined) {
          updates.push([AUTH_SETTING_KEYS.verificationIpMinuteMax, String(v.ipMinuteMax)]);
        }
        if (v.ipHourMax !== undefined) {
          updates.push([AUTH_SETTING_KEYS.verificationIpHourMax, String(v.ipHourMax)]);
        }
      }
      if (auth.login) {
        const l = auth.login;
        if (l.rateLimit !== undefined) {
          updates.push([AUTH_SETTING_KEYS.loginRateLimit, boolSetting(l.rateLimit)]);
        }
        if (l.maxAttempts !== undefined) {
          updates.push([AUTH_SETTING_KEYS.loginMaxAttempts, String(l.maxAttempts)]);
        }
        if (l.windowMinutes !== undefined) {
          updates.push([AUTH_SETTING_KEYS.loginWindowMinutes, String(l.windowMinutes)]);
        }
      }
      if (auth.deletion?.purgeContent !== undefined) {
        updates.push([
          AUTH_SETTING_KEYS.deletionPurgeContent,
          boolSetting(auth.deletion.purgeContent),
        ]);
      }
    }
    if (body.comments?.allowAnonymous !== undefined) {
      updates.push([
        COMMENT_SETTING_KEYS.allowAnonymous,
        boolSetting(body.comments.allowAnonymous),
      ]);
    }
    if (body.moderation?.prePublishReview !== undefined) {
      updates.push([
        "moderation.pre_publish_review",
        boolSetting(body.moderation.prePublishReview),
      ]);
    }
    if (body.markdown?.enabled !== undefined) {
      updates.push([MARKDOWN_SETTING_KEYS.enabled, boolSetting(body.markdown.enabled)]);
    }
    if (body.oauth) {
      if (body.oauth.github !== undefined) {
        updates.push([OAUTH_SETTING_KEYS.github, boolSetting(body.oauth.github)]);
      }
      if (body.oauth.google !== undefined) {
        updates.push([OAUTH_SETTING_KEYS.google, boolSetting(body.oauth.google)]);
      }
      if (body.oauth.oidc !== undefined) {
        updates.push([OAUTH_SETTING_KEYS.oidc, boolSetting(body.oauth.oidc)]);
      }
    }
    if (body.analytics?.enabled !== undefined) {
      updates.push([ANALYTICS_SETTING_KEYS.enabled, boolSetting(body.analytics.enabled)]);
    }

    for (const [key, value] of updates) {
      await setSetting(db, key, value);
    }
    return c.json(await adminSettingsPayload(db), 200);
  });

  api.openapi(permissionsRoute, async (c) => {
    requireSuperAdmin(c);
    return c.json({ items: PERMISSION_LIST }, 200);
  });

  api.openapi(listRolesRoute, async (c) => {
    requireSuperAdmin(c);
    const roles = await listRoles(c.get("db"));
    return c.json({ items: roles.map(roleSummaryPayload) }, 200);
  });

  api.openapi(createRoleRouteDef, async (c) => {
    requireSuperAdmin(c);
    const result = await createRole(c.get("db"), c.req.valid("json").name);
    if (!result.ok) throw roleErrorToApi(result.error);
    return c.json(roleSummaryPayload(result.role), 201);
  });

  api.openapi(getRoleRoute, async (c) => {
    requireSuperAdmin(c);
    const detail = await roleDetailPayload(c, c.req.valid("param").id);
    if (!detail) throw notFound("Role not found.");
    return c.json(detail, 200);
  });

  api.openapi(renameRoleRoute, async (c) => {
    requireSuperAdmin(c);
    const id = c.req.valid("param").id;
    const result = await renameRole(c.get("db"), id, c.req.valid("json").name);
    if (!result.ok) throw roleErrorToApi(result.error);
    const detail = await roleDetailPayload(c, id);
    if (!detail) throw notFound("Role not found.");
    return c.json(detail, 200);
  });

  api.openapi(deleteRoleRoute, async (c) => {
    requireSuperAdmin(c);
    const id = c.req.valid("param").id;
    const role = await getRole(c.get("db"), id);
    if (!role) throw notFound("Role not found.");
    await deleteRole(c.get("db"), id);
    return c.json({ ok: true as const }, 200);
  });

  api.openapi(setRolePermissionsRoute, async (c) => {
    requireSuperAdmin(c);
    const id = c.req.valid("param").id;
    const role = await getRole(c.get("db"), id);
    if (!role) throw notFound("Role not found.");
    await setRolePermissions(c.get("db"), id, c.req.valid("json").permissions);
    const detail = await roleDetailPayload(c, id);
    if (!detail) throw notFound("Role not found.");
    return c.json(detail, 200);
  });

  api.openapi(addRoleMemberRoute, async (c) => {
    requireSuperAdmin(c);
    const id = c.req.valid("param").id;
    const role = await getRole(c.get("db"), id);
    if (!role) throw notFound("Role not found.");
    const username = c.req.valid("json").username.trim();
    if (!username) throw invalidField("username", "Username is required.");
    const user = await userByUsername(c.get("db"), username);
    if (!user) throw notFound("No user with that username.");
    await assignRoleToUser(c.get("db"), user.id, id);
    const detail = await roleDetailPayload(c, id);
    if (!detail) throw notFound("Role not found.");
    return c.json(detail, 200);
  });

  api.openapi(removeRoleMemberRoute, async (c) => {
    requireSuperAdmin(c);
    const { id, userId } = c.req.valid("param");
    const role = await getRole(c.get("db"), id);
    if (!role) throw notFound("Role not found.");
    await removeRoleFromUser(c.get("db"), userId, id);
    const detail = await roleDetailPayload(c, id);
    if (!detail) throw notFound("Role not found.");
    return c.json(detail, 200);
  });

  api.openapi(analyticsRoute, async (c) => {
    requireSuperAdmin(c);
    const db = c.get("db");
    const { days } = c.req.valid("query");
    const summary = await new AnalyticsRepository(db).summary(days);
    const posts = await new PostRepository(db).listByIds(
      summary.topPosts.map((post) => post.postId),
      summary.topPosts.length
    );
    const titles = new Map(posts.map((post) => [post.id, post.title]));
    return c.json(
      {
        range: summary.range,
        totals: summary.totals,
        daily: summary.daily,
        topPosts: summary.topPosts.map((post) => ({
          postId: post.postId,
          title: titles.get(post.postId) ?? null,
          views: post.views,
        })),
      },
      200
    );
  });

  api.openapi(listUsersRoute, async (c) => {
    requireSuperAdmin(c);
    const db = c.get("db");
    const { page, pageSize } = c.req.valid("query");
    const q = c.req.valid("query").q?.trim() ?? "";
    const rows = await new UserRepository(db).list(
      pageSize + 1,
      (page - 1) * pageSize,
      q || undefined
    );
    const hasMore = rows.length > pageSize;
    const users = hasMore ? rows.slice(0, pageSize) : rows;
    const rolesByUser = await listUserRoleIdsForUsers(
      db,
      users.map((user) => user.id)
    );
    const origin = c.get("publicOrigin");
    return c.json(
      {
        items: users.map((user) =>
          adminUserPayload(user, rolesByUser.get(user.id) ?? [], origin)
        ),
        pagination: { page, pageSize, hasMore },
      },
      200
    );
  });
}
