import { redirect } from "react-router";
import type { ActionFunctionArgs } from "react-router";
import { PostRepository } from "@rinf/core";
import { currentUser, superAdmin, userHasPermission } from "../plugins.server";
import { requireCsrf } from "../lib/csrf";

export async function action({ request, params, context }: ActionFunctionArgs) {
  const db = context.cloudflare.env.DB;
  await requireCsrf(request);
  const post = await new PostRepository(db).get(params.id ?? "");
  if (!post) throw new Response("Not Found", { status: 404 });

  const user = await currentUser(db, request);
  if (!user) throw redirect("/login");

  const isAdmin = await superAdmin(db, user.id);
  const canDeleteAny = await userHasPermission(db, user.id, "post:delete:any");
  const isAuthor = post.author_id === user.id;

  if (!isAdmin && !canDeleteAny && !isAuthor) {
    throw new Response("Forbidden", { status: 403 });
  }

  await new PostRepository(db).softDelete(post.id);
  return redirect("/");
}
