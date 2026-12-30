import { z } from "@hono/zod-openapi";

/**
 * Stable machine-readable error codes returned by the API.
 *
 * Frontends should branch on `error.code` rather than parsing `error.message`.
 * New codes are additive; existing codes never change meaning.
 */
export const API_ERROR_CODES = [
  // Generic / transport
  "bad_request",
  "validation_failed",
  "unauthorized",
  "forbidden",
  "not_found",
  "method_not_allowed",
  "rate_limited",
  "csrf_failed",
  "origin_not_allowed",
  "feature_disabled",
  "conflict",
  "internal_error",
  // Authentication & account
  "missing_credentials",
  "invalid_credentials",
  "username_required",
  "username_length",
  "username_characters",
  "username_taken",
  "password_too_short",
  "password_incorrect",
  "user_not_found",
  "email_invalid",
  "email_taken",
  "invalid_code",
  "verification_rate_limited",
  "email_failed",
  "confirm_mismatch",
  "avatar_disabled",
  "avatar_too_large",
  "avatar_unsupported",
  "oauth_failed",
  // Content
  "invalid_parent",
  "cannot_subscribe_own_post",
  // Administration
  "role_name_invalid",
  "role_name_taken",
  "role_not_found",
] as const;

export type ApiErrorCode = (typeof API_ERROR_CODES)[number];

export const apiErrorCodeSchema = z
  .enum(API_ERROR_CODES)
  .openapi("ApiErrorCode", {
    description: "Stable machine-readable error code. Branch on this, not on the message.",
  });

/** Shape of one field-level validation issue in `error.details`. */
export const validationIssueSchema = z
  .object({
    path: z.string(),
    message: z.string(),
    code: z.string().optional(),
  })
  .openapi("ValidationIssue");

/** Shape of `error.details` on rate-limited responses. */
export const retryMetadataSchema = z
  .object({
    retryAfterSeconds: z.number().int().min(0),
  })
  .openapi("RetryMetadata");

export const apiErrorSchema = z
  .object({
    error: z.object({
      code: apiErrorCodeSchema,
      message: z.string().openapi({
        description: "Human-readable English message for developers and fallback display.",
      }),
      details: z
        .union([z.array(validationIssueSchema), retryMetadataSchema])
        .optional()
        .openapi({
          description:
            "Optional structured context: validation issues on 400 validation_failed, or retry metadata on 429 rate_limited.",
        }),
    }),
  })
  .openapi("ApiError", {
    description: "Every non-2xx JSON response uses this envelope.",
  });

export type ApiErrorBody = z.infer<typeof apiErrorSchema>;
