import { redirect } from "react-router";
import type { ActionFunctionArgs } from "react-router";
import { consumeWriteBudget, PostRepository, writeLimitSubject } from "@rinf/core";
import { CommentRepository } from "@rinf/plugin-comments";
import { clientIp } from "@rinf/plugin-auth";
import { commentSettings, currentUser, notifyCommentCreated } from "../plugins.server";
import { requireCsrf } from "../lib/csrf";

export async function action({ request, params, context }: ActionFunctionArgs) {
  const db = context.cloudflare.env.DB;
  const post = await new PostRepository(db).get(params.id ?? "");
  if (!post) {
    throw new Response("Not Found", { status: 404 });
  }

  // Only a published post accepts comments. A pending post is not visible yet and
  // a hidden one was removed; letting either accrue replies would leak removed
  // content back to the people replying to it.
  if (post.status !== "published") {
    throw new Response("Not Found", { status: 404 });
  }

  const user = await currentUser(db, request);
  const settings = await commentSettings(db);
  if (!user && !settings.allowAnonymous) {
    throw redirect("/login");
  }

  const formData = await requireCsrf(request);
  const content = String(formData.get("content") ?? "").trim();
  const parentId = String(formData.get("parent_id") ?? "").trim() || null;

  if (content) {
    const comments = new CommentRepository(db);

    // A reply must point at a published comment on this same post, and only one
    // level deep — the UI renders top-level comments plus their direct replies,
    // so a reply to a reply would create a thread nothing displays.
    if (parentId) {
      const parent = await comments.findById(parentId);
      if (!parent || parent.post_id !== post.id || parent.status !== "published") {
        throw new Response("Not Found", { status: 404 });
      }
      if (parent.parent_id) {
        return redirect(`/posts/${post.id}`);
      }
    }

    const limit = await consumeWriteBudget(
      db,
      "comment.create",
      writeLimitSubject(user?.id ?? null, clientIp(request))
    );
    if (!limit.allowed) {
      return redirect(`/posts/${post.id}?comment=rate_limited`);
    }

    const comment = await comments.create({
      postId: post.id,
      authorId: user?.id ?? null,
      parentId,
      content,
    });

    if (user) {
      await notifyCommentCreated(db, {
        postId: post.id,
        postAuthorId: post.author_id ?? null,
        commentId: comment.id,
        parentId,
        actorId: user.id,
      });
    }
  }

  return redirect(`/posts/${post.id}`);
}
