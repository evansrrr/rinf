import { afterEach, describe, expect, it } from "vitest";
import {
  createSqliteD1,
  createTestEnv,
  jsonOf,
  login,
  registerUser,
  setDbSetting,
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

describe("posts, comments, engagement and notifications", () => {
  let db: ReturnType<typeof createSqliteD1>;
  afterEach(() => db?.close());

  it("supports anonymous posts, author editing, visibility and pagination", async () => {
    db = createSqliteD1();
    const env = createTestEnv(db, ADMIN_ENV);
    const anon = new TestClient(env);
    const alice = new TestClient(env);
    const bob = new TestClient(env);

    const anonPost = await anon.request("POST", "/api/v1/posts", {
      json: { title: "Anonymous hello", content: "line1\n<b>x</b>" },
    });
    expect(anonPost.status).toBe(201);
    const anonBody = await jsonOf(anonPost);
    expect(anonBody.author).toBeNull();
    expect(anonBody.status).toBe("published");
    expect(anonBody.contentHtml).toBe("line1<br>&lt;b&gt;x&lt;/b&gt;");
    expect(anonBody.capabilities).toEqual({
      canEdit: false,
      canDelete: false,
      canComment: false,
      canReport: false,
      canAppeal: false,
    });

    const anonComment = await anon.request("POST", `/api/v1/posts/${anonBody.id}/comments`, {
      json: { content: "hi" },
    });
    expect(anonComment.status).toBe(401);

    await registerUser(alice, "alice");
    await registerUser(bob, "bob");

    const created = await alice.request("POST", "/api/v1/posts", {
      json: { title: " Hello **world** ", content: "Hello **world**\n\nSecond line" },
    });
    expect(created.status).toBe(201);
    const post = await jsonOf(created);
    expect(post.title).toBe("Hello **world**");
    expect(post.status).toBe("published");
    expect(post.author.username).toBe("alice");
    expect(post.contentHtml).toBe("Hello **world**<br><br>Second line");
    expect(post.capabilities).toMatchObject({
      canEdit: true,
      canDelete: true,
      canComment: true,
      canReport: true,
      canAppeal: false,
    });

    setDbSetting(db, "markdown.enabled", "true");
    const detail = await jsonOf(await anon.request("GET", `/api/v1/posts/${post.id}`));
    expect(detail.contentHtml).toContain("<strong>world</strong>");
    expect(detail.excerpt.length).toBeLessThanOrEqual(241);

    const emptyTitle = await alice.request("PATCH", `/api/v1/posts/${post.id}`, {
      json: { title: "   " },
    });
    expect(emptyTitle.status).toBe(400);
    expect((await jsonOf(emptyTitle)).error.details[0].path).toBe("title");

    const emptyContent = await alice.request("PATCH", `/api/v1/posts/${post.id}`, {
      json: { content: "" },
    });
    expect(emptyContent.status).toBe(400);

    const bobEdit = await bob.request("PATCH", `/api/v1/posts/${post.id}`, {
      json: { title: "Hijacked" },
    });
    expect(bobEdit.status).toBe(403);

    const updated = await alice.request("PATCH", `/api/v1/posts/${post.id}`, {
      json: { title: "Updated title" },
    });
    expect(updated.status).toBe(200);
    expect((await jsonOf(updated)).title).toBe("Updated title");

    const list = await jsonOf(await anon.request("GET", "/api/v1/posts?pageSize=1"));
    expect(list.items).toHaveLength(1);
    expect(list.items[0].id).toBe(post.id);
    expect(list.pagination).toEqual({ page: 1, pageSize: 1, hasMore: true });

    const page2 = await jsonOf(await anon.request("GET", "/api/v1/posts?page=2&pageSize=1"));
    expect(page2.items).toHaveLength(1);
    expect(page2.pagination.hasMore).toBe(false);

    const userPosts = await jsonOf(await anon.request("GET", "/api/v1/users/alice/posts"));
    expect(userPosts.items.map((item: { id: string }) => item.id)).toEqual([post.id]);

    const bobDelete = await bob.request("DELETE", `/api/v1/posts/${post.id}`);
    expect(bobDelete.status).toBe(403);

    const deleted = await alice.request("DELETE", `/api/v1/posts/${post.id}`);
    expect(deleted.status).toBe(200);
    expect((await anon.request("GET", `/api/v1/posts/${post.id}`)).status).toBe(404);

    const hiddenAsAuthor = await alice.request("GET", `/api/v1/posts/${post.id}`);
    expect(hiddenAsAuthor.status).toBe(200);
    const hiddenBody = await jsonOf(hiddenAsAuthor);
    expect(hiddenBody.status).toBe("hidden");
    expect(hiddenBody.capabilities.canAppeal).toBe(true);

    const afterDelete = await jsonOf(await anon.request("GET", "/api/v1/posts"));
    expect(afterDelete.items.map((item: { id: string }) => item.id)).not.toContain(post.id);
  });

  it("hides posts awaiting pre-publication review until a moderator decides", async () => {
    db = createSqliteD1();
    const env = createTestEnv(db, ADMIN_ENV);
    const admin = await adminClient(env);
    const alice = new TestClient(env);
    const bob = new TestClient(env);
    await registerUser(alice, "alice");
    await registerUser(bob, "bob");

    const settings = await admin.request("PATCH", "/api/v1/admin/settings", {
      json: { moderation: { prePublishReview: true } },
    });
    expect(settings.status).toBe(200);
    expect((await jsonOf(settings)).moderation.prePublishReview).toBe(true);

    const created = await alice.request("POST", "/api/v1/posts", {
      json: { title: "Pending post", content: "Body" },
    });
    expect(created.status).toBe(201);
    const pending = await jsonOf(created);
    expect(pending.status).toBe("pending");

    expect((await bob.request("GET", `/api/v1/posts/${pending.id}`)).status).toBe(404);
    expect((await alice.request("GET", `/api/v1/posts/${pending.id}`)).status).toBe(200);
    const publicList = await jsonOf(await bob.request("GET", "/api/v1/posts"));
    expect(publicList.items).toHaveLength(0);

    const bobQueue = await bob.request("GET", "/api/v1/moderation/posts");
    expect(bobQueue.status).toBe(403);

    const queue = await jsonOf(await admin.request("GET", "/api/v1/moderation/posts"));
    expect(queue.items.map((item: { id: string }) => item.id)).toContain(pending.id);

    const approved = await admin.request("POST", `/api/v1/moderation/posts/${pending.id}/approve`);
    expect(approved.status).toBe(200);
    expect((await jsonOf(approved)).status).toBe("published");
    expect((await bob.request("GET", `/api/v1/posts/${pending.id}`)).status).toBe(200);

    // Stale moderation decisions on an already-published post are rejected.
    const staleApprove = await admin.request(
      "POST",
      `/api/v1/moderation/posts/${pending.id}/approve`
    );
    expect(staleApprove.status).toBe(409);
    const staleReject = await admin.request(
      "POST",
      `/api/v1/moderation/posts/${pending.id}/reject`
    );
    expect(staleReject.status).toBe(409);

    const notifications = await jsonOf(await alice.request("GET", "/api/v1/notifications"));
    expect(notifications.items[0].type).toBe("post_approved");
    expect(notifications.items[0].actor).toBeNull();

    // An author's edit re-enters review.
    const edited = await alice.request("PATCH", `/api/v1/posts/${pending.id}`, {
      json: { content: "Edited body" },
    });
    expect((await jsonOf(edited)).status).toBe("pending");

    const rejected = await admin.request("POST", `/api/v1/moderation/posts/${pending.id}/reject`);
    expect(rejected.status).toBe(200);
    expect((await jsonOf(rejected)).status).toBe("hidden");

    const appealBad = await bob.request("POST", "/api/v1/appeals", {
      json: { targetType: "post", targetId: pending.id, reason: "Not mine" },
    });
    expect(appealBad.status).toBe(403);

    const appeal = await alice.request("POST", "/api/v1/appeals", {
      json: { targetType: "post", targetId: pending.id, reason: "It was fine" },
    });
    expect(appeal.status).toBe(201);
    const appealBody = await jsonOf(appeal);
    expect(appealBody.status).toBe("pending");

    const appeals = await jsonOf(await admin.request("GET", "/api/v1/moderation/appeals"));
    expect(appeals.items).toHaveLength(1);
    expect(appeals.items[0].user.username).toBe("alice");
    expect(appeals.items[0].post.title).toBe("Pending post");

    const approvedAppeal = await admin.request(
      "POST",
      `/api/v1/moderation/appeals/${appealBody.id}/approve`
    );
    expect(approvedAppeal.status).toBe(200);
    expect((await bob.request("GET", `/api/v1/posts/${pending.id}`)).status).toBe(200);

    const staleAppeal = await admin.request(
      "POST",
      `/api/v1/moderation/appeals/${appealBody.id}/reject`
    );
    expect(staleAppeal.status).toBe(409);

    const afterAppeal = await jsonOf(await alice.request("GET", "/api/v1/notifications"));
    expect(afterAppeal.items.some((item: { type: string }) => item.type === "appeal_approved")).toBe(
      true
    );

    // A second removal (via a resolved report) can be appealed and rejected.
    const secondReport = await jsonOf(
      await bob.request("POST", "/api/v1/reports", {
        json: { targetType: "post", targetId: pending.id, reason: "Spam again" },
      })
    );
    const resolvedSecond = await admin.request(
      "POST",
      `/api/v1/moderation/reports/${secondReport.id}/resolve`
    );
    expect(resolvedSecond.status).toBe(200);
    const staleResolve = await admin.request(
      "POST",
      `/api/v1/moderation/reports/${secondReport.id}/resolve`
    );
    expect(staleResolve.status).toBe(409);
    const secondAppeal = await jsonOf(
      await alice.request("POST", "/api/v1/appeals", {
        json: { targetType: "post", targetId: pending.id, reason: "Please" },
      })
    );
    expect(
      (
        await admin.request(
          "POST",
          `/api/v1/moderation/appeals/${secondAppeal.id}/reject`
        )
      ).status
    ).toBe(200);
    const staleSecondApprove = await admin.request(
      "POST",
      `/api/v1/moderation/appeals/${secondAppeal.id}/approve`
    );
    expect(staleSecondApprove.status).toBe(409);
    expect((await bob.request("GET", `/api/v1/posts/${pending.id}`)).status).toBe(404);
    const finalNotifications = await jsonOf(await alice.request("GET", "/api/v1/notifications"));
    expect(
      finalNotifications.items.some((item: { type: string }) => item.type === "appeal_rejected")
    ).toBe(true);
  });

  it("handles comments, idempotent engagement, notifications and searches", async () => {
    db = createSqliteD1();
    const env = createTestEnv(db, ADMIN_ENV);
    const alice = new TestClient(env);
    const bob = new TestClient(env);
    const carol = new TestClient(env);
    await registerUser(alice, "alice");
    await registerUser(bob, "bob");
    await registerUser(carol, "carol");

    const post = await jsonOf(
      await alice.request("POST", "/api/v1/posts", {
        json: { title: "Needle post", content: "A searchable body with needle" },
      })
    );

    const like1 = await bob.request("PUT", `/api/v1/posts/${post.id}/like`);
    expect(like1.status).toBe(200);
    expect(await jsonOf(like1)).toEqual({
      likeCount: 1,
      liked: true,
      bookmarked: false,
      subscribed: false,
    });
    const like2 = await bob.request("PUT", `/api/v1/posts/${post.id}/like`);
    expect((await jsonOf(like2)).likeCount).toBe(1);

    const aliceNotifications = await jsonOf(await alice.request("GET", "/api/v1/notifications"));
    expect(aliceNotifications.items).toHaveLength(1);
    expect(aliceNotifications.items[0].type).toBe("like");
    expect(aliceNotifications.unreadCount).toBe(1);

    await bob.request("PUT", `/api/v1/posts/${post.id}/bookmark`);
    expect((await jsonOf(await bob.request("GET", "/api/v1/me/bookmarks"))).items[0].bookmarked).toBe(
      true
    );
    await bob.request("DELETE", `/api/v1/posts/${post.id}/bookmark`);
    expect((await jsonOf(await bob.request("GET", "/api/v1/me/bookmarks"))).items).toHaveLength(0);

    expect((await bob.request("PUT", `/api/v1/posts/${post.id}/subscription`)).status).toBe(200);
    expect(
      (await jsonOf(await bob.request("GET", "/api/v1/me/subscriptions"))).items[0].subscribed
    ).toBe(true);
    await bob.request("DELETE", `/api/v1/posts/${post.id}/subscription`);
    expect((await jsonOf(await bob.request("GET", "/api/v1/me/subscriptions"))).items).toHaveLength(
      0
    );

    const selfSub = await alice.request("PUT", `/api/v1/posts/${post.id}/subscription`);
    expect(selfSub.status).toBe(400);
    expect((await jsonOf(selfSub)).error.code).toBe("cannot_subscribe_own_post");

    await carol.request("PUT", `/api/v1/posts/${post.id}/subscription`);

    const comment = await bob.request("POST", `/api/v1/posts/${post.id}/comments`, {
      json: { content: " First comment " },
    });
    expect(comment.status).toBe(201);
    const commentBody = await jsonOf(comment);
    expect(commentBody.content).toBe("First comment");
    expect(commentBody.author.username).toBe("bob");

    const bobNotifications = await jsonOf(await bob.request("GET", "/api/v1/notifications"));
    expect(bobNotifications.items).toHaveLength(0);
    const carolNotifications = await jsonOf(await carol.request("GET", "/api/v1/notifications"));
    expect(carolNotifications.items[0]).toMatchObject({
      type: "subscription",
      post: { id: post.id, title: "Needle post" },
      commentId: commentBody.id,
    });

    const badParent = await bob.request("POST", `/api/v1/posts/${post.id}/comments`, {
      json: { content: "Orphan", parentId: "missing" },
    });
    expect(badParent.status).toBe(404);

    const reply = await alice.request("POST", `/api/v1/posts/${post.id}/comments`, {
      json: { content: "A reply", parentId: commentBody.id },
    });
    expect(reply.status).toBe(201);
    const replyBody = await jsonOf(reply);
    expect(replyBody.parentId).toBe(commentBody.id);

    const nested = await bob.request("POST", `/api/v1/posts/${post.id}/comments`, {
      json: { content: "Too deep", parentId: replyBody.id },
    });
    expect(nested.status).toBe(400);
    expect((await jsonOf(nested)).error.code).toBe("invalid_parent");

    const replyNotifications = await jsonOf(await bob.request("GET", "/api/v1/notifications"));
    expect(replyNotifications.items.some((item: { type: string }) => item.type === "reply")).toBe(
      true
    );

    const list = await jsonOf(await bob.request("GET", `/api/v1/posts/${post.id}/comments`));
    expect(list.items.map((item: { id: string }) => item.id)).toEqual([
      commentBody.id,
      replyBody.id,
    ]);

    const carolEdit = await carol.request("PATCH", `/api/v1/comments/${commentBody.id}`, {
      json: { content: "Hacked" },
    });
    expect(carolEdit.status).toBe(403);

    const ownEdit = await bob.request("PATCH", `/api/v1/comments/${commentBody.id}`, {
      json: { content: "Edited comment" },
    });
    expect(ownEdit.status).toBe(200);
    const ownEditBody = await jsonOf(ownEdit);
    expect(ownEditBody.content).toBe("Edited comment");
    expect(ownEditBody.author.username).toBe("bob");

    const carolDelete = await carol.request("DELETE", `/api/v1/comments/${commentBody.id}`);
    expect(carolDelete.status).toBe(403);

    const postAuthorDelete = await alice.request("DELETE", `/api/v1/comments/${replyBody.id}`);
    expect(postAuthorDelete.status).toBe(200);

    const ownDelete = await bob.request("DELETE", `/api/v1/comments/${commentBody.id}`);
    expect(ownDelete.status).toBe(200);
    expect((await jsonOf(await bob.request("GET", `/api/v1/posts/${post.id}/comments`))).items).toHaveLength(0);

    const readAll = await alice.request("PUT", "/api/v1/notifications/read");
    expect(readAll.status).toBe(200);
    const afterRead = await jsonOf(await alice.request("GET", "/api/v1/notifications"));
    expect(afterRead.unreadCount).toBe(0);
    expect(afterRead.items.every((item: { read: boolean }) => item.read)).toBe(true);

    const unlike = await bob.request("DELETE", `/api/v1/posts/${post.id}/like`);
    expect(await jsonOf(unlike)).toEqual({
      likeCount: 0,
      liked: false,
      bookmarked: false,
      subscribed: false,
    });

    // Anonymous comments only work when the deployment enables them.
    setDbSetting(db, "comments.allow_anonymous", "true");
    const anon = new TestClient(env);
    const anonComment = await anon.request("POST", `/api/v1/posts/${post.id}/comments`, {
      json: { content: "From a guest" },
    });
    expect(anonComment.status).toBe(201);
    expect((await jsonOf(anonComment)).author).toBeNull();

    // Search: recent matches, all-time opt-in, literal wildcard escaping.
    const old = await alice.request("POST", "/api/v1/posts", {
      json: { title: "Old needle", content: "Archived needle content" },
    });
    const oldBody = await jsonOf(old);
    db.raw
      .prepare("UPDATE posts SET created_at = ? WHERE id = ?")
      .run(Date.now() - 400 * 24 * 60 * 60 * 1000, oldBody.id);

    const recentSearch = await jsonOf(await anon.request("GET", "/api/v1/search?q=needle"));
    expect(recentSearch.items.map((item: { id: string }) => item.id)).toEqual([post.id]);
    const allSearch = await jsonOf(await anon.request("GET", "/api/v1/search?q=needle&all=true"));
    expect(allSearch.items.map((item: { id: string }) => item.id)).toEqual([post.id, oldBody.id]);
    const escaped = await jsonOf(await anon.request("GET", "/api/v1/search?q=%25"));
    expect(escaped.items).toHaveLength(0);
    const empty = await jsonOf(await anon.request("GET", "/api/v1/search?q=%20"));
    expect(empty.items).toHaveLength(0);
  });

  it("reports content and resolves or dismisses reports", async () => {
    db = createSqliteD1();
    const env = createTestEnv(db, ADMIN_ENV);
    const admin = await adminClient(env);
    const alice = new TestClient(env);
    const bob = new TestClient(env);
    await registerUser(alice, "alice");
    await registerUser(bob, "bob");

    const post = await jsonOf(
      await alice.request("POST", "/api/v1/posts", { json: { title: "Reported", content: "Body" } })
    );
    const comment = await jsonOf(
      await bob.request("POST", `/api/v1/posts/${post.id}/comments`, {
        json: { content: "Rude comment" },
      })
    );

    const emptyReason = await bob.request("POST", "/api/v1/reports", {
      json: { targetType: "post", targetId: post.id, reason: "   " },
    });
    expect(emptyReason.status).toBe(400);

    const missingTarget = await bob.request("POST", "/api/v1/reports", {
      json: { targetType: "comment", targetId: "missing", reason: "Spam" },
    });
    expect(missingTarget.status).toBe(404);

    const anonReport = await new TestClient(env).request("POST", "/api/v1/reports", {
      json: { targetType: "post", targetId: post.id, reason: "Spam" },
    });
    expect(anonReport.status).toBe(401);

    const postReport = await jsonOf(
      await bob.request("POST", "/api/v1/reports", {
        json: { targetType: "post", targetId: post.id, reason: " Off topic " },
      })
    );
    expect(postReport.reason).toBe("Off topic");

    const pending = await jsonOf(await admin.request("GET", "/api/v1/moderation/reports"));
    expect(pending.items).toHaveLength(1);
    expect(pending.items[0].reporter.username).toBe("bob");
    expect(pending.items[0].target).toEqual({
      type: "post",
      id: post.id,
      title: "Reported",
      postId: post.id,
    });

    expect(
      (await admin.request("POST", `/api/v1/moderation/reports/${postReport.id}/resolve`))
        .status
    ).toBe(200);
    expect((await bob.request("GET", `/api/v1/posts/${post.id}`)).status).toBe(404);
    const aliceNotes = await jsonOf(await alice.request("GET", "/api/v1/notifications"));
    expect(aliceNotes.items.some((item: { type: string }) => item.type === "post_removed")).toBe(
      true
   );
    expect((await jsonOf(await admin.request("GET", "/api/v1/moderation/reports"))).items).toHaveLength(0);

    // A report on a comment previews a snippet and can be dismissed or resolved.
    const commentReport = await jsonOf(
      await alice.request("POST", "/api/v1/reports", {
        json: { targetType: "comment", targetId: comment.id, reason: "Rude" },
      })
    );
    const commentReports = await jsonOf(await admin.request("GET", "/api/v1/moderation/reports"));
    expect(commentReports.items[0].target).toEqual({
      type: "comment",
      id: comment.id,
      title: "Rude comment",
      postId: post.id,
    });
    await admin.request("POST", `/api/v1/moderation/reports/${commentReport.id}/dismiss`);
    const dismissed = db.raw
      .prepare("SELECT status FROM reports WHERE id = ?")
      .get(commentReport.id) as { status: string };
    expect(dismissed.status).toBe("dismissed");

    const secondReport = await jsonOf(
      await alice.request("POST", "/api/v1/reports", {
        json: { targetType: "comment", targetId: comment.id, reason: "Still rude" },
      })
    );
    await admin.request("POST", `/api/v1/moderation/reports/${secondReport.id}/resolve`);
    const commentRow = db.raw
      .prepare("SELECT id FROM comments WHERE id = ?")
      .get(comment.id);
    expect(commentRow).toBeUndefined();
  });

  it("enforces the write budget for new posts", async () => {
    db = createSqliteD1();
    const env = createTestEnv(db, ADMIN_ENV);
    const alice = new TestClient(env);
    await registerUser(alice, "alice");

    for (let i = 0; i < 5; i += 1) {
      const response = await alice.request("POST", "/api/v1/posts", {
        json: { title: `Post ${i}`, content: "Body" },
      });
      expect(response.status).toBe(201);
    }
    const limited = await alice.request("POST", "/api/v1/posts", {
      json: { title: "Post 6", content: "Body" },
    });
    expect(limited.status).toBe(429);
    expect(limited.headers.get("Retry-After")).toBeTruthy();
    expect((await jsonOf(limited)).error.code).toBe("rate_limited");
  });
});
