import { redirect } from "react-router";
import type { ActionFunctionArgs } from "react-router";
import { PostRepository } from "@rinf/core";
import { CommentRepository } from "@rinf/plugin-comments";
import { commentSettings, currentUser, notifyCommentCreated } from "../plugins.server";
import { requireCsrf } from "../lib/csrf";

export async function action({ request, params, context }: ActionFunctionArgs) {
  const db = context.cloudflare.env.DB;
  const post = await new PostRepository(db).get(params.id ?? "");
  if (!post) {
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
    const comment = await new CommentRepository(db).create({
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
