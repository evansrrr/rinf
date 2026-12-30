import { createRoute } from "@hono/zod-openapi";
import type { D1DatabaseLike } from "@rinf/core";
import {
  accountSchema,
  avatarUploadRequestSchema,
  bindEmailRequestSchema,
  changePasswordRequestSchema,
  deleteAccountRequestSchema,
  idParamSchema,
  okResponseSchema,
  sessionListResponseSchema,
  updateProfileRequestSchema,
} from "@rinf/contracts";
import {
  changePassword,
  consumeVerificationCode,
  deleteAccount,
  listUserSessions,
  revokeOtherSessions,
  revokeSession,
  setUserEmail,
  updateProfile,
  UserRepository,
} from "@rinf/plugin-auth";
import { ApiError, featureDisabled, invalidField, unauthorized } from "../errors";
import { requireUser } from "../guards";
import { isOwnAvatarUrl, avatarKeyFromUrl, MAX_AVATAR_BYTES, storeAvatar, validateAvatar } from "../lib/avatar";
import { clearSessionCookie, readCookie } from "../lib/cookies";
import { apiPath, errorJson, jsonResponse, standardErrors, type ApiApp } from "../openapi";
import { serializeUserSummary, toIso } from "../serializers";
import { authSettings } from "../services";

async function accountPayload(db: D1DatabaseLike, userId: string, origin: string) {
  const row = await new UserRepository(db).findById(userId);
  if (!row) throw unauthorized();
  const settings = await authSettings(db);
  return {
    user: serializeUserSummary(
      {
        id: row.id,
        username: row.username,
        displayName: row.display_name ?? row.username,
        avatarUrl: row.avatar_url,
      },
      origin
    )!,
    bio: settings.profile.bio ? row.bio : null,
    email: row.email,
    hasPassword: Boolean(row.password_hash),
  };
}

const getMeRoute = createRoute({
  method: "get",
  path: apiPath("/me"),
  tags: ["Account"],
  summary: "Get the signed-in account",
  description: "Returns the signed-in account's profile summary, bound email, and whether a password is set.",
  responses: {
    200: jsonResponse("The signed-in account.", accountSchema),
    ...standardErrors(),
  },
});

const updateProfileRoute = createRoute({
  method: "patch",
  path: apiPath("/me/profile"),
  tags: ["Account"],
  summary: "Update display name and bio",
  description:
    "Partial update. Omit a field to leave it unchanged; send null or an empty string to clear it. Fields disabled by deployment settings are ignored.",
  request: {
    body: {
      required: true,
      content: { "application/json": { schema: updateProfileRequestSchema } },
    },
  },
  responses: {
    200: jsonResponse("Updated account.", accountSchema),
    ...standardErrors(),
  },
});

const uploadAvatarRoute = createRoute({
  method: "post",
  path: apiPath("/me/avatar"),
  tags: ["Account"],
  summary: "Upload an avatar",
  description: `Multipart form upload with a \`file\` field (JPEG, PNG, or WebP, max ${Math.floor(MAX_AVATAR_BYTES / (1024 * 1024))} MB). Detected by file signature, not by the declared content type. Stores the new file in R2, removes the previous one, and returns the updated account with an absolute \`avatarUrl\`.`,
  request: {
    body: {
      required: true,
      content: { "multipart/form-data": { schema: avatarUploadRequestSchema } },
    },
  },
  responses: {
    200: jsonResponse("Avatar updated.", accountSchema),
    413: errorJson("Image is larger than the limit (avatar_too_large)."),
    415: errorJson("File is not a JPEG, PNG, or WebP image (avatar_unsupported)."),
    ...standardErrors(),
  },
});

const changePasswordRoute = createRoute({
  method: "post",
  path: apiPath("/me/password"),
  tags: ["Account"],
  summary: "Change or set a password",
  description:
    "Requires the current password unless the account has no password yet (email-only or OAuth accounts). Revokes every other session while keeping this one signed in.",
  request: {
    body: {
      required: true,
      content: { "application/json": { schema: changePasswordRequestSchema } },
    },
  },
  responses: {
    200: jsonResponse("Password changed.", okResponseSchema),
    ...standardErrors(),
  },
});

const deleteMeRoute = createRoute({
  method: "delete",
  path: apiPath("/me"),
  tags: ["Account"],
  summary: "Delete the account",
  description:
    "Requires `confirm` to equal the username exactly. Content is anonymized or purged depending on the deployment's `deletion.purgeContent` setting. Clears the session cookie.",
  request: {
    body: {
      required: true,
      content: { "application/json": { schema: deleteAccountRequestSchema } },
    },
  },
  responses: {
    200: jsonResponse("Account deleted.", okResponseSchema),
    ...standardErrors(),
  },
});

const bindEmailRoute = createRoute({
  method: "post",
  path: apiPath("/me/email"),
  tags: ["Account"],
  summary: "Bind an email to the account",
  description:
    "Consumes a `purpose=bind_email` verification code and binds the email to the signed-in account. Returns the updated account.",
  request: {
    body: {
      required: true,
      content: { "application/json": { schema: bindEmailRequestSchema } },
    },
  },
  responses: {
    200: jsonResponse("Email bound.", accountSchema),
    ...standardErrors(),
  },
});

const listSessionsRoute = createRoute({
  method: "get",
  path: apiPath("/me/sessions"),
  tags: ["Account"],
  summary: "List active sessions",
  description: "Lists the account's non-expired sessions, newest first, marking the current one.",
  responses: {
    200: jsonResponse("Active sessions.", sessionListResponseSchema),
    ...standardErrors(),
  },
});

const revokeOtherSessionsRoute = createRoute({
  method: "delete",
  path: apiPath("/me/sessions"),
  tags: ["Account"],
  summary: "Revoke all other sessions",
  description: "Signs out every session of this account except the one making the request.",
  responses: {
    200: jsonResponse("Other sessions revoked.", okResponseSchema),
    ...standardErrors(),
  },
});

const revokeSessionRoute = createRoute({
  method: "delete",
  path: apiPath("/me/sessions/{id}"),
  tags: ["Account"],
  summary: "Revoke one session",
  description: "Revokes a single session belonging to this account. Idempotent; unknown ids are ignored.",
  request: { params: idParamSchema },
  responses: {
    200: jsonResponse("Session revoked.", okResponseSchema),
    ...standardErrors(),
  },
});

export function registerAccountRoutes(api: ApiApp): void {
  api.openapi(getMeRoute, async (c) => {
    const user = requireUser(c);
    const account = await accountPayload(c.get("db"), user.id, c.get("publicOrigin"));
    return c.json(account, 200);
  });

  api.openapi(updateProfileRoute, async (c) => {
    const user = requireUser(c);
    const db = c.get("db");
    const settings = await authSettings(db);
    const body = c.req.valid("json");

    // An omitted field stays unchanged; null/empty clears it.
    const patch: { displayName?: string | null; bio?: string | null } = {};
    if (settings.profile.nickname && body.displayName !== undefined) {
      patch.displayName = body.displayName?.trim() || null;
    }
    if (settings.profile.bio && body.bio !== undefined) {
      patch.bio = body.bio?.trim() || null;
    }

    await updateProfile(db, user.id, patch);
    const account = await accountPayload(db, user.id, c.get("publicOrigin"));
    return c.json(account, 200);
  });

  api.openapi(uploadAvatarRoute, async (c) => {
    const user = requireUser(c);
    const db = c.get("db");
    const settings = await authSettings(db);
    const bucket = c.env.AVATARS;
    if (!settings.profile.avatar || !bucket) {
      throw new ApiError(403, "avatar_disabled", "Avatar uploads are disabled for this deployment.");
    }

    // The OpenAPI multipart validator already parsed (and cached) the form on
    // the Hono request, so read it through `parseBody` instead of re-reading
    // the consumed raw stream.
    const form = await c.req.parseBody();
    const file = form["file"];
    if (!(file instanceof File) || file.size === 0) {
      throw invalidField("file", "Expected a multipart/form-data body with a non-empty `file` field.");
    }

    const checked = await validateAvatar(file);
    if (!checked.ok) {
      if (checked.reason === "too_large") {
        throw new ApiError(413, "avatar_too_large", "That image is larger than the 2 MB limit.");
      }
      throw new ApiError(415, "avatar_unsupported", "That file is not a JPEG, PNG, or WebP image.");
    }

    const previous = await new UserRepository(db).findById(user.id);
    const stored = await storeAvatar(bucket, user.id, file, checked.image);
    await updateProfile(db, user.id, { avatarUrl: stored.storedUrl });

    // Remove the previous R2 object only after the new avatar is saved.
    if (previous?.avatar_url && isOwnAvatarUrl(previous.avatar_url, user.id)) {
      const oldKey = avatarKeyFromUrl(previous.avatar_url);
      if (oldKey !== stored.key) {
        await bucket.delete(oldKey);
      }
    }

    const account = await accountPayload(db, user.id, c.get("publicOrigin"));
    return c.json(account, 200);
  });

  api.openapi(changePasswordRoute, async (c) => {
    const user = requireUser(c);
    const db = c.get("db");
    const settings = await authSettings(db);
    if (!settings.credential.password) throw featureDisabled("Password login is disabled.");
    const body = c.req.valid("json");
    const keepSessionToken = readCookie(c.req.raw, "rinf_session");
    const result = await changePassword(db, user.id, body.currentPassword, body.newPassword, {
      keepSessionToken,
    });
    if (!result.ok) {
      if (result.error === "user_not_found") {
        throw new ApiError(404, result.error, "Account not found.");
      }
      if (result.error === "password_incorrect") {
        throw new ApiError(400, result.error, "Current password is incorrect.");
      }
      throw new ApiError(400, result.error, "Password must be at least 8 characters.");
    }
    return c.json({ ok: true as const }, 200);
  });

  api.openapi(deleteMeRoute, async (c) => {
    const user = requireUser(c);
    const db = c.get("db");
    const body = c.req.valid("json");
    if (body.confirm !== user.username) {
      throw new ApiError(400, "confirm_mismatch", "Type your username exactly to confirm account deletion.");
    }
    const settings = await authSettings(db);
    const previous = await new UserRepository(db).findById(user.id);
    await deleteAccount(db, user.id, { purgeContent: settings.deletion.purgeContent });
    if (previous?.avatar_url && isOwnAvatarUrl(previous.avatar_url, user.id)) {
      const bucket = c.env.AVATARS;
      if (bucket) await bucket.delete(avatarKeyFromUrl(previous.avatar_url));
    }
    c.header("Set-Cookie", clearSessionCookie(c.req.raw, c.env));
    return c.json({ ok: true as const }, 200);
  });

  api.openapi(bindEmailRoute, async (c) => {
    const user = requireUser(c);
    const db = c.get("db");
    const body = c.req.valid("json");
    const email = body.email.trim().toLowerCase();
    const code = body.code.trim();

    if (!(await consumeVerificationCode(db, email, code, "bind_email"))) {
      throw new ApiError(400, "invalid_code", "That code is invalid or has expired.");
    }
    const result = await setUserEmail(db, user.id, email);
    if (!result.ok) {
      if (result.error === "email_taken") {
        throw new ApiError(409, "email_taken", "That email is already in use by another account.");
      }
      throw new ApiError(400, "email_invalid", "That email address is invalid.");
    }
    const account = await accountPayload(db, user.id, c.get("publicOrigin"));
    return c.json(account, 200);
  });

  api.openapi(listSessionsRoute, async (c) => {
    const user = requireUser(c);
    const sessions = await listUserSessions(c.get("db"), c.req.raw, user.id);
    return c.json(
      {
        items: sessions.map((session) => ({
          id: session.id,
          current: session.current,
          createdAt: toIso(session.createdAt),
          expiresAt: toIso(session.expiresAt),
        })),
      },
      200
    );
  });

  api.openapi(revokeOtherSessionsRoute, async (c) => {
    const user = requireUser(c);
    await revokeOtherSessions(c.get("db"), c.req.raw, user.id);
    return c.json({ ok: true as const }, 200);
  });

  api.openapi(revokeSessionRoute, async (c) => {
    const user = requireUser(c);
    await revokeSession(c.get("db"), user.id, c.req.valid("param").id);
    return c.json({ ok: true as const }, 200);
  });
}
