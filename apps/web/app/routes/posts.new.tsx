import { Form, Link, redirect, useActionData, useLoaderData } from "react-router";
import type { ActionFunctionArgs, LoaderFunctionArgs } from "react-router";
import { PostRepository } from "@rinf/core";
import { Button } from "@rinf/ui";
import { MarkdownEditor } from "@rinf/plugin-markdown";
import {
  authSettings,
  boot,
  currentUser,
  markdownSettings,
  moderationSettings,
  userHasPermission,
} from "../plugins.server";

export async function loader({ context }: LoaderFunctionArgs) {
  const db = context.cloudflare.env.DB;
  const markdown = await markdownSettings(db);
  return { markdownEnabled: markdown.enabled };
}

export async function action({ request, context }: ActionFunctionArgs) {
  const db = context.cloudflare.env.DB;
  await boot(db);

  const formData = await request.formData();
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
    <main className="mx-auto max-w-3xl px-4 py-8">
      <h1 className="mb-6 text-2xl font-bold text-neutral-900">Create a post</h1>

      <Form method="post" className="space-y-5">
        <div>
          <label htmlFor="title" className="mb-1.5 block text-sm font-medium text-neutral-700">
            Title
          </label>
          <input
            id="title"
            name="title"
            required
            placeholder="Post title"
            className="w-full rounded-md border border-neutral-300 px-3 py-2.5 text-lg placeholder:text-neutral-400 focus:border-primary focus:outline-none focus:ring-1 focus:ring-primary"
          />
        </div>

        <div>
          <label htmlFor="content" className="mb-1.5 block text-sm font-medium text-neutral-700">
            Content
          </label>
          {markdownEnabled ? (
            <MarkdownEditor name="content" rows={10} required placeholder="Write your post..." />
          ) : (
            <textarea
              id="content"
              name="content"
              rows={10}
              required
              placeholder="Write your post..."
              className="w-full rounded-md border border-neutral-300 px-3 py-2.5 leading-relaxed placeholder:text-neutral-400 focus:border-primary focus:outline-none focus:ring-1 focus:ring-primary"
            />
          )}
        </div>

        {actionData?.error && <p className="text-sm text-red-600">{actionData.error}</p>}

        <div className="flex items-center gap-3">
          <Button type="submit">Publish</Button>
          <Link to="/" className="text-sm text-neutral-500 transition-colors hover:text-neutral-700">
            Cancel
          </Link>
        </div>
      </Form>
    </main>
  );
}
