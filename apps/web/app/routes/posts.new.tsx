import { Form, redirect, useActionData } from "react-router";
import type { ActionFunctionArgs } from "react-router";
import { PostRepository } from "@rinf/core";
import { Button } from "@rinf/ui";

export async function action({ request, context }: ActionFunctionArgs) {
  const formData = await request.formData();
  const title = String(formData.get("title") ?? "").trim();
  const content = String(formData.get("content") ?? "").trim();

  if (!title || !content) {
    return { error: "Title and content are required." };
  }

  const repo = new PostRepository(context.cloudflare.env.DB);
  const post = await repo.create({ title, content });

  return redirect(`/posts/${post.id}`);
}

export default function NewPost() {
  const actionData = useActionData<typeof action>();

  return (
    <main className="mx-auto max-w-3xl px-4 py-8">
      <h1 className="mb-6 text-2xl font-semibold">New post</h1>

      <Form method="post" className="space-y-4">
        <div>
          <label htmlFor="title" className="block text-sm font-medium text-gray-700">
            Title
          </label>
          <input
            id="title"
            name="title"
            required
            className="mt-1 w-full rounded-lg border border-gray-300 px-3 py-2 focus:border-blue-500 focus:outline-none"
          />
        </div>

        <div>
          <label htmlFor="content" className="block text-sm font-medium text-gray-700">
            Content
          </label>
          <textarea
            id="content"
            name="content"
            rows={6}
            required
            className="mt-1 w-full rounded-lg border border-gray-300 px-3 py-2 focus:border-blue-500 focus:outline-none"
          />
        </div>

        {actionData?.error && <p className="text-sm text-red-600">{actionData.error}</p>}

        <Button type="submit">Publish</Button>
      </Form>
    </main>
  );
}
