import { Form, Link, redirect, useActionData, useLoaderData } from "react-router";
import type { ActionFunctionArgs, LoaderFunctionArgs } from "react-router";
import { consumeWriteBudget, PostRepository, writeLimitSubject } from "@rinf/core";
import { Button, Field, Input, Textarea } from "@rinf/ui";
import { MarkdownEditor } from "@rinf/plugin-markdown";
import {
  authSettings,
  boot,
  currentUser,
  markdownSettings,
  moderationSettings,
  userHasPermission,
} from "../plugins.server";
import { clientIp } from "@rinf/plugin-auth";
import { CsrfField } from "../components/CsrfField";
import { requireCsrf } from "../lib/csrf";

export async function loader({ context }: LoaderFunctionArgs) {
  const db = context.cloudflare.env.DB;
  const markdown = await markdownSettings(db);
  return { markdownEnabled: markdown.enabled };
}

export async function action({ request, context }: ActionFunctionArgs) {
  const db = context.cloudflare.env.DB;
  await boot(db);

  const formData = await requireCsrf(request);
  const title = String(formData.get("title") ?? "").trim();
  const content = String(formData.get("content") ?? "").trim();

  if (!title || !content) {
    return { error: "Title and content are required." };
  }

  const user = await currentUser(db, request);
  const settings = await authSettings(db);
  if (!user && !settings.anonymousPosting) {
    return { error: "You must sign in to post." };
  }

  if (user && !(await userHasPermission(db, user.id, "post:create"))) {
    return { error: "You do not have permission to create posts." };
  }

  // Anonymous posting is allowed on some deployments, so the write budget is
  // charged per account when signed in and per IP otherwise.
  const limit = await consumeWriteBudget(
    db,
    "post.create",
    writeLimitSubject(user?.id ?? null, clientIp(request))
  );
  if (!limit.allowed) {
    return { error: "You are posting too quickly. Please wait a few minutes and try again." };
  }

  // Pre-publication review: when enabled, new posts await moderation instead of
  // being published immediately.
  const moderation = await moderationSettings(db);
  const status = moderation.prePublishReview ? "pending" : "published";

  const repo = new PostRepository(db);
  const post = await repo.create({ title, content, authorId: user?.id ?? null, status });

  return redirect(`/posts/${post.id}`);
}

export default function NewPost() {
  const { markdownEnabled } = useLoaderData<typeof loader>();
  const actionData = useActionData<typeof action>();

  return (
    <section className="mx-auto max-w-3xl">
      <h1 className="mb-6 text-2xl font-bold text-ink">Create a post</h1>

      <Form method="post" className="space-y-5">
        <CsrfField />
        <Field label="Title" htmlFor="title">
          <Input id="title" name="title" required placeholder="Post title" className="text-lg" />
        </Field>

        <Field label="Content" htmlFor="content">
          {markdownEnabled ? (
            <MarkdownEditor name="content" rows={10} required placeholder="Write your post..." />
          ) : (
            <Textarea
              id="content"
              name="content"
              rows={10}
              required
              placeholder="Write your post..."
            />
          )}
        </Field>

        {actionData?.error && <p className="text-sm text-danger" role="alert">{actionData.error}</p>}

        <div className="flex items-center gap-3">
          <Button type="submit">Publish</Button>
          <Link to="/" className="text-sm text-ink-muted transition-colors hover:text-ink">
            Cancel
          </Link>
        </div>
      </Form>
    </section>
  );
}
