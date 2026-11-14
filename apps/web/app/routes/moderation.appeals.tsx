import { redirect, useLoaderData } from "react-router";
import type { ActionFunctionArgs, LoaderFunctionArgs } from "react-router";
import { PostRepository } from "@rinf/core";
import { Button } from "@rinf/ui";
import {
  adminPendingAppeals,
  adminRejectAppeal,
  adminResolveAppeal,
  notifyAppealDecision,
  usersById,
} from "../plugins.server";
import { requireModerator } from "./admin/guards.server";
import { pageMeta } from "../lib/meta";

export const meta = pageMeta("admin.nav.appeals");
import { CsrfField } from "../components/CsrfField";
import { requireCsrf } from "../lib/csrf";

export async function loader({ request, context }: LoaderFunctionArgs) {
  const db = context.cloudflare.env.DB;
  await requireModerator(db, request);

  const appeals = await adminPendingAppeals(db);

  const userIds = [...new Set(appeals.map((a) => a.user_id))];
  const users = await usersById(db, userIds);

  const posts = new Map<string, { title: string }>();
  for (const appeal of appeals) {
    if (appeal.target_type === "post") {
      const post = await new PostRepository(db).get(appeal.target_id);
      posts.set(appeal.id, { title: post?.title ?? "(deleted post)" });
    }
  }

  return {
    appeals,
    users: Object.fromEntries(users),
    posts: Object.fromEntries(posts),
  };
}

export async function action({ request, context }: ActionFunctionArgs) {
  const db = context.cloudflare.env.DB;
  await requireModerator(db, request);

  const formData = await requireCsrf(request);
  const intent = String(formData.get("intent") ?? "");
  const appealId = String(formData.get("appeal_id") ?? "");
  const targetId = String(formData.get("target_id") ?? "");

  if (appealId && targetId) {
    const post = await new PostRepository(db).get(targetId);
    if (intent === "approve") {
      await new PostRepository(db).setStatus(targetId, "published");
      await adminResolveAppeal(db, appealId);
      await notifyAppealDecision(db, {
        postId: targetId,
        postAuthorId: post?.author_id ?? null,
        decision: "approved",
      });
    } else if (intent === "reject") {
      await adminRejectAppeal(db, appealId);
      await notifyAppealDecision(db, {
        postId: targetId,
        postAuthorId: post?.author_id ?? null,
        decision: "rejected",
      });
    }
  }

  return redirect("/moderation/appeals");
}

export default function ModerationAppeals() {
  const { appeals, users, posts } = useLoaderData<typeof loader>();

  return (
    <main id="main" className="mx-auto max-w-3xl px-4 py-8">
      <h1 className="text-2xl font-bold text-ink">Appeals</h1>
      <p className="mt-1 text-sm text-ink-soft">
        Authors can appeal a post removal. Approving restores the post; rejecting keeps it removed.
      </p>

      {appeals.length === 0 ? (
        <p className="mt-6 text-sm text-ink-muted">No pending appeals.</p>
      ) : (
        <ul className="mt-6 space-y-4">
          {appeals.map((appeal) => {
            const post = posts[appeal.id];
            const user = users[appeal.user_id];
            return (
              <li key={appeal.id} className="rounded-lg border border-border bg-surface p-5">
                <p className="text-xs text-ink-muted">
                  Appeal by {user ? `@${user.username}` : "Unknown"} ·{" "}
                  {new Date(appeal.created_at).toLocaleString("en-US")}
                </p>
                <p className="mt-2 text-sm text-ink-soft">“{post?.title ?? "(deleted post)"}”</p>
                <p className="mt-2 rounded-md bg-muted px-3 py-2 text-sm text-ink-soft">
                  Reason: {appeal.reason}
                </p>

                <form method="post" className="mt-4 flex items-center gap-3">
                  <CsrfField />
                  <input type="hidden" name="appeal_id" value={appeal.id} />
                  <input type="hidden" name="target_id" value={appeal.target_id} />
                  <Button type="submit" name="intent" value="approve">
                    Restore post
                  </Button>
                  <Button type="submit" name="intent" value="reject" variant="secondary">
                    Reject appeal
                  </Button>
                </form>
              </li>
            );
          })}
        </ul>
      )}
    </main>
  );
}
