import { afterEach, describe, expect, it } from "vitest";
import { createSqliteD1, createTestEnv, jsonOf, setDbSetting, TestClient } from "./helpers";

describe("deployment modes", () => {
  let db: ReturnType<typeof createSqliteD1>;
  afterEach(() => db?.close());

  it("degrades to anonymous posting and commenting when accounts are disabled", async () => {
    db = createSqliteD1();
    const env = createTestEnv(db);
    const anon = new TestClient(env);

    // Boot once, then flip the deployment-level flag.
    await anon.request("GET", "/api/v1/site");
    setDbSetting(db, "auth.enabled", "false");

    const site = await jsonOf(await anon.request("GET", "/api/v1/site"));
    expect(site.capabilities.auth.enabled).toBe(false);
    expect(site.capabilities.auth.passwordLogin).toBe(false);
    expect(site.capabilities.auth.emailLogin).toBe(false);
    expect(site.capabilities.auth.profile).toEqual({
      nickname: false,
      bio: false,
      avatar: false,
      avatarUpload: false,
      userPage: false,
    });
    expect(site.capabilities.comments.allowAnonymous).toBe(true);

    const session = await jsonOf(await anon.request("GET", "/api/v1/auth/session"));
    expect(session.viewer).toEqual({
      user: null,
      permissions: [],
      isSuperAdmin: false,
      canModerate: false,
    });

    const register = await anon.request("POST", "/api/v1/auth/register", {
      json: { username: "alice", password: "password123" },
    });
    expect(register.status).toBe(403);
    expect((await jsonOf(register)).error.code).toBe("feature_disabled");

    const post = await anon.request("POST", "/api/v1/posts", {
      json: { title: "Guest post", content: "Body" },
    });
    expect(post.status).toBe(201);
    const postBody = await jsonOf(post);
    expect(postBody.author).toBeNull();
    expect(postBody.capabilities).toMatchObject({
      canEdit: false,
      canDelete: false,
      canComment: true,
      canReport: false,
    });

    const comment = await anon.request("POST", `/api/v1/posts/${postBody.id}/comments`, {
      json: { content: "Guest comment" },
    });
    expect(comment.status).toBe(201);
    expect((await jsonOf(comment)).author).toBeNull();

    expect((await anon.request("GET", "/api/v1/users/alice")).status).toBe(404);
  });
});
