import { redirect } from "react-router";
import type { ActionFunctionArgs } from "react-router";
import { PostRepository } from "@rinf/core";
import {
  currentUser,
  notifyLikeCreated,
  toggleBookmark,
  toggleLike,
  toggleSubscription,
} from "../plugins.server";
import { requireCsrf } from "../lib/csrf";

export async function action({ request, params, context }: ActionFunctionArgs) {
  const db = context.cloudflare.env.DB;
  const postId = params.id ?? "";
  const post = await new PostRepository(db).get(postId);
  if (!post) {
    throw new Response("Not Found", { status: 404 });
  }

  const user = await currentUser(db, request);
  if (!user) {
    throw redirect("/login");
  }

  const formData = await requireCsrf(request);
  const intent = String(formData.get("intent") ?? "");
  const redirectTo = String(formData.get("redirectTo") ?? "");

  if (intent === "like") {
    const liked = await toggleLike(db, postId, user.id);
    if (liked) {
      await notifyLikeCreated(db, {
        postId,
        postAuthorId: post.author_id ?? null,
        actorId: user.id,
      });
    }
  } else if (intent === "bookmark") {
    await toggleBookmark(db, postId, user.id);
  } else if (intent === "subscribe") {
    // Authors can't subscribe to their own posts (the button is disabled
    // client-side too); ignore the request rather than creating a self-subscription.
    if (post.author_id !== user.id) {
      await toggleSubscription(db, postId, user.id);
    }
  }

  // Only allow same-origin relative redirects to avoid an open redirect.
  const target =
    redirectTo.startsWith("/") && !redirectTo.startsWith("//") ? redirectTo : `/posts/${postId}`;
  return redirect(target);
}
