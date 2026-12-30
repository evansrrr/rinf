# TODO / Backlog

Deferred work tracked for follow-up, roughly in priority order. Update this
file when items land or are dropped.

## Next phase — integrations

- `levels` — gamification / trust levels built on `auth`.
- `qq` — official QQ open-platform bot (webhook callback).

## Deferred / follow-ups

- **Report appeal flow** — let authors appeal a resolved report. Appeals
  currently cover hidden posts only, not reported-and-removed comments.
- **Analytics retention policy** — `analytics_daily` keeps daily rollups
  indefinitely with no automatic purge; decide a retention window and cleanup
  job before long-term production use.

## Done (for reference)

- **Analytics module** (`@rinf/plugin-analytics`) — settings-gated
  `POST /api/v1/analytics/views` recording `page_view`/`post_view` events into
  daily rollups with per-client write rate limiting, super-admin
  `GET /api/v1/admin/analytics?days=` summary (totals, zero-filled daily
  series, top posts), `analytics.enabled` setting/capability, contract schemas,
  integration tests, and OpenAPI/guide updates.

- **Backend-only API v1** (Phase 7) — Hono Worker under `/api/v1`,
  `packages/contracts`, generated OpenAPI document, runtime
  `/api/v1/openapi.json`, CSRF/Origin enforcement, exact CORS allowlist,
  HttpOnly sessions, idempotent `PUT`/`DELETE` engagement endpoints, frontend
  removal, AI frontend guide (`docs/ai/FRONTEND_GUIDE.md`) and `llms.txt`.
- **API v1 hardening** — CI OpenAPI drift check, email/verification and OAuth
  integration coverage, login/verification rate-limit coverage, auth-disabled
  deployment coverage, `.dev.vars.example`.
- **Re-review on edit** — author edits re-enter `pending` while
  `moderation.prePublishReview` is enabled; moderator edits keep their status.
- **Moderation notifications** — authors are notified when a post is approved,
  rejected, removed by a report, or when an appeal is decided.
- **Rate-limit behavior** — API returns `429 rate_limited` with `Retry-After`
  and `details.retryAfterSeconds`; presentation is the frontend's concern.
- **CSRF hardening** — explicit Origin/Referer validation plus double-submit
  token on every mutating API request.
- **Forum completeness pass** — made the `posts` table self-contained in
  `CORE_SCHEMA`; allowed anonymous comments when `auth.enabled` is off; exposed
  deployer toggles through the admin settings API.
- **Pre-publication review** (toggle + pending queue + approve/reject) — in
  `@rinf/plugin-admin`.
- **Post & comment deletion + report system** — Phase 5.
- **Post & comment editing** (`post:edit:own`/`:any`, `comment:edit:own`/`:any`).
- **Markdown rendering** (`@rinf/plugin-markdown`) — server-side safe HTML and
  plain-text excerpts.
- **OAuth / SSO** (`@rinf/plugin-oauth`) — GitHub, Google, and OpenID Connect.
