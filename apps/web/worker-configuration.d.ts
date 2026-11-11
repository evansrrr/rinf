interface Env {
  DB: D1Database;
  AVATARS: R2Bucket;
  RESEND_API_KEY?: string;
  RESEND_FROM?: string;
  /** Deployer-configured super admin credentials. */
  RINF_ADMIN_USERNAME?: string;
  RINF_ADMIN_PASSWORD?: string;
}
