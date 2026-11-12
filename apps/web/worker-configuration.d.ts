interface Env {
  DB: D1Database;
  AVATARS: R2Bucket;
  RESEND_API_KEY?: string;
  RESEND_FROM?: string;
  /** Deployer-configured super admin credentials. */
  RINF_ADMIN_USERNAME?: string;
  RINF_ADMIN_PASSWORD?: string;
  /** Deployer-configured OAuth / SSO clients. */
  OAUTH_GITHUB_CLIENT_ID?: string;
  OAUTH_GITHUB_CLIENT_SECRET?: string;
  OAUTH_GOOGLE_CLIENT_ID?: string;
  OAUTH_GOOGLE_CLIENT_SECRET?: string;
  OAUTH_OIDC_ISSUER?: string;
  OAUTH_OIDC_CLIENT_ID?: string;
  OAUTH_OIDC_CLIENT_SECRET?: string;
}
