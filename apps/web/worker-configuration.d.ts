interface Env {
  DB: D1Database;
  AVATARS: R2Bucket;
  RESEND_API_KEY?: string;
  RESEND_FROM?: string;
}
