import { redirect, useActionData, useLoaderData } from "react-router";
import type { ActionFunctionArgs, LoaderFunctionArgs } from "react-router";
import { PostRepository } from "@rinf/core";
import { Button, Field, Textarea } from "@rinf/ui";
import type { AppealTargetType } from "@rinf/plugin-admin";
import { adminCreateAppeal, currentUser } from "../plugins.server";
import { CsrfField } from "../components/CsrfField";
import { requireCsrf } from "../lib/csrf";

export async function loader({ request, context }: LoaderFunctionArgs) {
  const db = context.cloudflare.env.DB;
  const url = new URL(request.url);
  const type = url.searchParams.get("type");
  const id = url.searchParams.get("id") ?? "";
  const user = await currentUser(db, request);
  if (!user) throw redirect("/login");

  if (type !== "post") {
    throw new Response("Bad Request", { status: 400 });
  }

  const post = await new PostRepository(db).get(id);
  if (!post) throw new Response("Not Found", { status: 404 });
  // Only the author can appeal, and only for a removed (hidden) post.
  if (post.author_id !== user.id || post.status !== "hidden") {
    throw new Response("Forbidden", { status: 403 });
  }

  return { type, id, title: post.title };
}

export async function action({ request, context }: ActionFunctionArgs) {
  const db = context.cloudflare.env.DB;
  const user = await currentUser(db, request);
  if (!user) throw redirect("/login");

  const formData = await requireCsrf(request);
  const type = String(formData.get("type") ?? "") as AppealTargetType;
  const id = String(formData.get("id") ?? "");
  const reason = String(formData.get("reason") ?? "").trim();

  if (type !== "post" || !id || !reason) {
    return { error: "Please provide a reason for your appeal." };
  }

  // Re-validate ownership + status so a forged appeal cannot be submitted.
  const post = await new PostRepository(db).get(id);
  if (!post || post.author_id !== user.id || post.status !== "hidden") {
    throw new Response("Forbidden", { status: 403 });
  }

  await adminCreateAppeal(db, { targetType: type, targetId: id, userId: user.id, reason });
  return redirect(`/posts/${id}?appealed=1`);
}

export default function Appeal() {
  const { type, id, title } = useLoaderData<typeof loader>();
  const actionData = useActionData<typeof action>();

  return (
    <main id="main" className="mx-auto max-w-md px-4 py-12">
      <h1 className="text-2xl font-bold text-ink">Appeal removal</h1>
      <p className="mt-2 truncate text-sm text-ink-soft">“{title}”</p>
      <p className="mt-3 text-sm text-ink-muted">
        Explain why you believe this post was removed by mistake. A moderator will review your
        appeal.
      </p>

      <form method="post" className="mt-6 space-y-4">
        <CsrfField />
        <input type="hidden" name="type" value={type} />
        <input type="hidden" name="id" value={id} />

        <Field label="Reason" htmlFor="reason">
          <Textarea
            id="reason"
            name="reason"
            rows={4}
            required
            placeholder="Why should this post be restored?"
          />
        </Field>

        {actionData && "error" in actionData && (
          <p className="text-sm text-danger" role="alert">{actionData.error}</p>
        )}

        <Button type="submit">Submit appeal</Button>
        <a href={`/posts/${id}`} className="ml-3 text-sm text-ink-muted hover:text-ink">
          Cancel
        </a>
      </form>
    </main>
  );
}
