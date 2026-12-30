import { afterEach, describe, expect, it } from "vitest";
import {
  createSqliteD1,
  createTestEnv,
  jsonOf,
  login,
  registerUser,
  TestClient,
} from "./helpers";

const ADMIN_ENV = {
  RINF_ADMIN_USERNAME: "admin",
  RINF_ADMIN_PASSWORD: "admin-password-123",
};

async function adminClient(env: ReturnType<typeof createTestEnv>) {
  const client = new TestClient(env);
  await login(client, ADMIN_ENV.RINF_ADMIN_USERNAME, ADMIN_ENV.RINF_ADMIN_PASSWORD);
  return client;
}

describe("admin API", () => {
  let db: ReturnType<typeof createSqliteD1>;
  afterEach(() => db?.close());

  it("manages roles, permissions, and role members with live permission effects", async () => {
    db = createSqliteD1();
    const env = createTestEnv(db, ADMIN_ENV);
    const admin = await adminClient(env);
    const alice = new TestClient(env);
    const bob = new TestClient(env);
    await registerUser(alice, "alice");
    await registerUser(bob, "bob");

    expect((await alice.request("GET", "/api/v1/admin")).status).toBe(403);
    expect((await bob.request("GET", "/api/v1/admin/roles")).status).toBe(403);

    const summary = await jsonOf(await admin.request("GET", "/api/v1/admin"));
    expect(summary).toEqual({
      roleCount: 0,
      pendingPostCount: 0,
      moderation: { prePublishReview: false },
    });

    const permissions = await jsonOf(await admin.request("GET", "/api/v1/admin/permissions"));
    expect(permissions.items).toEqual(
      expect.arrayContaining([
        expect.objectContaining({ id: "post:moderate", category: "moderation" }),
        expect.objectContaining({ id: "comment:edit:any", category: "comments" }),
      ])
    );

    const tooShort = await admin.request("POST", "/api/v1/admin/roles", {
      json: { name: "a" },
    });
    expect(tooShort.status).toBe(400);
    expect((await jsonOf(tooShort)).error.code).toBe("validation_failed");

    const created = await admin.request("POST", "/api/v1/admin/roles", {
      json: { name: " Moderators " },
    });
    expect(created.status).toBe(201);
    const role = await jsonOf(created);
    expect(role).toMatchObject({
      name: "Moderators",
      permissionCount: 0,
      memberCount: 0,
    });
    expect(typeof role.createdAt).toBe("string");

    const duplicate = await admin.request("POST", "/api/v1/admin/roles", {
      json: { name: "moderators" },
    });
    expect(duplicate.status).toBe(409);
    expect((await jsonOf(duplicate)).error.code).toBe("role_name_taken");

    const second = await jsonOf(
      await admin.request("POST", "/api/v1/admin/roles", { json: { name: "Students" } })
    );

    const renameConflict = await admin.request("PATCH", `/api/v1/admin/roles/${role.id}`, {
      json: { name: "students" },
    });
    expect(renameConflict.status).toBe(409);
    expect((await jsonOf(renameConflict)).error.code).toBe("role_name_taken");

    const renamed = await admin.request("PATCH", `/api/v1/admin/roles/${role.id}`, {
      json: { name: "Teachers" },
    });
    expect(renamed.status).toBe(200);
    expect((await jsonOf(renamed)).name).toBe("Teachers");

    const missingRename = await admin.request("PATCH", "/api/v1/admin/roles/nope", {
      json: { name: "Valid name" },
    });
    expect(missingRename.status).toBe(404);
    expect((await jsonOf(missingRename)).error.code).toBe("role_not_found");

    const invalidRename = await admin.request("PATCH", `/api/v1/admin/roles/${role.id}`, {
      json: { name: "x" },
    });
    expect(invalidRename.status).toBe(400);
    expect((await jsonOf(invalidRename)).error.code).toBe("validation_failed");

    const setPerms = await admin.request("PUT", `/api/v1/admin/roles/${role.id}/permissions`, {
      json: { permissions: ["post:moderate", "comment:edit:any", "not:real"] },
    });
    expect(setPerms.status).toBe(200);
    const roleWithPerms = await jsonOf(setPerms);
    expect(roleWithPerms.permissions).toEqual(
      expect.arrayContaining(["post:moderate", "comment:edit:any"])
    );
    expect(roleWithPerms.permissions).toHaveLength(2);
    expect(roleWithPerms.permissionCount).toBe(2);

    const addMember = await admin.request("POST", `/api/v1/admin/roles/${role.id}/members`, {
      json: { username: "bob" },
    });
    expect(addMember.status).toBe(200);
    const withMember = await jsonOf(addMember);
    expect(withMember.memberCount).toBe(1);
    expect(withMember.members[0].username).toBe("bob");

    const addAgain = await admin.request("POST", `/api/v1/admin/roles/${role.id}/members`, {
      json: { username: "bob" },
    });
    expect((await jsonOf(addAgain)).memberCount).toBe(1);

    const unknownMember = await admin.request("POST", `/api/v1/admin/roles/${role.id}/members`, {
      json: { username: "nobody" },
    });
    expect(unknownMember.status).toBe(404);

    const bobSession = await jsonOf(await bob.request("GET", "/api/v1/auth/session"));
    expect(bobSession.viewer.permissions).toEqual(
      expect.arrayContaining(["post:moderate", "comment:edit:any"])
    );
    expect(bobSession.viewer.canModerate).toBe(true);
    expect((await bob.request("GET", "/api/v1/moderation/posts")).status).toBe(200);
    expect((await bob.request("GET", "/api/v1/admin")).status).toBe(403);

    const users = await jsonOf(await admin.request("GET", "/api/v1/admin/users?q=bo"));
    expect(users.items).toHaveLength(1);
    expect(users.items[0]).toMatchObject({
      username: "bob",
      email: null,
      roleIds: [role.id],
    });
    expect(users.pagination).toEqual({ page: 1, pageSize: 20, hasMore: false });

    // LIKE metacharacters in the prefix filter must be matched literally.
    const underscoreUser = new TestClient(env);
    await registerUser(underscoreUser, "ali_e");
    const literalUnderscore = await jsonOf(
      await admin.request("GET", "/api/v1/admin/users?q=ali_")
    );
    expect(literalUnderscore.items.map((item: { username: string }) => item.username)).toEqual([
      "ali_e",
    ]);
    const wildcard = await jsonOf(
      await admin.request("GET", "/api/v1/admin/users?q=%25")
    );
    expect(wildcard.items).toHaveLength(0);

    const removed = await admin.request(
      "DELETE",
      `/api/v1/admin/roles/${role.id}/members/${withMember.members[0].id}`
    );
    expect(removed.status).toBe(200);
    expect((await jsonOf(removed)).memberCount).toBe(0);

    const bobAfterRemoval = await jsonOf(await bob.request("GET", "/api/v1/auth/session"));
    expect(bobAfterRemoval.viewer.canModerate).toBe(false);
    expect((await bob.request("GET", "/api/v1/moderation/posts")).status).toBe(403);

    const roles = await jsonOf(await admin.request("GET", "/api/v1/admin/roles"));
    expect(roles.items.map((item: { id: string }) => item.id)).toEqual(
      expect.arrayContaining([role.id, second.id])
    );

    expect((await admin.request("DELETE", `/api/v1/admin/roles/${role.id}`)).status).toBe(200);
    expect((await admin.request("GET", `/api/v1/admin/roles/${role.id}`)).status).toBe(404);
  });

  it("reads and patches settings, reflects capabilities, and counts pending posts", async () => {
    db = createSqliteD1();
    const env = createTestEnv(db, ADMIN_ENV);
    const admin = await adminClient(env);
    const alice = new TestClient(env);
    await registerUser(alice, "alice");

    expect((await alice.request("GET", "/api/v1/admin/settings")).status).toBe(403);
    expect((await alice.request("PATCH", "/api/v1/admin/settings", { json: {} })).status).toBe(403);

    const settings = await jsonOf(await admin.request("GET", "/api/v1/admin/settings"));
    expect(settings.auth.anonymousPosting).toBe(true);
    expect(settings.auth.verification.emailMinuteMax).toBe(1);
    expect(settings.comments.allowAnonymous).toBe(false);
    expect(settings.moderation.prePublishReview).toBe(false);
    expect(settings.markdown.enabled).toBe(false);
    expect(settings.oauth).toEqual({ github: false, google: false, oidc: false });
    expect(settings.auth.enabled).toBeUndefined();
    expect(settings.theme).toBeUndefined();

    const patched = await admin.request("PATCH", "/api/v1/admin/settings", {
      json: {
        auth: {
          anonymousPosting: false,
          profile: { bio: false },
          verification: { emailMinuteMax: 3, ipHourMax: 40 },
          login: { maxAttempts: 7 },
        },
        comments: { allowAnonymous: true },
        moderation: { prePublishReview: true },
        markdown: { enabled: true },
        oauth: { google: true },
      },
    });
    expect(patched.status).toBe(200);
    const body = await jsonOf(patched);
    expect(body.auth.anonymousPosting).toBe(false);
    expect(body.auth.profile.bio).toBe(false);
    expect(body.auth.verification.emailMinuteMax).toBe(3);
    expect(body.auth.verification.ipHourMax).toBe(40);
    expect(body.auth.login.maxAttempts).toBe(7);
    expect(body.comments.allowAnonymous).toBe(true);
    expect(body.moderation.prePublishReview).toBe(true);
    expect(body.markdown.enabled).toBe(true);
    expect(body.oauth.google).toBe(true);

    // auth.enabled is deployer-controlled and cannot be patched through the API.
    const attempted = await admin.request("PATCH", "/api/v1/admin/settings", {
      json: { auth: { enabled: false } },
    });
    expect(attempted.status).toBe(200);

    const site = await jsonOf(await new TestClient(env).request("GET", "/api/v1/site"));
    expect(site.capabilities.auth.enabled).toBe(true);
    expect(site.capabilities.auth.anonymousPosting).toBe(false);
    expect(site.capabilities.auth.profile.bio).toBe(false);
    expect(site.capabilities.comments.allowAnonymous).toBe(true);
    expect(site.capabilities.moderation.prePublishReview).toBe(true);
    expect(site.capabilities.markdown.enabled).toBe(true);
    expect(
      site.capabilities.auth.oauthProviders.find((provider: { id: string }) => provider.id === "google")
    ).toMatchObject({ enabled: true, configured: false, ready: false });

    const anonPost = await new TestClient(env).request("POST", "/api/v1/posts", {
      json: { title: "Guest", content: "Guest post" },
    });
    expect(anonPost.status).toBe(401);

    const pending = await alice.request("POST", "/api/v1/posts", {
      json: { title: "Waiting", content: "Waiting for review" },
    });
    expect((await jsonOf(pending)).status).toBe("pending");

    const summary = await jsonOf(await admin.request("GET", "/api/v1/admin"));
    expect(summary.pendingPostCount).toBe(1);
    expect(summary.moderation.prePublishReview).toBe(true);
  });
});
