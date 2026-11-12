# TODO / Backlog

Deferred work tracked for follow-up, roughly in priority order. Update this
file when items land or are dropped.

## Deferred from earlier phases

_No deferred account-system work remains._

## Future plugins (Phase 7)

- `qq` — official QQ open-platform bot (webhook callback).
- `analytics` — visit and engagement statistics.
- `levels` — gamification / trust levels.

## Hardening & follow-ups

- **CSRF hardening** — forms rely on `SameSite=Lax`; explicit Origin/Referer
  checks to be evaluated before public release.
- **Report appeal flow** — let authors appeal a resolved report.
- **Moderation notifications** — notify authors when a post is approved,
  rejected, or reported content is removed.
- **Rate-limit UX** — the `rate_limited` message only renders when the email
  login form is enabled; surface it more consistently.
- **Re-review on edit** — when pre-publication review is on, edited posts keep
  their current status; consider sending edited posts back to `pending`.

## Done (for reference)

- **Forum completeness pass** (before Phase 7) — made the `posts` table
  self-contained in `CORE_SCHEMA` (it previously only existed in the legacy
  migration, so a fresh deploy without `wrangler d1 migrations apply` would fail
  on the first post with "no such table: posts"); allowed anonymous comments
  when `auth.enabled` is off (comments otherwise became unreachable); exposed
  the previously-hidden deployer toggles in **Admin → Settings** (anonymous
  posting, anonymous comments, profile fields, credential methods, purge-on-
  delete) and wired up `auth.credential.password` to actually gate the
  password-login and registration forms.
- Pre-publication review (toggle + pending queue + approve/reject) — Phase 5/6,
  in `@rinf/plugin-admin`.
- Post & comment deletion + report system — Phase 5.
- Post & comment editing (`post:edit:own`/`edit:any`, `comment:edit:own`/
  `edit:any`) — basic forum capabilities.
- Report review flow — reported content is not auto-removed; a moderator's
  explicit decision removes (resolve) or keeps (dismiss) the content.
- Markdown editor plugin (`@rinf/plugin-markdown`) — `markdown.enabled` toggle,
  Write/Preview editor, XSS-safe server-side rendering, plain-text excerpts.
- OAuth / SSO plugin (`@rinf/plugin-oauth`) — GitHub + Google + OIDC SSO,
  deployer-configured via env, per-provider `oauth.*.enabled` toggles (default
  off), CSRF-safe `state` flow, account linking by provider id or email.

