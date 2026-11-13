import { redirect } from "react-router";
import type { ActionFunctionArgs } from "react-router";
import { PostRepository } from "@rinf/core";
import { CommentRepository } from "@rinf/plugin-comments";
import { currentUser, superAdmin, userHasPermission } from "../plugins.server";
import { requireCsrf } from "../lib/csrf";

export async function action({ request, params, context }: ActionFunctionArgs) {
  const db = context.cloudflare.env.DB;
  await requireCsrf(request);
  const comment = await new CommentRepository(db).findById(params.id ?? "");
  if (!comment) throw new Response("Not Found", { status: 404 });

  const user = await currentUser(db, request);
  if (!user) throw redirect("/login");

  const post = await new PostRepository(db).get(comment.post_id);

  const isAdmin = await superAdmin(db, user.id);
  const canDeleteAny = await userHasPermission(db, user.id, "comment:delete:any");
  const isOwnComment = comment.author_id === user.id;
  const isOwnPost = post?.author_id === user.id;

  if (!isAdmin && !canDeleteAny && !isOwnComment && !isOwnPost) {
    throw new Response("Forbidden", { status: 403 });
  }

  await new CommentRepository(db).delete(comment.id);
  return redirect(`/posts/${comment.post_id}`);
}
