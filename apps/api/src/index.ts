import { app } from "./app";
import type { Env } from "./env";
import { serveAvatar } from "./lib/avatar";

/**
 * Cloudflare Worker entry point.
 *
 * `/avatars/<key>` streams image uploads from R2 with immutable caching; every
 * other request is handled by the JSON API under `/api/v1` (see `app.ts`).
 */
export default {
  async fetch(request: Request, env: Env, ctx: ExecutionContext): Promise<Response> {
    const url = new URL(request.url);
    if (url.pathname.startsWith("/avatars/")) {
      return serveAvatar(request, env.AVATARS);
    }
    return app.fetch(request, env, ctx);
  },
} satisfies ExportedHandler<Env>;
