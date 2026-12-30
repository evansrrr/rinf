import { z } from "@hono/zod-openapi";
import { isoDateTimeSchema, userProfileSchema, userSummarySchema, viewerSchema } from "./common";

export const verificationPurposeSchema = z
  .enum(["login", "bind_email", "reset_password"])
  .openapi("VerificationPurpose", {
    description:
      "Why a verification code is being requested. login signs in or creates an account; bind_email adds an email to the signed-in account; reset_password resets a forgotten password.",
  });

export const registerRequestSchema = z
  .object({
    username: z
      .string()
      .min(2)
      .max(32)
      .regex(/^[\p{L}\p{N}_-]+$/u)
      .openapi({
        description: "2-32 Unicode letters, digits, `_` or `-`.",
        example: "alice",
      }),
    password: z.string().min(8).max(200).openapi({
      description: "At least 8 characters.",
      example: "correct horse battery staple",
    }),
    displayName: z.string().max(80).optional().openapi({ example: "Alice" }),
    bio: z.string().max(500).optional(),
  })
  .openapi("RegisterRequest");

export const loginRequestSchema = z
  .object({
    username: z.string().min(1).openapi({ example: "alice" }),
    password: z.string().min(1).openapi({ example: "correct horse battery staple" }),
  })
  .openapi("LoginRequest");

export const emailVerificationRequestSchema = z
  .object({
    email: z.string().email().max(254).openapi({ example: "alice@example.com" }),
    purpose: verificationPurposeSchema.default("login"),
  })
  .openapi("EmailVerificationRequest");

export const emailCodeLoginRequestSchema = z
  .object({
    email: z.string().email().max(254),
    code: z
      .string()
      .regex(/^\d{6}$/)
      .openapi({ description: "6-digit code from the email.", example: "123456" }),
  })
  .openapi("EmailCodeLoginRequest");

export const passwordResetRequestSchema = z
  .object({
    email: z.string().email().max(254),
    code: z.string().regex(/^\d{6}$/).openapi({ description: "6-digit code from the email.", example: "123456" }),
    newPassword: z.string().min(8).max(200).openapi({ description: "At least 8 characters." }),
  })
  .openapi("PasswordResetRequest");

export const changePasswordRequestSchema = z
  .object({
    currentPassword: z
      .string()
      .default("")
      .openapi({
        description:
          "Current password. Optional (empty) for accounts that have no password yet (email/OAuth-only accounts).",
      }),
    newPassword: z.string().min(8).max(200).openapi({ description: "At least 8 characters." }),
  })
  .openapi("ChangePasswordRequest");

export const bindEmailRequestSchema = z
  .object({
    email: z.string().email().max(254),
    code: z
      .string()
      .regex(/^\d{6}$/)
      .openapi({ description: "6-digit code requested with purpose=bind_email.", example: "123456" }),
  })
  .openapi("BindEmailRequest");

export const deleteAccountRequestSchema = z
  .object({
    confirm: z.string().min(1).openapi({
      description: "Must exactly equal the signed-in user's username.",
      example: "alice",
    }),
  })
  .openapi("DeleteAccountRequest");

export const sessionInfoSchema = z
  .object({
    id: z.string(),
    current: z.boolean().openapi({ description: "True for the session making this request." }),
    createdAt: isoDateTimeSchema,
    expiresAt: isoDateTimeSchema,
  })
  .openapi("SessionInfo");

export const sessionListResponseSchema = z
  .object({ items: z.array(sessionInfoSchema) })
  .openapi("SessionListResponse");

export const csrfResponseSchema = z
  .object({
    csrfToken: z.string().openapi({
      description:
        "Double-submit token. Also stored in the HttpOnly `rinf_csrf` cookie. Send it back in the `X-CSRF-Token` header on every POST/PUT/PATCH/DELETE request.",
    }),
  })
  .openapi("CsrfResponse");

export const authSessionResponseSchema = z
  .object({ viewer: viewerSchema })
  .openapi("AuthSessionResponse");

export const accountSchema = z
  .object({
    user: userSummarySchema,
    bio: z.string().nullable(),
    email: z.string().nullable().openapi({
      description: "Bound email, or null. Only visible to the account owner.",
    }),
    hasPassword: z.boolean().openapi({ description: "Whether the account has a password set." }),
  })
  .openapi("Account");

export const avatarUploadRequestSchema = z
  .object({
    file: z.any().openapi({
      type: "string",
      format: "binary",
      description: "Image file: JPEG, PNG, or WebP, max 2 MB. Detected by file signature.",
    }),
  })
  .openapi("AvatarUploadRequest");

export const updateProfileRequestSchema = z
  .object({
    displayName: z.string().max(80).nullable().optional().openapi({
      description: "New display name (empty/null clears it, falling back to username).",
    }),
    bio: z.string().max(500).nullable().optional().openapi({
      description: "New bio (empty/null clears it).",
    }),
  })
  .openapi("UpdateProfileRequest");

export const oauthStartQuerySchema = z.object({
  returnTo: z
    .string()
    .optional()
    .openapi({
      description:
        "Where the browser should land after the OAuth callback. Either a same-origin absolute path (`/posts/1`) or an exact origin listed in RINF_ALLOWED_ORIGINS. Invalid values fall back to `/`.",
      example: "/",
    }),
});

export const oauthStartResponseSchema = z
  .object({
    authorizeUrl: z.string().url().openapi({
      description: "Provider authorization URL. Navigate the browser to it.",
    }),
  })
  .openapi("OAuthStartResponse");

export const oauthCallbackQuerySchema = z.object({
  code: z.string().optional(),
  state: z.string().optional(),
  error: z.string().optional(),
  error_description: z.string().optional(),
});

export const oauthProviderParamSchema = z.object({
  provider: z.string().openapi({ example: "github" }),
});

export const userProfileResponseSchema = z
  .object({
    user: userProfileSchema,
    isOwnProfile: z.boolean(),
  })
  .openapi("UserProfileResponse");
