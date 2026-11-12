import { Form, Link, redirect, useActionData, useLoaderData } from "react-router";
import type { ActionFunctionArgs, LoaderFunctionArgs } from "react-router";
import { CommentRepository } from "@rinf/plugin-comments";
import { MarkdownEditor } from "@rinf/plugin-markdown";
import { Button } from "@rinf/ui";
import { currentUser, markdownSettings, superAdmin, userHasPermission } from "../plugins.server";

async function canEdit(db: D1Database, request: Request, commentId: string): Promise<boolean> {
  const comment = await new CommentRepository(db).findById(commentId);
  if (!comment) return false;

  const user = await currentUser(db, request);
  if (!user) return false;

  const isAdmin = await superAdmin(db, user.id);
  const canEditAny = await userHasPermission(db, user.id, "comment:edit:any");
  const isAuthor = comment.author_id === user.id;
  return isAdmin || canEditAny || isAuthor;
}

export async function loader({ params, request, context }: LoaderFunctionArgs) {
  const db = context.cloudflare.env.DB;
  const comment = await new CommentRepository(db).findById(params.id ?? "");
  if (!comment) throw new Response("Not Found", { status: 404 });

  if (!(await canEdit(db, request, comment.id))) {
    const user = await currentUser(db, request);
    if (!user) throw redirect("/login");
    throw new Response("Forbidden", { status: 403 });
  }

  const markdown = await markdownSettings(db);
  return { comment, markdownEnabled: markdown.enabled };
}

export async function action({ request, params, context }: ActionFunctionArgs) {
  const db = context.cloudflare.env.DB;
  const comment = await new CommentRepository(db).findById(params.id ?? "");
  if (!comment) throw new Response("Not Found", { status: 404 });

  if (!(await canEdit(db, request, comment.id))) {
    throw new Response("Forbidden", { status: 403 });
  }

  const formData = await request.formData();
  const content = String(formData.get("content") ?? "").trim();

  if (!content) {
    return { error: "Comment cannot be empty." };
  }

  await new CommentRepository(db).update(comment.id, content);
  return redirect(`/posts/${comment.post_id}`);
}

export default function EditComment() {
  const { comment, markdownEnabled } = useLoaderData<typeof loader>();
  const actionData = useActionData<typeof action>();

  return (
    <main className="mx-auto max-w-2xl px-4 py-8">
      <h1 className="mb-6 text-2xl font-bold text-neutral-900">Edit comment</h1>

      <Form method="post" className="space-y-4">
        <div>
          <label htmlFor="content" className="mb-1.5 block text-sm font-medium text-neutral-700">
            Comment
          </label>
          {markdownEnabled ? (
            <MarkdownEditor
              name="content"
              rows={6}
              required
              defaultValue={comment.content}
              placeholder="Write your comment..."
            />
          ) : (
            <textarea
              id="content"
              name="content"
              rows={6}
              required
              defaultValue={comment.content}
              placeholder="Write your comment..."
              className="w-full rounded-md border border-neutral-300 px-3 py-2.5 leading-relaxed placeholder:text-neutral-400 focus:border-primary focus:outline-none focus:ring-1 focus:ring-primary"
            />
          )}
        </div>

        {actionData && "error" in actionData && (
          <p className="text-sm text-red-600">{actionData.error}</p>
        )}

        <div className="flex items-center gap-3">
          <Button type="submit">Save changes</Button>
          <Link
            to={`/posts/${comment.post_id}`}
            className="text-sm text-neutral-500 transition-colors hover:text-neutral-700"
          >
            Cancel
          </Link>
        </div>
      </Form>
    </main>
  );
}
