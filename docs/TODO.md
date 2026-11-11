# TODO / Backlog

Deferred work tracked for follow-up, roughly in priority order. Update this
file when items land or are dropped.

## Deferred from earlier phases

1. **Markdown editor** — the default post/comment editor is plain text only.
   Markdown (or rich text) support should be added as a plugin later; the core
   `posts.content` / `comments.content` fields already store arbitrary text.
2. **OAuth connectors (GitHub / Google)** — deployer-configured; requires
   per-platform OAuth app credentials. The `OAuthConnector` abstraction already
   exists in `@rinf/plugin-auth`.
3. **SSO login** — deployer-configured (OIDC/OAuth2). Not implemented.

## Future plugins (Phase 7)

- `markdown` — Markdown editor + rendering for posts/comments.
- `github` — GitHub profile integration.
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

- Pre-publication review (toggle + pending queue + approve/reject) — Phase 5/6,
  in `@rinf/plugin-admin`.
- Post & comment deletion + report system — Phase 5.
- Post & comment editing (`post:edit:own`/`edit:any`, `comment:edit:own`/
  `edit:any`) — basic forum capabilities.
- Report review flow — reported content is not auto-removed; a moderator's
  explicit decision removes (resolve) or keeps (dismiss) the content.

