import { Form, Link, redirect, useActionData, useLoaderData } from "react-router";
import type { ActionFunctionArgs, LoaderFunctionArgs } from "react-router";
import { PostRepository } from "@rinf/core";
import { Button, Field, Input, Textarea } from "@rinf/ui";
import { MarkdownEditor } from "@rinf/plugin-markdown";
import { currentUser, markdownSettings, moderationSettings, superAdmin, userHasPermission } from "../plugins.server";
import { CsrfField } from "../components/CsrfField";
import { requireCsrf } from "../lib/csrf";

async function canEdit(db: D1Database, request: Request, postId: string): Promise<boolean> {
  const post = await new PostRepository(db).get(postId);
  if (!post) return false;

  const user = await currentUser(db, request);
  if (!user) return false;

  const isAdmin = await superAdmin(db, user.id);
  const canEditAny = await userHasPermission(db, user.id, "post:edit:any");
  const isAuthor = post.author_id === user.id;
  return isAdmin || canEditAny || isAuthor;
}

export async function loader({ params, request, context }: LoaderFunctionArgs) {
  const db = context.cloudflare.env.DB;
  const post = await new PostRepository(db).get(params.id ?? "");
  if (!post) throw new Response("Not Found", { status: 404 });

  if (!(await canEdit(db, request, post.id))) {
    const user = await currentUser(db, request);
    if (!user) throw redirect("/login");
    throw new Response("Forbidden", { status: 403 });
  }

  const markdown = await markdownSettings(db);
  return { post, markdownEnabled: markdown.enabled };
}

export async function action({ request, params, context }: ActionFunctionArgs) {
  const db = context.cloudflare.env.DB;
  const post = await new PostRepository(db).get(params.id ?? "");
  if (!post) throw new Response("Not Found", { status: 404 });

  if (!(await canEdit(db, request, post.id))) {
    throw new Response("Forbidden", { status: 403 });
  }

  const formData = await requireCsrf(request);
  const title = String(formData.get("title") ?? "").trim();
  const content = String(formData.get("content") ?? "").trim();

  if (!title || !content) {
    return { error: "Title and content are required." };
  }

  // Re-submit for review: when pre-publication review is enabled, an author's
  // edit sends a previously published post back to the moderation queue. Mods
  // and super admins editing on the author's behalf keep the current status.
  const user = await currentUser(db, request);
  const moderation = await moderationSettings(db);
  const isAuthor = post.author_id === user?.id;
  const reSubmit = moderation.prePublishReview && isAuthor;

  await new PostRepository(db).update(post.id, {
    title,
    content,
    ...(reSubmit ? { status: "pending" as const } : {}),
  });
  return redirect(`/posts/${post.id}`);
}

export default function EditPost() {
  const { post, markdownEnabled } = useLoaderData<typeof loader>();
  const actionData = useActionData<typeof action>();

  return (
    <main id="main" className="mx-auto max-w-3xl px-4 py-8">
      <h1 className="mb-6 text-2xl font-bold text-ink">Edit post</h1>

      <Form method="post" className="space-y-5">
        <CsrfField />
        <Field label="Title" htmlFor="title">
          <Input
            id="title"
            name="title"
            required
            defaultValue={post.title}
            placeholder="Post title"
            className="text-lg"
          />
        </Field>

        <Field label="Content" htmlFor="content">
          {markdownEnabled ? (
            <MarkdownEditor
              name="content"
              rows={12}
              required
              defaultValue={post.content}
              placeholder="Write your post..."
            />
          ) : (
            <Textarea
              id="content"
              name="content"
              rows={12}
              required
              defaultValue={post.content}
              placeholder="Write your post..."
            />
          )}
        </Field>

        {actionData && "error" in actionData && (
          <p className="text-sm text-danger" role="alert">{actionData.error}</p>
        )}

        <div className="flex items-center gap-3">
          <Button type="submit">Save changes</Button>
          <Link to={`/posts/${post.id}`} className="text-sm text-ink-muted transition-colors hover:text-ink">
            Cancel
          </Link>
        </div>
      </Form>
    </main>
  );
}
