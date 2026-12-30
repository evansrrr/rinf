import { describe, expect, it } from "vitest";
import {
  API_ERROR_CODES,
  adminAnalyticsQuerySchema,
  apiErrorSchema,
  createCommentRequestSchema,
  createPostRequestSchema,
  paginationQuerySchema,
  paginationSchema,
  permissionCategorySchema,
  postStatusSchema,
  recordAnalyticsViewRequestSchema,
  roleNameRequestSchema,
  searchQuerySchema,
  siteResponseSchema,
  updateAdminSettingsRequestSchema,
  updatePostRequestSchema,
} from "./index";

describe("API contracts", () => {
  it("keeps error codes unique and accepts the error envelope", () => {
    expect(new Set(API_ERROR_CODES).size).toBe(API_ERROR_CODES.length);
    expect(
      apiErrorSchema.parse({
        error: {
          code: "validation_failed",
          message: "Request validation failed.",
          details: [{ path: "title", message: "Required" }],
        },
      }).error.code
    ).toBe("validation_failed");
    expect(() => apiErrorSchema.parse({ error: { code: "not_a_code", message: "x" } })).toThrow();
  });

  it("applies default pagination and rejects out-of-range pages", () => {
    expect(paginationQuerySchema.parse({})).toEqual({ page: 1, pageSize: 20 });
    expect(paginationQuerySchema.parse({ page: "2", pageSize: "50" })).toEqual({
      page: 2,
      pageSize: 50,
    });
    expect(() => paginationQuerySchema.parse({ page: "0" })).toThrow();
    expect(() => paginationQuerySchema.parse({ pageSize: "101" })).toThrow();
    expect(paginationSchema.parse({ page: 1, pageSize: 20, hasMore: false })).toEqual({
      page: 1,
      pageSize: 20,
      hasMore: false,
    });
  });

  it("validates request DTO shapes and lengths", () => {
    expect(
      createPostRequestSchema.parse({ title: "Title", content: "Body" })
    ).toEqual({ title: "Title", content: "Body" });
    expect(() => createPostRequestSchema.parse({ title: "x".repeat(201), content: "Body" })).toThrow();
    expect(() => createPostRequestSchema.parse({ title: "Title" })).toThrow();
    expect(updatePostRequestSchema.parse({})).toEqual({});
    expect(updatePostRequestSchema.parse({ content: "Edited" })).toEqual({ content: "Edited" });

    expect(createCommentRequestSchema.parse({ content: "Hi", parentId: "p1" })).toEqual({
      content: "Hi",
      parentId: "p1",
    });
    expect(() => createCommentRequestSchema.parse({ content: "x".repeat(10_001) })).toThrow();

    expect(searchQuerySchema.parse({ q: "hello", all: "true" })).toMatchObject({
      q: "hello",
      all: "true",
      page: 1,
      pageSize: 20,
    });
    expect(() => searchQuerySchema.parse({ all: "1" })).toThrow();
  });

  it("validates admin requests and exposed enums", () => {
    expect(roleNameRequestSchema.parse({ name: "Moderators" })).toEqual({ name: "Moderators" });
    expect(() => roleNameRequestSchema.parse({ name: "x".repeat(41) })).toThrow();
    expect(permissionCategorySchema.parse("moderation")).toBe("moderation");
    expect(postStatusSchema.parse("pending")).toBe("pending");
    expect(updateAdminSettingsRequestSchema.parse({})).toEqual({});
    expect(
      updateAdminSettingsRequestSchema.parse({
        auth: { anonymousPosting: false, profile: { bio: false } },
        moderation: { prePublishReview: true },
      })
    ).toMatchObject({
      auth: { anonymousPosting: false, profile: { bio: false } },
      moderation: { prePublishReview: true },
    });
    expect(() =>
      updateAdminSettingsRequestSchema.parse({ auth: { verification: { emailMinuteMax: -1 } } })
    ).toThrow();
    expect(
      updateAdminSettingsRequestSchema.parse({ analytics: { enabled: true } })
    ).toEqual({ analytics: { enabled: true } });
  });

  it("validates analytics requests", () => {
    expect(recordAnalyticsViewRequestSchema.parse({ metric: "page_view" })).toEqual({
      metric: "page_view",
    });
    expect(
      recordAnalyticsViewRequestSchema.parse({ metric: "post_view", postId: "p1" })
    ).toEqual({ metric: "post_view", postId: "p1" });
    expect(() => recordAnalyticsViewRequestSchema.parse({ metric: "click" })).toThrow();
    expect(() => recordAnalyticsViewRequestSchema.parse({ metric: "post_view", postId: "" })).toThrow();
    expect(adminAnalyticsQuerySchema.parse({})).toEqual({ days: 30 });
    expect(adminAnalyticsQuerySchema.parse({ days: "7" })).toEqual({ days: 7 });
    expect(() => adminAnalyticsQuerySchema.parse({ days: "0" })).toThrow();
    expect(() => adminAnalyticsQuerySchema.parse({ days: "366" })).toThrow();
  });

  it("describes the site capability surface", () => {
    const parsed = siteResponseSchema.parse({
      site: { name: "rinf", apiVersion: "v1" },
      capabilities: {
        auth: {
          enabled: true,
          anonymousPosting: true,
          passwordLogin: true,
          emailLogin: false,
          oauthProviders: [],
          profile: {
            nickname: true,
            bio: true,
            avatar: true,
            avatarUpload: false,
            userPage: true,
          },
          deletion: { purgeContent: false },
        },
        comments: { allowAnonymous: false },
        markdown: { enabled: false },
        moderation: { prePublishReview: false },
        analytics: { enabled: false },
        uploads: { avatarMaxBytes: 2097152 },
      },
    });
    expect(parsed.site.apiVersion).toBe("v1");
  });
});
