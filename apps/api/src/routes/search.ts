import { createRoute } from "@hono/zod-openapi";
import { consumeWriteBudget, PostRepository, writeLimitSubject } from "@rinf/core";
import { postListResponseSchema, searchQuerySchema } from "@rinf/contracts";
import { clientIp } from "@rinf/plugin-auth";
import { rateLimited } from "../errors";
import { apiPath, jsonResponse, standardErrors, type ApiApp } from "../openapi";
import { serializePostSummary } from "../serializers";
import { commentCounts, engagementForPosts, postAuthors } from "../services";

const searchRoute = createRoute({
  method: "get",
  path: apiPath("/search"),
  tags: ["Posts"],
  summary: "Search published posts",
  description:
    "ASCII case-insensitive substring search over published post titles and bodies (title matches rank first, then newest); non-ASCII characters match case-sensitively. By default only the last 365 days are scanned; pass `all=true` to search all history (subject to a per-account/IP read budget). An empty `q` returns an empty page.",
  request: { query: searchQuerySchema },
  responses: {
    200: jsonResponse("Matching posts.", postListResponseSchema),
    ...standardErrors(),
  },
});

export function registerSearchRoutes(api: ApiApp): void {
  api.openapi(searchRoute, async (c) => {
    const db = c.get("db");
    const query = c.req.valid("query");
    const q = (query.q ?? "").trim();
    const { page, pageSize } = query;
    const allTime = query.all === "true";

    if (!q) {
      return c.json(
        { items: [], pagination: { page, pageSize, hasMore: false } },
        200
      );
    }

    if (allTime) {
      const limit = await consumeWriteBudget(
        db,
        "search.all",
        writeLimitSubject(c.get("user")?.id ?? null, clientIp(c.req.raw))
      );
      if (!limit.allowed) {
        throw rateLimited(limit.retryAfterSeconds, "Too many full-history searches. Please slow down.");
      }
    }

    const rows = await new PostRepository(db).search(q, {
      limit: pageSize + 1,
      offset: (page - 1) * pageSize,
      allTime,
    });
    const hasMore = rows.length > pageSize;
    const posts = hasMore ? rows.slice(0, pageSize) : rows;
    const postIds = posts.map((post) => post.id);
    const viewer = c.get("user");
    const [authors, engagement, counts] = await Promise.all([
      postAuthors(db, posts),
      engagementForPosts(db, postIds, viewer?.id ?? null),
      commentCounts(db, postIds),
    ]);
    const origin = c.get("publicOrigin");

    return c.json(
      {
        items: posts.map((post) =>
          serializePostSummary(post, {
            author: post.author_id ? authors.get(post.author_id) ?? null : null,
            engagement: engagement.get(post.id) ?? {
              likeCount: 0,
              liked: false,
              bookmarked: false,
              subscribed: false,
            },
            commentCount: counts.get(post.id) ?? 0,
            origin,
          })
        ),
        pagination: { page, pageSize, hasMore },
      },
      200
    );
  });
}
