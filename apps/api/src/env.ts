import type { D1DatabaseLike } from "@rinf/core";
import type { PublicUser } from "@rinf/plugin-auth";

/**
 * Runtime bindings and deployer configuration for the API Worker.
 *
 * Everything that varies per deployment lives here (Cloudflare bindings plus
 * `RINF_*` environment variables documented in `docs/ai/FRONTEND_GUIDE.md`).
 */
export interface Env {
  DB: D1Database;
  AVATARS?: R2Bucket;

  /** Public site name returned by `GET /api/v1/site`. Defaults to `rinf`. */
  RINF_SITE_NAME?: string;
  /** Canonical public API origin, e.g. `https://api.example.com`. Used to build absolute URLs. */
  RINF_PUBLIC_ORIGIN?: string;
  /** Comma/whitespace-separated exact frontend origins allowed by CORS and OAuth `returnTo`. */
  RINF_ALLOWED_ORIGINS?: string;
  /** `lax` (default, same-site) or `none` (cross-site mode; always adds `Secure`). */
  RINF_COOKIE_SAMESITE?: string;

  RINF_ADMIN_USERNAME?: string;
  RINF_ADMIN_PASSWORD?: string;

  RESEND_API_KEY?: string;
  RESEND_FROM?: string;

  OAUTH_GITHUB_CLIENT_ID?: string;
  OAUTH_GITHUB_CLIENT_SECRET?: string;
  OAUTH_GOOGLE_CLIENT_ID?: string;
  OAUTH_GOOGLE_CLIENT_SECRET?: string;
  OAUTH_OIDC_ISSUER?: string;
  OAUTH_OIDC_CLIENT_ID?: string;
  OAUTH_OIDC_CLIENT_SECRET?: string;
}

/** Request-scoped values resolved once per request by the context middleware. */
export interface Variables {
  db: D1DatabaseLike;
  /** Canonical origin used for absolute URLs (avatars). */
  publicOrigin: string;
  authEnabled: boolean;
  user: PublicUser | null;
  permissions: string[];
  isSuperAdmin: boolean;
  canModerate: boolean;
}

export type AppEnv = {
  Bindings: Env;
  Variables: Variables;
};
